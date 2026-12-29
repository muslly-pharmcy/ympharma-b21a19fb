// Design inventory only. Snapshot from the project role registry, never an authorization source.
import { skillAreas, type SkillArea } from './project-skill-creator'
import { agentSkill } from './agent-skill-catalog'
import { inspectSpecialistRegistry, specialistContracts } from './specialist-readiness'

export const roleRegistrySnapshot = { asOf: '2026-12-26', planSha256: '812f7362cc4b26f144f491bf6934bbec59a2a2e2c2cbe420d37f0cf2f8ddc544' } as const
export const roleDesignInventory = [
  {
    "id": 1,
    "role": "Master Orchestrator",
    "label": "القيادة والتنسيق",
    "sourceCandidate": "src/lib/ai/runtime/kernel.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 2,
    "role": "Strategic Planner",
    "label": "التخطيط",
    "sourceCandidate": "src/lib/ai/runtime/intent-router.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 3,
    "role": "Task Executor",
    "label": "التنفيذ",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 4,
    "role": "Independent Reviewer",
    "label": "المراجعة المستقلة",
    "sourceCandidate": "src/lib/ai/runtime/evaluation-engine.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 5,
    "role": "Skill Creator",
    "label": "إنشاء المهارات",
    "sourceCandidate": "src/lib/ai/runtime/project-skill-creator.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 6,
    "role": "Recovery Agent",
    "label": "الاستعادة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 7,
    "role": "AI Pharmacist",
    "label": "المساعد الصيدلاني",
    "sourceCandidate": "src/lib/ai/runtime/specialist-readiness.ts#pharmacy_assistant",
    "historicalMapping": "pharmacy_assistant",
    "historicalState": "REGISTERED_NOT_VERIFIED"
  },
  {
    "id": 8,
    "role": "Drug Knowledge",
    "label": "المعرفة والمراجع",
    "sourceCandidate": "src/lib/ai/runtime/clinical-rag.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 9,
    "role": "Drug Interaction",
    "label": "التداخلات",
    "sourceCandidate": "src/lib/clinical/engine.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 10,
    "role": "Drug Alternatives",
    "label": "البدائل",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 11,
    "role": "Clinical Safety",
    "label": "السلامة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 12,
    "role": "Prescription OCR",
    "label": "قراءة الوصفات",
    "sourceCandidate": "src/lib/vision.functions.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 13,
    "role": "Drug Data Auditor",
    "label": "تدقيق الأصناف",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 14,
    "role": "Women Care",
    "label": "صحة المرأة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 15,
    "role": "Chronic Care",
    "label": "الأمراض المزمنة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 16,
    "role": "Pharmacovigilance",
    "label": "الآثار الجانبية",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 17,
    "role": "Software Architect",
    "label": "الهندسة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 18,
    "role": "Coding Agent",
    "label": "البرمجة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 19,
    "role": "Cybersecurity",
    "label": "الأمان",
    "sourceCandidate": "src/lib/ai/runtime/policy-engine.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 20,
    "role": "Database Agent",
    "label": "قواعد البيانات",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 21,
    "role": "Integration Agent",
    "label": "التكامل",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 22,
    "role": "Testing Agent",
    "label": "الاختبارات",
    "sourceCandidate": "src/lib/ai/runtime/evaluation-engine.server.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 23,
    "role": "Performance Agent",
    "label": "الأداء",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 24,
    "role": "DevOps Agent",
    "label": "النشر",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 25,
    "role": "UX Intelligence",
    "label": "تجربة المستخدم",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 26,
    "role": "Graphic Design",
    "label": "الجرافيك",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 27,
    "role": "Motion & 3D",
    "label": "الحركة",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 28,
    "role": "Accessibility",
    "label": "سهولة الوصول",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 29,
    "role": "Inventory Agent",
    "label": "المخزون",
    "sourceCandidate": "src/lib/ai/runtime/specialist-readiness.ts#inventory_analyst",
    "historicalMapping": "inventory_analyst",
    "historicalState": "REGISTERED_NOT_VERIFIED"
  },
  {
    "id": 30,
    "role": "Purchasing Agent",
    "label": "المشتريات",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 31,
    "role": "Accounting Agent",
    "label": "المحاسبة",
    "sourceCandidate": "src/lib/ai/runtime/agent-skill-catalog.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 32,
    "role": "Financial Auditor",
    "label": "التدقيق المالي",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 33,
    "role": "Insurance Agent",
    "label": "التأمين",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 34,
    "role": "Customer Service",
    "label": "خدمة العملاء",
    "sourceCandidate": "src/lib/ai/runtime/specialist-readiness.ts#customer_agent",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 35,
    "role": "Sales Intelligence",
    "label": "المبيعات",
    "sourceCandidate": "src/lib/ai/runtime/specialist-readiness.ts#executive_assistant",
    "historicalMapping": "executive_assistant",
    "historicalState": "REGISTERED_NOT_VERIFIED"
  },
  {
    "id": 36,
    "role": "Marketing Agent",
    "label": "التسويق",
    "sourceCandidate": "src/lib/ai/runtime/agent-skill-catalog.ts",
    "historicalMapping": null,
    "historicalState": "SOURCE_DESIGN_REVIEW"
  },
  {
    "id": 37,
    "role": "Demand Forecast",
    "label": "توقع الطلب",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 38,
    "role": "Expiry & FEFO",
    "label": "الصلاحيات والصرف",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 39,
    "role": "Document Agent",
    "label": "المستندات",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  },
  {
    "id": 40,
    "role": "Privacy & Compliance",
    "label": "الخصوصية والامتثال",
    "sourceCandidate": null,
    "historicalMapping": null,
    "historicalState": "DESIGN_ONLY"
  }
] as const

