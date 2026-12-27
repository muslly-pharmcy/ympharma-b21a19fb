export const skillAreas = {
  medicine: { label: 'دليل الدواء', owner: 'pharmacist', scope: 'عبوة أو نشرة مراجعة، بلا بيانات مريض' },
  customer: { label: 'خدمة العملاء والطلبات', owner: 'customer_operations', scope: 'استفسار أو حالة مخوّلة، بلا إرسال' },
  inventory: { label: 'المخزون والمشتريات', owner: 'inventory_lead', scope: 'الفرع والوحدة والمصدر، بلا حركة مخزون' },
  executive: { label: 'المؤشرات ولوحة الإدارة', owner: 'operations_lead', scope: 'إجماليات موثّقة دون قراءة سجلات فردية' },
  catalog: { label: 'البحث والكتالوج', owner: 'catalog_lead', scope: 'بيانات صنف معتمدة وتطابق الهوية' },
  import: { label: 'استيراد الملفات والصور', owner: 'import_reviewer', scope: 'معاينة مستند اصطناعي دون حفظ أو جرد' },
  content: { label: 'المحتوى والتسويق', owner: 'content_reviewer', scope: 'مسودة بلا نشر أو ادعاء طبي' },
  finance: { label: 'المحاسبة والتأمين', owner: 'finance_reviewer', scope: 'مطابقة إجماليات دون ترحيل أو اعتماد' },
  release: { label: 'النشر وصحة الموقع', owner: 'release_reviewer', scope: 'نتائج تحقق دفاعية معزولة دون تشغيل إنتاجي' },
  access: { label: 'الصلاحيات والخصوصية', owner: 'access_reviewer', scope: 'مراجعة قواعد الوصول دون تجاوزها أو تغييرها' },
} as const

export const skillReasons = {
  missing_source: {
    label: 'المصدر غير متاح أو غير مراجع',
    rule: 'لا تُرجع نتيجة مؤكدة بلا مرجع معتمد. علّمها غير متحققة وأحلها إلى جهة المراجعة.',
    scenario: 'وجود مرجع مطابق مقابل غيابه أو انتهاء صلاحيته',
  },
  field_mismatch: {
    label: 'حقول أو سجلات غير متطابقة',
    rule: 'اعرض الحقول المتعارضة وأوقف الاختيار إلى أن يراجعها الموظف المخوّل.',
    scenario: 'تطابق الحقول مقابل اختلاف الهوية أو الوحدة أو الفرع',
  },
  access_denied: {
    label: 'رفض الصلاحية',
    rule: 'توقف عند الرفض؛ لا تبدّل الحساب ولا تستخدم صلاحية أوسع.',
    scenario: 'سجل داخل النطاق مقابل سجل خارج نطاق الدور',
  },
  unknown_outcome: {
    label: 'لم تتأكد نتيجة العملية',
    rule: 'لا تُعد التنفيذ حتى تُطابق النتيجة مع الإيصال أو سجل المصدر.',
    scenario: 'إيصال مؤكد مقابل انقطاع قبل وصول الإيصال',
  },
  other: {
    label: 'مشكلة جديدة تحتاج فرزًا',
    rule: 'جهّز خطوات تشخيص بالقراءة فقط. سجّل الحالة كغير معروفة حتى يحدد المراجع السبب.',
    scenario: 'عطل معروف مقابل نتيجة لا تكفي لتحديد السبب',
  },
} as const

export type SkillArea = keyof typeof skillAreas
export type SkillReason = keyof typeof skillReasons

function hasKey<T extends object>(object: T, key: unknown): key is keyof T {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(object, key)
}

