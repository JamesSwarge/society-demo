import { createFileRoute, Link } from '@tanstack/react-router'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { AuthFinePrint, AuthHeading, AuthShell } from '@/components/auth-shell'
import { GoogleAuth } from '@/components/google-auth'

export const Route = createFileRoute('/sign-in')({
  ssr: false,
  component: SignInPage,
  head: () => ({ meta: [{ title: `Sign in | ${BHAVIK_RIVERSIDE.name}` }] }),
})

function SignInPage() {
  return (
    <AuthShell>
      <AuthHeading title="Welcome back" subtitle={`Sign in to the ${BHAVIK_RIVERSIDE.name} portal with the Google account you registered with.`} />
      <GoogleAuth mode="sign-in" />
      <AuthFinePrint />
      <p className="text-muted-foreground mt-8 border-t pt-6 text-center text-sm">
        New to the portal?{' '}
        <Link to="/sign-up" className="text-foreground font-medium underline-offset-4 hover:underline">Create a member account</Link>
      </p>
    </AuthShell>
  )
}
