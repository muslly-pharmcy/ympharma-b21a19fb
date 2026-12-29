"""Synthetic HTTP test client. No external hosts, no live credentials."""
import base64, hashlib, hmac, json, sys, time, urllib.request, urllib.error

BASE = "http://api:3000"
KEY = b"stage-c-fixture-only-secret-never-use-outside-disposable-ci"
ISS = "https://stage-c.synthetic.invalid"
AUD = "catalog-acl-fixture"
ORG = "22222222-2222-4222-8222-222222222222"
OTHER = "55555555-5555-4555-8555-555555555555"
OWN = "11111111-1111-4111-8111-111111111111"
FOREIGN = "33333333-3333-4333-8333-333333333333"
DRAFT = "77777777-7777-4777-8777-777777777777"
NEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
def actor(i): return f"99999999-9999-4999-8999-{i:012}"
def token(role, who=1, *, omit=(), **override):
    claims=dict(role=role,sub=actor(who),iss=ISS,aud=AUD,is_anonymous=False,exp=int(time.time())+180)
    claims.update(override)
    for k in omit: claims.pop(k,None)
    def enc(v): return base64.urlsafe_b64encode(v).rstrip(b"=")
    payload=b".".join(enc(json.dumps(x,separators=(",",":")).encode()) for x in (dict(alg="HS256",typ="JWT"),claims))
    return (payload+b"."+enc(hmac.new(KEY,payload,hashlib.sha256).digest())).decode()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def request(path, jwt=None, method="GET", body=None, prefer=None, timeout=10):
    assert path.startswith("/") and not path.startswith("//")
    headers={"Accept":"application/json"}
    if jwt: headers["Authorization"]="Bearer "+jwt
    if body is not None: headers["Content-Type"]="application/json"
    if prefer: headers["Prefer"]=prefer
    req=urllib.request.Request(BASE+path,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect()).open(req,timeout=timeout) as r:
            data=r.read().decode(); return r.status,json.loads(data) if data else None
    except urllib.error.HTTPError as e:
        return e.code,json.loads(e.read().decode())

def get(path,jwt=None): return request(path,jwt)
def check(name,condition):
    if not condition: raise AssertionError(name)
    print("PASS",name)
RAW_MARKERS=("SYNTH-RAW-AR","SYNTH-RAW-EN","SYNTH-OTHER-AR","SYNTH-OTHER-EN",
             "SYNTH-GLOBAL-AR","SYNTH-GLOBAL-EN","SYNTH-DRAFT-AR","SYNTH-DRAFT-EN",
             "SYNTH-METADATA-PRIVATE","synthetic saved raw")
def no_raw(data):
    return not any(x in json.dumps(data) for x in RAW_MARKERS)
def deny(name, result):
    code,data=result
    check(name,code in (400,401,403) and isinstance(data,dict) and no_raw(data))
def acl_deny(name,result):
    code,data=result
    deny(name,result)
    check(name+" permission SQLSTATE", data.get("code")=="42501")
def rpc(jwt,who,org,product): return request("/rpc/catalog_staff_description_review_v1",jwt,"POST",dict(_actor_id=actor(who),_selected_org=org,_product_id=product))
def data_ok(name,result):
    code,data=result
    check(name,code==200 and isinstance(data,list));return data

from decimal import Decimal
mode=sys.argv[1]
if mode=="ready":
    data_ok("HTTP ready identity",request("/catalog_products?select=id",timeout=2))
    sys.exit(0)
if mode=="reloaded":
    check("Stage D schema cache reload",request("/rpc/stage_d_reload_marker",timeout=2)==(200,"stage-d-allowlist-v1"))
    sys.exit(0)
assert mode in ("baseline","candidate")
auth=token("authenticated")
branch=token("authenticated",11)
multi=token("authenticated",14)
customer=token("authenticated",7)
service=token("service_role")
guest=token("anon")
GLOBAL="66666666-6666-4666-8666-666666666666"
PUBLIC_COLS="id,store_code,barcode,name,name_ar,name_en,brand,supplier_name_text,pack_unit,strength,dosage_form,price,stock_balance,image_url,requires_prescription"
# Actual application view projection plus explicit organization attribution in fixture.
def stores(jwt, query=""):
    return data_ok("legacy store projection",get("/store_products?select="+PUBLIC_COLS+",organization_id&order=id"+query,jwt))
def byid(rows,p):
    hits=[x for x in rows if x["id"]==p]
    check("single synthetic row",len(hits)==1)
    return hits[0]
def decimal(v): return Decimal(str(v))
# Guest-first /shop is separate: no view grants to anon under this source.
for jwt in (None,guest):
    code,body=get("/store_products?select=id",jwt)
    check("anon legacy view withheld",code in (401,403,404) and no_raw(body))
