"""One-product isolated SQLite pilot. No networking or writes to the source."""
import json, sqlite3, sys, re, os, tempfile, subprocess
from pathlib import Path

FIELDS = {"code", "name_ar", "name_en", "requires_prescription"}

def copy_to_sandbox(dbpath, item, stop=None):
    if set(item) != FIELDS or item["requires_prescription"] is not False:
        raise ValueError("scope violation")
    if not isinstance(item["code"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{2,40}", item["code"]):
        raise ValueError("invalid code")
    if not isinstance(item["name_ar"], str) or not item["name_ar"].strip():
        raise ValueError("missing name")
    if item["name_en"] is not None and not isinstance(item["name_en"], str):
        raise ValueError("invalid translation")
    row = (item["code"], item["name_ar"], item["name_en"])
    con = sqlite3.connect(dbpath, isolation_level=None, timeout=5)
    try:
        con.execute("CREATE TABLE IF NOT EXISTS pilot (code TEXT PRIMARY KEY NOT NULL, name_ar TEXT NOT NULL, name_en TEXT, published INTEGER NOT NULL DEFAULT 0 CHECK(published=0))")
        con.execute("BEGIN IMMEDIATE")
        old = con.execute("SELECT code,name_ar,name_en FROM pilot WHERE code=?", (row[0],)).fetchone()
        if old is None:
            con.execute("INSERT INTO pilot(code,name_ar,name_en) VALUES(?,?,?)", row)
            result = "inserted"
        else:
            result = "replay_noop" if old == row else "conflict_preserved"
        if stop == "before_commit": os._exit(91)
        con.commit()
        if stop == "after_commit": os._exit(92)
        return result
    finally:
        con.close()

def run_test(item):
    with tempfile.TemporaryDirectory(prefix="catalog-bridge-isolated-") as d:
        db = str(Path(d)/"catalog.sqlite3")
        def crash(where):
            return subprocess.run([sys.executable,__file__,"crash",db,where],
                                  input=json.dumps(item),text=True).returncode
        def read():
            with sqlite3.connect(db) as c:
                return c.execute("SELECT code,name_ar,name_en,published FROM pilot").fetchall()
        assert crash("before_commit") == 91 and read() == []
        assert crash("after_commit") == 92
        expected = [(item["code"],item["name_ar"],item["name_en"],0)]
        assert read() == expected
        assert copy_to_sandbox(db,item) == "replay_noop" and read() == expected
        assert copy_to_sandbox(db,{**item,"name_ar":item["name_ar"]+" (اختبار)"}) == "conflict_preserved" and read() == expected
        for extra in ({"price":100},{"stock_qty":5},{"requires_prescription":True}):
            try: copy_to_sandbox(db,{**item,**extra})
            except ValueError: pass
            else: raise AssertionError("scope accepted")
        assert read() == expected
        print(json.dumps({"final_rows":1,"published_rows":0,"precommit_rollback":True,
                          "postcommit_readback":True,"replay_noop":True,
                          "conflict_preserved":True,"out_of_scope_rejected":True}))
if __name__ == "__main__":
    user_row = json.load(sys.stdin)
    if len(sys.argv)>1 and sys.argv[1]=="crash": copy_to_sandbox(sys.argv[2],user_row,sys.argv[3])
    else: run_test(user_row)
