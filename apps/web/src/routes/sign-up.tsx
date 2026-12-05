import { createFileRoute, Link } from '@tanstack/react-router'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { AuthFinePrint, AuthHeading, AuthShell } from '@/components/auth-shell'
import { GoogleAuth } from '@/components/google-auth'

export const Route = createFileRoute('/sign-up')({
  ssr: false,
  component: SignUpPage,
  head: () => ({ meta: [{ title: `Create account | ${BHAVIK_RIVERSIDE.name}` }] }),
})

const STEPS = [
  { title: 'Sign up with Google', text: 'Use your personal Gmail account.' },
  { title: 'Get approved', text: 'The secretary confirms you and links your flat.' },
  { title: 'Upload your proofs', text: 'Send payment copies and track every month.' },
]

function SignUpPage() {
  return (
    <AuthShell>
      <AuthHeading title="Create your member account" subtitle={`For owners and residents of ${BHAVIK_RIVERSIDE.name}, A and B wing.`} />
      <ol className="mb-8 space-y-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="bg-muted text-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">{i + 1}</span>
            <div className="text-sm">
              <p className="font-medium">{s.title}</p>
              <p className="text-muted-foreground">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <GoogleAuth mode="sign-up" />
      <AuthFinePrint />
      <p className="text-muted-foreground mt-8 border-t pt-6 text-center text-sm">
        Already have an account?{' '}
        <Link to="/sign-in" className="text-foreground font-medium underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  )
}