# Auth base projection, legacy store list/detail/supplier filters and sorting succeed.
owner_rows=stores(auth)
check("owner identity own draft and public rows",{x["id"] for x in owner_rows}=={OWN,FOREIGN,GLOBAL,DRAFT,"88888888-8888-4888-8888-888888888888"})
a=byid(owner_rows,OWN);f=byid(owner_rows,FOREIGN);g=byid(owner_rows,GLOBAL)
check("own price/supplier identity",a["price"]==123 and a["supplier_name_text"]=="SYNTH-SUPPLIER-A")
check("public foreign price/supplier visible by recorded RLS; scope HOLD",f["price"]==456 and f["supplier_name_text"]=="SYNTH-SUPPLIER-B")
check("global unknown price retained",g["price"] is None)
check("on-hand decimal sum includes reserved+expired, not saleable",decimal(a["stock_balance"])==Decimal("15.750"))
check("foreign stock hidden by fixture member RLS but legacy view displays ambiguous zero",decimal(f["stock_balance"])==0)
check("global stock ambiguous zero",decimal(g["stock_balance"])==0)
check("store code exact",byid(stores(auth,"&store_code=eq.OWN"),OWN)["name"]=="Synthetic own")
check("supplier filter",len(stores(auth,"&supplier_name_text=eq.SYNTH-SUPPLIER-A"))==1)
rows=data_ok("sort/limit",get("/store_products?select=id,price&order=price.desc.nullslast,id&limit=1",auth))
check("price sort",rows==[dict(id=FOREIGN,price=456)])
rows=data_ok("stock sort/limit",get("/store_products?select=id,stock_balance&order=stock_balance.desc,id&limit=1",auth))
check("on-hand sort",rows[0]["id"]==OWN and decimal(rows[0]["stock_balance"])==Decimal("15.750"))
rows=data_ok("legacy supplier read",get("/store_products?select=supplier_name_text&supplier_name_text=not.is.null",auth))
check("supplier projection",set(x["supplier_name_text"] for x in rows)=={"SYNTH-SUPPLIER-A","SYNTH-SUPPLIER-B"})
# The following are intentionally documented compatibility observations, not acceptance
# of customer/branch access or a change that permits it.
check("HOLD branch RLS aggregates whole org on-hand",decimal(byid(stores(branch),OWN)["stock_balance"])==Decimal("15.750"))
check("HOLD customer membership sees own on-hand in recorded fixture",decimal(byid(stores(customer),OWN)["stock_balance"])==Decimal("15.750"))
mr=stores(multi)
check("HOLD multi-org legacy read ignores selected earliest membership",decimal(byid(mr,OWN)["stock_balance"])==Decimal("15.750") and decimal(byid(mr,FOREIGN)["stock_balance"])==Decimal("10.750"))
check("synthetic explicitly selected org filter excludes others (not enforced by current app)",{x["organization_id"] for x in stores(multi,"&organization_id=eq."+OTHER)}=={OTHER})
sr=stores(service)
check("service exact org product join excludes mismatched batch",decimal(byid(sr,OWN)["stock_balance"])==Decimal("15.750"))
# Exact full view wildcard has no raw columns in migration; not a general policy
# permitting wildcard against catalog_products itself.
views=data_ok("legacy admin wildcard view shape",get("/store_products?select=*&organization_id=eq."+ORG,service))
check("view rows carry no description/metadata keys",all(not {"description_ar","description_en","metadata"}.intersection(v) for v in views))
check("view responses contain no prose markers",no_raw(views))
# Barcode FK relationship in both directions, and actual cart embedded shape.
bc=data_ok("barcode projection",get("/catalog_barcodes?select=id,product_id,barcode,symbology,is_primary&product_id=eq."+OWN,auth))
check("own barcode identity",len(bc)==1 and bc[0]["barcode"]=="SYNTH-OWN")
bc=data_ok("anonymous barcode draft hidden",get("/catalog_barcodes?select=id,product_id,barcode&product_id=eq."+DRAFT,guest))
check("no anonymous draft barcode",bc==[])
bc=data_ok("own draft barcode",get("/catalog_barcodes?select=id,product_id,barcode&product_id=eq."+DRAFT,auth))
check("known own draft barcode",len(bc)==1 and bc[0]["barcode"]=="SYNTH-DRAFT")
embedded=data_ok("barcode to product FK",get("/catalog_barcodes?select=barcode,catalog_products(id,name_ar)&product_id=eq."+OWN,auth))
check("barcode product identity",embedded==[dict(barcode="SYNTH-OWN",catalog_products=dict(id=OWN,name_ar="Synthetic own"))])
embedded=data_ok("product to barcode FK",get("/catalog_products?select=id,catalog_barcodes(id,barcode)&id=eq."+OWN,auth))
check("product barcode relation",len(embedded)==1 and embedded[0]["id"]==OWN and embedded[0]["catalog_barcodes"][0]["barcode"]=="SYNTH-OWN")
cart=data_ok("exact cart projection",get("/cart_items?select=id,product_id,quantity,added_at,updated_at,product:catalog_products(id,name_ar,brand,strength,barcode,requires_prescription,status,is_public,sbdma_official_price)&order=added_at",auth))
check("cart own only + embedded identity",len(cart)==1 and cart[0]["quantity"]==2 and cart[0]["product"]["id"]==OWN and no_raw(cart))
if mode=="baseline":
    data_ok("baseline Stage C extra field still permitted",get("/catalog_products?select=owner_org_id&id=eq."+OWN,auth))
    print("BASELINE compatibility observations; unresolved stock/scope HOLD")
    sys.exit(0)
# Narrower provisional allowlist: Stage C raw denial remains, extra fields denied.
for col in ("description_ar","description_en","metadata","owner_org_id","created_by","verified_at","verified_by"):
    acl_deny("base protected field denied "+col,get("/catalog_products?select="+col,auth))
    acl_deny("base protected order denied "+col,get("/catalog_products?select=id&order="+col,auth))
acl_deny("base wildcard denied",get("/catalog_products?select=*",auth))
acl_deny("barcode embed raw denied",get("/catalog_barcodes?select=barcode,catalog_products(description_ar)",auth))
acl_deny("cart embed metadata denied",get("/cart_items?select=id,product:catalog_products(metadata)",auth))
print("STAGE D SYNTHETIC COMPATIBILITY COMPLETE; LEGACY STOCK/SCOPE HOLD REMAINS")
