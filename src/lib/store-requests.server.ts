import { prescriptionSchema, refillSchema, bundleOrderSchema } from './store-request-schemas'

const MAX_FILE_BYTES = 6 * 1024 * 1024 // 6MB decoded

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } | null {
  const match = dataUrl.match(/^data:([\w/+.-]+);base64,(.+)$/)
  if (!match) return null
  const contentType = match[1] ?? 'application/octet-stream'
  if (!/^image\/(png|jpe?g|webp|heic|heif)$|^application\/pdf$/.test(contentType)) return null
  const binary = atob(match[2] ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  if (bytes.byteLength > MAX_FILE_BYTES) return null
  return { bytes, contentType }
}


export async function submitPrescriptionUploadServer(raw: unknown) {
  const data = prescriptionSchema.parse(raw)
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')

  let filePath: string | null = null

  if (data.fileData) {
    const decoded = decodeDataUrl(data.fileData)
    if (!decoded) throw new Error('صيغة الملف غير مدعومة أو الحجم كبير (الحد 6 ميجابايت)')
    const ext = decoded.contentType === 'application/pdf' ? 'pdf' : decoded.contentType.split('/')[1] ?? 'jpg'
    const path = `uploads/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`
    const { error: upErr } = await supabaseAdmin.storage
      .from('prescriptions')
      .upload(path, decoded.bytes, { contentType: decoded.contentType, upsert: false })
    if (upErr) throw new Error('تعذّر رفع الصورة، حاول مرة أخرى')
    filePath = path
  }

  const { data: row, error } = await supabaseAdmin
    .from('store_prescription_uploads')
    .insert({
      full_name: data.fullName,
      phone: data.phone,
      notes: data.notes ?? null,
      file_path: filePath,
      file_name: data.fileName ?? null,
    })
    .select('id')
    .single()
  if (error) throw new Error('تعذّر حفظ الطلب، حاول مرة أخرى')

  const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
  void syncCrmEvent({
    source: 'inquiry',
    category: 'وصفة طبية',
    fullName: data.fullName,
    phone: data.phone,
    details: `رفع وصفة طبية — رقم الطلب ${row.id}${data.notes ? ` — ${data.notes}` : ''}`,
  })

  return { id: row?.id as string }
}

export async function subscribeRefillReminderServer(raw: unknown) {
  const data = refillSchema.parse(raw)
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  const { error } = await supabaseAdmin.from('store_refill_subscriptions').insert({
    full_name: data.fullName,
    phone: data.phone,
    product_id: data.productId ?? null,
    product_name: data.productName ?? null,
    condition_tag: data.conditionTag ?? null,
  })
  if (error) throw new Error('تعذّر تفعيل التذكير، حاول مرة أخرى')

  const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
  void syncCrmEvent({
    source: 'inquiry',
    category: 'تذكير إعادة تعبئة',
    fullName: data.fullName,
    phone: data.phone,
    details: `اشتراك تذكير شهري — ${data.productName ?? 'دواء مزمن'}`,
  })
  return { ok: true }
}

export async function orderHealthBundleServer(raw: unknown) {
  const data = bundleOrderSchema.parse(raw)
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  const { data: bundle, error: bundleError } = await supabaseAdmin.from('store_health_bundles')
    .select('id, title_ar').eq('id', data.bundleId).eq('is_active', true).maybeSingle()
  if (bundleError) throw new Error('تعذّر التحقق من الباقة، حاول مرة أخرى')
  if (!bundle) throw new Error('هذه الباقة غير متاحة للطلب')
  const { error } = await supabaseAdmin.from('store_bundle_orders').insert({
    bundle_id: bundle.id,
    bundle_title: bundle.title_ar,
    full_name: data.fullName,
    phone: data.phone,
    notes: data.notes ?? null,
  })
  if (error) throw new Error('تعذّر إرسال الطلب، حاول مرة أخرى')

  const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
  void syncCrmEvent({
    source: 'order',
    category: 'باقة صحية',
    fullName: data.fullName,
    phone: data.phone,
    details: `طلب باقة: ${bundle.title_ar}${data.notes ? ` — ${data.notes}` : ''}`,
  })
  return { ok: true }
}
