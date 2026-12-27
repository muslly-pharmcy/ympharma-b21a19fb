export function LegacyReportNotice({ loading, held, kind }: {
  loading: boolean
  held: boolean
  kind: 'health' | 'report'
}) {
  if (loading) return <p role="status">جارٍ التحقق من الحالة…</p>
  if (!held) return <p role="alert">تعذّر التحقق من الحالة. لا تتوفر نتائج معتمدة الآن.</p>
  return (
    <p role="status" className="rounded-xl border border-amber-500/40 p-3 text-sm">
      {kind === 'health'
        ? 'مؤشرات صحة الوحدات غير معتمدة حتى التحقق من نطاق المنشأة واكتمال القياسات. لا تعني الحالة أن الوحدات سليمة أو متوقفة.'
        : 'إنشاء التقرير التنفيذي وإرساله وأرشفته معلّقة حتى اعتماد نطاق المنشأة ومصادر الأرقام ووجهة الاستلام. لم يُنشأ تقرير ولم يُرسل بريد أو ملخص واتساب.'}
    </p>
  )
}
