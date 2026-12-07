"""Disposable PostgreSQL 17 CI: 500 retries of the same valid OCR job."""
import concurrent.futures
import json
import os
import subprocess
import time
from collections import Counter

JOB = "10000000-0000-4000-8000-000000000010"
EXPECTED_DB = "ympharma_ocr_candidate_test"
if os.environ.get("PGHOST") != "127.0.0.1" or os.environ.get("PGDATABASE") != EXPECTED_DB:
    raise SystemExit("Refusing non-fixture database")
def query(sql):
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql],
        capture_output=True, text=True, timeout=60, check=True,
    )
    return result.stdout.strip()
if query("SELECT current_database()") != EXPECTED_DB:
    raise SystemExit("Database identity mismatch")
query(f"""
SET ROLE service_role;
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
VALUES ('{JOB}','concurrency-fixture','11111111-1111-4111-8111-111111111111',
'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','invoice_ocr','analyzing',1);
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
VALUES ('{JOB}',0,'{{"_quantity":"2.500","_unit_cost":"3.1250"}}','matched','aaaaaaaa-0000-4000-8000-000000000001');
UPDATE public.catalog_import_jobs SET status='analyzed',matched_count=1 WHERE id='{JOB}';
""")
def submit(_):
    out = query(f"SET ROLE service_role; SELECT public.synthetic_ocr_call('{JOB}');")
    item = json.loads(out)
    if item.get("linesCreated") != 1 or not isinstance(item.get("reused"), bool):
        raise ValueError("Invalid response")
    return item
started = time.monotonic()
with concurrent.futures.ThreadPoolExecutor(max_workers=32) as pool:
    results = list(pool.map(submit, range(500)))
ids = {item["poId"] for item in results}
outcomes = Counter(item["reused"] for item in results)
header = query(f"SELECT count(*), min(total_amount) FROM public.purchase_orders WHERE source_ocr_job_id='{JOB}'")
lines = query(f"SELECT count(*) FROM public.purchase_order_lines l JOIN public.purchase_orders p ON p.id=l.po_id WHERE p.source_ocr_job_id='{JOB}'")
assert len(ids) == 1, ids
assert outcomes == Counter({True:499,False:1}), outcomes
assert header == "1|7.8125", header
assert lines == "1", lines
print(json.dumps({"status":"PASS","requests":500,"parallel_sessions_limit":32,
                  "created":outcomes[False],"idempotent_retries":outcomes[True],
                  "unique_headers":1,"lines":1,"total":"7.8125",
                  "seconds":round(time.monotonic()-started,3),
                  "scope":"disposable synthetic PostgreSQL only"}))
