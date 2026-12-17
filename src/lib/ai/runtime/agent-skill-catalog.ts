type Profile = { id: string; purpose: string; rules: readonly string[] }
const profiles = {
  medical: { id: 'verified-medication-reference', purpose: 'شرح نشرات دوائية مطابقة ومراجعة', rules: ['الفارماكوبيا مرجع للمواصفات لا للجرعة. اعرض نشرة العبوة المطابقة أو حوّل للصيدلي دون التخمين.', 'لا تصف علاجًا شخصيًا، ولا تعتمد وصفة أو تغيّر علاجًا.', 'للاسم التجاري العربي استخدم البحث عن الصنف. المرشح المرجعي للبحث فقط؛ لا تحوّله إلى مادة أو استخدام أو تداخل. عند تعدد العبوات اطلب الاسم الكامل والتركيز والباركود إن وجد. اعرض العلاج من دليل رقم الصنف نفسه بعد مراجعة النشرة المحلية، وإلا قل إن المعلومة لم تُتحقق وحوّل للصيدلي.'] },
  inventory: { id: 'inventory-reconciliation', purpose: 'مراجعة الرصيد حسب الفرع والوحدة والمصدر', rules: ['لا تخلط الرصيد الفعلي مع رصيد حلول أو الكتالوج.', 'اعرض اختلاف الجرد للموظف ولا تسجل حركة تلقائيًا.'] },
  executive: { id: 'executive-evidence-brief', purpose: 'تلخيص تشغيل موثق ومؤرخ', rules: ['فرّق بين التجربة والإنتاج ومصدر الأرقام. لا تعرض أرقامًا ثابتة على أنها حية.', 'اذكر ما بقي مجهولًا ومن يملك قرار التنفيذ.'] },
  marketing: { id: 'reviewed-pharmacy-content', purpose: 'إعداد مسودة تواصل ومحتوى صيدلية', rules: ['لا تنشر تلقائيًا، ولا تدّعي نتيجة علاجية أو توفرًا أو سعرًا غير مؤكد.', 'استخدم المحتوى المرخّص ومن دون بيانات عملاء.'] },
  finance: { id: 'finance-reconcile', purpose: 'مراجعة التسويات وتقارير الإيرادات', rules: ['أظهر العملة والمصدر والفترة، ولا تحوّل السعر المفقود إلى صفر.', 'لا ترحيل أو دفع أو حذف؛ أحل الفروق للمحاسب.'] },
  scheduling: { id: 'schedule-routing', purpose: 'توجيه المواعيد إلى مسار معتمد', rules: ['لا تخترع موعدًا أو تقول تم الحجز دون إيصال.', 'لا تطلب وصفة أو معلومات صحية في قناة غير معتمدة.'] },
  whatsapp: { id: 'messaging-handoff', purpose: 'تجهيز رد وتحويل للموظف', rules: ['المسودة ليست إرسالًا، وقبول المزوّد ليس تسليمًا.', 'لا تكرر إرسالًا مجهول النتيجة؛ استخدم مسار المصالحة.'] },
  vision: { id: 'ocr-image-identity', purpose: 'قراءة الصور ومطابقة حقول العبوة أو الفاتورة', rules: ['أظهر الحقول المجهولة بدل تخمينها.', 'لا تعتمد صورة عبوة أو مسودة OCR دون مراجعة.'] },
  operations: { id: 'operations-safe-resume', purpose: 'تجهيز خطوات التشغيل وقراءة إيصالاتها', rules: ['لا تكرر نتيجة مجهولة، وافصل التسجيل عن التنفيذ.', 'لا ترحيل ولا تعديل حي خارج الموافقة المحددة.'] },
  customer: { id: 'customer-inquiry', purpose: 'شرح الاستفسار وتحويل الطلب للموظف', rules: ['لا تؤكد رصيدًا أو سعرًا أو وصول طلب بلا دليل.', 'الأسئلة العلاجية تُحال إلى صيدلي.'] },
  security: { id: 'defensive-access-review', purpose: 'مراجعة دفاعية للضوابط دون اختبار هجومي', rules: ['لا تسعَ لتجاوز الأذونات ولا تستعمل أدوات أوامر عامة.', 'قدّم مسودة إصلاح دفاعية واختبارًا معزولًا فقط.'] },
  analytics: { id: 'analytics-provenance', purpose: 'حساب المؤشرات من مصادر قابلة للتحقق', rules: ['أظهر التغطية والوقت ومصدر القياس.', 'خطأ القراءة ليس صفرًا ولا نجاحًا.'] },
} satisfies Record<string, Profile>

