import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { SignInButton, useAuth } from '@clerk/tanstack-react-start'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { apiClient } from '@/lib/api'
import { AuthControls, CLERK_ENABLED } from '@/components/auth-controls'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export const Route = createFileRoute('/member')({ component: MemberLayout })

const NAV = [
  { to: '/member', label: 'My payments' },
  { to: '/member/report', label: 'Payment report' },
] as const

function MemberLayout() {
  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <a href="/" className="text-lg font-bold tracking-tight">{BHAVIK_RIVERSIDE.name}</a>
          <nav className="flex gap-1">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: true }} className="text-muted-foreground rounded-md px-3 py-1.5 text-sm font-medium" activeProps={{ className: 'bg-accent text-accent-foreground' }}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {CLERK_ENABLED && <AuthControls />}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {CLERK_ENABLED ? <SignedInGate><MemberGate /></SignedInGate> : <MemberGate />}
      </main>
    </div>
  )
}

function SignedInGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) return <p className="text-muted-foreground text-sm">Loading...</p>
  if (!isSignedIn) {
    return (
      <Notice title="Sign in to continue">
        <p>Use your Gmail account to sign in.</p>
        <SignInButton mode="modal"><Button className="mt-3">Sign in with Google</Button></SignInButton>
      </Notice>
    )
  }
  return <>{children}</>
}

// Members see their pages only once the secretary approves them and links a flat.
function MemberGate() {
  const me = useQuery({ queryKey: ['me'], queryFn: apiClient.getMe, retry: 2 })
  if (me.isLoading) return <p className="text-muted-foreground text-sm">Loading...</p>
  if (me.isError || !me.data) {
    return (
      <Notice title="Setting up your account">
        <p>Your sign-in worked, but your account is not ready yet. Wait a minute and refresh this page.</p>
      </Notice>
    )
  }
  if (me.data.role !== 'ADMIN' && me.data.status !== 'APPROVED') {
    return (
      <Notice title="Waiting for approval">
        <p>Thanks for signing up, {me.data.name}. The secretary needs to approve your account and link it to your flat.</p>
        <p className="mt-2">Message the secretary on WhatsApp with your flat number so they can approve you.</p>
      </Notice>
    )
  }
  return (
    <>
      {me.data.role === 'ADMIN' && (
        <p className="text-muted-foreground mb-4 text-sm">
          You are the admin. <Link to="/admin" className="text-primary underline">Open the admin dashboard</Link>
        </p>
      )}
      <Outlet />
    </>
  )
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <CardContent className="pt-6 text-sm">
        <h1 className="mb-2 text-xl font-semibold">{title}</h1>
        {children}
      </CardContent>
    </Card>
  )
}
