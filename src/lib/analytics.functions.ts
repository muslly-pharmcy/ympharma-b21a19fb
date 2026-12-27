import { createServerFn } from '@tanstack/react-start'
import { applyPrivateSnapshotHeader } from '@/lib/security/private-snapshot-header'
import { z } from 'zod'
export type { ExecutiveKpis,SeriesPoint,CampaignPerf,InventoryHealth,AiUsage,AnalyticsSnapshot } from './analytics-contract'
async function authorized() {
  const {setResponseHeader}=await import('@tanstack/react-start/server')
  applyPrivateSnapshotHeader(setResponseHeader)
  try {
    const {getActor,requirePermission}=await import('./session.server')
    const actor=await getActor()
    requirePermission(actor,'analytics.read')
    const {supabaseAdmin}=await import('@/integrations/supabase/client.server')
    const core=await import('./analytics-scoped.server')
    return {actor,db:supabaseAdmin,core}
  }catch{
    throw new Error('تعذّر التحقق من صلاحية التحليلات')
  }
}
export const getScopedAnalyticsSnapshot=createServerFn({method:'GET'}).handler(async()=>{
  const {actor,db,core}=await authorized()
  return core.getAnalyticsSnapshotScoped(db,actor)
})
// Keep the legacy endpoints authorized and scoped for any still-open client.
const input=z.object({days:z.number().int().min(1).max(90).default(14)})
export const getExecutiveKpis=createServerFn({method:'GET'}).handler(async()=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getKpisScoped(db,scope)
})
export const getDispensesSeries=createServerFn({method:'GET'}).validator((r:unknown)=>input.parse(r??{})).handler(async({data})=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getDispenseSeriesScoped(db,scope,data.days)
})
export const getCustomersGrowth=createServerFn({method:'GET'}).validator((r:unknown)=>input.parse(r??{})).handler(async({data})=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getCustomerSeriesScoped(db,scope,data.days)
})
export const getCampaignsSummary=createServerFn({method:'GET'}).handler(async()=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getCampaignsScoped(db,scope)
})
export const getInventoryHealth=createServerFn({method:'GET'}).handler(async()=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getInventoryScoped(db,scope)
})
export const getAiUsage=createServerFn({method:'GET'}).handler(async()=>{
 const {actor,db,core}=await authorized();const scope=await core.validateAnalyticsScope(actor,db);return core.getAiScoped(db,scope)
})
