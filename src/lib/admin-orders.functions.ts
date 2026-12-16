import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import type { Database } from '@/integrations/supabase/types'

type PublicSchema = Database['public']
type DeployedRoleContract = {
  public: Omit<PublicSchema, 'Functions'> & {
    Functions: Omit<PublicSchema['Functions'], 'has_role'> & {
      has_role: {
        Args: { user_id: string; required_role: PublicSchema['Enums']['app_role'] }
        Returns: boolean
      }
    }
  }
}

async function checkAdmin(supabase: SupabaseClient<Database>, userId: string): Promise<boolean> {
  // The deployed backend and older preview schemas use different named arguments.
  const deployed = supabase as unknown as SupabaseClient<DeployedRoleContract>
  let result = await deployed.rpc('has_role', { user_id: userId, required_role: 'admin' })
  // Retry only if PostgREST cannot resolve the signature, never after denial.
  if (result.error?.code === 'PGRST202') {
    result = await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' })
  }
  if (result.error || typeof result.data !== 'boolean') {
    throw new Error('تعذر التحقق من الصلاحيات الآن')
  }
  return result.data
}

async function assertAdmin(supabase: SupabaseClient<Database>, userId: string): Promise<void> {
  if (!(await checkAdmin(supabase, userId))) throw new Error('صلاحيات الأدمن مطلوبة')
}

export const isCurrentUserAdmin = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(({ context }): Promise<boolean> => checkAdmin(context.supabase, context.userId))

export interface AdminOrderRow {
  id: string
  status: string
  payment_status: string
  total: number
  customer_name: string | null
  customer_phone: string | null
  customer_address: string | null
  payment_method_code: string | null
  created_at: string
  updated_at: string | null
}

export const listAllOrders = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        status: z.string().min(1).max(40).optional(),
        limit: z.number().int().min(1).max(500).optional(),
      })
      .parse(raw ?? {}),
  )
  .handler(async ({ data, context }): Promise<AdminOrderRow[]> => {
    await assertAdmin(context.supabase, context.userId)
    let query = context.supabase
      .from('orders')
      .select(
        'id, status, payment_status, total, customer_name, customer_phone, customer_address, payment_method_code, created_at, updated_at',
      )
      .order('created_at', { ascending: false })
      .limit(data.limit ?? 200)
    if (data.status) query = query.eq('status', data.status)
    const { data: rows, error } = await query
    if (error) throw new Error(error.message)
    return (rows ?? []) as unknown as AdminOrderRow[]
  })

const VALID_STATUS = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const

export const updateOrderStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        orderId: z.string().min(4),
        status: z.enum(VALID_STATUS),
        note: z.string().max(500).optional(),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId)
    const { error: upErr } = await context.supabase
      .from('orders')
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq('id', data.orderId)
    if (upErr) throw new Error(upErr.message)
    const { error: histErr } = await context.supabase
      .from('order_status_history')
      .insert({
        order_id: data.orderId,
        status: data.status,
        changed_by: context.userId,
        note: data.note ?? `تحديث الحالة إلى ${data.status}`,
      } as never)
    if (histErr) throw new Error(histErr.message)

    // Order phones are not verified recipients or proof of messaging consent.
    // Status updates therefore never trigger an outbound WhatsApp message here.
    return { ok: true, notified: false }
  })
