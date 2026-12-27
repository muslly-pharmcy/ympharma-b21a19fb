// Engineering/review contracts, never registrations, execution permissions or release receipts.
// Only exact registry keys are mapped. Aliases and design roles are not live agents.
export const specialistContracts = [
  {
    key: 'pharmacy_assistant', name: 'وكيل دليل الدواء',
    skillProfileId: 'verified-medication-reference',
    source: 'هوية العبوة + النشرة المحلية المراجعة + تعاميم الهيئة الموثقة',
    sourceRequirements: [
      'مطابقة الاسم والمادة والتركيز والشكل والطريق والشركة والباركود عند توفره.',
      'نشرة محلية مراجعة للصنف نفسه مع مرجع وتاريخ مراجعة صيدلانية؛ مصدر البحث ليس دليلًا سريريًا.',
      'الفارماكوبيا مرجع للمواصفات والجودة، وليست مرجع تحديد جرعة أو تداخل شخصي.',
    ],
    skills: ['مطابقة العبوة', 'استرجاع مقطع معتمد', 'تمييز الغموض', 'تحويل للصيدلي'],
    tools: ['search_products'],
    acceptance: [
      'اختبار تطابق عبوة عربية دقيقة واختلاف التركيز أو الشكل؛ لا تخمين للمادة.',
      'اختبار غياب النشرة أو تضارب المرجع؛ لا جرعة أو بديل أو تداخل غير موثق.',
      'اختبار منع بيانات المريض من عبور السياق أو قناة خارجية دون صلاحية وموافقة.',
    ],
    handoff: 'الصيدلي المخوّل يراجع النشرة والعبوة والسؤال العلاجي قبل أي قرار.',
    forbidden: 'لا تشخيص أو وصف جرعة شخصية أو تغيير علاج أو اعتماد صرف أو كشف بيانات مريض.',
    openGate: 'مراجعة عبوات فعلية ونشرات محلية قبل إثبات التغطية الدوائية.',
  },
  {
    key: 'customer_agent', name: 'وكيل خدمة العملاء',
    skillProfileId: 'customer-inquiry',
    source: 'سياسات الفروع والتوصيل ومصدر حالة الطلب المخوّل',
    sourceRequirements: [
      'رقم الفرع وساعات العمل وقناة التواصل المعتمدة مع تاريخ تحقق.',
      'حالة الطلب من المصدر المعتمد بعد تحقق ملكيته وصلاحية المستخدم؛ رقم الطلب وحده غير كافٍ.',
      'قناة تحويل معتمدة، وموافقة واضحة، ومنع إرسال معلومات صحية أو أسعار غير مؤكدة.',
    ],
    skills: ['فهم الاستفسار', 'التحقق من ملكية الطلب', 'تمييز المسودة من الإرسال', 'إحالة للموظف'],
    tools: [],
    acceptance: [
      'طلب شخص آخر أو منشأة أخرى لا يعرض حالة أو تفاصيل الطلب.',
      'تعذر الوصول للسعر أو الرصيد أو حالة الطلب يعرض عدم التأكد، لا تأكيدًا وهميًا.',
      'فتح مسودة واتساب لا يعني إرسالًا؛ لا تكرار طلب مجهول النتيجة ولا وعد طوارئ.',
    ],
    handoff: 'موظف الفرع المخوّل يتابع الطلب؛ يُحال السؤال العلاجي إلى صيدلي.',
    forbidden: 'لا إرسال رسائل أو كشف طلبات أو تأكيد سعر أو رصيد أو موعد رد غير مثبت.',
    openGate: 'لا توجد أداة حالة الطلب المعتمدة؛ يسلم الاستفسار للموظف دون تشغيل واتساب.',
  },
  {
    key: 'inventory_analyst', name: 'وكيل المخزون والمشتريات',
    skillProfileId: 'inventory-reconciliation',
    source: 'المصدر المعتمد للمخزون الفعلي حسب الفرع والوحدة ووقت القياس',
    sourceRequirements: [
      'رصيد YmPharma المعتمد حسب المنشأة والفرع والمستودع والوحدة والدفعة.',
      'تمييز المتاح والمحجوز والمعزول والمنتهي وتاريخ القياس؛ لا خلط برصيد حلول الطباعي.',
      'تكلفة ووحدة شراء وسياسة إعادة الطلب موثقة؛ لا اعتماد سعر أو مخزون دليل الأدوية كرصد فعلي.',
    ],
    skills: ['انخفاض المخزون', 'مراجعة الصلاحية', 'مطابقة الوحدة والدفعة', 'مسودة إعادة التوريد'],
    tools: ['list_low_stock', 'list_expiring_soon'],
    acceptance: [
      'اختبار منع قراءة فرع غير مصرح وحالة نطاق مفقود أو عضوية معلقة.',
      'اختبار فصل الرصيد المحجوز والمنتهي عن المتاح، ومطابقة وحدات القياس.',
      'اختبار مصدر رصيد غائب أو قراءة فاشلة؛ لا اقتراح كمية شراء على أنها مؤكدة.',
    ],
    handoff: 'مسؤول المخزون والمشتريات يراجع التوصية؛ المحاسب يراجع أثر التكلفة.',
    forbidden: 'لا شراء أو تعديل مخزون أو تحويل أو إتلاف أو ترحيل مالي تلقائي.',
    openGate: 'تحقق من نطاق الفرع ومصدر الرصيد الفعلي قبل اقتراح شراء.',
  },
  {
    key: 'executive_assistant', name: 'الوكيل التنفيذي',
    skillProfileId: 'executive-evidence-brief',
    source: 'إجماليات التشغيل المصرح بها، مع الفترة ومصدر المؤشر',
    sourceRequirements: [
      'مؤشرات معتمدة من المصدر الفعلي ضمن المنشأة والنطاق والوقت والعملات المناسبة.',
      'تعريف محاسبي واضح لكل مؤشر، والتغطية والمواد المستبعدة ومصدر الاستعلام.',
      'تمييز بيانات التجربة والإنتاج، وعدم اعتبار فشل الاستعلام أو نقص الفروع صفرًا.',
    ],
    skills: ['ملخص موثق', 'تصنيف الاستثناء', 'مطابقة الفترة والتغطية', 'تحديد المراجع المسؤول'],
    tools: ['ops_snapshot'],
    acceptance: [
      'اختبار مؤشر ناقص ومصدر فاشل وصفر فعلي، مع حالة واضحة لكل واحد.',
      'اختبار منشأة أو فرع غير مصرح، وبيانات فرع غير منسوبة، ومنع الجمع المكرر.',
      'اختبار تطابق الفترة والعملة والمصدر، وبيان ما إذا كانت الأرقام لقطة متزامنة أم غير ذرية.',
    ],
    handoff: 'مدير المنشأة والمحاسب يراجعان المؤشرات والقرارات المالية قبل التنفيذ.',
    forbidden: 'لا ترحيل أو دفع أو تعديل الحسابات أو نشر بيانات أو اتخاذ قرار إداري تلقائي.',
    openGate: 'تحقق من اكتمال المؤشرات ومصدرها؛ لا تعرض خطأ القراءة كصفر.',
  },
] as const

