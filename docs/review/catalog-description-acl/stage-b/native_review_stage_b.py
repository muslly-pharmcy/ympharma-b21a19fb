"""Synthetic Stage B native-only review, reuse exact Stage A guarded Docker transport."""
import hashlib,importlib.util,json,os,re,tempfile,time,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parent
PARENT=ROOT.parent
DIGESTS={
 '../native_review.py':'cf9b0be15c98fd070827ebb224d4e348e1439fa74ce6bc460613d1fcb4170198',
 '../fixture.sql':'7e16851578f8931d8ae74ab6e99089e0bf9b88942f5d6fd13df9bdea03d53f6d',
 'fixture-extension.sql':'49eba9f69d69aecdfa346a4c1eeb14657b513a5d5e5baf1a262b139426b8a621',
 'staff-raw-invoker.review.sql':'a5a90e1e865fa646d5698eec60d73cbe0d71d5c732efcfeaa2065ab26a503510',
 'native-assertions.sql':'de1a8bd324b6e5e85063e7be9e9420313a04d35d75cac8f68d359fe4ef62d459',
}
def need(ok,why):
    if not ok:raise RuntimeError(why)
def sources():
    data={}
    for name,expected in DIGESTS.items():
        raw=(ROOT/name).read_bytes()
        need(hashlib.sha256(raw).hexdigest()==expected,'source drift: '+name)
        data[name]=raw.decode()
    return data
def parent_guard():
    sources() # verify exact bytes before importing.
    spec=importlib.util.spec_from_file_location('catalog_acl_parent_guard',PARENT/'native_review.py')
    need(spec is not None and spec.loader is not None,'missing exact guard')
    guard=importlib.util.module_from_spec(spec);spec.loader.exec_module(guard)
    return guard
def review_sql(prelude='',assertions=True):
    src=sources();raw=src['staff-raw-invoker.review.sql']
    need(raw.count('BEGIN;')==1 and raw.endswith('ROLLBACK;\n') and raw.count('ROLLBACK;')==1,'rollback source drift')
    need(not re.search(r'(?im)^\s*COMMIT\s*;',raw),'commit denied')
    body=raw.replace('BEGIN;','BEGIN;\n'+prelude,1)
    if assertions:body=body[:-len('ROLLBACK;\n')]+src['native-assertions.sql']+'\nROLLBACK;\n'
    return body
