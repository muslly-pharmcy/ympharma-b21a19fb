// These are engineering/review contracts, not registrations or grants.
export const specialistContracts = [
  {
    key: 'pharmacy_assistant', name: 'وكيل دليل الدواء',
    source: 'هوية العبوة + النشرة المحلية المراجعة + تعاميم الهيئة الموثقة',
    skills: ['مطابقة العبوة', 'استرجاع مقطع معتمد', 'تحويل للصيدلي'],
    tools: ['search_products'],
    openGate: 'مراجعة عبوات فعلية قبل إثبات التغطية الدوائية.',
  },
  {
    key: 'customer_agent', name: 'وكيل خدمة العملاء',
    source: 'سياسات الفروع والتوصيل ومصدر حالة الطلب المخوّل',
    skills: ['فهم الاستفسار', 'التحقق من ملكية الطلب', 'إحالة للموظف'],
    tools: [],
    openGate: 'أداة قراءة حالة الطلب والتحويل لم تُعتمد؛ لا تشغيل واتساب.',
  },
  {
    key: 'inventory_analyst', name: 'وكيل المخزون والمشتريات',
    source: 'المصدر المعتمد للمخزون الفعلي حسب الفرع والوحدة ووقت القياس',
    skills: ['انخفاض المخزون', 'مراجعة الصلاحية', 'مسودة طلب إعادة التوريد'],
    tools: ['list_low_stock', 'list_expiring_soon'],
    openGate: 'يجب التحقق من نطاق الفرع ومصدر الرصيد قبل اقتراح شراء.',
  },
  {
    key: 'executive_assistant', name: 'الوكيل التنفيذي',
    source: 'إجماليات التشغيل المصرح بها، مع الفترة ومصدر المؤشر',
    skills: ['ملخص موثق', 'تصنيف الاستثناء', 'تحديد المراجع المسؤول'],
    tools: ['ops_snapshot'],
    openGate: 'يجب التحقق من اكتمال المؤشرات وعدم عرض خطأ القراءة كصفر.',
  },
] as const

type Registration = { key: string; allowed_tools: readonly string[] }

export function specialistReadiness(registrations: readonly Registration[]) {
  return specialistContracts.map((contract) => {
    const entry = registrations.find(({ key }) => key === contract.key)
    const registered = Boolean(entry)
    const missingTools = contract.tools.filter((tool) => !entry?.allowed_tools.includes(tool))
    return {
      ...contract,
      registered,
      missingTools,
      runtimeVerified: false as const,
      productionReady: false as const,
      status: registered ? 'registered_not_verified' as const : 'design_only' as const,
    }
  })
}