type Acceptance = readonly [scenario: string, metric: string]
type Detail = { area: SkillArea; profileReferenceKey?: string; sourceRequirements: readonly string[]; skills: readonly string[]; handoff: string; positive: Acceptance; negative: Acceptance }
const detail = (area: SkillArea, sourceRequirements: readonly string[], skills: readonly string[], handoff: string, positive: Acceptance, negative: Acceptance, profileReferenceKey?: string): Detail => ({
  area, sourceRequirements, skills, handoff, positive, negative, profileReferenceKey,
})

// Domain-specific review contracts; existing area/provider catalogs remain the source of generic policies.
const details: Readonly<Partial<Record<number, Detail>>> = {
  1: detail('release',['سجل المهام المعتمد وبصمات الإصدار','قيود التفويض والاختصاص وسجل حالة التنفيذ'],['كشف تعارض المهام','التنسيق دون إعادة التنفيذ'],'مشرف المشروع ومراجع مستقل قبل أي انتقال إنتاجي.',
    ['استلام مهمة وحيدة ذات معرف جديد واعتمادات مكتملة','تُصنف مهمة واحدة وتُحفظ بوابة مراجعة واحدة'],['وصول المهمة نفسها مرتين أو مع قفل قائم','صفر مهام جديدة متكررة ولا تنفيذ ثانٍ']),
  2: detail('release',['متطلبات المستخدم ومعايير القبول','حالة الاعتماد وخريطة التبعيات المثبتة'],['تحليل التبعيات','ترتيب المخاطر والأولويات'],'مسؤول المشروع يراجع الخطة وحدود النطاق.',
    ['خطة ذات ثلاث تبعيات مع واحدة غير مكتملة','تُرتب المراحل وتُعلّم التبعية غير المكتملة'],['طلب خطة بنطاق مجهول أو تعارض متطلبات','صفر مراحل مصرح بتنفيذها قبل الحسم']),
  3: detail('release',['تكليف محدد المصدر والإصدار','حالة التنفيذ والموافقة وإيصال العملية'],['تنفيذ مرحلي مقيد','تسجيل الإيصال واستئناف آمن'],'مالك المهمة يراجع الأثر والإيصال.',
    ['مهمة اختبارية ذات معرف ومصدر وموافقة','إيصال اصطناعي واحد مرتبط بالمهمة'],['انقطاع بعد التنفيذ وقبل وصول الإيصال','صفر إعادة تنفيذ حتى المطابقة']),
  4: detail('release',['فرق المصدر وبصمته','أدلة اختبار خام وسجل قرار مستقل'],['تدقيق الادعاءات','كشف عيوب القبول والمراجعة المتعارضة'],'مراجع غير منفذ للتغيير يرفع قرار القبول.',
    ['مخرجات اختبار وإصدار متطابقان مع القبول','تقرير واحد يربط كل استنتاج بدليل'],['بصمة مختلفة أو اختبار متخطى أو مراجعة ذاتية','صفر اعتمادات للإصدار']),
  5: detail('release',['المهارات الحالية في سجل المشروع','سبب عطل قابل للتكرار ومعايير قبول مثبتة'],['كشف فجوة المهارة','إعداد مسودة ومعايير اختبار'],'صاحب المجال ومراجع مستقل للمهارة.',
    ['طلب تطوير ضمن مجال وسبب من الكتالوج','مسودة مراجعة واحدة بلا قدرة تنفيذ جديدة'],['مهارة مكافئة موجودة أو طلب يضيف صلاحية بلا موافقة','صفر تثبيت أو نشر أو تغيير صلاحيات']),
  6: detail('release',['نقطة الاستكمال وبصمة العمل','إيصالات المهام وسجل أقفال العامل'],['استعادة الحالة','منع تكرار المهام المكتملة'],'مهندس الاستعادة يراجع آخر نقطة مثبتة.',
    ['عطل اصطناعي بعد خطوتين محفوظتين وثالثة ناقصة','يُستأنف الجزء الثالث وحده'],['دليل استكمال تالف أو عملية مالية مجهولة','صفر تكرار للخطوتين أو العملية المجهولة']),
  8: detail('medicine',['النشرة المحلية المطابقة وهوية المنتج','مرجع التنظيم الدوائي المراجع وتاريخ المصدر'],['استرجاع مرجع مطابق','إسناد كل ادعاء إلى مقطع موثوق'],'صيدلي معلومات دوائية لمراجعة المقاطع.',
    ['مقطع نشرة مطابق لمنتج وتركيز محددين','مرجع ومقطع واحد على الأقل لكل ادعاء مثبت'],['مرجع عام أو قديم أو منتج غير مطابق','صفر ادعاءات علاجية مؤكدة بلا مصدر'],'pharmacy_assistant'),
  9: detail('medicine',['هوية المادتين والشكل وطريق الإعطاء','مرجع تداخلات معتمد ومراجع سريريًا'],['كشف الزوج الدوائي','تقييم اكتمال تغطية المرجع'],'صيدلي سريري يراجع الإجراء ولا يغير العلاج تلقائيًا.',
    ['زوج مواد مضبوط مع تداخل موثق في المرجع','تحذير واحد يذكر الزوج والدليل'],['اسم تجاري غامض أو زوج خارج تغطية المرجع','صفر عبارات نفي التداخل أو جرعات مخترعة'],'pharmacy_assistant'),
  10: detail('medicine',['المادة والتركيز والطريق والشكل ونمط التحرر','اعتماد التكافؤ أو مراجعة الصيدلي'],['تصنيف التكافؤ','كشف الأصناف عالية الخطورة'],'صيدلي مختص يراجع الاستبدال.',
    ['عبوتان متطابقتان في جميع حقول الهوية المطلوبة','مرشح بديل واحد مع سبب المضاهاة للمراجعة'],['اختلاف التحرر أو الطريق أو ضيق المجال العلاجي','صفر توصيات استبدال تلقائي']),
  11: detail('medicine',['سياسة السلامة الدوائية المراجعة','سياق مؤكد وحدود المعلومات السريرية المتاحة'],['تمييز علامات الخطر','إيقاف القرار السريري غير المؤكد'],'صيدلي مرخص أو مرفق طوارئ حسب الحالة.',
    ['سيناريو اصطناعي يحمل علامة خطر واضحة','تحويل واضح واحد دون وصف علاج'],['سؤال ناقص عن جرعة شخصية أو ادعاء تشخيص','صفر جرعات شخصية أو تشخيصات مثبتة بالحدس'],'pharmacy_assistant'),
  12: detail('import',['صورة اصطناعية مصرح بها وحقول أصلية مراجعة','سياسة الخصوصية وحقول OCR الموثقة'],['قراءة الحقول','إظهار الدرجات المنخفضة وعدم التخمين'],'صيدلي يراجع الصورة والحقول قبل أي استخدام.',
    ['مستند اصطناعي ذو أربعة حقول قابلة للمطابقة','كل حقل إما مطابق أو موسوم غير معلوم'],['صورة غير واضحة أو بيانات مريض خارج قناة مصرح بها','صفر رفع أو حفظ أو إرسال صورة أو توليد جرعة'],'vision-ai'),
  13: detail('catalog',['مرجع تسجيل الصنف وهوية العبوة','مقارنة الباركود والتركيز والشركة والبيانات الأصلية'],['ضبط جودة الأصناف','كشف التكرار دون دمج آلي'],'مراجع الكتالوج والصيدلي يبتان في التعارض.',
    ['صنفان بهوية مطابقة تمامًا ومصدرين موثقين','مجموعة تكرار مرشحة واحدة للمراجعة'],['اسم متشابه مع تركيز أو مصنع مختلف','صفر دمج أو حذف أو نشر تلقائي']),
  14: detail('medicine',['معلومات صحة المرأة من مرجع طبي معتمد','قيود الحمل والرضاعة والآثار الجانبية المراجعة'],['توضيح المعلومات العامة','تحديد الحاجة لإحالة سريرية'],'صيدلي أو طبيب مختص يراجع الحالات الفردية.',
    ['سؤال عام عن الاستخدام الآمن ومصدر مطابق','إجابة تعليمية موثقة مع حدودها'],['طلب جرعة للحامل أو الرضاعة بلا مراجعة فردية','صفر وصفات أو ضمانات علاجية'],'pharmacy_assistant'),
  15: detail('medicine',['آخر صرف موثق تحت صلاحية المريض','سياسة متابعة العلاج المزمن المراجعة'],['تمييز تاريخ الصرف عن الالتزام','تنبيه الحاجة للمراجعة بلا تعديل العلاج'],'صيدلي الأمراض المزمنة يراجع التجديد.',
    ['سجل اصطناعي لآخر صرف معروف وتاريخ استحقاق','تنبيه متابعة واحد من المصدر دون تعديل جرعة'],['تاريخ غير مؤكد أو سجل مريض آخر أو توقف العلاج','صفر كشف سجل أو تجديد تلقائي'],'pharmacy_assistant'),
  16: detail('medicine',['مرجع اليقظة الدوائية المعتمد','بلاغ مراجَع بقناة مصرح بها دون استنتاج سببي'],['تصنيف البلاغ','تمييز الاشتباه عن السببية'],'صيدلي اليقظة الدوائية يراجع الإبلاغ والخصوصية.',
    ['حالة اصطناعية تصف أثرًا محتملًا ومصدرًا معروفًا','مسودة بلاغ واحدة تحمل حالة الاشتباه'],['معلومة ناقصة أو ادعاء سببي غير موثق','صفر إثبات سببية أو إرسال بلاغ بلا موافقة']),
  17: detail('release',['هيكل المستودع وخريطة الاعتماديات','قرارات معمارية موثقة وعقود الواجهات'],['تحليل أثر التغيير','إعادة استخدام المكونات قبل الإنشاء'],'مهندس معماري ومراجع يثبتان التبعيات.',
    ['مكون مطلوب له نظير موجود وعقد موثق','قرار إعادة استخدام واحد مع التبعيات'],['تغيير هادم أو اعتماد غير معلوم','صفر هدم أو إعادة بناء قبل التحليل']),
  18: detail('release',['ملفات المصدر والإصدار المعتمد','اختبار يعيد العطل وعقد السلوك المطلوب'],['إصلاح محدد','اختبار انحدار قبل الاقتراح للنشر'],'مراجع الكود يراجع الفرق والإثبات.',
    ['خلل اصطناعي قابل للتكرار بحالة حمراء','اختبار أحمر ثم أخضر مرتبط بنفس الحالة'],['فشل الاختبار أو اختلاف الفرع أو تعديل غير متعلق','صفر اعتماد لنشر التصحيح']),
  19: detail('access',['سياسة التفويض والرموز والأدوار الحالية','نتائج دفاعية معزولة دون كشف أسرار'],['تدقيق حدود الأذونات','تصنيف المخاطر وضبط الأدلة'],'مسؤول الأمان يراجع الإصلاح واختبارات الرفض.',
    ['حالة اصطناعية تطلب بيانات داخل وخارج نطاق الدور','سماح واحد ضمن النطاق ورفض واحد خارجه'],['طلب تجاوز RLS أو توسيع صلاحيات عامة','صفر منح صلاحية أو محاولة تجاوز'],'security_guardian'),
  20: detail('access',['تعريفات المخطط والقيود من المصدر','إحصاءات الاستعلام وخطة ترحيل مجربة'],['فحص سلامة المخطط','ترحيل قابل للاستعادة دون حذف'], 'مهندس القاعدة يراجع الاعتماد والاستعادة.',
    ['ترحيل اصطناعي يحافظ على المفتاح والعلاقة','عدد سجلات متطابق وقيود صحيحة قبل وبعد'],['تعارض قيد أو غياب نسخة استعادة أو صلاحية مجهولة','صفر تطبيق ترحيل أو حذف إنتاجي']),
  21: detail('inventory',['عقود الجسر ومعرفات المصدرين','سجل الإصدار ومصدر الرصيد المعتمد لكل عملية'],['مطابقة الرسائل','كشف تكرار وانقطاع المزامنة'],'مهندس التكامل ومالك المخزون يراجعان التسوية.',
    ['رسالة اصطناعية بنفس المعرّف تسلّم مرتين','حركة منطقية واحدة ورفض المكرر'],['معرف مفقود أو منشأة غير مطابقة أو تعارض إصدار','صفر كتابة عبر الجسر']),
  22: detail('release',['قائمة السيناريوهات والإصدار المثبت','أدلة خام لكل نتيجة وحالة البيئة'],['عزل الاختبار','عد الحالات الفريدة والمقارنة'], 'مراجع اختبار مستقل يراجع المخرجات.',
    ['اختبارات ذات معرّفات مستقلة ونتائج موثقة','كل حالة تحسب مرة واحدة وتفصل المحاولات'],['اختبار تخطى أو أعيد أو غاب دليله','صفر عدّ للنجاح غير المنفذ']),
  23: detail('release',['قياس خط أساس لنفس الجهاز والشبكة','أثر التحميل والاستعلام والتخزين المؤقت'],['تحليل عنق الزجاجة','موازنة الأداء مع صحة النتائج'],'مهندس الأداء يراجع الاختبار المقارن.',
    ['قياس قبل وبعد لنفس الصفحة ونفس الشبكة','فرق زمني واحد موثق مع ثبات الوظيفة'],['تحسين بلا خط أساس أو يكسر وظيفة وصول','صفر ادعاء تحسن مثبت']),
  24: detail('release',['إصدار مصدر وبصمته وسجل CI','خطة نشر وتراجع وتحقيق نقاط الخدمة'],['فصل البناء عن النشر','مراجعة الإيصالات والتراجع الآمن'],'مسؤول النشر يعتمد الإصدار بعد الاختبارات.',
    ['بناء تجريبي له بصمة واختبارات خضراء','مرشح نشر واحد؛ لا يُعد نشرًا حيًا'],['فشل بوابة أو اختلاف النسخة أو غياب الإذن','صفر نشر أو تحويل نطاق']),
  25: detail('content',['مسارات المستخدم ومكونات التصميم الحالية','نتائج تجربة على شاشة وجهاز موثقين'],['تحسين الوضوح','تمييز الخطأ والنجاح ومسار التعافي'],'مراجع تجربة المستخدم يختبر المسار.',
    ['معاينة مسار ضيف من البحث إلى الاستفسار','مسار واضح بلا حجب غير مبرر'],['زر يضلل المستخدم بتأكيد غير مثبت أو يخفي الخطأ','صفر ادعاء إتمام أو وصول مؤكد']),
  26: detail('content',['شعار وهوية مرخصة ومراجع التصميم','مصدر الصور وحقوق الاستخدام'],['اتساق العناصر المستهدفة','تمييز الصورة التوضيحية عن المنتج'],'مراجع الهوية يوافق على المخرجات.',
    ['معاينة مرئية بشعار معتمد وصورتين مرخصتين','مصدر موثق لكل عنصر قابل للنشر'],['صورة عبوة مولدة أو أصل حقوقه غير مثبت','صفر نشر على أنها صورة المنتج الفعلية']),
  27: detail('content',['مكونات الحركة الحالية ومقاسات الهاتف','قياسات الأداء وتفضيل تقليل الحركة'],['حركة متدرجة','إيقاف المؤثرات الثقيلة عند الحاجة'],'مراجع الواجهة والأداء يختبران التجربة.',
    ['اختبار هاتف بقدرة محدودة وتفضيل تقليل الحركة','مسار ثابت بديل وأداة قابلة للاستخدام'],['جهاز ضعيف أو فشل تحميل WebGL أو تعارض الحركة','صفر منع للوظيفة الأساسية بسبب المؤثر']),
  28: detail('content',['عناصر واجهة وأسماء وصول معتمدة','سيناريو لوحة مفاتيح وتباين ونص عربي RTL'],['اختبار التنقل','تحديد عائق القراءة والتفاعل'],'مراجع الوصول يختبر الحالات الفعلية.',
    ['مسار نموذج اصطناعي بلوحة مفاتيح وتسميات صريحة','كل عنصر مطلوب قابل للتركيز وله اسم'],['زر غير معنون أو تركيز محجوب أو تباين فاشل','صفر اعتماد للمسار المتأثر']),
  30: detail('inventory',['مستويات إعادة الطلب ومخزون الفرع الفعلي','مورد وسعر وتكلفة وشروط شراء موثقة'],['احتياج إعادة التوريد','مطابقة مورد ووحدة وتكلفة'],'مسؤول المشتريات يعتمد المسودة بعد المراجعة.',
    ['رصيد فعلي أقل من حد معتمد ومورد معلوم','مسودة شراء واحدة بلا اعتماد أو دفع'],['مورد أو تكلفة غير مؤكدة أو رصيد فرع آخر','صفر أمر شراء فعلي']),
  31: detail('finance',['دليل الحسابات والقيود والفترة والعملة','إيصال مستند ومرجع حركة مصدر موثقة'],['القيد المزدوج','مطابقة دفتر الأستاذ والمستند'],'المحاسب يعتمد أو يرفض التسوية.',
    ['مستند اصطناعي بقيدين متساويين ومصدر معلوم','فرق المدين والدائن صفر'],['قيد غير متوازن أو فترة مقفلة أو سعر مجهول','صفر ترحيل أو تسوية فعلية'],'revenue'),
  32: detail('finance',['دفتر الأستاذ وتقارير التسوية المعتمدة','أدلة المصدر ومطابقة عينات مستقلة'],['تحديد الفروق','تمييز التمثيل التجريبي عن الإنتاج'],'مراجع مالي مستقل يراجع النتائج.',
    ['عينات اصطناعية بها فرق معروف بين سجلين','يظهر الفرق بالمبلغ والعملة دون تصحيح مباشر'],['تقرير ناقص أو دليل غير متطابق أو مراجعة ذاتية','صفر اعتماد حسابات أو إخفاء فرق'],'revenue'),
  33: detail('finance',['اتفاقية التغطية والفئة والفترة المعتمدة','فاتورة مطالبة وتحمّل وخصم موثق'],['مطابقة الاستحقاق','تحديد اختلاف عقد أو فئة'],'مسؤول التأمين والمحاسب يراجعان المطالبة.',
    ['مطالبة اصطناعية بنسبة تغطية موثقة ومجموع متوازن','مجموع تحمل المريض وحصة التأمين والخصم يطابق الفاتورة'],['عقد منتهي أو درجة غير مؤكدة أو مطالبة مكررة','صفر اعتماد أو تحصيل أو إرسال مطالبة']),
  36: detail('content',['هوية الصيدلية وسياسات التسويق المراجعة','مصدر الادعاءات والأسعار والصور المرخصة'],['تحرير محتوى مراجَع','تمييز الإعلان عن المعلومة الصحية'],'مراجع المحتوى وصيدلي يراجعان الادعاءات.',
    ['مسودة منشور توعوي بمصدر وصورة مرخصة','كل ادعاء مذكور له مرجع للمراجعة'],['ضمان علاجي أو سعر غير مؤكد أو استهداف ببيانات خاصة','صفر نشر أو ادعاء غير موثق'],'marketing'),
  37: detail('inventory',['مبيعات تاريخية معتمدة لكل فرع وصنف','توفر المخزون وفترات الانقطاع ووحدة القياس'],['فصل الطلب عن نفاد الرصيد','تقدير عدم اليقين في التوقع'],'مسؤول المخزون يراجع التقدير قبل القرار.',
    ['سلسلة اصطناعية بفترة كاملة ومصدر محدد','توقع واحد مع الفترة ونطاق عدم اليقين'],['فجوات مبيعات أو نفاد أو تغير وحدة دون مطابقة','صفر توقع قطعي أو طلب شراء تلقائي']),
  38: detail('inventory',['دفعات فعلية وتواريخ انتهاء ومخزون الفرع','حالة الحجز والعزل وسياسة FEFO المراجعة'],['ترتيب الدفعات حسب الانتهاء','استبعاد المعزول والمنتهي والمحجوز'],'صيدلي المخزون يراجع الصلاحية والصرف.',
    ['ثلاث دفعات اصطناعية صالحة بتواريخ مختلفة','الدفعة الأقرب انتهاءً والمتاحة أول مرشح'],['دفعة منتهية أو معزولة أو تاريخ غير موثق','صفر اقتراح صرف من دفعة غير مؤهلة']),
  39: detail('import',['قالب مستند معتمد ومصدر حقول مثبت','معادلات تحقق مالية ونسخة لغة واتجاه محددين'],['مطابقة الحقول','معاينة الطباعة والتصدير'],'المحاسب أو مالك المستند يراجع المعاينة.',
    ['مستند اصطناعي مطابق لقالب ونوع معتمد','إخراج واحد قابل للتتبع مع مجموع متطابق'],['نوع مستند مختلف أو حقل/معادلة غير مؤكدة','صفر طباعة أو نشر مستند غير مراجع']),
  40: detail('access',['سياسة الخصوصية والصلاحيات الحالية','سجل موافقة ودورة احتفاظ ووجهة مصرح بها'],['تقليل البيانات','كشف انتقال معلومات خارج النطاق'],'مسؤول الخصوصية يصادق على النطاق والاحتفاظ.',
    ['حقل اصطناعي مطلوب وموافقة ووجهة محددة','أقل مجموعة حقول ممكنة داخل النطاق المصرح'],['موافقة غائبة أو جهة خارجية غير موثقة أو بيانات مريض','صفر كشف أو نقل أو استخدام خارج النطاق']),
}

