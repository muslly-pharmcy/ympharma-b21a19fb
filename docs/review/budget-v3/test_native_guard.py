import copy, unittest
from native_review import inspect_guard, fixture_sql, LABEL, ROOT, SQL_DIGEST, sha, docker_cmd, DOCKER_ENV, DOCKER_HOST
class Tests(unittest.TestCase):
    def setUp(self):
        self.cid='a'*64;self.label='budget-v3-'+'b'*32
        self.image='sha256:'+'d'*64;self.volume='e'*64
        self.item={'Id':self.cid,'State':{'Running':True},'Image':self.image,'Config':{'Labels':{LABEL:self.label},'Image':'postgres:17.6','Volumes':{'/var/lib/postgresql/data':{}}},'HostConfig':{'NetworkMode':'none','PortBindings':{},'Privileged':False,'Binds':[]},'NetworkSettings':{'Ports':{'5432/tcp':None}},'Mounts':[{'Type':'volume','Name':self.volume,'Destination':'/var/lib/postgresql/data','Driver':'local','RW':True}]}
    def test_accept_exact(self):self.assertEqual(inspect_guard(self.item,self.cid,self.label,self.image),self.volume)
    def test_invalid_id_label(self):
        for cid,label in [('a'*12,self.label),(self.cid,'wrong')]:
            with self.assertRaises(RuntimeError):inspect_guard(self.item,cid,label,self.image)
    def test_negative_guard(self):
        for path,value in [
            (('Image',),'sha256:'+'f'*64),(('Id',),'c'*64),(('State','Running'),False),(('Config','Labels'),{LABEL:'wrong'}),
            (('Config','Image'),'postgres:latest'),(('HostConfig','NetworkMode'),'bridge'),
            (('HostConfig','PortBindings'),{'5432/tcp':[{}]}),(('HostConfig','Privileged'),True),
            (('HostConfig','Binds'),['/host:/mnt']),(('HostConfig','Mounts'),[{'Type':'volume'}]),
            (('HostConfig','VolumesFrom'),['existing']), (('Config','Volumes'),{'/other':{}}),
            (('Mounts',),[{'Type':'bind'}]),(('Mounts',),[]),
            (('Mounts',0,'Name'),'external'),(('Mounts',0,'Driver'),'remote'),
            (('Mounts',0,'Destination'),'/other'),(('Mounts',0,'RW'),False),
            (('NetworkSettings','Ports'),{'5432/tcp':[{'HostPort':'5432'}]})
        ]:
            test=copy.deepcopy(self.item);parent=test
            for k in path[:-1]:parent=parent[k]
            parent[path[-1]]=value
            with self.assertRaises(RuntimeError):inspect_guard(test,self.cid,self.label,self.image)
    def test_local_transport_pinned(self):
        self.assertEqual(DOCKER_HOST,'unix:///var/run/docker.sock')
        self.assertEqual(docker_cmd(['inspect','id'],'/new-config'),['docker','--config','/new-config','--host',DOCKER_HOST,'inspect','id'])
        self.assertEqual(set(DOCKER_ENV),{'PATH','LANG'})
    def test_rollback_source_is_immutable(self):
        p=ROOT/'budget-receipts-v3.review.sql';before=p.read_bytes()
        result=fixture_sql();self.assertTrue(result.endswith('COMMIT;\n'))
        self.assertEqual(p.read_bytes(),before);self.assertEqual(sha(before),SQL_DIGEST)
        self.assertTrue(before.endswith(b'ROLLBACK;\n'))
if __name__=='__main__':unittest.main()
