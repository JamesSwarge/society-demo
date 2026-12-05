import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  Building2,
  Car,
  Clock,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Megaphone,
  Receipt,
  ShieldCheck,
  Wallet,
  SquareParking,
  Ticket,
  TrendingUp,
  Users,
  UserCheck,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { FileCheck, Table2 } from 'lucide-react'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { apiClient } from '../lib/api'
import { AuthControls, CLERK_ENABLED, RequireSignIn } from '@/components/auth-controls'
import { Badge } from '@/components/ui/badge'
import { ThemeToggle } from '@/components/theme-toggle'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useDashboardPath } from '@/lib/dashboard-path'

export const Route = createFileRoute('/admin')({ component: AdminLayout })

type NavItem = { to: string; tKey?: string; label?: string; icon: LucideIcon }

// Bhavik Riverside uses only the payment-tracking parts. The other modules
// (visitors, guards, house help, parking...) still exist at their URLs and in
// the demo; they are just not in the menu.
const SOCIETY_NAV: NavItem[] = [
  { to: '/admin', tKey: 'nav.overview', icon: LayoutDashboard },
  { to: '/admin/proofs', label: 'Payment proofs', icon: FileCheck },
  { to: '/admin/payment-register', label: 'Payment report', icon: Table2 },
  { to: '/admin/residents', label: 'Members', icon: Users },
  { to: '/admin/apartments', label: 'Flats', icon: Building2 },
  { to: '/admin/billing', tKey: 'nav.billing', icon: Receipt },
  { to: '/admin/expenses', tKey: 'nav.expenses', icon: Wallet },
  { to: '/admin/reports', tKey: 'nav.reports', icon: BarChart3 },
  { to: '/admin/notices', tKey: 'nav.notices', icon: Megaphone },
  { to: '/admin/society', tKey: 'nav.society', icon: Home },
]

const NAV: NavItem[] = [
  { to: '/admin', tKey: 'nav.overview', icon: LayoutDashboard },
  { to: '/admin/society', tKey: 'nav.society', icon: Home },
  { to: '/admin/apartments', tKey: 'nav.apartments', icon: Building2 },
  { to: '/admin/residents', tKey: 'nav.residents', icon: Users },
  { to: '/admin/guards', tKey: 'nav.guards', icon: ShieldCheck },
  { to: '/admin/duty', tKey: 'nav.duty', icon: Clock },
  { to: '/admin/house-help', tKey: 'nav.houseHelp', icon: HeartHandshake },
  { to: '/admin/vehicles', tKey: 'nav.vehicles', icon: Car },
  { to: '/admin/parking', tKey: 'nav.parking', icon: SquareParking },
  { to: '/admin/visitors', tKey: 'nav.visitors', icon: UserCheck },
  { to: '/admin/pre-approvals', tKey: 'nav.preApprovals', icon: Ticket },
  { to: '/admin/tickets', tKey: 'nav.tickets', icon: Wrench },
  { to: '/admin/billing', tKey: 'nav.billing', icon: Receipt },
  { to: '/admin/expenses', tKey: 'nav.expenses', icon: Wallet },
  { to: '/admin/reports', tKey: 'nav.reports', icon: BarChart3 },
  { to: '/admin/analytics', tKey: 'nav.analytics', icon: TrendingUp },
  { to: '/admin/notices', tKey: 'nav.notices', icon: Megaphone },
]

// Only the admin (secretary) may use the dashboard; members are sent to their portal.
function AdminGate() {
  const me = useQuery({ queryKey: ['me'], queryFn: apiClient.getMe, retry: 1 })
  if (me.isLoading) return <p className="text-muted-foreground text-sm">Loading...</p>
  if (me.isError || !me.data) {
    return (
      <div className="max-w-md space-y-2 text-sm">
        <h1 className="text-xl font-semibold">Could not load your account</h1>
        <p className="text-muted-foreground">The portal server did not respond. Refresh in a minute; if it keeps happening, check the API is running.</p>
      </div>
    )
  }
  if (me.data.role !== 'ADMIN') {
    return (
      <div className="max-w-md space-y-2 text-sm">
        <h1 className="text-xl font-semibold">This page is for the secretary</h1>
        <p className="text-muted-foreground">You can upload payment proofs and see the payment report on the member portal.</p>
        <Link to="/member" className="text-primary underline">Go to the member portal</Link>
      </div>
    )
  }
  return <Outlet />
}

export function AdminLayout() {
  const dashboardPath = useDashboardPath()
  const demo = dashboardPath('/admin') === '/demo'
  const health = useQuery({ queryKey: ['health'], queryFn: apiClient.health, retry: false })
  const { t } = useT()
  const nav = demo ? NAV : SOCIETY_NAV
  const label = (item: NavItem) => item.label ?? t(item.tKey!)

  return (
    <div className="bg-background text-foreground min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-7xl">
        <aside className="bg-card hidden w-60 shrink-0 flex-col border-r p-4 md:flex">
          <a href="/" className="mb-6 flex items-center gap-2 px-2">
            <span className="text-lg font-bold tracking-tight">
              {demo ? <>Open<span className="text-cyan-500 dark:text-cyan-400">Society</span></> : BHAVIK_RIVERSIDE.name}
            </span>
          </a>
          <nav className="flex flex-col gap-1">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={dashboardPath(item.to)}
                activeOptions={{ exact: item.to === '/admin' }}
                className={cn(
                  'text-muted-foreground hover:bg-accent hover:text-accent-foreground flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                )}
                activeProps={{ className: 'bg-accent text-accent-foreground' }}
              >
                <item.icon className="size-4" />
                {label(item)}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-3 border-b px-6 py-3">
            <nav className="flex gap-1 overflow-x-auto md:hidden">
              {nav.map((item) => (
                <Link
                  key={item.to}
                  to={dashboardPath(item.to)}
                  activeOptions={{ exact: item.to === '/admin' }}
                  className="text-muted-foreground rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap"
                  activeProps={{ className: 'text-foreground' }}
                >
                  {label(item)}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-3">
              {demo ? <Badge>{t('demo.badge')}</Badge> : <Badge variant={health.isSuccess ? 'default' : 'destructive'}>
                {t('header.api')}{' '}
                {health.isLoading ? '…' : health.isSuccess ? t('header.apiOnline') : t('header.apiOffline')}
              </Badge>}
              <LanguageSwitcher />
              {CLERK_ENABLED && !demo && <AuthControls />}
              <ThemeToggle />
            </div>
          </header>

          <main className="flex-1 p-6">
            {demo ? <Outlet /> : <RequireSignIn><AdminGate /></RequireSignIn>}
          </main>
        </div>
      </div>
    </div>
  )
}
