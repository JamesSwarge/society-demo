import { createFileRoute, Link } from '@tanstack/react-router'
import { FileCheck, Share2, Table2 } from 'lucide-react'
import { BHAVIK_RIVERSIDE } from '@opensociety/shared'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ThemeToggle } from '@/components/theme-toggle'

export const Route = createFileRoute('/')({ component: App })

const features = [
  { icon: FileCheck, title: 'Upload payment proofs', description: 'Send a photo or PDF of each maintenance payment, monthly or lump sum. The secretary checks it and marks the months paid.' },
  { icon: Table2, title: 'See who has paid', description: 'One report for all 28 flats, month by month since 2015, including the one-time maintenance.' },
  { icon: Share2, title: 'Download and share', description: 'Download the report as PDF or Excel, or share it on WhatsApp and email.' },
]

function App() {
  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <span className="text-lg font-bold tracking-tight">{BHAVIK_RIVERSIDE.name}</span>
        <div className="flex items-center gap-3">
          <Link to="/sign-in" className="text-sm font-medium hover:underline">Sign in</Link>
          <ThemeToggle />
        </div>
      </header>

      <section className="px-6 py-14 text-center">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-4xl font-black tracking-tight md:text-5xl">{BHAVIK_RIVERSIDE.name}</h1>
          <p className="text-muted-foreground mt-4 text-lg">Maintenance payments for A and B wing, in one place.</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/sign-in">Sign in</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/sign-up">Create an account</Link>
            </Button>
          </div>
          <p className="text-muted-foreground mt-4 text-sm">Sign in with your Gmail. New members are approved by the secretary.</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-20">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {features.map((f) => (
            <Card key={f.title}>
              <CardHeader>
                <f.icon className="text-primary size-7" />
                <CardTitle className="mt-2">{f.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground text-sm leading-relaxed">{f.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}