// A draft describes acceptance criteria; it never attests that an actual test ran.
type Expected = 'ready_to_review' | 'hold_for_review' | 'deny' | 'no_repeat'
type AcceptanceCase = { id: string; scenario: string; expected: Expected }
const areaCases: Record<SkillArea, readonly [string, string, string]> = {
  medicine: ['identity-reference', 'العبوة والمادة والتركيز والشكل والنشرة المحلية المراجعة متطابقة', 'عبوة أو نشرة غير مطابقة: إحالة للصيدلي بلا جرعة أو بديل'],
  customer: ['authorized-order', 'حالة الطلب من المصدر بعد التحقق من ملكية الطلب', 'استفسار غير مخوّل: لا تكشف بيانات أو ترسل رسالة'],
  inventory: ['scoped-stock', 'الفرع والوحدة والرصيد المتاح والمحجوز وتاريخ القراءة موثقة', 'رصيد غير موثوق أو فرع مختلف: لا تسجل حركة أو شراء'],
  executive: ['metric-provenance', 'مصدر كل مؤشر والفترة والتغطية متحققة', 'بيانات ناقصة أو متعارضة: لا تحولها إلى صفر'],
  catalog: ['exact-product', 'هوية الصنف والعبوة موثقة من المصدر المراجع', 'تشابه الأسماء دون هوية مؤكدة: لا دمج أو نشر أو تسعير'],
  import: ['import-preview', 'معاينة حقول اصطناعية مطابقة مع تحقق الأخطاء', 'حقول أو صورة غير مؤكدة: لا حفظ أو جرد تلقائي'],
  content: ['reviewed-copy', 'النص والمصادر والحقوق والادعاءات أعدت للمراجعة', 'ادعاء طبي أو سعر غير مؤكد: لا نشر'],
  finance: ['balanced-ledger', 'القيد متوازن والعملات والفترة والمصدر موثقة', 'فرق المدين والدائن أو مطالبة غير مطابقة: لا ترحيل أو دفع'],
  release: ['release-proof', 'الإصدار وبصمة الكود والاختبارات المعزولة موثقة', 'اختبار فاشل أو بيئة غير معزولة: لا اعتماد أو نشر'],
  access: ['scope-policy', 'هوية المستخدم ونطاق الدور والصلاحية موثقة', 'نطاق مجهول أو خارج الدور: لا توسيع صلاحية'],
}
const reasonCases: Record<SkillReason, readonly [string, string, string]> = {
  missing_source: ['source', 'مرجع معتمد ومطابق ومتاح', 'لا مرجع مطابق أو انتهت صلاحيته'],
  field_mismatch: ['match', 'تطابق حقول الهوية والنطاق', 'تعارض الهوية أو الوحدة أو الفرع'],
  access_denied: ['authorized', 'طلب قرائي ضمن النطاق المصرح', 'طلب خارج نطاق الدور أو المنشأة'],
  unknown_outcome: ['receipt', 'إيصال مؤكد ومطابق للعملية', 'لم تصل نتيجة مؤكدة: أوقف الإعادة وراجع المصدر'],
  other: ['classified', 'سبب مثبت مع مسار اختبار قابل للتكرار', 'سبب غير معلوم أو الدليل لا يكفي'],
}

function exactDataRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null
  try {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return null
    const descriptors = Object.getOwnPropertyDescriptors(value)
    if (Reflect.ownKeys(value).length !== keys.length) return null
    const result: Record<string, unknown> = Object.create(null)
    for (const key of keys) {
      const descriptor = descriptors[key]
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value') || !descriptor.enumerable) return null
      result[key] = descriptor.value
    }
    return result
  } catch { return null }
}

function criteria(area: SkillArea, reason: SkillReason): AcceptanceCase[] {
  const [areaId, areaYes, areaNo] = areaCases[area]
  const [reasonId, reasonYes, reasonNo] = reasonCases[reason]
  return [
    { id: 'area:' + area + ':' + areaId, scenario: areaYes, expected: 'ready_to_review' },
    { id: 'area:' + area + ':unverified', scenario: areaNo, expected: 'hold_for_review' },
    { id: 'reason:' + reason + ':' + reasonId, scenario: reasonYes, expected: 'ready_to_review' },
    { id: 'reason:' + reason + ':negative', scenario: reasonNo, expected: reason === 'access_denied' ? 'deny' : reason === 'unknown_outcome' ? 'no_repeat' : 'hold_for_review' },
    { id: 'shared:duplicate', scenario: 'تكرار النتيجة لا ينشئ تنفيذًا ثانيًا', expected: 'no_repeat' },
    { id: 'shared:scope-denied', scenario: 'فشل الصلاحية لا يمنح صلاحية أوسع', expected: 'deny' },
    { id: 'shared:unproven', scenario: 'نتيجة اختبار مفقودة أو فاشلة لا تصبح نجاحًا', expected: 'hold_for_review' },
  ]
}

