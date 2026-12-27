import { roleDesignCoverage, roleRegistrySnapshot } from '@/lib/ai/runtime/role-design-coverage'

const registrationLabels = {
  registered_metadata: 'تسجيل نشط ظاهر بالمفتاح المطابق؛ ليس إثبات تشغيل',
  exact_not_registered: 'عقد معروف؛ لا تسجيل نشط مثبت في الكشف الحالي',
  registry_unverified: 'تعذر إثبات التسجيل الحالي أو السجل متعارض',
  not_mapped: 'دور تصميمي؛ لا ربط تشغيل معتمد',
} as const

export function RoleDesignCoverageBoard({ registrations }: { registrations: unknown }) {
  const rows = roleDesignCoverage(registrations)
  const historicalCount = rows.filter((row) => row.historicalRegistered).length
  const currentCount = rows.filter((row) => row.registration === 'registered_metadata').length
  const registrationUnverified = rows.some((row) => row.registration === 'registry_unverified')
  return (
    <section aria-label="تغطية تصميم أدوار الذكاء الاصطناعي" className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm">
      <h2 className="text-lg font-semibold">مكتبة عقود المهارات لجميع الأدوار</h2>
      <p>{rows.length} دورًا في سجل التصميم، منها {historicalCount} ارتباطات تسجيل تاريخية في {roleRegistrySnapshot.asOf}. هذه ليست أعداد وكلاء عاملين.</p>
      <p>{registrationUnverified ? 'حالة التسجيل الحالية غير متحققة؛ لا يمكن إحصاء المطابقات.' : `مطابقات تسجيل ظاهرة حاليًا: ${currentCount} ضمن العقود المعروفة فقط.`} التشغيل الحي والمهارات المثبتة لا يُستنتجان من هذه القائمة.</p>
      <p className="text-amber-200">المعايير التالية خطط قبول للمراجعة، وليست اختبارات منفذة أو صلاحيات أو مهارات منشورة.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((row) => (
          <details key={row.id} className="rounded-xl border border-white/10 p-3">
            <summary className="cursor-pointer font-medium">{row.id}. {row.label} <span dir="ltr" className="text-xs text-slate-400">({row.role})</span></summary>
            <div className="mt-3 space-y-2">
              <p>{registrationLabels[row.registration]}</p>
              <p>مسار المصدر المرشح: <span dir="ltr" className="break-all text-xs">{row.sourceCandidate ?? 'لا مسار مصدر محدد بعد'}</span>. لا يُثبت المسار التنفيذ.</p>
              <p>مجال Skill Creator: {row.areaPolicy.label} | نطاقه: {row.areaPolicy.scope}</p>
              {row.profileReferenceId && <p>مرجع سياسة مهارة موجودة (ليس ربط تشغيل): <span dir="ltr">{row.profileReferenceId}</span></p>}
              <p>المصادر المطلوبة:</p>
              <ul className="list-disc ps-5">{row.sourceRequirements.map((source) => <li key={source}>{source}</li>)}</ul>
              <p>المهارات: {row.skills.join('، ')}</p>
              <p>الإحالة للمراجعة: {row.handoff}</p>
              <ul className="space-y-2" aria-label="سيناريوهات القبول المطلوبة">
                {row.acceptance.map((criterion) => (
                  <li key={criterion.id} className="rounded-lg bg-white/5 p-2">
                    <p className="font-medium">{criterion.expected === 'ready_to_review' ? 'حالة إيجابية للمراجعة' : 'حالة رفض أو تعليق'}</p>
                    <p>{criterion.scenario}</p>
                    <p>معيار القياس: {criterion.metric}</p>
                    <p className="text-xs text-slate-300">لم يثبت تنفيذ هذا الاختبار.</p>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
