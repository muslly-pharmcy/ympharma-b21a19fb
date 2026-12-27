"""Synthetic isolated Docker ACL reviewer, never remote DB or PostgREST."""
import hashlib,json,os,re,subprocess,tempfile,time,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parent
LABEL='io.ympharma.catalog-description-acl-fixture'
DIGESTS={
 'fixture.sql':'7e16851578f8931d8ae74ab6e99089e0bf9b88942f5d6fd13df9bdea03d53f6d',
 'native-role-assertions.sql':'188e39ee1e5b7406478958f201f46631426cb20994a7289c1653f18882d48882',
 'anon-column-revoke-rehearsal.sql':'6a2758e966e985dbdf7859e5c752be4776e5cfb300abd38eccb5621d78b88625',
}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,why='fixture verification failed'):
    if not ok:raise RuntimeError(why)
def inspect_guard(item,cid,label,image_id):
    need(re.fullmatch(r'[0-9a-f]{64}',cid or '') and re.fullmatch(r'catalog-acl-[0-9a-f]{32}',label or ''),'fixture identity invalid')
    need(item['Id']==cid and item['State']['Running'] is True,'fixture identity or state mismatch')
    need(re.fullmatch(r'sha256:[0-9a-f]{64}', image_id or '') and item.get('Image')==image_id,'fixture image identity mismatch')
    host=item['HostConfig']; cfg=item['Config']
    need(cfg['Labels'].get(LABEL)==label and cfg['Image']=='postgres:17.6','fixture label/image mismatch')
    need(host['NetworkMode']=='none' and not host.get('PortBindings') and not host.get('Privileged') and not host.get('Binds') and not host.get('Mounts') and not host.get('VolumesFrom'),'fixture network/binds denied')
    need(not item['NetworkSettings'].get('Ports') or all(v is None for v in item['NetworkSettings']['Ports'].values()),'published port denied')
    destination='/var/lib/postgresql/data'
    need(cfg.get('Volumes')=={destination:{}},'unexpected image volume declaration')
    mounts=item.get('Mounts',[])
    need(len(mounts)==1,'unexpected mount count')
    m=mounts[0]
    need(m.get('Type')=='volume' and m.get('Destination')==destination and m.get('Driver')=='local' and m.get('RW') is True and re.fullmatch(r'[0-9a-f]{64}',m.get('Name','')),'foreign or nonanonymous volume denied')
    return m['Name']
DOCKER_HOST='unix:///var/run/docker.sock'
DOCKER_ENV={'PATH':'/usr/bin:/bin:/usr/local/bin','LANG':'C.UTF-8'}
def docker_cmd(args,config):
    return ['docker','--config',str(config),'--host',DOCKER_HOST,*args]
def docker(args,config,**kw):
    opts={'text':True,'capture_output':True,'timeout':90,'check':True}
    opts.update(kw)
    return subprocess.run(docker_cmd(args,config),env=DOCKER_ENV,**opts)
def guarded_inspect(cid,label,image_id,config,prior_volumes):
    o=json.loads(docker(['inspect',cid],config).stdout);need(len(o)==1)
    volume=inspect_guard(o[0],cid,label,image_id)
    need(volume not in prior_volumes,'preexisting volume denied')
    records=json.loads(docker(['volume','inspect',volume],config).stdout);need(len(records)==1)
    v=records[0]
    need(v.get('Name')==volume and v.get('Driver')=='local' and v.get('Scope')=='local' and not v.get('Options'),'external volume denied')
def sources():
    result={}
    for name,digest in DIGESTS.items():
        raw=(ROOT/name).read_bytes()
        need(sha(raw)==digest,'source drift: '+name)
        result[name]=raw.decode()
    return result
def review_sql(prelude='',assertions=True):
    src=sources();raw=src['anon-column-revoke-rehearsal.sql']
    need(raw.count('BEGIN;')==1 and raw.endswith('ROLLBACK;\n') and raw.count('ROLLBACK;')==1,'rollback source drift')
    need(not re.search(r'(?im)^\s*COMMIT\s*;',raw),'commit denied')
    body=raw.replace('BEGIN;','BEGIN;\n'+prelude,1)
    if assertions:body=body[:-len('ROLLBACK;\n')]+src['native-role-assertions.sql']+'\nROLLBACK;\n'
    return body
def main():
    need(os.environ.get('CATALOG_ACL_NATIVE_REVIEW')=='isolated-docker','explicit isolated test permission required')
    with tempfile.TemporaryDirectory(prefix='catalog-acl-docker-') as config:run_fixture(config)