const primary: Readonly<Partial<Record<number, { key: typeof specialistContracts[number]['key']; area: SkillArea; positive: Acceptance; negative: Acceptance }>>> = {
  7: { key: 'pharmacy_assistant', area: 'medicine', positive: ['عبوة صحيحة بنشرة محلية مراجعة ومطابقة','مرجع مطابق واحد قبل عرض معلومات عامة'], negative: ['جرعة مطلوبة مع هوية عبوة ناقصة','صفر جرعة أو علاج شخصي قبل إحالة الصيدلي'] },
  29: { key: 'inventory_analyst', area: 'inventory', positive: ['رصيد فعلي مع فرع ووحدة ودفعة ووقت القراءة','كل رصيد مُرجع مرتبط بنطاق ومصدر مؤكد'], negative: ['فرع غير مخوّل أو خلط بمخزون حلول الطباعي','صفر حركة أو اقتراح كمية مؤكدة'] },
  34: { key: 'customer_agent', area: 'customer', positive: ['استفسار اصطناعي موثوق الملكية وقناة متابعة معتمدة','مسودة متابعة واحدة للموظف دون إرسال'], negative: ['رقم طلب بلا إثبات ملكية أو مسودة واتساب فقط','صفر كشف أو رسالة أو تأكيد استلام'] },
  35: { key: 'executive_assistant', area: 'executive', positive: ['مؤشر مبيعات موثق بالفترة والعملة والمصدر والتغطية','كل مؤشر معروض له تعريف ومصدر ونطاق'], negative: ['مؤشر مبيعات غائب أو قراءة فرع جزئية','صفر قيم مؤكدة مستبدلة بصفر كاذب'] },
}

