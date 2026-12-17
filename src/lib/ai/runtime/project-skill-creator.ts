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

// Catalog-only input: no messages, logs, secrets, source code, URLs, or instructions.
export function createProjectSkillDraft(input: unknown) {
  if (!input || typeof input !== 'object') return null
  const fields = Object.keys(input)
  if (fields.length !== 2 || !fields.includes('area') || !fields.includes('reason')) return null
  const { area, reason } = input as { area: unknown; reason: unknown }
  if (!hasKey(skillAreas, area) || !hasKey(skillReasons, reason)) return null
  const domain = skillAreas[area]
  const issue = skillReasons[reason]
  return {
    creator: 'Skill Creator',
    key: 'skill-draft:' + area + ':' + reason + ':v1',
    version: 1,
    area,
    reason,
    label: domain.label,
    owner: domain.owner,
    permittedScope: domain.scope,
    rule: issue.rule,
    tests: [issue.scenario, 'حالة تكرار لا تنشئ تنفيذًا ثانيًا', 'فشل المصدر لا يمنح صلاحية أوسع'],
    rollback: 'اترك الإصدار المعتمد كما هو؛ تجاهل المسودة فحسب.',
    state: 'draft_review_required' as const,
    canExecute: false,
    canDeploy: false,
    addedCapabilities: [] as string[],
  }
}

export type ProjectSkillDraft = NonNullable<ReturnType<typeof createProjectSkillDraft>>
