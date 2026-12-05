import { useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useAuth } from '@clerk/tanstack-react-start'
import { useSignIn, useSignUp } from '@clerk/tanstack-react-start/legacy'

import { CLERK_ENABLED } from '@/components/auth-controls'
import { AuthNotConfigured, GoogleButton } from '@/components/auth-shell'

export const AFTER_AUTH_URL = '/app'
const CALLBACK_URL = '/sso-callback'

function errorText(err: unknown): string {
  const first = (err as { errors?: { longMessage?: string; message?: string }[] })?.errors?.[0]
  return first?.longMessage ?? first?.message ?? (err instanceof Error ? err.message : 'Something went wrong. Please try again.')
}

// Google is the only way in: there is no email or password form.
export function GoogleAuth({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const label = mode === 'sign-in' ? 'Continue with Google' : 'Sign up with Google'
  if (!CLERK_ENABLED) {
    return (
      <>
        <GoogleButton label={label} disabled />
        <AuthNotConfigured />
      </>
    )
  }
  return <ClerkGoogleAuth mode={mode} label={label} />
}

function ClerkGoogleAuth({ mode, label }: { mode: 'sign-in' | 'sign-up'; label: string }) {
  const { isLoaded: authLoaded, isSignedIn } = useAuth()
  const signIn = useSignIn()
  const signUp = useSignUp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (authLoaded && isSignedIn) return <Navigate to={AFTER_AUTH_URL} />

  const start = async () => {
    setError(null)
    setBusy(true)
    try {
      const params = { strategy: 'oauth_google' as const, redirectUrl: CALLBACK_URL, redirectUrlComplete: AFTER_AUTH_URL }
      if (mode === 'sign-in') await signIn.signIn?.authenticateWithRedirect(params)
      else await signUp.signUp?.authenticateWithRedirect(params)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const ready = mode === 'sign-in' ? signIn.isLoaded : signUp.isLoaded
  return (
    <>
      <GoogleButton label={label} onClick={start} loading={busy} disabled={!ready} />
      {error && <p role="alert" className="text-destructive mt-3 text-sm">{error}</p>}
    </>
  )
}