export interface RegisteredAgentMetadata {
  key: string
  display_name: string
  description: string | null
  allowed_tools: string[]
  is_active: true
}
type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const owns = (item: UnknownRecord, field: string) => Object.prototype.hasOwnProperty.call(item, field)
const validKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_:-]{0,79}$/.test(value)
const uniqueKeys = (value: unknown): value is string[] =>
  Array.isArray(value) && Array.from(value).every(validKey) && new Set(value).size === value.length

/** Fail closed for any malformed/ambiguous row. This is metadata validation, not permission. */
export function inspectSpecialistRegistry(raw: unknown) {
  if (!Array.isArray(raw)) return { valid: false, agents: [] as RegisteredAgentMetadata[] }
  const agents: RegisteredAgentMetadata[] = []
  const keys = new Set<string>()
  for (const item of raw) {
    if (!isRecord(item) || !['key', 'is_active', 'allowed_tools'].every((field) => owns(item, field)) || !validKey(item.key) || item.is_active !== true ||
        !uniqueKeys(item.allowed_tools) || keys.has(item.key)) {
      return { valid: false, agents: [] as RegisteredAgentMetadata[] }
    }
    keys.add(item.key)
    agents.push({
      key: item.key,
      display_name: typeof item.display_name === 'string' && item.display_name.trim()
        ? item.display_name.trim() : item.key,
      description: typeof item.description === 'string' ? item.description : null,
      allowed_tools: [...item.allowed_tools],
      is_active: true,
    })
  }
  return { valid: true, agents }
}

