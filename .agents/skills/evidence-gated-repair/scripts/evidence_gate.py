"""Read-only evidence primitives. Suite-specific assertion evidence must be checked separately."""
import hashlib,json,re
from pathlib import Path
HASH=re.compile(r'^[0-9a-f]{64}$')
COMMIT=re.compile(r'^[0-9a-f]{40}$')

def read_json_strict(path,expected_sha256=None):
    p=Path(path)
    if not p.is_file() or p.stat().st_size<=0 or p.stat().st_size>128*1024*1024:raise ValueError('invalid evidence file')
    content=p.read_bytes()
    if expected_sha256 is not None and (not HASH.fullmatch(expected_sha256) or hashlib.sha256(content).hexdigest()!=expected_sha256):raise ValueError('evidence hash mismatch')
    def unique(pairs):
        obj={}
        for key,value in pairs:
            if key in obj:raise ValueError('duplicate JSON key')
            obj[key]=value
        return obj
    def no_constant(_):raise ValueError('non-finite JSON constant')
    try:return json.loads(content,object_pairs_hook=unique,parse_constant=no_constant)
    except (UnicodeDecodeError,json.JSONDecodeError) as e:raise ValueError('evidence is incomplete or malformed') from e

def verify_shards(rows,shard_count,per_shard,source_sha256):
    """Input must be projected from raw SQL proofs by a suite-specific invariant verifier.
    This helper checks counts, source, scope flag and uniqueness; it is not itself proof of execution."""
    if type(shard_count) is not int or shard_count<1 or type(per_shard) is not int or per_shard<1 or not isinstance(source_sha256,str) or not HASH.fullmatch(source_sha256):raise ValueError('invalid gate definition')
    if not isinstance(rows,list) or len(rows)!=shard_count:raise ValueError('missing or excess shard')
    seen_shards=set();ids=set()
    for row in rows:
        if not isinstance(row,dict) or row.get('synthetic') is not True or row.get('source_sha256')!=source_sha256:raise ValueError('scope or source mismatch')
        shard=row.get('shard');operations=row.get('operation_ids')
        if type(shard) is not int or not 1<=shard<=shard_count or shard in seen_shards or not isinstance(operations,list) or len(operations)!=per_shard:raise ValueError('shard identity/count mismatch')
        seen_shards.add(shard)
        for operation in operations:
            if not isinstance(operation,str) or not operation.strip() or operation in ids:raise ValueError('invalid or duplicate primary operation')
            ids.add(operation)
    return len(ids)

def verified_release_claim(evidence,target):
    """Require provider-returned exact commit; endpoint_verified is evidence, not an assumption."""
    if not isinstance(evidence,dict) or target not in ('saved','deployed'):return False
    commit=evidence.get('commit')
    if not isinstance(commit,str) or not COMMIT.fullmatch(commit) or evidence.get('version_commit')!=commit:return False
    if target=='saved':return True
    return bool(evidence.get('deployment_id')) and evidence.get('deployment_status')=='success' and evidence.get('actual_endpoint_verified') is True
