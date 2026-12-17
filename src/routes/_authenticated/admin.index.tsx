import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Boxes, ClipboardList, Cpu, FileBarChart, Image, Megaphone, PackagePlus, Pill, Store } from 'lucide-react'
import { ControlTowerShell, GlassCard } from '@/components/admin/ControlTowerShell'

export const Route = createFileRoute('/_authenticated/admin/')({
  head: () => ({ meta: [
    { title: 'دليل أدوات الإدارة — صيدلية المصلي' },
    { name: 'robots', content: 'noindex, nofollow, noarchive' },
  ] }),
  component: AdminShortcutDirectory,
})

const GROUPS = [
  { id: 'commerce', title: 'إدارة المتجر والطلبات', cards: [
    { to: '/admin-storefront', title: 'واجهة المتجر', description: 'الأقسام وصور البطاقات وترتيب العرض', icon: Store },
    { to: '/admin-image-queue', title: 'طابور الصور', description: 'متابعة صور المنتجات ومراجعتها', icon: Image },
    { to: '/admin-inventory', title: 'المخزون', description: 'عرض أرصدة الأصناف وإدارة المخزون', icon: Boxes },
    { to: '/admin-orders', title: 'الطلبات', description: 'متابعة الطلبات وحالاتها', icon: ClipboardList },
    { to: '/admin-reorder', title: 'إعادة التوريد', description: 'مراجعة الأصناف المقترح توريدها', icon: PackagePlus },
  ] },
  { id: 'intelligence', title: 'الذكاء الاصطناعي والتقارير', cards: [
    { to: '/admin/kernel-evolution', title: 'تطوير المحرك', description: 'مراجعة تطور محرك الذكاء', icon: Cpu },
    { to: '/admin/medication-inspector', title: 'مفتش الأدوية', description: 'مراجعة بيانات الأصناف الدوائية', icon: Pill },
    { to: '/admin/phoenix-report', title: 'تقرير فينيكس', description: 'عرض تقرير الحالة والفحوص', icon: FileBarChart },
  ] },
  { id: 'marketing', title: 'التسويق والمحتوى', cards: [
    { to: '/marketing/social-assistant', title: 'مساعد المحتوى الاجتماعي', description: 'إعداد مسودات المنشورات ومراجعتها', icon: Megaphone },
  ] },
] as const

function AdminShortcutDirectory() {
  return (
    <ControlTowerShell
      title="دليل أدوات الإدارة"
      subtitle="كل أدوات العمل في مكان واحد. فتح أي بطاقة ينقلك إلى صفحتها الأصلية ولا يغيّر صلاحياتها."
    >
      <div className="space-y-8">
        {GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`tools-${group.id}`}>
            <h2 id={`tools-${group.id}`} className="mb-3 text-lg font-semibold text-slate-100">{group.title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.cards.map(({ to, icon: Icon, title, description }) => (
                <li key={to}>
                  <Link to={to} className="group block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                    <GlassCard className="flex h-full min-h-24 items-start gap-3 p-4 transition group-hover:border-emerald-400/40">
                      <span className="shrink-0 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-2 text-emerald-200">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-white">{title}</span>
                        <span className="mt-1 block text-sm text-slate-300">{description}</span>
                      </span>
                      <ArrowLeft className="mt-2 h-4 w-4 shrink-0 text-slate-400 group-hover:text-emerald-200" aria-hidden="true" />
                    </GlassCard>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </ControlTowerShell>
  )
}
