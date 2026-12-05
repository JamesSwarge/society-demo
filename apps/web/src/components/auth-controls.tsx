import { Link, Navigate } from '@tanstack/react-router'
import { UserButton, useAuth } from '@clerk/tanstack-react-start'
import { Loader2 } from 'lucide-react'
import { useT } from '@/lib/i18n'

// True when a Clerk publishable key is configured. Callers gate mounting
// <AuthControls /> on this so Clerk hooks only run inside <ClerkProvider>.
export const CLERK_ENABLED = !!import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

export function AuthControls() {
  const { isLoaded, isSignedIn } = useAuth()
  const { t } = useT()
  if (!isLoaded) return null
  return isSignedIn ? (
    <UserButton />
  ) : (
    <Link to="/sign-in" className="border-input hover:bg-accent rounded-md border px-3 py-1.5 text-sm font-medium transition-colors">
      {t('auth.signIn')}
    </Link>
  )
}

// Sends signed-out visitors to the sign-in page. Without Clerk (local dev)
// the API's x-user-id fallback identifies the user, so children render as-is.
export function RequireSignIn({ children }: { children: React.ReactNode }) {
  if (!CLERK_ENABLED) return <>{children}</>
  return <ClerkRequireSignIn>{children}</ClerkRequireSignIn>
}

function ClerkRequireSignIn({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) return <Loader2 className="text-muted-foreground mx-auto mt-16 size-6 animate-spin" />
  if (!isSignedIn) return <Navigate to="/sign-in" replace />
  return <>{children}</>
}
