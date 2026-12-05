import { Link } from '@tanstack/react-router'
import { Building2, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'

const POINTS = [
  'Upload payment proofs from your phone in seconds',
  'Month-by-month record for every flat since 2015',
  'Download or share the report as PDF or Excel',
]

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex size-9 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-sm', className)}>
      <Building2 className="size-5" />
    </span>
  )
}

// Two-panel layout shared by the sign-in and sign-up pages.
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background text-foreground grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-slate-950 text-slate-100 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '44px 44px' }}
        />
        <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 size-[34rem] rounded-full bg-emerald-500/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-32 -bottom-48 size-[30rem] rounded-full bg-sky-500/20 blur-3xl" />

        <Link to="/" className="relative flex items-center gap-3">
          <BrandMark />
          <span className="text-lg font-semibold tracking-tight">{BHAVIK_RIVERSIDE.name}</span>
        </Link>

        <div className="relative max-w-md">
          <p className="text-sm font-medium tracking-widest text-emerald-400 uppercase">Member portal</p>
          <h2 className="mt-4 text-4xl leading-tight font-semibold tracking-tight">Every maintenance payment, accounted for.</h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-slate-300">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between text-xs text-slate-400">
          <span>A wing &amp; B wing · 28 flats</span>
          <span className="flex items-center gap-1.5"><ShieldCheck className="size-4" /> Secured with Google sign-in</span>
        </div>
      </aside>

      <main className="relative flex flex-col">
        <div className="flex items-center justify-between p-6">
          <Link to="/" className="flex items-center gap-2 lg:invisible">
            <BrandMark className="size-8" />
            <span className="font-semibold tracking-tight">{BHAVIK_RIVERSIDE.name}</span>
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-muted-foreground px-6 pb-6 text-center text-xs">
          © {new Date().getFullYear()} {BHAVIK_RIVERSIDE.name}
        </p>
      </main>
    </div>
  )
}

export function AuthHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{subtitle}</p>
    </div>
  )
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export function GoogleButton({ label, onClick, loading, disabled }: { label: string; onClick?: () => void; loading?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="border-input bg-background hover:bg-accent focus-visible:ring-ring flex h-11 w-full items-center justify-center gap-3 rounded-md border text-sm font-medium shadow-xs transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? <Loader2 className="size-5 animate-spin" /> : <GoogleLogo />}
      {loading ? 'Redirecting to Google...' : label}
    </button>
  )
}

export function AuthFinePrint() {
  return (
    <p className="text-muted-foreground mt-6 flex items-start gap-2 text-xs leading-relaxed">
      <ShieldCheck className="mt-px size-4 shrink-0" />
      Only Google (Gmail) accounts can sign in. Your password stays with Google; this portal never sees it.
    </p>
  )
}

// Shown when the site was built without a Clerk key, so nobody is left clicking a dead button.
export function AuthNotConfigured() {
  return (
    <div className="mt-6 rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
      <p className="font-medium">Sign-in is not switched on yet</p>
      <p className="text-muted-foreground mt-1 leading-relaxed">
        The site is missing its Google sign-in key. Set <code className="font-mono text-xs">VITE_CLERK_PUBLISHABLE_KEY</code> for the website and{' '}
        <code className="font-mono text-xs">CLERK_SECRET_KEY</code> for the API, then restart. See docs/BHAVIK-RIVERSIDE.md.
      </p>
    </div>
  )
}

export function AuthLoading({ text }: { text: string }) {
  return (
    <div className="text-muted-foreground flex flex-col items-center gap-3 py-10 text-sm">
      <Loader2 className="size-6 animate-spin" />
      {text}
    </div>
  )
}
