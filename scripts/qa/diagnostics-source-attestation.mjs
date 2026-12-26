import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HEX40=/^[a-f0-9]{40}$/, HEX64=/^[a-f0-9]{64}$/
export const ATTESTATION='.diagnostic-source-attestation.json'
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
const blobSha=bytes=>createHash('sha1').update(Buffer.from(`blob ${bytes.length}\0`)).update(bytes).digest('hex')
const excluded=path=>path.split('/').some(s=>s==='.git'||s.startsWith('.env')||['.npmrc','.netrc','.pypirc','node_modules','test-results','.output'].includes(s))
function safePath(root,path){
  if(typeof path!=='string'||path.includes('\\')||path.includes('\0')||path.split('/').some(s=>!s||s==='.'||s==='..')||excluded(path))throw Error('unsafe path')
  const target=resolve(root,path)
  if(!target.startsWith(resolve(root)+sep))throw Error('unsafe path')
  return target
}
function git(root,args){
  const r=spawnSync('git',args,{cwd:root,encoding:'buffer',timeout:20000,maxBuffer:16*1024*1024})
  if(r.status!==0)throw Error('git source unverified')
  return r.stdout
}
function safeLink(root,path,target){
  const location=safePath(root,path)
  if(!target||target.includes('\\')||target.startsWith('/')||target.includes('\0')||!resolve(dirname(location),target).startsWith(resolve(root)+sep))throw Error('unsafe link')
}
/** Copy only Git-tree-backed regular files/relative symlinks. No dotenv reads. */
export function createAttestation(root,dest){
  const source=resolve(root),stage=resolve(dest)
  if(stage===source||stage.startsWith(source+sep)||!existsSync(stage)||readdirSync(stage).length)throw Error('stage must be empty and separate')
  const commit=git(source,['rev-parse','HEAD']).toString().trim()
  const tree=git(source,['rev-parse','HEAD^{tree}']).toString().trim()
  if(!HEX40.test(commit)||!HEX40.test(tree))throw Error('invalid checkout identity')
  const files=[];let excludedCount=0
  for(const entry of git(source,['ls-tree','-r','-z','HEAD']).toString().split('\0').filter(Boolean)){
    const match=/^(\d+) (blob|commit) ([a-f0-9]{40})\t([^]+)$/.exec(entry)
    if(!match)throw Error('invalid tree entry')
    const [,mode,type,blob,path]=match
    if(excluded(path)){excludedCount++;continue}
    // Gitlinks have no materialized contents in this controlled source copy.
    if(type==='commit'){excludedCount++;continue}
    const from=safePath(source,path),to=safePath(stage,path),st=lstatSync(from)
    const link=mode==='120000'
    if(link!==st.isSymbolicLink()||(!link&&!st.isFile()))throw Error('tree kind mismatch')
    const bytes=link?Buffer.from(readlinkSync(from)):readFileSync(from)
    if(blobSha(bytes)!==blob)throw Error('checkout blob changed')
    mkdirSync(dirname(to),{recursive:true})
    if(link){safeLink(source,path,bytes.toString());safeLink(stage,path,bytes.toString());symlinkSync(bytes.toString(),to)}
    else writeFileSync(to,bytes,{mode:mode==='100755'?0o755:0o644})
    files.push({path,kind:link?'link':'file',sha256:sha256(bytes),gitBlob:blob})
  }
  files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
  const manifest={schema:1,commit,tree,excludedCount,files}
  const raw=JSON.stringify(manifest,null,2)+'\n'
  writeFileSync(resolve(stage,ATTESTATION),raw)
  return {commit,tree,files:files.length,excludedCount,manifestSha256:sha256(raw)}
}
function stagePaths(root,dir=root){
  const paths=[]
  for(const name of readdirSync(dir)){
    const absolute=resolve(dir,name),path=absolute.slice(root.length+1)
    if(excluded(path)||path===ATTESTATION)continue
    const st=lstatSync(absolute)
    if(st.isDirectory())paths.push(...stagePaths(root,absolute))
    else paths.push(path)
  }
  return paths.sort()
}
export function verifyAttestation(root,expectedCommit,expectedDigest){
  const stage=resolve(root)
  if(!HEX40.test(expectedCommit??'')||!HEX64.test(expectedDigest??''))throw Error('missing trusted checkout')
  const raw=readFileSync(resolve(stage,ATTESTATION))
  if(sha256(raw)!==expectedDigest)throw Error('attestation digest mismatch')
  const m=JSON.parse(raw.toString())
  if(m.schema!==1||m.commit!==expectedCommit||!HEX40.test(m.tree)||!Array.isArray(m.files)||m.files.length===0)throw Error('invalid checkout manifest')
  const names=m.files.map(f=>f.path)
  if(new Set(names).size!==names.length||JSON.stringify([...names].sort())!==JSON.stringify(stagePaths(stage)))throw Error('source coverage mismatch')
  for(const f of m.files){
    const path=safePath(stage,f.path),st=lstatSync(path)
    if(!HEX40.test(f.gitBlob)||!HEX64.test(f.sha256))throw Error('invalid file digest')
    const link=f.kind==='link'
    if(!['file','link'].includes(f.kind)||st.isSymbolicLink()!==link||(!link&&!st.isFile()))throw Error('source kind mismatch')
    const bytes=link?Buffer.from(readlinkSync(path)):readFileSync(path)
    if(link)safeLink(stage,f.path,bytes.toString())
    if(sha256(bytes)!==f.sha256||blobSha(bytes)!==f.gitBlob)throw Error('source bytes mismatch')
  }
  return {commit:m.commit,tree:m.tree,files:m.files.length,manifestSha256:expectedDigest,excludedCount:m.excludedCount}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const [root,dest]=process.argv.slice(2);if(!root||!dest)throw Error('missing source');process.stdout.write(JSON.stringify(createAttestation(root,dest))+'\n')}
  catch{process.stderr.write('Source attestation held: exact Git tree could not be materialized safely.\n');process.exitCode=1}
}
