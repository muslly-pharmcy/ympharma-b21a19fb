export type Count = number|null
export interface ExecutiveKpis {
  dispenses_today: Count; dispenses_7d: Count; dispenses_30d: Count;
  new_customers_7d: Count; active_customers_30d: Count;
  loyalty_points_earned_30d: Count; loyalty_points_redeemed_30d: Count;
  campaigns_active: Count; ai_runs_24h: Count; low_stock_items: Count; expiring_soon_items: Count;
  as_of: string
}
export interface SeriesPoint { date:string; value:number }
export interface CampaignPerf {
  id:string; name:string; channel:string; status:string;
  audience_size:Count; sent_count:Count; delivered_count:Count; failed_count:Count
}
export interface InventoryHealth { low_stock:Count; expiring_30d:Count; expiring_90d:Count; total_batches:Count; out_of_stock:Count }
export interface AiUsage {
  runs_24h:Count; runs_7d:Count; tokens_24h:Count; tokens_7d:Count;
  avg_latency_ms_7d:Count; top_agents:null
}
export interface AnalyticsSnapshot {
  scope:'branch'|'organization'
  asOf:string
  kpis:ExecutiveKpis
  dispSeries:SeriesPoint[]|null
  custSeries:SeriesPoint[]|null
  campaigns:CampaignPerf[]|null
  inventory:InventoryHealth
  ai:AiUsage
}
