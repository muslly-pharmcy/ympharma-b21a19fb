import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ControlTowerShell, GlassCard } from '@/components/admin/ControlTowerShell'
import { LegacyAiHealthNotice } from '@/components/admin/LegacyAiHealthNotice'
import { getAiHealth } from '@/lib/ai/ai-health.functions'

export const Route = createFileRoute('/_authenticated/control-tower/ai-health')({
  head: () => ({
    meta: [
      { title: 'صحة الذكاء الاصطناعي — الإدارة المركزية' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AiHealthPage,
})
function AiHealthPage() {
  const {data,isLoading,isError} = useQuery({
    queryKey: ['ai-health-scope-status',24],
    queryFn: () => getAiHealth({data:{hours:24}}),
    retry:false,
  })
  return (
    <ControlTowerShell title="صحة الذكاء الاصطناعي" subtitle="حالة إتاحة مؤشرات الرصد">
      <GlassCard><LegacyAiHealthNotice data={data} isLoading={isLoading} isError={isError}/></GlassCard>
    </ControlTowerShell>
  )
}
