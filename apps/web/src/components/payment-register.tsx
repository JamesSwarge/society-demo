import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet, Mail, MessageCircle, Share2 } from 'lucide-react'
import { BHAVIK_RIVERSIDE, formatPaise, periodMonthOf, registerYears, yearSummary, type CellStatus, type PaymentRegister } from '@opensociety/shared'

import { apiClient } from '@/lib/api'
import {
  downloadFile, emailLink, registerPdfFile, registerSummaryText, registerXlsxFile, shareFile, whatsappLink,
} from '@/lib/payment-register-export'
import { QueryState } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const CELL: Record<CellStatus, string> = {
  PAID: 'bg-emerald-500/80 text-white',
  PARTIAL: 'bg-amber-400 text-amber-950',
  DUE: 'bg-red-500/15 text-red-700 dark:text-red-300',
  NONE: 'text-muted-foreground',
}
const CELL_TEXT: Record<CellStatus, string> = { PAID: 'Paid', PARTIAL: 'Part', DUE: 'Due', NONE: '-' }
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The society-wide payment register: who has paid which month, since 2015.
// `highlight` marks the viewer's own flats.
export function PaymentRegisterView({ highlight = [] }: { highlight?: string[] }) {
  const [from, setFrom] = useState<string>(BHAVIK_RIVERSIDE.firstBillingMonth)
  const [to, setTo] = useState(periodMonthOf(new Date()))
  const [year, setYear] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['payment-register', from, to], queryFn: () => apiClient.getPaymentRegister(from, to) })
  const years = useMemo(() => (q.data ? registerYears(q.data) : []), [q.data])
  const portalUrl = typeof window === 'undefined' ? '' : `${window.location.origin}/member/report`

  const run = async (label: string, action: (r: PaymentRegister) => Promise<void>) => {
    if (!q.data) return
    setBusy(label)
    setMessage(null)
    try {
      await action(q.data)
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-6">
          <div className="space-y-1.5">
            <Label htmlFor="reg-from">From</Label>
            <Input id="reg-from" type="month" value={from} min="2000-01" onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reg-to">To</Label>
            <Input id="reg-to" type="month" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-40" />
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" disabled={!q.data || !!busy} onClick={() => run('pdf', async (r) => downloadFile(await registerPdfFile(r)))}>
              <Download className="size-4" /> {busy === 'pdf' ? 'Preparing...' : 'PDF'}
            </Button>
            <Button variant="outline" disabled={!q.data || !!busy} onClick={() => run('xlsx', async (r) => downloadFile(registerXlsxFile(r)))}>
              <FileSpreadsheet className="size-4" /> Excel
            </Button>
            <Button disabled={!q.data || !!busy} onClick={() => run('share', async (r) => {
              const shared = await shareFile(await registerPdfFile(r), registerSummaryText(r, portalUrl))
              if (!shared) window.open(whatsappLink(registerSummaryText(r, portalUrl)), '_blank', 'noopener')
            })}>
              <Share2 className="size-4" /> Share PDF
            </Button>
            <Button variant="outline" asChild disabled={!q.data}>
              <a href={q.data ? whatsappLink(registerSummaryText(q.data, portalUrl)) : undefined} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            </Button>
            <Button variant="outline" asChild disabled={!q.data}>
              <a href={q.data ? emailLink(`${BHAVIK_RIVERSIDE.name} payment register`, registerSummaryText(q.data, portalUrl)) : undefined}>
                <Mail className="size-4" /> Email
              </a>
            </Button>
          </div>
          {message && <p className="text-destructive w-full text-sm">{message}</p>}
          <p className="text-muted-foreground w-full text-xs">
            Share PDF attaches the report on phones (WhatsApp, Gmail). WhatsApp and Email send a summary with a link to this page.
          </p>
        </CardContent>
      </Card>

      <QueryState q={q}>
        {q.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Billed" value={formatPaise(q.data.totals.billed)} />
              <Stat label="Collected" value={formatPaise(q.data.totals.paid)} />
              <Stat label="Outstanding" value={formatPaise(q.data.totals.due)} danger={q.data.totals.due > 0} />
            </div>

            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant={year === null ? 'default' : 'outline'} onClick={() => setYear(null)}>All years</Button>
              {years.map((y) => (
                <Button key={y} size="sm" variant={year === y ? 'default' : 'outline'} onClick={() => setYear(y)}>{y}</Button>
              ))}
            </div>

            <Card>
              <CardContent className="overflow-x-auto pt-6">
                <table className="w-full border-separate border-spacing-0.5 text-xs">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="bg-card sticky left-0 px-2 py-1 text-left">Flat</th>
                      <th className="px-1 py-1">One-time</th>
                      {year === null
                        ? years.map((y) => <th key={y} className="px-1 py-1">{y}</th>)
                        : MONTH_NAMES.map((m) => <th key={m} className="px-1 py-1">{m}</th>)}
                      <th className="px-2 py-1 text-right">Paid</th>
                      <th className="px-2 py-1 text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.rows.map((r) => (
                      <tr key={r.apartmentId} className={cn(highlight.includes(r.apartmentId) && 'outline-primary outline-2')}>
                        <td className="bg-card sticky left-0 px-2 py-1 font-medium whitespace-nowrap">{r.flat}</td>
                        <td className={cn('rounded px-1 py-1 text-center', CELL[r.oneTime])}>{CELL_TEXT[r.oneTime]}</td>
                        {year === null
                          ? years.map((y) => {
                            const s = yearSummary(r, y)
                            const status: CellStatus = s.months === 0 ? 'NONE' : s.paid === s.months ? 'PAID' : s.paid + s.partial > 0 ? 'PARTIAL' : 'DUE'
                            return (
                              <td key={y} className={cn('cursor-pointer rounded px-1 py-1 text-center whitespace-nowrap', CELL[status])} onClick={() => setYear(y)} title={`${s.paid} paid, ${s.partial} part-paid, ${s.due} due`}>
                                {s.months ? `${s.paid}/${s.months}` : '-'}
                              </td>
                            )
                          })
                          : MONTH_NAMES.map((_, i) => {
                            const status = r.months[`${year}-${String(i + 1).padStart(2, '0')}`] ?? 'NONE'
                            return <td key={i} className={cn('rounded px-1 py-1 text-center', CELL[status])}>{CELL_TEXT[status]}</td>
                          })}
                        <td className="px-2 py-1 text-right whitespace-nowrap">{formatPaise(r.paid)}</td>
                        <td className={cn('px-2 py-1 text-right whitespace-nowrap', r.due > 0 && 'text-destructive font-medium')}>{formatPaise(r.due)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-muted-foreground mt-3 text-xs">
                  Year cells show months paid out of months billed. Click a year to see each month. Only payments the secretary has verified count as paid.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </QueryState>
    </div>
  )
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className={cn('text-xl font-semibold', danger && 'text-destructive')}>{value}</p>
      </CardContent>
    </Card>
  )
}
