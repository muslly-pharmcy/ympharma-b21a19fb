import sys,unittest,sqlite3,json,tempfile,concurrent.futures
from pathlib import Path
from decimal import Decimal
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reference'))
from contracts import amount,validate_journal,reverse,insurance_breakdown,cash_close,Guard

SHA='a'*40
def evidence(**kw):
    return dict(source_sha=SHA,passed=2,failed=0,skipped=0,status="verified_in_isolation",proof_sha256='b'*64,reviewer='reviewer',**kw)
class Accounting(unittest.TestCase):
    def test_cash_sale(self):self.assertEqual(validate_journal([('cash','100','0'),('sales','0','100')]),100)
    def test_multiline_insurance(self):
        self.assertEqual(validate_journal([('cash','6360','0'),('insurance','12296','0'),('discount','2544','0'),('sales','0','21200')]),21200)
    def test_debit_credit_difference(self):
        with self.assertRaises(ValueError):validate_journal([('cash','10','0'),('sales','0','9.999')])
    def test_two_sides(self):
        with self.assertRaises(ValueError):validate_journal([('cash','10','10'),('other','1','0')])
    def test_zero_line(self):
        with self.assertRaises(ValueError):validate_journal([('cash','0','0'),('other','1','0')])
    def test_one_line(self):
        with self.assertRaises(ValueError):validate_journal([('cash','1','0')])
    def test_exact_decimal(self):self.assertEqual(amount('1.001'),Decimal('1.001'))
    def test_float_denied(self):
        with self.assertRaises(ValueError):amount(0.1)
    def test_nonfinite_denied(self):
        for x in ('NaN','Infinity','-0.1','0.0001'):
            with self.subTest(x=x),self.assertRaises(ValueError):amount(x)
    def test_reverse(self):
        s=[('receivable','123.123','0'),('sales','0','123.123')]
        self.assertEqual(reverse(reverse(s)),s)
        self.assertEqual(validate_journal(reverse(s)),Decimal('123.123'))
    def test_insurance_example(self):
        b=insurance_breakdown('21200','0.30','0.12')
        self.assertEqual((b['patient'],b['contract_discount'],b['insurer'],b['net']),(6360,2544,12296,18656))
    def test_invalid_contract(self):
        with self.assertRaises(ValueError):insurance_breakdown('100','0.9','0.2')
    def test_cash_close(self):
        self.assertEqual(cash_close('100000','30000','4000','12000','3000','2000','1500','115000'),(Decimal('115500'),Decimal('-500')))
class Engineering(unittest.TestCase):
    def setUp(self):
        self.conn=sqlite3.connect(':memory:');self.g=Guard(self.conn);self.g.register('erp','report',{'contract':1})
    def tearDown(self):self.conn.close()
    def test_repeat_register(self):self.assertEqual(self.g.register('erp','report',{'contract':1}),'PLANNED')
    def test_conflicting_payload(self):
        with self.assertRaises(ValueError):self.g.register('erp','report',{'contract':2})
    def test_project_scope(self):
        self.g.register('other','report',{'contract':2})
        self.assertEqual(self.g.state('other','report'),'PLANNED')
    def test_exclusive_lease(self):
        self.assertEqual(self.g.claim('erp','report','worker',10,20),1)
        self.assertIsNone(self.g.claim('erp','report','other',11,20))
    def test_stale_worker_fenced(self):
        f=self.g.claim('erp','report','old',10,20)
        self.assertEqual(self.g.claim('erp','report','new',31,20),2)
        with self.assertRaises(ValueError):self.g.complete('erp','report','old',f,32,SHA,evidence())
    def test_expired_lease(self):
        f=self.g.claim('erp','report','worker',10,1)
        with self.assertRaises(ValueError):self.g.complete('erp','report','worker',f,11,SHA,evidence())
    def test_complete_protected(self):
        f=self.g.claim('erp','report','worker',10,20)
        self.g.complete('erp','report','worker',f,12,SHA,evidence())
        self.assertEqual(self.g.state('erp','report'),'COMPLETED')
        self.assertIsNone(self.g.claim('erp','report','other',40,20))
    def deny(self,changes):
        f=self.g.claim('erp','report','worker',10,20)
        rec=evidence();rec.update(changes)
        with self.assertRaises(ValueError):self.g.complete('erp','report','worker',f,12,SHA,rec)
        self.assertEqual(self.g.state('erp','report'),'IN_PROGRESS')
    def test_skip_not_success(self):self.deny({'skipped':1})
    def test_failed_not_success(self):self.deny({'failed':1})
    def test_old_evidence(self):self.deny({'source_sha':'c'*40})
    def test_missing_proof(self):self.deny({'proof_sha256':''})
    def test_self_review_rejected(self):self.deny({'reviewer':'worker'})
    def test_no_tests(self):self.deny({'passed':0})
    def test_race_distinct_connections(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'synthetic.sqlite'
            with sqlite3.connect(path) as c:Guard(c).register('erp','race',{'input':1})
            def claim(worker):
                with sqlite3.connect(path,timeout=10) as c:return Guard(c).claim('erp','race',worker,10,20)
            with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
                results=list(pool.map(claim,[f'worker-{i}' for i in range(8)]))
            self.assertEqual(results.count(1),1)
            self.assertEqual(results.count(None),7)
class Pack(unittest.TestCase):
    def test_skill_registry(self):
        base=Path(__file__).resolve().parents[1]
        skills=json.loads((base/'skill-registry.json').read_text())['skills']
        self.assertEqual(len(skills),16);self.assertEqual(len({s['id'] for s in skills}),16)
        for skill in skills:
            with self.subTest(skill=skill['id']):
                self.assertEqual(skill['production_permissions'],[])
                self.assertTrue(skill['status'].startswith('candidate'))
                doc=(base/skill['file']).read_text()
                self.assertIn('name: '+skill['id'],doc)
                self.assertIn('حالات الاختبار الإلزامية',doc)
                self.assertIn('شرط التوقف',doc)
if __name__=='__main__':unittest.main(verbosity=2)
