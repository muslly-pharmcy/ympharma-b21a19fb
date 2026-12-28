"""Pure guard checks. No subprocess/container/DB calls."""
import copy,unittest
from unittest.mock import patch, Mock
from types import SimpleNamespace
from pathlib import Path
import native_review_stage_b as b
class Guard(unittest.TestCase):
    def test_exact_sources_and_original_rollback_immutable(self):
        p=b.ROOT/'staff-raw-invoker.review.sql';before=p.read_bytes()
        src=b.sources();review=b.review_sql()
        self.assertEqual(p.read_bytes(),before)
        self.assertTrue(review.endswith('ROLLBACK;\n'))
        self.assertEqual(review.count('ROLLBACK;'),1)
        self.assertNotIn('COMMIT;',review)
        self.assertIn(src['native-assertions.sql'],review)
    def test_drift_prelude_remains_rollback_only(self):
        sql=b.review_sql('ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO catalog_acl_inherited;',False)
        self.assertTrue(sql.endswith('ROLLBACK;\n'))
        self.assertIn('BEGIN;\nALTER DEFAULT PRIVILEGES',sql)
        self.assertNotIn('SET LOCAL ROLE anon;',sql)
    def test_refuse_hash_drift(self):
        with patch.dict(b.DIGESTS,{'fixture-extension.sql':'0'*64}):
            with self.assertRaisesRegex(RuntimeError,'source drift'):b.sources()
    def test_no_execution_without_explicit_isolated_marker(self):
        with patch.dict('os.environ',{},clear=True):
            with patch.object(b,'run_fixture') as run:
                with self.assertRaisesRegex(RuntimeError,'explicit isolated'):b.main()
                run.assert_not_called()
    def test_reuse_verified_stage_a_guard(self):
        g=b.parent_guard()
        self.assertEqual(g.DOCKER_HOST,'unix:///var/run/docker.sock')
        self.assertEqual(set(g.DOCKER_ENV),{'PATH','LANG'})
        cid='a'*64;label='catalog-acl-'+'b'*32;image='sha256:'+'d'*64;volume='e'*64
        item={'Id':cid,'State':{'Running':True},'Image':image,'Config':{'Labels':{g.LABEL:label},'Image':'postgres:17.6','Volumes':{'/var/lib/postgresql/data':{}}},'HostConfig':{'NetworkMode':'none','PortBindings':{},'Privileged':False,'Binds':[]},'NetworkSettings':{'Ports':{'5432/tcp':None}},'Mounts':[{'Type':'volume','Name':volume,'Destination':'/var/lib/postgresql/data','Driver':'local','RW':True}]}
        self.assertEqual(g.inspect_guard(item,cid,label,image),volume)
        for key,val in [('NetworkMode','bridge'),('PortBindings',{'5432/tcp':[{}]}),('Binds',['/host:/mnt']),('Privileged',True)]:
            drift=copy.deepcopy(item);drift['HostConfig'][key]=val
            with self.subTest(key=key),self.assertRaises(RuntimeError):g.inspect_guard(drift,cid,label,image)
    def test_no_table_select_revoke_in_review(self):
        statement=b.sources()['staff-raw-invoker.review.sql']
        self.assertNotRegex(statement,r'(?im)^\s*REVOKE\s+SELECT')
        self.assertIn('SECURITY INVOKER',statement)
        self.assertIn("current_user='service_role'",statement)
    def test_waits_for_final_pid1_before_probing_and_retries_socket_failure(self):
        g=Mock();pause=Mock()
        ok=lambda value:SimpleNamespace(returncode=0,stdout=value)
        bad=SimpleNamespace(returncode=2,stdout='')
        g.docker.side_effect=[ok('bash\n'),ok('postgres\n'),bad,ok('postgres\n'),ok('lab:postgres:true:\n')]
        args=['exec','-i','fixture','psql']
        b.wait_for_final_postgres(g,'fixture','label','image','cfg',set(),args,'lab',attempts=3,pause=pause)
        self.assertEqual(g.docker.call_count,5)
        self.assertEqual(g.guarded_inspect.call_count,5)
        self.assertEqual(pause.call_count,2)
        self.assertEqual(g.docker.call_args_list[2].args[0],args)
        self.assertEqual(g.docker.call_args_list[2].kwargs['input'],b.IDENTITY_SQL+'\n')
        self.assertEqual(g.docker.call_args_list[4].args[0],args)
    def test_wrong_successful_identity_is_never_retried(self):
        g=Mock();pause=Mock()
        g.docker.side_effect=[SimpleNamespace(returncode=0,stdout='postgres\n'),SimpleNamespace(returncode=0,stdout='foreign:postgres:true:\n')]
        with self.assertRaisesRegex(RuntimeError,'identity mismatch'):
            b.wait_for_final_postgres(g,'fixture','label','image','cfg',set(),['psql'],'lab',attempts=3,pause=pause)
        self.assertEqual(g.docker.call_count,2)
        pause.assert_not_called()
    def test_final_server_timeout_never_runs_fixture_assertions(self):
        g=Mock();pause=Mock()
        g.docker.return_value=SimpleNamespace(returncode=0,stdout='bash\n')
        with self.assertRaisesRegex(RuntimeError,'final postgres/socket readiness failed'):
            b.wait_for_final_postgres(g,'fixture','label','image','cfg',set(),['psql'],'lab',attempts=2,pause=pause)
        self.assertEqual(g.docker.call_count,2)
        self.assertTrue(all('/proc/1/comm' in call.args[0] for call in g.docker.call_args_list))
    def test_guard_failure_aborts_before_any_probe(self):
        g=Mock();g.guarded_inspect.side_effect=RuntimeError('fixture network/binds denied')
        with self.assertRaisesRegex(RuntimeError,'network/binds denied'):
            b.wait_for_final_postgres(g,'fixture','label','image','cfg',set(),['psql'],'lab',attempts=2,pause=Mock())
        g.docker.assert_not_called()
if __name__=='__main__':unittest.main()