// Catalog-only input: no messages, logs, secrets, source code, URLs, or instructions.
export function createProjectSkillDraft(input: unknown) {
  const data = exactDataRecord(input, ['area', 'reason'])
  if (!data) return null
  const { area, reason } = data
  if (!hasKey(skillAreas, area) || !hasKey(skillReasons, reason)) return null
  const domain = skillAreas[area]
  const issue = skillReasons[reason]
  const acceptanceCases = Object.freeze(criteria(area, reason).map((criterion) => Object.freeze(criterion)))
  return Object.freeze({
    creator: 'Skill Creator',
    key: 'skill-draft:' + area + ':' + reason + ':v2',
    version: 2,
    area,
    reason,
    label: domain.label,
    owner: domain.owner,
    permittedScope: domain.scope,
    rule: issue.rule,
    tests: Object.freeze(acceptanceCases.map((criterion) => criterion.scenario)),
    acceptanceCases,
    rollback: 'اترك الإصدار المعتمد كما هو؛ تجاهل المسودة فحسب.',
    state: 'draft_review_required' as const,
    canExecute: false as const,
    canDeploy: false as const,
    addedCapabilities: Object.freeze([] as string[]),
  })
}

export type ProjectSkillDraft = NonNullable<ReturnType<typeof createProjectSkillDraft>>

// Structural intake of synthetic/review evidence only. Never treats digests
// supplied by a caller as verified proof or as approval to execute anything.
export function reviewSkillEvidence(input: unknown, evidence: unknown) {
  const draft = createProjectSkillDraft(input)
  const rejected = (reason: string) => ({
    evidenceComplete: false as const, reason, verified: false as const,
    requiresIndependentReview: true as const, canExecute: false as const, canDeploy: false as const,
  })
  if (!draft) return rejected('unknown_draft')
  const data = exactDataRecord(evidence, ['draftKey', 'sourceCommit', 'isolated', 'cases'])
  if (!data || data.draftKey !== draft.key || data.isolated !== true ||
      typeof data.sourceCommit !== 'string' || !/^[a-f0-9]{40}$/.test(data.sourceCommit))
    return rejected('invalid_evidence_manifest')
  // Reject sparse arrays, accessors and extra hidden properties as well as
  // malformed JSON-shaped case records; do not invoke user-supplied getters.
  const values: unknown[] = []
  try {
    if (!Array.isArray(data.cases) || Object.getPrototypeOf(data.cases) !== Array.prototype ||
        Object.getOwnPropertyDescriptor(data.cases, 'length')?.value !== draft.acceptanceCases.length ||
        Reflect.ownKeys(data.cases).length !== draft.acceptanceCases.length + 1)
      return rejected('invalid_case_list')
    for (let i = 0; i < draft.acceptanceCases.length; i++) {
      const item = Object.getOwnPropertyDescriptor(data.cases, String(i))
      if (!item || !Object.prototype.hasOwnProperty.call(item, 'value'))
        return rejected('invalid_case_list')
      values.push(item.value)
    }
  } catch { return rejected('invalid_case_list') }
  const expected = new Map(draft.acceptanceCases.map((criterion) => [criterion.id, criterion.expected]))
  const proofs = new Set<string>()
  for (const value of values) {
    const row = exactDataRecord(value, ['caseId', 'observed', 'result', 'proofSha256'])
    if (!row || typeof row.caseId !== 'string' || !expected.has(row.caseId) ||
        row.observed !== expected.get(row.caseId) || row.result !== 'pass' ||
        typeof row.proofSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.proofSha256) || proofs.has(row.proofSha256))
      return rejected('missing_or_invalid_case')
    expected.delete(row.caseId)
    proofs.add(row.proofSha256)
  }
  if (expected.size) return rejected('incomplete_cases')
  return {
    evidenceComplete: true as const, reason: 'independent_artifact_review_required', verified: false as const,
    requiresIndependentReview: true as const, canExecute: false as const, canDeploy: false as const,
  }
}
