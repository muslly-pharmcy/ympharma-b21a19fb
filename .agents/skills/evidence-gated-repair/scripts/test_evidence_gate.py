import json,tempfile,unittest
from pathlib import Path
from evidence_gate import read_json_strict,verify_shards,verified_release_claim

class TestEvidenceGate(unittest.TestCase):
    def test_nonempty_truncated_file_is_not_pass(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'proof.json';p.write_text('{"complete":true,"cases":[')
            with self.assertRaises(ValueError):read_json_strict(p)
    def test_duplicate_json_keys_and_nonfinite_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'proof.json'
            for bad in ('{"complete":false,"complete":true}', '{"value":NaN}'):
                p.write_text(bad)
                with self.assertRaises(ValueError):read_json_strict(p)
    def test_only_exact_unique_ids_and_source_claim(self):
        source='a'*64
        a={'shard':1,'source_sha256':source,'synthetic':True,'operation_ids':['a','b']}
        b={'shard':2,'source_sha256':source,'synthetic':True,'operation_ids':['c','d']}
        self.assertEqual(verify_shards([a,b],2,2,source),4)
        for rows in ([a],[a,dict(b,operation_ids=['a','d'])],[a,dict(b,source_sha256='b'*64)],[a,dict(b,synthetic=False)]):
            with self.assertRaises(ValueError):verify_shards(rows,2,2,source)
    def test_saved_is_not_deployed(self):
        self.assertTrue(verified_release_claim({'commit':'a'*40,'version_commit':'a'*40,'deployment_id':None},'saved'))
        self.assertFalse(verified_release_claim({'commit':'a'*40,'version_commit':'a'*40,'deployment_id':None},'deployed'))
        self.assertFalse(verified_release_claim({'commit':'a'*40,'version_commit':'b'*40,'deployment_id':'id','deployment_status':'success'},'deployed'))
        self.assertTrue(verified_release_claim({'commit':'a'*40,'version_commit':'a'*40,'deployment_id':'id','deployment_status':'success','actual_endpoint_verified':True},'deployed'))
if __name__=='__main__':unittest.main()