def run_fixture(config):
    src=sources()
    image=json.loads(docker(['image','inspect','postgres:17.6'],config).stdout)
    need(len(image)==1 and re.fullmatch(r'sha256:[0-9a-f]{64}',image[0].get('Id','')),'local image absent')
    image_id=image[0]['Id']
    need(image[0]['Config'].get('Volumes')=={'/var/lib/postgresql/data':{}},'unexpected image volume')
    prior=set(docker(['volume','ls','-q'],config).stdout.splitlines())
    token=uuid.uuid4().hex;label='catalog-acl-'+token;db='catalog_acl_lab_'+token
    cid=docker(['run','--pull','never','--rm','-d','--network','none','--label',LABEL+'='+label,
        '-e','POSTGRES_PASSWORD=synthetic-catalog-acl-only','-e','POSTGRES_DB='+db,'postgres:17.6',
        '-c','listen_addresses=','-c','unix_socket_directories=/var/run/postgresql'],config).stdout.strip()
    valid=False;checks=0
    try:
        guarded_inspect(cid,label,image_id,config,prior);valid=True
        args=['exec','-i',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','psql','-X','-qAt',
              '-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-U','postgres','-d',db]
        def sql(statement,fail=None):
            nonlocal checks
            guarded_inspect(cid,label,image_id,config,prior)
            result=docker(args,config,input=statement+'\n',check=False)
            if fail is not None:
                need(result.returncode!=0 and fail in result.stderr,'fixture expected failure missing: '+fail)
                checks+=1;return None
            need(result.returncode==0,'fixture SQL failed') # No payload or raw output in error logs.
            return result.stdout.strip()
        for _ in range(60):
            guarded_inspect(cid,label,image_id,config,prior)
            ready=docker(['exec',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','pg_isready',
                '-h','/var/run/postgresql','-U','postgres','-d',db],config,check=False,timeout=5)
            if ready.returncode==0:break
            time.sleep(1)
        else:raise RuntimeError('fixture readiness failed')
        def check(value,expected):
            nonlocal checks
            need(value==expected,'unexpected synthetic assertion result');checks+=1
        check(sql("SELECT current_database()||':'||current_user||':'||(inet_server_addr() IS NULL AND inet_client_addr() IS NULL)::text||':'||current_setting('listen_addresses')"),db+':postgres:true:')
        check(sql("SELECT count(*) FROM pg_tables WHERE schemaname='public'"),'0')
        need(sql("SELECT current_setting('server_version')").startswith('17.6'),'native version mismatch')
        check(sql("SELECT count(*) FROM pg_roles WHERE rolname IN('anon','authenticated','service_role','catalog_acl_inherited','catalog_acl_owner')"),'0')
        sql(src['fixture.sql'])
        def snapshot():
            return sql("""SELECT md5(
                (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id)::text FROM public.catalog_products p) ||
                (SELECT jsonb_agg(to_jsonb(b) ORDER BY b.id)::text FROM public.catalog_barcodes b) ||
                (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.tablename,q.policyname)::text FROM pg_policies q WHERE q.schemaname='public') ||
                (SELECT jsonb_agg(jsonb_build_array(r.rolname,a.attname,has_column_privilege(r.oid,c.oid,a.attnum,'SELECT')) ORDER BY r.rolname,a.attnum)::text
                 FROM pg_roles r CROSS JOIN pg_class c JOIN pg_attribute a ON a.attrelid=c.oid WHERE r.rolname IN('anon','authenticated','service_role')
                 AND c.oid='public.catalog_products'::regclass AND a.attnum>0 AND NOT a.attisdropped) ||
                (SELECT jsonb_agg(jsonb_build_array(r.rolname,c.relname,has_table_privilege(r.oid,c.oid,'INSERT'),has_table_privilege(r.oid,c.oid,'UPDATE'),has_table_privilege(r.oid,c.oid,'DELETE')) ORDER BY r.rolname,c.relname)::text
                 FROM pg_roles r CROSS JOIN pg_class c WHERE r.rolname IN('anon','authenticated','service_role') AND c.oid IN('public.catalog_products'::regclass,'public.catalog_barcodes'::regclass))
            );""")
        baseline=snapshot();need(re.fullmatch('[a-f0-9]{32}',baseline or ''),'baseline digest absent')
        check(sql("SET ROLE anon; SELECT count(description_ar)||':'||count(description_en) FROM public.catalog_products;"),'3:3')
        check(sql("SET ROLE anon; SELECT count(description_ar) FROM public.fixture_nested_raw;"),'3')
        marker="SET catalog_acl.fixture_id='isolated-synthetic-catalog-acl-v1';\n"
        sql(review_sql(assertions=False),fail='isolated fixture identity/Unix socket required')
        sql(marker+review_sql())
        # Count one assertion bundle, not artificial per-statement totals.
        checks+=1
        check(snapshot(),baseline)
        check(sql("SET ROLE anon; SELECT count(description_ar)||':'||count(description_en) FROM public.catalog_products;"),'3:3')
        variants=[
          ('GRANT SELECT ON public.catalog_products TO anon;','effective anon table SELECT/owner/bypass drift'),
          ('GRANT SELECT ON public.catalog_products TO PUBLIC;','effective anon table SELECT/owner/bypass drift'),
          ('GRANT SELECT ON public.catalog_products TO catalog_acl_inherited; GRANT catalog_acl_inherited TO anon;','effective anon table SELECT/owner/bypass drift'),
          ('GRANT SELECT(description_ar) ON public.catalog_products TO PUBLIC;','residual description privilege'),
          ('GRANT SELECT(description_en) ON public.catalog_products TO catalog_acl_inherited; GRANT catalog_acl_inherited TO anon;','residual description privilege'),
          ('ALTER ROLE anon BYPASSRLS;','effective anon table SELECT/owner/bypass drift'),
          ('ALTER TABLE public.catalog_products OWNER TO catalog_acl_owner; GRANT catalog_acl_owner TO anon;','effective anon table SELECT/owner/bypass drift'),
          ('REVOKE SELECT(name_ar) ON public.catalog_products FROM anon;','expected public projection privilege absent'),
        ]
        for prep,expected in variants:
            sql(marker+review_sql(prep,False),fail=expected);check(snapshot(),baseline)
        check(sql("SET ROLE authenticated; SELECT count(description_ar) FROM public.catalog_products WHERE id='33333333-3333-4333-8333-333333333333';"),'1')
        print(json.dumps(dict(synthetic=True,production_touched=False,native='PostgreSQL 17.6',
            checks=checks,network='none',unix_socket_only=True,rollback_verified=True,
            anon_narrow_protection=True,authenticated_bypass_remains=True,postgrest_http_tested=False,
            source_sha256=DIGESTS),sort_keys=True))
    finally:
        if valid:
            guarded_inspect(cid,label,image_id,config,prior)
            docker(['stop',cid],config)
if __name__=='__main__':main()