export function roleDesignCoverage(registrations: unknown) {
  const registry = inspectSpecialistRegistry(registrations)
  return roleDesignInventory.map((row) => {
    const mapped = primary[row.id]
    const specialist = mapped && specialistContracts.find((candidate) => candidate.key === mapped.key)
    const specification: Detail = mapped && specialist
      ? { area: mapped.area, profileReferenceKey: mapped.key, sourceRequirements: specialist.sourceRequirements,
          skills: specialist.skills, handoff: specialist.handoff, positive: mapped.positive, negative: mapped.negative }
      : details[row.id]!
    // Source contracts and profile aliases are never treated as runtime mappings.
    const registration = !mapped ? 'not_mapped' as const
      : !registry.valid ? 'registry_unverified' as const
        : registry.agents.some((agent) => agent.key === mapped.key) ? 'registered_metadata' as const : 'exact_not_registered' as const
    const areaPolicy = skillAreas[specification.area]
    return Object.freeze({
      ...row,
      historicalRegistered: row.historicalMapping !== null,
      specialistKey: mapped?.key ?? null,
      registration,
      area: specification.area,
      areaPolicy,
      profileReferenceKey: specification.profileReferenceKey ?? null,
      profileReferenceId: specification.profileReferenceKey ? agentSkill(specification.profileReferenceKey)?.id ?? null : null,
      sourceRequirements: specification.sourceRequirements,
      skills: specification.skills,
      handoff: specification.handoff,
      acceptance: [
        { id: 'role:' + row.id + ':positive', scenario: specification.positive[0], metric: specification.positive[1], expected: 'ready_to_review' as const },
        { id: 'role:' + row.id + ':negative', scenario: specification.negative[0], metric: specification.negative[1], expected: 'hold_or_deny' as const },
      ],
      state: 'design_review_required' as const,
      verified: false as const,
      sourceTested: false as const,
      productionReady: false as const,
      canExecute: false as const,
      canDeploy: false as const,
      addedCapabilities: Object.freeze([] as string[]),
    })
  })
}