IDENTITY_SQL="SELECT current_database()||':'||current_user||':'||(inet_server_addr() IS NULL AND inet_client_addr() IS NULL)::text||':'||current_setting('listen_addresses')"
def wait_for_final_postgres(g,cid,label,image_id,config,prior,args,db,attempts=60,pause=time.sleep):
    """Do not admit the transient initdb server used by the official entrypoint.
    Only retry readiness failures, never SQL fixture assertions or wrong identity.
    """
    expected=db+':postgres:true:'
    for _ in range(attempts):
        g.guarded_inspect(cid,label,image_id,config,prior)
        pid1=g.docker(['exec',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','cat','/proc/1/comm'],
                      config,check=False,timeout=5)
        if pid1.returncode==0 and pid1.stdout.strip()=='postgres':
            g.guarded_inspect(cid,label,image_id,config,prior)
            result=g.docker(args,config,input=IDENTITY_SQL+'\n',check=False,timeout=5)
            if result.returncode==0:
                need(result.stdout.strip()==expected,'fixture readiness identity mismatch')
                return
        pause(1)
    raise RuntimeError('fixture final postgres/socket readiness failed; no raw output logged')
def main():
    need(os.environ.get('CATALOG_ACL_STAGE_B_NATIVE')=='isolated-docker','explicit isolated execution required')
    with tempfile.TemporaryDirectory(prefix='catalog-acl-stage-b-docker-') as config:
        run_fixture(config)
def run_fixture(config):
    src=sources();g=parent_guard()
    image=json.loads(g.docker(['image','inspect','postgres:17.6'],config).stdout)
    need(len(image)==1 and re.fullmatch(r'sha256:[0-9a-f]{64}',image[0].get('Id','')),'local image absent')
    image_id=image[0]['Id']
    need(image[0]['Config'].get('Volumes')=={'/var/lib/postgresql/data':{}},'unexpected image volume')
    prior=set(g.docker(['volume','ls','-q'],config).stdout.splitlines())
    token=uuid.uuid4().hex;label='catalog-acl-'+token;db='catalog_acl_lab_b'+token
    cid=g.docker(['run','--pull','never','--rm','-d','--network','none','--label',g.LABEL+'='+label,
        '-e','POSTGRES_PASSWORD=synthetic-catalog-acl-stage-b-only','-e','POSTGRES_DB='+db,'postgres:17.6',
        '-c','listen_addresses=','-c','unix_socket_directories=/var/run/postgresql'],config).stdout.strip()
    valid=False;checks=0
    try:
        g.guarded_inspect(cid,label,image_id,config,prior);valid=True
        args=['exec','-i',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','psql','-X','-qAt',
              '-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-U','postgres','-d',db]
        def sql(statement,fail=None):
            nonlocal checks
            g.guarded_inspect(cid,label,image_id,config,prior)
            result=g.docker(args,config,input=statement+'\n',check=False)
            if fail is not None:
                need(result.returncode!=0 and fail in result.stderr,'expected failure absent: '+fail)
                checks+=1;return None
            need(result.returncode==0,'fixture SQL failed; no raw payload logged')
            return result.stdout.strip()
        wait_for_final_postgres(g,cid,label,image_id,config,prior,args,db)
        def check(value,expected):
            nonlocal checks
            need(value==expected,'synthetic assertion mismatch');checks+=1
        check(sql(IDENTITY_SQL),db+':postgres:true:')
        check(sql("SELECT count(*) FROM pg_tables WHERE schemaname='public'"),'0')
        check(sql("SELECT count(*) FROM pg_roles WHERE rolname IN('anon','authenticated','service_role','catalog_acl_inherited','catalog_acl_owner')"),'0')
        need(sql("SELECT current_setting('server_version')").startswith('17.6'),'native version mismatch')
        sql(src['../fixture.sql']+src['fixture-extension.sql'])
        def snapshot():
            return sql("""SELECT md5(
             (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id)::text FROM public.catalog_products p) ||
             (SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id)::text FROM public.organization_members m) ||
             (SELECT jsonb_agg(to_jsonb(rp) ORDER BY rp.role,rp.permission_key)::text FROM public.role_permissions rp) ||
             (SELECT jsonb_agg(to_jsonb(ur) ORDER BY ur.user_id,ur.role)::text FROM public.user_roles ur) ||
             (SELECT jsonb_agg(jsonb_build_array(c.relname,c.relacl::text,a.attname,a.attnotnull,a.attacl::text) ORDER BY c.relname,a.attnum)::text
              FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid WHERE c.oid IN('public.catalog_products'::regclass,'public.organization_members'::regclass,'public.role_permissions'::regclass) AND a.attnum>0 AND NOT a.attisdropped) ||
             (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.tablename,p.policyname)::text FROM pg_policies p WHERE p.schemaname='public')
            );""")
        baseline=snapshot();need(re.fullmatch('[a-f0-9]{32}',baseline or ''),'baseline digest absent')
        check(sql("SELECT to_regprocedure('public.catalog_staff_description_review_v1(uuid,uuid,uuid)') IS NULL"),'t')
        # Genuine session authorization, not merely SET ROLE from postgres.
        for role in ('anon','authenticated'):
            sql("SET SESSION AUTHORIZATION "+role+"; SET ROLE service_role;",fail='permission denied to set role')
        check(sql("SET SESSION AUTHORIZATION service_role; SELECT current_user||':'||session_user;"),'service_role:service_role')
        sql(review_sql(assertions=False),fail='isolated stage-b fixture required')
        marker="SET catalog_acl.fixture_id='isolated-synthetic-catalog-acl-stage-b-v1';\n"
        sql(marker+review_sql());checks+=1  # one assertion bundle, not fabricated count of statements
        check(snapshot(),baseline)
        check(sql("SELECT to_regprocedure('public.catalog_staff_description_review_v1(uuid,uuid,uuid)') IS NULL"),'t')
        # Hostile inherited default-function privileges must not be silently
        # ignored by the exact function creation/grant gate.
        drift="ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO catalog_acl_inherited; GRANT catalog_acl_inherited TO authenticated;"
        sql(marker+review_sql(drift,False),fail='staff raw function effective privilege drift')
        check(snapshot(),baseline)
        check(sql("SELECT NOT pg_has_role('authenticated','catalog_acl_inherited','MEMBER')"),'t')
        check(sql("SELECT to_regprocedure('public.catalog_staff_description_review_v1(uuid,uuid,uuid)') IS NULL"),'t')
        # Authenticated direct table bypass is deliberately unchanged.
        check(sql("SET SESSION AUTHORIZATION authenticated; SELECT count(description_ar) FROM public.catalog_products WHERE id='33333333-3333-4333-8333-333333333333'"),'1')
        print(json.dumps(dict(synthetic=True,production_touched=False,native='PostgreSQL 17.6',
          native_assertion_bundles_and_runner_checks=checks,network='none',unix_socket_only=True,
          rollback_verified=True,auth_table_bypass_remains=True,postgrest_http_tested=False,
          committed_concurrent_revocation_not_tested=True,source_sha256=DIGESTS),sort_keys=True))
    finally:
        if valid:
            g.guarded_inspect(cid,label,image_id,config,prior);g.docker(['stop',cid],config)
if __name__=='__main__':main()
