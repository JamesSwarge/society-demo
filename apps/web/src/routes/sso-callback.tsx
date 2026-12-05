import { createFileRoute } from '@tanstack/react-router'
import { AuthenticateWithRedirectCallback } from '@clerk/tanstack-react-start'

import { AuthLoading, AuthShell } from '@/components/auth-shell'
import { CLERK_ENABLED } from '@/components/auth-controls'
import { AFTER_AUTH_URL } from '@/components/google-auth'

// Google sends the browser back here; Clerk finishes the sign-in (or sign-up) and moves on.
export const Route = createFileRoute('/sso-callback')({ ssr: false, component: SsoCallback })

function SsoCallback() {
  return (
    <AuthShell>
      <AuthLoading text="Finishing sign-in..." />
      {CLERK_ENABLED && (
        <AuthenticateWithRedirectCallback
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl={AFTER_AUTH_URL}
          signUpFallbackRedirectUrl={AFTER_AUTH_URL}
        />
      )}
    </AuthShell>
  )
}
