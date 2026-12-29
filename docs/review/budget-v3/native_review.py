"""Isolated synthetic multi-session fixture. No DB connection except guarded Docker local socket."""
import concurrent.futures, hashlib, json, os, re, subprocess, tempfile, threading, time, uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DB='budget_fixture'
LABEL='io.ympharma.budget-v3-fixture'
SQL_DIGEST='144b16ece6c7b2c0bac193c039f5e9e778a2e334754de62fdd775d72d0a73498'
FIX_DIGEST='a845270cab34ba220a14ee6183e27aa8e7360aa9933f49ae604ed3c1dd2918ff'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,why='fixture verification failed'):
    if not ok:raise RuntimeError(why)
def inspect_guard(item,cid,label,image_id):
    need(re.fullmatch(r'[0-9a-f]{64}',cid or '') and re.fullmatch(r'budget-v3-[0-9a-f]{32}',label or ''),'fixture identity invalid')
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
def fixture_sql():
    raw=(ROOT/'budget-receipts-v3.review.sql').read_bytes()
    fix=(ROOT/'fixture.sql').read_bytes()
    need(sha(raw)==SQL_DIGEST and sha(fix)==FIX_DIGEST,'source drift')
    text=raw.decode();need(text.endswith('ROLLBACK;\n') and text.count('ROLLBACK;')==1,'review default rollback missing')
    # Multi-session tests require committed fixture objects. This transformation
    # is in memory only and permitted only AFTER protected fixture identity proof.
    return fix.decode()+ '\n'+text[:-len('ROLLBACK;\n')]+'COMMIT;\n'
def main():
    need(os.environ.get('AIR_V3_NATIVE_REVIEW')=='isolated-docker','explicit isolated test approval required')
    # No inherited Docker context, host, TLS, or credential configuration.
    with tempfile.TemporaryDirectory(prefix='air-v3-docker-') as config:
        run_fixture(config)
