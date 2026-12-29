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

mode=sys.argv[1]
if mode=="ready":
    rows=data_ok("HTTP ready",request("/catalog_products?select=id",timeout=2))
    check("HTTP ready public identities",{x["id"] for x in rows}=={OWN,FOREIGN,"66666666-6666-4666-8666-666666666666"})
    sys.exit(0)
if mode=="reloaded":
    check("candidate schema cache marker",request("/rpc/stage_c_reload_marker",timeout=2)==(200,"stage-c-candidate-v1"))
    sys.exit(0)
assert mode in ("baseline","candidate"), "Unknown HTTP proof mode"
auth=token("authenticated")
anon=token("anon")
service=token("service_role")
if mode=="baseline":
    check("auth baseline raw exposure",get("/catalog_products?select=description_ar&id=eq."+OWN,auth)==(200,[{"description_ar":"SYNTH-RAW-AR"}]))
    sys.exit(0)
for jwt in (None,anon,auth):
    for col in ("description_ar","description_en","metadata"):
        for suffix in ("select="+col,"select=id,"+col,"select=id&"+col+"=not.is.null","select=id&order="+col):
            acl_deny("raw denied "+str(jwt is not None)+" "+suffix,get("/catalog_products?"+suffix,jwt))
    acl_deny("wildcard denied",get("/catalog_products?select=*",jwt))
    acl_deny("raw via security invoker",get("/fixture_raw?select=id,description_ar",jwt))
    acl_deny("raw nested invoker",get("/fixture_nested_raw?select=id,description_ar",jwt))
    # owner view may be absent from schema cache or denied by SQL privileges
    code,body=get("/fixture_owner_raw?select=*",jwt);check("owner raw inaccessible",code in (401,403,404) and no_raw(body))
    rows=data_ok("public projection",get("/catalog_products?select=id,name_ar,sbdma_official_price",jwt))
    expected={OWN,FOREIGN,"66666666-6666-4666-8666-666666666666"}|({DRAFT,"88888888-8888-4888-8888-888888888888"} if jwt==auth else set())
    check("RLS public/own rows",{x["id"] for x in rows}==expected)
    for who in (1,7):
        code,body=rpc(jwt,who,ORG,OWN);check("client RPC denied",code in (401,403,404) and no_raw(body))
header,payload,signature=auth.split(".")
tampered=".".join((header,payload,("A" if signature[0]!="A" else "B")+signature[1:]))
bad_tokens=(
 ("wrong issuer",token("authenticated",iss="https://wrong.invalid")),
 ("missing issuer",token("authenticated",omit=("iss",))),
 ("wrong audience",token("authenticated",aud="wrong")),
 ("missing audience",token("authenticated",omit=("aud",))),
 ("anonymous true",token("authenticated",is_anonymous=True)),
 ("anonymous string false",token("authenticated",is_anonymous="false")),
 ("anonymous claim missing",token("authenticated",omit=("is_anonymous",))),
 ("missing subject",token("authenticated",omit=("sub",))),
 ("malformed subject",token("authenticated",sub="not-a-uuid")),
 ("missing expiry",token("authenticated",omit=("exp",))),
 ("expiry string",token("authenticated",exp=str(int(time.time())+180))),
 ("expired",token("authenticated",exp=int(time.time())-600)),
 ("disallowed role",token("catalog_acl_inherited")),
 ("signed incomplete anon",token("anon",omit=("sub","iss","aud","exp","is_anonymous"))),
 ("tampered signature",tampered),
)
for label,bad in bad_tokens:
    deny("bad JWT rejected: "+label,get("/catalog_products?select=id",bad))
for who in (1,2,3,4):
    check("service exact authorized role "+str(who),rpc(service,who,ORG,OWN)==(200,[dict(product_id=OWN,organization_id=ORG,description_ar="SYNTH-RAW-AR",description_en="SYNTH-RAW-EN")]))
for who in (5,6,7,8,9,10,11,12,13,14,15,16,99):
    check("service actor denied "+str(who),rpc(service,who,ORG,OWN)==(200,[]))
for org,product in ((OTHER,OWN),(ORG,FOREIGN),(ORG,"66666666-6666-4666-8666-666666666666")):
    check("service product/org denied",rpc(service,1,org,product)==(200,[]))
check("service own draft",rpc(service,1,ORG,DRAFT)[1][0]["product_id"]==DRAFT)
# Legitimate DML with identity-only representation; verify actual stored effect and RLS.
code,body=request("/catalog_products?select=id,name_ar",auth,"POST",dict(id=NEW,organization_id=ORG,name_ar="synthetic new",description_ar="synthetic saved raw"),"return=representation")
check("INSERT allowed identity returning",code==201 and body==[dict(id=NEW,name_ar="synthetic new")])
check("new raw stored via scoped service RPC",rpc(service,1,ORG,NEW)==(200,[dict(product_id=NEW,organization_id=ORG,description_ar="synthetic saved raw",description_en=None)]))
code,body=request("/catalog_products?id=eq."+NEW+"&select=id,name_ar",auth,"PATCH",dict(name_ar="synthetic updated"),"return=representation")
check("UPDATE allowed identity returning",code==200 and body==[dict(id=NEW,name_ar="synthetic updated")])
acl_deny("UPDATE raw returning denied",request("/catalog_products?id=eq."+NEW+"&select=description_ar",auth,"PATCH",dict(name_ar="should never persist"),"return=representation"))
check("failed RETURNING no effect",get("/catalog_products?id=eq."+NEW+"&select=name_ar",auth)==(200,[dict(name_ar="synthetic updated")]))
check("foreign name before update",get("/catalog_products?id=eq."+FOREIGN+"&select=name_ar",auth)==(200,[dict(name_ar="Synthetic other")]))
check("cross-org update zero rows",request("/catalog_products?id=eq."+FOREIGN+"&select=id",auth,"PATCH",dict(name_ar="foreign"),"return=representation")== (200,[]))
check("foreign name after update unchanged",get("/catalog_products?id=eq."+FOREIGN+"&select=name_ar",auth)==(200,[dict(name_ar="Synthetic other")]))
code,body=request("/catalog_products?id=eq."+NEW+"&select=id",auth,"DELETE",prefer="return=representation")
check("DELETE allowed identity returning",code==200 and body==[dict(id=NEW)])
check("deleted row absent",get("/catalog_products?id=eq."+NEW+"&select=id",auth)==(200,[]))
check("deleted row absent through service RPC",rpc(service,1,ORG,NEW)==(200,[]))
print("SYNTHETIC HTTP COMPLETE; no claim full compatibility")
