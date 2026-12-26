import type {Actor} from '../../session.server'
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)
const eligible=new Set(['owner','admin','manager','pharmacist'])
type Lookup={data:unknown;error?:unknown}
export class ClinicalRecordUnavailableError extends Error{
 constructor(){super('Clinical record unavailable');this.name='ClinicalRecordUnavailableError'}
}
export function requireClinicalActor(actor:Actor,id:string):void{
 if(!actor||!eligible.has(actor.orgRole)||!uuid(actor.organizationId)||!uuid(actor.userId)||!uuid(id)||actor.branchId!==null&&!uuid(actor.branchId))throw new ClinicalRecordUnavailableError()
}
export function verifyPatientRow(result:Lookup,actor:Actor,id:string):void{
 if(!result||result.error!==null||!result.data||typeof result.data!=='object'||Array.isArray(result.data))throw new ClinicalRecordUnavailableError()
 const row=result.data as Record<string,unknown>
 if(row.id!==id||row.organization_id!==actor.organizationId||row.is_active!==true||row.merged_into_id!==null)throw new ClinicalRecordUnavailableError()
}
export function verifyBranchEvidence(result:Lookup,actor:Actor,id:string):void{
 if(!actor.branchId)return
 if(!result||result.error!==null||!result.data||typeof result.data!=='object'||Array.isArray(result.data))throw new ClinicalRecordUnavailableError()
 const row=result.data as Record<string,unknown>
 if(!uuid(row.id)||row.organization_id!==actor.organizationId||row.branch_id!==actor.branchId||row.patient_id!==id||!['validated','approved'].includes(String(row.status)))throw new ClinicalRecordUnavailableError()
}
export function readClinicalRows(result:Lookup,field:string,max=100):string[]{
 if(!result||result.error!==null||!Array.isArray(result.data)||result.data.length>max)throw new ClinicalRecordUnavailableError()
 const values:string[]=[]
 for(const row of result.data){
  if(!row||typeof row!=='object'||Array.isArray(row))throw new ClinicalRecordUnavailableError()
  const v=(row as Record<string,unknown>)[field]
  if(typeof v!=='string'||!v.trim()||v.length>300)throw new ClinicalRecordUnavailableError()
  values.push(v.trim())
 }
 return [...new Set(values)]
}

export function readPrescriptionRows(result:Lookup,actor:Actor,id:string):string[]{
 const values=readClinicalRows(result,'medication_name',100)
 for(const row of result.data as Array<{hc_prescriptions?:unknown}>){
  const source=row.hc_prescriptions
  if(!source||typeof source!=='object'||Array.isArray(source))throw new ClinicalRecordUnavailableError()
  const x=source as Record<string,unknown>
  if(x.patient_id!==id||x.organization_id!==actor.organizationId||!['validated','approved'].includes(String(x.status))||(actor.branchId!==null&&x.branch_id!==actor.branchId))throw new ClinicalRecordUnavailableError()
 }
 return values
}