def run_fixture(config):
    # Verify exact source before starting the local disposable fixture.
    fixture=fixture_sql()
    image=json.loads(docker(['image','inspect','postgres:17.6'],config).stdout)
    need(len(image)==1 and re.fullmatch(r'sha256:[0-9a-f]{64}',image[0].get('Id','')),'local image identity absent')
    image_id=image[0]['Id']
    need(image[0]['Config'].get('Volumes')=={'/var/lib/postgresql/data':{}},'unexpected image volume')
    prior_volumes=set(docker(['volume','ls','-q'],config).stdout.splitlines())
    label='budget-v3-'+uuid.uuid4().hex
    cid=docker(['run','--pull','never','--rm','-d','--network','none','--label',LABEL+'='+label,'-e','POSTGRES_PASSWORD=synthetic-budget-v3-only','-e','POSTGRES_DB='+DB,'postgres:17.6','-c','listen_addresses=','-c','unix_socket_directories=/var/run/postgresql'],config).stdout.strip()
    valid=False;checks=0
    try:
        # Every SQL command has fixed container id, DB name and local socket.
        guarded_inspect(cid,label,image_id,config,prior_volumes);valid=True
        args=['exec','-i',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-U','postgres','-d',DB]
        def sql(statement,role=None,fail=None):
            guarded_inspect(cid,label,image_id,config,prior_volumes)
            need(role in (None,'service_role','anon','authenticated'))
            cmd=('SET ROLE '+role+';\n' if role else '')+statement+'\n'
            run=docker(args,config,input=cmd,check=False)
            if fail is not None:
                need(run.returncode!=0 and fail in run.stderr,'expected denial absent: '+fail)
                return None
            need(run.returncode==0,'fixture SQL failed: '+run.stderr[:250])
            return run.stdout.strip()
        for _ in range(60):
            guarded_inspect(cid,label,image_id,config,prior_volumes)
            ready=docker(['exec',cid,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','pg_isready','-h','/var/run/postgresql','-U','postgres','-d',DB],config,check=False,timeout=5)
            if ready.returncode==0:break
            time.sleep(1)
        else:raise RuntimeError('fixture readiness failed')
        need(sql("SELECT current_database()||':'||current_user||':'|| (inet_server_addr() IS NULL)::text||':'||current_setting('listen_addresses')")=='budget_fixture:postgres:true:','socket/database boundary denied')
        need(sql("SELECT count(*) FROM pg_tables WHERE schemaname='public'")=='0','nonempty existing DB denied')
        need(sql("SELECT current_setting('server_version')").startswith('17.6'),'unexpected native version')
        sql(fixture)
        org,other=[str(uuid.uuid4()) for _ in range(2)]
        agent='pharmacy_assistant';agent2='inventory_analyst'
        def check(got,want):
            nonlocal checks
            need(got==want,repr((got,want)));checks+=1
        def deny(statement,why,role='service_role'):
            nonlocal checks
            sql(statement,role,why);checks+=1
        def reserve(i,o=org,a=agent,t=10,c=1):
            return f"SELECT public.air_budget_reserve_v3('{i}','{o}','{a}',{t},{c});"
        def finish(i,o=org,a=agent,rt=10,rc=1,t=5,c=0,known=True):
            t='NULL' if t is None else t;c='NULL' if c is None else c
            return f"SELECT public.air_budget_finish_v3('{i}','{o}','{a}',{rt},{rc},{t},{c},{str(known).lower()});"
        def receipt(statement):return json.loads(sql(statement,'service_role'))
        def counters(o=org):
            return json.loads(sql(f"SELECT jsonb_agg(jsonb_build_array(scope,period,consumed_tokens,consumed_cost_cents) ORDER BY scope,period) FROM air_budgets WHERE organization_id='{o}'"))
        def setup(o):
            sql(f"INSERT INTO air_budgets(organization_id,scope,period,token_limit,cost_limit_cents) SELECT '{o}',scope,period,100,10 FROM unnest(ARRAY['global','agent:{agent}','agent:{agent2}']) scope CROSS JOIN unnest(ARRAY['daily','monthly']) period;")
        deny(reserve(uuid.uuid4()),'CONFIGURATION_REQUIRED')
        setup(org);setup(other);blank=counters(other)
        deny(reserve(uuid.uuid4()),'permission denied','anon');deny(reserve(uuid.uuid4()),'permission denied','authenticated')
        deny('SELECT count(*) FROM air_budget_reservations_v2;','permission denied','service_role')
        jobs=[(str(uuid.uuid4()),agent if i%2==0 else agent2) for i in range(20)]
        # Separate psql processes/sessions compete under the same global budget.
        admission_barrier=threading.Barrier(20,timeout=30)
        def worker(job):
            i,a=job
            admission_barrier.wait()
            try:return receipt(reserve(i,a=a))
            except RuntimeError as e:
                if 'AIR_BUDGET_EXHAUSTED' in str(e):return None
                raise
        with concurrent.futures.ThreadPoolExecutor(max_workers=20) as pool:results=list(pool.map(worker,jobs))
        accepted=[(j,r) for j,r in zip(jobs,results) if r is not None]
        check(len(accepted),10);check(results.count(None),10)
        for (i,a),result in accepted:
            check(result,dict(contract_version=3,reserved=True,replay=False,id=i,org=org,agent=a,tokens=10,cost_cents=1,windows=4))
        check([v[2:] for v in counters() if v[0]=='global'],[[100,10],[100,10]])
        check(sum(v[2] for v in counters() if v[0]!='global' and v[1]=='daily'),100)
        check(counters(other),blank)
        i,a=accepted[0][0];wrong=agent2 if a==agent else agent
        check(receipt(reserve(i,a=a)),dict(contract_version=3,reserved=False,replay=True,id=i,org=org,agent=a,tokens=10,cost_cents=1,windows=None))
        before=counters()
        deny(reserve(i,o=other,a=a),'RESERVATION_CONFLICT');deny(reserve(i,a=wrong),'RESERVATION_CONFLICT')
        deny(finish(i,o=other,a=a),'NOT_FOUND')
        deny(finish(i,a=wrong),'SCOPE_MISMATCH');deny(finish(i,a=a,rt=9),'SCOPE_MISMATCH');deny(finish(i,a=a,rc=2),'SCOPE_MISMATCH')
        check(counters(),before);check(counters(other),blank)
        done=receipt(finish(i,a=a));check(done,dict(contract_version=3,finished=True,replay=False,id=i,org=org,agent=a,reserved_tokens=10,reserved_cost_cents=1,actual_tokens=5,actual_cost_cents=0,usage_known=True,state='settled',same_window_rows=4))
        replay=receipt(finish(i,a=a));check(replay,{**done,'replay':True,'same_window_rows':None})
        after=counters();check([v[2:] for v in after if v[0]=='global'],[[95,9],[95,9]])
        deny(finish(i,a=a,t=4),'COMPLETION_CONFLICT');check(counters(),after)
        i,a=accepted[1][0]
        unknown=receipt(finish(i,a=a,t=None,c=None,known=False));check(unknown['state'],'uncertain');check(unknown['actual_tokens'],None);check(unknown['actual_cost_cents'],None)
        check(counters(),after);check(receipt(finish(i,a=a,t=None,c=None,known=False)),{**unknown,'replay':True,'same_window_rows':None})
        deny(finish(i,a=a),'COMPLETION_CONFLICT');check(counters(),after)
        i,a=accepted[2][0];over=receipt(finish(i,a=a,t=11,c=2));check(over['state'],'overrun')
        deny(reserve(uuid.uuid4()),'OVERRUN_REVIEW_REQUIRED')
        check(counters(other),blank)
        same=str(uuid.uuid4())
        replay_barrier=threading.Barrier(6,timeout=30)
        def replay_worker(_):
            replay_barrier.wait()
            return receipt(reserve(same,o=other))
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            repeats=list(pool.map(replay_worker,range(6)))
        check(sum(r['reserved'] is True and r['replay'] is False for r in repeats),1)
        check(sum(r['reserved'] is False and r['replay'] is True for r in repeats),5)
        check([v[2:] for v in counters(other) if v[0]=='global'],[[10,1],[10,1]])
        check(int(sql(f"SELECT count(*) FROM air_budget_reservations_v2 WHERE id='{same}'")),1)
        # No other tenant besides the two generated here has been touched.
        check(int(sql('SELECT count(DISTINCT organization_id) FROM air_budgets')),2)
        proof={'synthetic':True,'production_touched':False,'native':'PostgreSQL 17.6','source_sha256':SQL_DIGEST,'fixture_sha256':FIX_DIGEST,'container_network':'none','local_socket_only':True,'checks':checks,'concurrent_attempts':20,'admitted':10,'denied':10,'receipt_scope_bound_before_mutation':True,'unknown_reconciliation_held':True,'cross_org_isolation':True}
        print(json.dumps(proof,sort_keys=True))
    finally:
        if valid:
            # Do not remove a container whose identity/network guard no longer matches.
            guarded_inspect(cid,label,image_id,config,prior_volumes);docker(['stop',cid],config)
if __name__=='__main__':main()