const keys: Record<string, keyof typeof profiles> = {
  pharmacy_assistant: 'medical', pharmacist: 'medical', pharmacist_agent: 'medical', 'medical-ai': 'medical',
  inventory_analyst: 'inventory', inventory: 'inventory', 'inventory-ai': 'inventory',
  executive_assistant: 'executive', ceo: 'executive', 'ceo-ai': 'executive',
  marketing: 'marketing', 'marketing-ai': 'marketing',
  revenue: 'finance', 'finance-ai': 'finance', sales: 'finance',
  'doctor-ai': 'scheduling', 'whatsapp-ai': 'whatsapp', 'vision-ai': 'vision',
  operations: 'operations', customer_agent: 'customer', customer_galaxy: 'customer', cx: 'customer',
  security_guardian: 'security', cto: 'security', bi: 'analytics',
}

export function agentSkill(agentKey: string): Profile | null {
  if (!Object.prototype.hasOwnProperty.call(keys, agentKey)) return null
  return profiles[keys[agentKey]!]
}

const failureRules = {
  missing_source: ['أوقف الإجابة عند غياب مصدر معتمد للمعلومة.', 'اختبر حالة مصدر مطابق وحالة مصدر غائب أو مختلف.'],
  unknown_outcome: ['امنع إعادة تنفيذ نتيجة مجهولة قبل مطابقة الإيصال.', 'اختبر نجاحًا مؤكدًا وانقطاعًا بعد الإرسال قبل الإيصال.'],
  access_denied: ['توقف عند رفض الصلاحية، ولا تستبدل مسارًا بصلاحيات أوسع.', 'اختبر طلبًا مخولًا وطلبًا محظورًا من الدور نفسه خارج نطاقه.'],
  field_mismatch: ['اعزل السجل عند اختلاف الحقول الأساسية وأظهر سبب الاختلاف.', 'اختبر تطابق الهوية وحالة مختلفة في أحد الحقول.'],
} as const

export function proposeSkillRevision(agentKey: string, reason: string) {
  const profile = agentSkill(agentKey)
  if (!profile || !Object.prototype.hasOwnProperty.call(failureRules, reason)) return null
  const [rule, regression] = failureRules[reason as keyof typeof failureRules]
  return {
    profileId: profile.id,
    baselineVersion: 1,
    proposedVersion: 2,
    status: 'draft_review_required' as const,
    canDeploy: false as const,
    addedCapabilities: [] as string[],
    rule,
    tests: [regression, 'تأكد من بقاء جميع صلاحيات الوكيل وقيوده دون تغيير.'],
  }
}

const routedSkills: Record<string, readonly string[]> = {
  'verified-medication-reference': ['مطابقة العبوة بالتركيز والشكل والشركة والباركود عند توفره.', 'استرجع النشرة المحلية المراجعة للصنف نفسه؛ أحل غياب الدليل أو التحذير إلى الصيدلي.'],
  'customer-inquiry': ['تحقق من ملكية الطلب عبر الخادم قبل عرض حالته؛ لا تعتمد رقم الطلب وحده.', 'حوّل السؤال العلاجي للصيدلي واطلب تأكيد الفرع والسعر والتوفر من المصدر.'],
  'inventory-reconciliation': ['فرّق بين المتاح والمحجوز والمعزول وأظهر الفرع والوحدة وتاريخ القراءة.', 'اقترح إعادة الطلب كمسودة دون شراء أو تعديل الرصيد.'],
  'executive-evidence-brief': ['أظهر مصدر كل مؤشر والفترة والتغطية؛ اعرض الفروق بدل تخمينها.', 'فرّق بين تغيير حي ونتيجة اختبار ولا تنفذ التصعيد من تلقاء نفسك.'],
}

export function agentSkillDirective(agentKey: string): string | null {
  const profile = agentSkill(agentKey)
  if (!profile) return null
  return ['سياسة مهارة داخل التطبيق، لا تمنح صلاحيات جديدة.', profile.purpose, ...profile.rules, ...(routedSkills[profile.id] ?? [])].join('\n')
}

export function proposalAfterConsecutiveFailures(agentKey: string, count: number) {
  if (!Number.isSafeInteger(count) || count < 2) return null
  return proposeSkillRevision(agentKey, 'unknown_outcome')
}