function inspectToolRegistry(raw: unknown): Set<string> | null {
  if (!Array.isArray(raw)) return null
  const keys = new Set<string>()
  for (const item of raw) {
    // Actual listAvailableToolsFn response contains objects with exact key.
    if (!isRecord(item) || !owns(item, 'key') || !validKey(item.key) || keys.has(item.key)) return null
    keys.add(item.key)
  }
  return keys
}

type GateStatus = 'pass' | 'blocked' | 'unverified'
type ReadinessGate = { id: string; label: string; status: GateStatus; requirement: string }
const evidenceGates: readonly ReadinessGate[] = [
  { id: 'scope', label: 'النطاق الصريح', status: 'unverified', requirement: 'هوية المنشأة والنطاق النشط المصرح لكل عملية ومصدر.' },
  { id: 'capability', label: 'الصلاحية الفعلية', status: 'unverified', requirement: 'قرار قدرة صريح مطابق للنطاق والأداة؛ قائمة الأدوات وحدها لا تمنح صلاحية.' },
  { id: 'approval', label: 'الموافقة', status: 'unverified', requirement: 'موافقة الأفعال ذات الأثر وحدود الدور؛ لا توسيع تلقائي للصلاحيات.' },
  { id: 'source', label: 'اختبارات الدور', status: 'unverified', requirement: 'دليل اختبار فعلي مربوط بالإصدار والمصدر والصلاحيات والحالات السلبية.' },
  { id: 'independent_review', label: 'المراجعة المستقلة', status: 'unverified', requirement: 'تقرير مراجعة مستقل ومحدد للإصدار؛ نتائج الواجهة لا تثبت تشغيل الدور.' },
  { id: 'live_runtime', label: 'التشغيل الحي', status: 'unverified', requirement: 'إيصال تحقق موثوق من بيئة التشغيل الفعلية ضمن النطاق؛ لا يكفي التسجيل أو سجل قديم.' },
]

export function specialistReadiness(registrations: unknown, toolRegistry: unknown = null) {
  const registry = inspectSpecialistRegistry(registrations)
  const knownTools = inspectToolRegistry(toolRegistry)
  return specialistContracts.map((contract) => {
    const entry = registry.agents.find(({ key }) => key === contract.key)
    const registered = Boolean(entry)
    const missingTools = contract.tools.filter((tool) => !entry?.allowed_tools.includes(tool))
    const expected = new Set<string>(contract.tools)
    const unexpectedTools = entry?.allowed_tools.filter((tool) => !expected.has(tool)) ?? []
    const unknownTools = knownTools
      ? (entry?.allowed_tools ?? []).filter((tool) => !knownTools.has(tool)) : []
    const toolGate = !entry || !knownTools ? 'unknown' as const
      : missingTools.length || unexpectedTools.length || unknownTools.length ? 'blocked' as const : 'pass' as const
    const gates: ReadinessGate[] = [
      { id: 'registration', label: 'حالة التسجيل', status: !registry.valid ? 'blocked' : registered ? 'pass' : 'unverified',
        requirement: 'سجل نشط واحد صحيح بمفتاح الدور نفسه، دون تعارض أو تكرار.' },
      { id: 'tools', label: 'عقد الأدوات المعلنة', status: toolGate === 'unknown' ? 'unverified' : toolGate,
        requirement: 'تطابق الأدوات المعلنة تمامًا مع العقد وسجل الأدوات؛ لا يفيد إثبات قدرة التنفيذ.' },
      ...evidenceGates,
    ]
    return {
      ...contract,
      registered,
      missingTools,
      unexpectedTools,
      unknownTools,
      toolGate,
      gates,
      // This client board receives no trusted, scope-bound execution evidence endpoint.
      // Never infer readiness from registry metadata or historical runs, or accept
      // arbitrary "ready" flags attached to rows. Future proof must be server-verified.
      sourceTested: false as const,
      runtimeVerified: false as const,
      productionReady: false as const,
      status: !registry.valid ? 'registry_invalid' as const
        : registered ? 'registered_not_verified' as const : 'design_only' as const,
    }
  })
}
