"""Original isolated reference contract, not the YmPharma production engine.
No connectors, credentials, external data or writes except explicit test DB.
"""
from decimal import Decimal
import re, sqlite3, hashlib, json
from contextlib import contextmanager

CENT=Decimal("0.001") # synthetic precision; production uses approved policy
def amount(x):
    if isinstance(x,(float,bool)): raise ValueError("use exact decimal")
    d=Decimal(str(x))
    if not d.is_finite() or d<0 or d!=d.quantize(CENT): raise ValueError("invalid amount")
    return d

def validate_journal(lines):
    if len(lines)<2: raise ValueError("at least two lines")
    debit=credit=Decimal(0)
    for account,dr,cr in lines:
        if not account: raise ValueError("account required")
        d,c=amount(dr),amount(cr)
        if (d>0)==(c>0): raise ValueError("one positive side per line")
        debit+=d;credit+=c
    if debit!=credit: raise ValueError("unbalanced journal")
    return debit

def reverse(lines):
    validate_journal(lines)
    return [(account,cr,dr) for account,dr,cr in lines]

def insurance_breakdown(gross,patient_rate,discount_rate):
    g=amount(gross)
    p,d=Decimal(patient_rate),Decimal(discount_rate)
    if not(p.is_finite() and d.is_finite() and 0<=p<=1 and 0<=d<=1 and p+d<=1):
        raise ValueError("invalid contractual rates")
    patient=(g*p).quantize(CENT)
    discount=(g*d).quantize(CENT)
    insurer=g-patient-discount
    if insurer<0: raise ValueError("negative insurer share")
    return {"gross":g,"patient":patient,"contract_discount":discount,"insurer":insurer,"net":g-discount}

def cash_close(opening,cash_sales,collections,cash_purchases,supplier_payments,expenses,drawings,actual):
    o,s,c,p,sp,e,d,a=map(amount,(opening,cash_sales,collections,cash_purchases,supplier_payments,expenses,drawings,actual))
    expected=o+s+c-p-sp-e-d
    return expected,a-expected

def digest(payload):
    return hashlib.sha256(json.dumps(payload,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()

class Guard:
    def __init__(self,db):
        self.db=db
        self.db.execute("""CREATE TABLE IF NOT EXISTS tasks(
          project TEXT NOT NULL, task TEXT NOT NULL, request_hash TEXT NOT NULL,
          state TEXT NOT NULL, fence INTEGER NOT NULL DEFAULT 0, worker TEXT,
          expires INTEGER, source_sha TEXT, evidence_hash TEXT, reviewer TEXT,
          PRIMARY KEY(project,task))""")
        self.db.commit()
    @contextmanager
    def atomic(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self.db.rollback();raise
        else:self.db.commit()
    def register(self,project,task,request):
        if not project or not task: raise ValueError("missing identity")
        h=digest(request)
        with self.atomic():
            self.db.execute("INSERT OR IGNORE INTO tasks(project,task,request_hash,state) VALUES(?,?,?,'PLANNED')",(project,task,h))
            row=self.db.execute("SELECT request_hash,state FROM tasks WHERE project=? AND task=?",(project,task)).fetchone()
            if row[0]!=h:raise ValueError("conflicting duplicate")
            return row[1]
    def claim(self,project,task,worker,now,ttl):
        if not worker or ttl<=0: raise ValueError("invalid claimant")
        with self.atomic():
            row=self.db.execute("SELECT state,fence,expires FROM tasks WHERE project=? AND task=?",(project,task)).fetchone()
            if not row or row[0] not in ("PLANNED","IN_PROGRESS") or (row[0]=="IN_PROGRESS" and row[2]>now):
                return None
            fence=row[1]+1
            self.db.execute("UPDATE tasks SET state='IN_PROGRESS',fence=?,worker=?,expires=? WHERE project=? AND task=?",(fence,worker,now+ttl,project,task))
            return fence
    def complete(self,project,task,worker,fence,now,source_sha,receipt):
        if not re.fullmatch(r"[a-f0-9]{40}",source_sha) or receipt.get("source_sha")!=source_sha:
            raise ValueError("unmatched evidence")
        passed=receipt.get("passed")
        if type(passed) is not int or passed<=0 or receipt.get("failed")!=0 or receipt.get("skipped")!=0 or receipt.get("status")!="verified_in_isolation":
            raise ValueError("test evidence not accepted")
        proof=receipt.get("proof_sha256")
        if not isinstance(proof,str) or not re.fullmatch(r"[a-f0-9]{64}",proof):
            raise ValueError("missing proof identifier")
        reviewer=receipt.get("reviewer")
        if not reviewer or reviewer==worker:
            raise ValueError("independent reviewer required")
        # This checks receipt structure only, not a cryptographic reviewer identity.
        with self.atomic():
            write=self.db.execute("""UPDATE tasks SET state='COMPLETED',source_sha=?,evidence_hash=?,reviewer=?
            WHERE project=? AND task=? AND worker=? AND fence=? AND state='IN_PROGRESS' AND expires>?""",
            (source_sha,digest(receipt),reviewer,project,task,worker,fence,now))
            if write.rowcount!=1: raise ValueError("stale/unowned lease")
    def state(self,p,t):
        r=self.db.execute("SELECT state FROM tasks WHERE project=? AND task=?",(p,t)).fetchone()
        return r[0] if r else None
