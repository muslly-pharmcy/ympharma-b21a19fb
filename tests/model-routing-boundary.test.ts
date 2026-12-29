import { describe, expect, it } from 'vitest'
import { MODEL_CATALOG, routeModel, type RouteRequest } from '@/lib/ai/runtime/model-router'
describe('bounded routing; estimates are not provider price ceilings',()=>{
 it('never permits unknown pin with zero estimated price',()=>expect(()=>routeModel({tier:'fast',prefer:'unregistered/model'})).toThrow())
 it('never uses a known pin outside requested tier',()=>expect(()=>routeModel({tier:'fast',prefer:'openai/gpt-5.5'})).toThrow())
 it('does not bypass explicit cost and latency ceilings on pinned or fallback route',()=>{
  for(const req of [
   {tier:'deep',maxCostPerMTokenCents:1}, {tier:'fast',maxLatencyMs:1},
   {tier:'fast',maxCostPerMTokenCents:0}, {tier:'fast',maxLatencyMs:0},
   {tier:'fast',prefer:'openai/gpt-5.4-nano',maxCostPerMTokenCents:10},
   {tier:'fast',prefer:'openai/gpt-5.4-nano',maxLatencyMs:1},
  ] as RouteRequest[])expect(()=>routeModel(req)).toThrow()
 })
 it('fails closed on invalid tier or nonfinite/negative inputs',()=>{
  for(const req of [{tier:'unknown'},{tier:'fast',maxCostPerMTokenCents:NaN},{tier:'fast',maxLatencyMs:-1},{tier:'fast',maxLatencyMs:Infinity},{tier:'fast',needsVision:'true'}])expect(()=>routeModel(req as RouteRequest)).toThrow()
 })
 it('selects deterministic lowest estimated cost within exact tier and explicit bound',()=>{
   const result=routeModel({tier:'fast',maxCostPerMTokenCents:8,maxLatencyMs:700})
   expect(result).toMatchObject({model:'google/gemini-3.1-flash-lite',estimatedCostPerMTokenCents:8,estimatedLatencyMs:700,reason:'policy'})
   expect(routeModel({tier:'fast',prefer:'openai/gpt-5.4-nano',maxCostPerMTokenCents:20,maxLatencyMs:900})).toMatchObject({reason:'pinned',model:'openai/gpt-5.4-nano'})
 })
 it('allows pinned vision model only within exact vision catalog',()=>expect(routeModel({tier:'vision',needsVision:true,prefer:'google/gemini-2.5-pro'})).toMatchObject({reason:'pinned'}))
})

it('keeps the reviewed model allowlist immutable',()=>{expect(Object.isFrozen(MODEL_CATALOG)).toBe(true);expect(MODEL_CATALOG.every(Object.isFrozen)).toBe(true)})
