import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { agentSkill, proposeSkillRevision, proposalAfterConsecutiveFailures } from '@/lib/ai/runtime/agent-skill-catalog'
import { createProjectSkillDraft, skillAreas, skillReasons, type ProjectSkillDraft } from '@/lib/ai/runtime/project-skill-creator'
import { projectSkillSignalInbox } from '@/lib/ai/runtime/project-skill-signals'
import { inspectSpecialistRegistry, specialistReadiness } from '@/lib/ai/runtime/specialist-readiness'
import { RoleDesignCoverageBoard } from '@/components/admin/RoleDesignCoverageBoard'
import { explicitGuideProductId } from '@/lib/ai/explicit-guide-product-id'
import { ProductAiGuide } from '@/components/store/ProductAiGuide'
import { invokeAgent, listAgents, listAvailableToolsFn, listRuns } from '@/lib/ai.functions'

export const Route = createFileRoute('/_authenticated/ai-runtime')({
  component: AiRuntimePage,
  head: () => ({ meta: [{ title: 'AI Runtime — MUSLLY' }] }),
  errorComponent: ({ error }) => (
    <div className="p-6 text-red-500">فشل تحميل الصفحة: {(error as Error).message}</div>
  ),
  notFoundComponent: () => <div className="p-6">غير موجود</div>,
})

