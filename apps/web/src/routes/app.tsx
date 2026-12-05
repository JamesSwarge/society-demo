import { createFileRoute, Navigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { apiClient } from '@/lib/api'
import { AuthLoading, AuthShell } from '@/components/auth-shell'
import { RequireSignIn } from '@/components/auth-controls'

// Landing spot after sign-in: the secretary goes to the dashboard, members to their portal.
export const Route = createFileRoute('/app')({ ssr: false, component: AfterSignIn })

function AfterSignIn() {
  return (
    <RequireSignIn>
      <RouteByRole />
    </RequireSignIn>
  )
}

function RouteByRole() {
  const me = useQuery({ queryKey: ['me'], queryFn: apiClient.getMe, retry: 2 })
  if (me.isLoading) {
    return (
      <AuthShell>
        <AuthLoading text="Opening your account..." />
      </AuthShell>
    )
  }
  return <Navigate to={me.data?.role === 'ADMIN' ? '/admin' : '/member'} replace />
}