function AiRuntimePage() {
  const router = useRouter()
  const agentsQ = useQuery({ queryKey: ['air', 'agents'], queryFn: () => listAgents() })
  const toolsQ = useQuery({ queryKey: ['air', 'available-tools'], queryFn: () => listAvailableToolsFn(), enabled: agentsQ.isSuccess })
  const runsQ = useQuery({ queryKey: ['air', 'runs'], queryFn: () => listRuns({ data: { limit: 25 } }) })
  const invoke = useServerFn(invokeAgent)

  const registry = inspectSpecialistRegistry(agentsQ.data)
  const agents = registry.agents
  const roles = specialistReadiness(agentsQ.data, toolsQ.isSuccess ? toolsQ.data : null)
  const runs = runsQ.data ?? []
  const [selected, setSelected] = useState<string>('')
  const [input, setInput] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [publicProductSearch, setPublicProductSearch] = useState(false)
  const [skillProposal, setSkillProposal] = useState<ReturnType<typeof proposeSkillRevision>>(null)

  const [projectDraft, setProjectDraft] = useState<ProjectSkillDraft | null>(null)
  const recentFailures = useRef(new Map<string, number>())

  const currentKey = agents.some((agent) => agent.key === selected) ? selected : (agents[0]?.key ?? '')
  const current = agents.find((a) => a.key === currentKey)
  const usesProductSearch = current?.allowed_tools.includes('search_products')
  const currentRole = roles.find((role) => role.key === currentKey)
  // Metadata is not authorization. Until trusted, scope-bound execution receipts
  // are available, this review console deliberately cannot invoke a live specialist.
  const executionQualified = Boolean(currentRole?.productionReady)

  const mut = useMutation({
    mutationFn: async () => {
      if (!executionQualified) throw new Error('التشغيل الحي غير معتمد من لوحة المراجعة. راجع بوابات النطاق والصلاحية والأدلة.')
      const toolInputs: Record<string, Record<string, unknown>> = {}
      const query = productQuery.trim()
      // A dedicated name search has precedence over the natural-language shortcut.
      const directLookup = /^\s*(?:ابحث|أبحث|بحث)\s+عن\s+([^؟?\n]{2,110})[؟?]?\s*$/u.exec(input)
      if (usesProductSearch && query) {
        toolInputs.search_products = { query, publicOnly: publicProductSearch }
      } else if (usesProductSearch && directLookup) {
        toolInputs.search_products = { query: directLookup[1]!.trim(), publicOnly: true }
      }
      if (!current || !input.trim()) throw new Error('اختر وكيلًا متاحًا واكتب سؤالًا.')
      return invoke({ data: { agentKey: currentKey, input: input.trim(), toolInputs } })
    },
    onError: () => {
      const count = (recentFailures.current.get(currentKey) ?? 0) + 1
      recentFailures.current.set(currentKey, count)
      const suggestion = proposalAfterConsecutiveFailures(currentKey, count)
      if (suggestion) setSkillProposal(suggestion)
      const skillId = agentSkill(currentKey)?.id
      const area = skillId === 'verified-medication-reference' ? 'medicine'
        : skillId === 'customer-inquiry' ? 'customer'
        : skillId === 'inventory-reconciliation' ? 'inventory'
        : skillId === 'executive-evidence-brief' ? 'executive' : 'release'
      if (count === 2) setProjectDraft((previous) => previous ?? createProjectSkillDraft({ area, reason: 'other' }))
    },
    onSuccess: () => {
      recentFailures.current.delete(currentKey)
      runsQ.refetch()
      router.invalidate()
    },
  })

  function selectAgent(key: string, trial = '') {
    if (mut.isPending) return
    setSelected(key)
    setInput(trial)
    setProductQuery('')
    setPublicProductSearch(false)
    setSkillProposal(null)
    mut.reset()
  }

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">🧠 محرك الذكاء الاصطناعي</h1>
        <p className="text-sm text-slate-400">Phase 5 — Agent Runtime، Prompt Registry، Tool Registry</p>
      </header>

      {agentsQ.isLoading && <p className="text-slate-400">جارٍ تحميل الوكلاء...</p>}
      {agentsQ.isError && <p className="text-red-400">فشل التحميل: {(agentsQ.error as Error).message}</p>}

      {agentsQ.isSuccess && (
        <section aria-label="جاهزية الوكلاء المتخصصين" className="space-y-4">
          <div className="rounded-xl border border-amber-300/40 bg-amber-500/10 p-4 text-sm">
            <h2 className="font-semibold">عقود المراجعة لأربعة أدوار متخصصة</h2>
            <p>حالة التسجيل ليست صلاحية تنفيذ. لا يمنح هذا القسم أي صلاحية ولا يثبت تشغيلًا حيًا أو اكتمال المعرفة. الموافقة والنطاق الفعلي يحتاجان دليلًا مستقلًا.</p>
            {!registry.valid && <p role="alert">سجل التسجيلات غير صالح أو متعارض؛ توقف العرض التنفيذي حتى تصحيحه.</p>}
            {registry.valid && <p>التسجيلات الصحيحة: {agents.length}؛ العقود المعرّفة هنا: {roles.length}؛ التشغيل الحي المثبت: 0.</p>}
            {toolsQ.isPending && <p role="status">جارٍ التحقق من سجل الأدوات المعلنة…</p>}
            {toolsQ.isError && <p role="alert">تعذّر قراءة سجل الأدوات؛ لا يعني ذلك عدم وجود الأدوات أو اعتمادها.</p>}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {roles.map((role) => (
              <article key={role.key} className="space-y-3 rounded-xl border border-white/10 p-4 text-sm">
                <h3 className="font-semibold">{role.name}</h3>
                <dl className="grid gap-1">
                  <div><dt className="inline font-semibold">حالة التسجيل: </dt><dd className="inline">{role.status === 'registry_invalid' ? 'السجل متعارض' : role.registered ? 'مسجّل نشط؛ غير مُثبت تشغيليًا' : 'تصميم فقط؛ لا تسجيل مثبت'}</dd></div>
                  <div><dt className="inline font-semibold">اختبارات الدور: </dt><dd className="inline">{role.sourceTested ? 'مثبتة' : 'دليل الاختبار الخاص بالدور غير متاح'}</dd></div>
                  <div><dt className="inline font-semibold">التشغيل الحي: </dt><dd className="inline">{role.runtimeVerified ? 'مثبت' : 'غير مُثبت'}</dd></div>
                </dl>
                <p>المصدر المطلوب: {role.source}</p>
                <ul className="list-disc space-y-1 ps-5">{role.sourceRequirements.map((item) => <li key={item}>{item}</li>)}</ul>
                <p>المهارات: {role.skills.join('، ')}</p>
                <p>الإحالة: {role.handoff}</p>
                <p className="text-amber-200">حدود الدور: {role.forbidden}</p>
                {role.missingTools.length > 0 && <p>أدوات مطلوبة غير معلنة: {role.missingTools.join('، ')}</p>}
                {role.unexpectedTools.length > 0 && <p>أدوات خارج العقد: {role.unexpectedTools.join('، ')}</p>}
                {role.unknownTools.length > 0 && <p>أدوات غير معروفة في السجل: {role.unknownTools.join('، ')}</p>}
                <ul className="space-y-1" aria-label="بوابات إثبات الدور">
                  {role.gates.map((gate) => (
                    <li key={gate.id} className="rounded bg-white/5 p-2">
                      <span className="font-medium">{gate.label}: {gate.status === 'pass' ? 'تطابق وصفي فقط' : gate.status === 'blocked' ? 'محجوب' : 'غير مُثبت'}</span>
                      <p className="text-xs text-slate-300">{gate.requirement}</p>
                    </li>
                  ))}
                </ul>
                <details>
                  <summary className="cursor-pointer font-semibold">معايير الاختبار المطلوبة</summary>
                  <ul className="mt-2 list-disc space-y-1 ps-5">{role.acceptance.map((item) => <li key={item}>{item}</li>)}</ul>
                </details>
                <p className="text-slate-300">{role.openGate}</p>
                {role.registered && (
                  <button type="button" className="min-h-11 rounded-lg border border-white/20 px-3" disabled={mut.isPending}
                    onClick={() => selectAgent(role.key)}>راجع ملف المهارة دون تشغيل</button>
                )}
                {role.key === 'customer_agent' && (
                  <Link to="/request" className="inline-flex min-h-11 items-center rounded-lg border border-white/20 px-3 text-slate-100">
                    افتح نموذج التواصل مع فريق الصيدلية
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      <RoleDesignCoverageBoard registrations={agentsQ.isSuccess ? agentsQ.data : null} />
      {agentsQ.isSuccess && <ProjectSkillCreator draft={projectDraft} onDraft={setProjectDraft} />}

      <section className="grid lg:grid-cols-2 gap-6">
        <div id="agent-run" className="scroll-mt-24 rounded-2xl bg-white/5 backdrop-blur border border-white/10 p-5 space-y-4">
          <h2 className="text-lg font-semibold">مراجعة ملف الوكيل</h2>
          <p role="status" className="text-sm text-amber-200">التشغيل من هذه اللوحة محجوب حتى توافر دليل صلاحية ونطاق وموافقة موثوق. لا تتغير صلاحيات الخادم.</p>
          {current && !currentRole && <p role="alert" className="text-sm text-amber-200">هذا التسجيل لا يرتبط بعقد متخصص مراجع في هذه اللوحة.</p>}

          <label className="block space-y-2">
            <span className="text-sm text-slate-300">الوكيل</span>
            <select
              value={currentKey}
              disabled={mut.isPending || agents.length === 0}
              onChange={(e) => selectAgent(e.target.value)}
              className="w-full rounded-lg bg-slate-800/70 border border-white/10 px-3 py-2"
            >
              {agents.map((a) => (
                <option key={a.key} value={a.key}>{a.display_name}</option>
              ))}
            </select>
            {current?.description && <p className="text-xs text-slate-400">{current.description}</p>}
            {current && (
              <p className="text-xs text-slate-500">
                الأدوات المسموحة: {current.allowed_tools.join('، ') || 'لا شيء'}
              </p>
            )}
          </label>

          {agentSkill(currentKey) && (
            <section className="space-y-2 rounded-xl border border-white/10 p-3" aria-label="مهارة الوكيل">
              <p className="text-sm">{agentSkill(currentKey)?.purpose}</p>
              <label className="block text-xs text-slate-300">
                إنشاء مسودة تطوير للمهارة
                <select
                  value=""
                  onChange={(e) => setSkillProposal(proposeSkillRevision(currentKey, e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800/70 px-3 py-2"
                >
                  <option value="" disabled>اختر المشكلة التي تكررت</option>
                  <option value="missing_source">غياب مصدر</option>
                  <option value="unknown_outcome">نتيجة غير محسومة</option>
                  <option value="access_denied">رفض صلاحية</option>
                  <option value="field_mismatch">اختلاف حقول</option>
                </select>
              </label>
              {skillProposal && skillProposal.profileId === agentSkill(currentKey)?.id && (
                <div role="status" className="space-y-1 text-xs text-slate-300">
                  <p>مسودة للمراجعة فقط. لم تُثبت ولم تتغير صلاحيات الوكيل.</p>
                  <p>{skillProposal.rule}</p>
                  <ul className="list-disc ps-4">{skillProposal.tests.map((check) => <li key={check}>{check}</li>)}</ul>
                </div>
              )}
            </section>
          )}

          {usesProductSearch && (
            <fieldset className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={publicProductSearch} onChange={(e) => setPublicProductSearch(e.target.checked)} />
                البحث في أسماء أصناف المتجر العام (لا يشمل المخزون)
              </label>
              <label className="block space-y-2">
              <span className="text-sm text-slate-300">بحث منتج (اختياري)</span>
              <input
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="اسم المنتج..."
                className="w-full rounded-lg bg-slate-800/70 border border-white/10 px-3 py-2"
              />
              </label>
            </fieldset>
          )}

          {agentSkill(currentKey)?.id === 'verified-medication-reference' && <ExplicitMedicationGuide key={currentKey} />}

          <label className="block space-y-2">
            <span className="text-sm text-slate-300">السؤال / التعليمات</span>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={5}
              placeholder="اكتب سؤالك للوكيل..."
              className="w-full rounded-lg bg-slate-800/70 border border-white/10 px-3 py-2"
            />
          </label>

          <button
            onClick={() => mut.mutate()}
            disabled={!executionQualified || !current || !input.trim() || mut.isPending}
            className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold py-2.5 transition"
          >
            {mut.isPending ? 'جارٍ التشغيل...' : executionQualified ? 'تشغيل الوكيل' : 'التشغيل الحي غير معتمد'}
          </button>

          {mut.isError && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 p-3 text-sm">
              {(mut.error as Error).message}
            </div>
          )}

          {mut.data && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-2">
              <div className="text-xs text-emerald-300">
                Run {mut.data.runId.slice(0, 8)} • {mut.data.latencyMs}ms
                {mut.data.totalTokens ? ` • ${mut.data.totalTokens} tok` : ''}
                {mut.data.toolsUsed.length > 0 && ` • أدوات: ${mut.data.toolsUsed.join(', ')}`}
              </div>
              <pre className="whitespace-pre-wrap text-sm text-slate-100">{mut.data.output}</pre>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white/5 backdrop-blur border border-white/10 p-5 space-y-3">
          <h2 className="text-lg font-semibold">آخر التشغيلات</h2>
          <div className="max-h-[600px] overflow-y-auto space-y-2">
            {runsQ.isPending && <p role="status" className="text-sm text-slate-400">جارٍ قراءة سجل التشغيلات…</p>}
            {runsQ.isError && <p role="alert" className="text-sm text-amber-300">تعذرت قراءة سجل التشغيلات. لا يعني ذلك أن السجل فارغ.</p>}
            {runsQ.isSuccess && runs.length === 0 && <p className="text-sm text-slate-400">لا توجد تشغيلات بعد</p>}
            {runs.map((r) => (
              <details key={r.id} className="rounded-lg bg-slate-800/40 border border-white/5 p-3">
                <summary className="cursor-pointer flex items-center justify-between text-sm">
                  <span className="font-medium">{r.agent_key}</span>
                  <span className={`text-xs ${r.status === 'success' ? 'text-emerald-400' : r.status === 'error' ? 'text-red-400' : 'text-amber-400'}`}>
                    {r.status} • {new Date(r.created_at).toLocaleString('ar-EG')}
                  </span>
                </summary>
                <div className="mt-2 space-y-2 text-xs text-slate-300">
                  <div><span className="text-slate-500">Input:</span> {r.input}</div>
                  {r.output && <div className="whitespace-pre-wrap"><span className="text-slate-500">Output:</span> {r.output}</div>}
                  {r.error_message && <div className="text-red-300">Error: {r.error_message}</div>}
                  <div className="text-slate-500">
                    {r.model} • {r.latency_ms ?? '?'}ms • {r.total_tokens ?? '?'} tok
                    {r.tools_used?.length ? ` • tools: ${r.tools_used.join(', ')}` : ''}
                  </div>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}


function ProjectSkillCreator({ draft, onDraft }: {
  draft: ProjectSkillDraft | null
  onDraft: (value: ProjectSkillDraft | null) => void
}) {
  const id = useId()
  const [area, setArea] = useState('medicine')
  const [reason, setReason] = useState('missing_source')
  const suggestions = useSyncExternalStore(
    projectSkillSignalInbox.subscribe,
    projectSkillSignalInbox.getSnapshot,
    projectSkillSignalInbox.getServerSnapshot,
  )
  return (
    <section aria-labelledby={id} className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
      <h2 id={id} className="text-lg font-semibold">Skill Creator | صانع المهارات</h2>
      <p className="text-sm text-slate-300">يُعد مسودة مراجعة قابلة للاختبار. لا يحفظ سجلات ولا يشغّل أو ينشر المهارة.</p>
      <div className="flex flex-wrap gap-3">
        <label className="space-y-1 text-sm">
          <span className="block">القسم</span>
          <select className="rounded border border-white/10 bg-slate-800 p-2" value={area} onChange={(event) => setArea(event.target.value)}>
            {Object.entries(skillAreas).map(([key, info]) => <option key={key} value={key}>{info.label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">نوع المشكلة</span>
          <select className="rounded border border-white/10 bg-slate-800 p-2" value={reason} onChange={(event) => setReason(event.target.value)}>
            {Object.entries(skillReasons).map(([key, info]) => <option key={key} value={key}>{info.label}</option>)}
          </select>
        </label>
        <button type="button" className="self-end rounded bg-emerald-400 px-3 py-2 font-semibold text-slate-950" onClick={() => onDraft(createProjectSkillDraft({ area, reason }))}>
          جهّز مسودة مهارة
        </button>
      </div>
      {suggestions.length > 0 && (
        <ul className="space-y-2" aria-label="إشارات الأعطال المتكررة في هذه الجلسة">
          {suggestions.map((suggestion) => (
            <li key={suggestion.draft.key} className="flex flex-wrap items-center gap-3 text-sm">
              <span>{suggestion.draft.label}: {skillReasons[suggestion.draft.reason].label} ({suggestion.occurrences})</span>
              <button type="button" className="rounded border border-white/10 px-3 py-1" onClick={() => onDraft(suggestion.draft)}>راجع المسودة</button>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <div role="status" className="space-y-2 rounded border border-white/10 p-3 text-sm">
          <p className="font-bold">{draft.label}: {skillReasons[draft.reason].label} | تنتظر المراجعة</p>
          <p>{draft.rule}</p>
          <p>النطاق: {draft.permittedScope}</p>
          <ul className="list-disc ps-5">{draft.tests.map((test) => <li key={test}>{test}</li>)}</ul>
          <p>الإصدار الحالي لا يتغير. المسودة موجودة في هذه الصفحة فقط.</p>
        </div>
      )}
    </section>
  )
}


function ExplicitMedicationGuide() {
  const [productLink, setProductLink] = useState('')
  const [confirmedId, setConfirmedId] = useState<string | null>(null)
  const validId = explicitGuideProductId(productLink)
  return (
    <section aria-label="اختيار عبوة للتحقق من الدليل" className="space-y-2 rounded-xl border border-white/10 p-3">
      <label className="block text-sm">
        رابط بطاقة الصنف أو معرّفها
        <input dir="ltr" value={productLink} maxLength={200} className="mt-1 w-full rounded bg-slate-800 p-2"
          onChange={(event) => { setProductLink(event.target.value); setConfirmedId(null) }} />
      </label>
      <p className="text-xs text-slate-300">اختر بطاقة بعينها بعد مطابقة العبوة. يعرض هذا القسم الدليل المراجع دون توليد جرعة أو بديل.</p>
      <button type="button" className="rounded border border-white/10 px-3 py-2 disabled:opacity-50"
        disabled={!validId} onClick={() => setConfirmedId(validId)}>تحقق من الدليل المراجع</button>
      {confirmedId && <ProductAiGuide key={confirmedId} productId={confirmedId} canMatch showReviewNotice />}
    </section>
  )
}
