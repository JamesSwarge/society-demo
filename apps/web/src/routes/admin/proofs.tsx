import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { BHAVIK_RIVERSIDE, formatPaise, monthRange, type ProofStatus } from '@opensociety/shared'

import { apiClient } from '@/lib/api'
import { PageHeader, QueryState } from '@/components/admin/ui'
import { METHOD_LABEL, ProofStatusBadge, SubmitProofForm, ViewProofButton, formatDate, toPaise } from '@/components/proofs'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const Route = createFileRoute('/admin/proofs')({ component: ProofsPage })

const FILTERS: { label: string; value: ProofStatus | 'ALL' }[] = [
  { label: 'Waiting for check', value: 'PENDING' },
  { label: 'Verified', value: 'VERIFIED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'All', value: 'ALL' },
]

function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function ProofsPage() {
  const [filter, setFilter] = useState<ProofStatus | 'ALL'>('PENDING')
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const proofs = useQuery({ queryKey: ['proofs', filter], queryFn: () => apiClient.listProofs(filter === 'ALL' ? undefined : filter) })
  const flats = useQuery({ queryKey: ['apartments'], queryFn: apiClient.listApartments })

  return (
    <div>
      <PageHeader
        title="Payment proofs"
        description="Check each proof, then choose the months it pays for. Only verified payments count in the report."
        action={<Button onClick={() => setRecording(true)}>Record a payment</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>{f.label}</Button>
        ))}
      </div>
      <Card>
        <CardContent className="pt-6">
          <QueryState q={proofs} empty={proofs.isSuccess && proofs.data.length === 0} emptyText="Nothing here.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Flat</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Paid on</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Member says</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proofs.data?.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.flat}</TableCell>
                    <TableCell>{p.submittedByName}</TableCell>
                    <TableCell>{formatDate(p.paidOn)} · {METHOD_LABEL[p.method]}</TableCell>
                    <TableCell className="text-right">{formatPaise(p.amount)}</TableCell>
                    <TableCell className="max-w-56 text-xs">{p.memberNote ?? '-'}</TableCell>
                    <TableCell><ProofStatusBadge status={p.status} /></TableCell>
                    <TableCell className="space-x-2 text-right whitespace-nowrap">
                      <ViewProofButton fileKey={p.fileKey} />
                      <Button size="sm" onClick={() => setReviewing(p.id)}>{p.status === 'PENDING' ? 'Check' : 'Details'}</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </QueryState>
        </CardContent>
      </Card>

      <Modal open={!!reviewing} onClose={() => setReviewing(null)} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
        {reviewing && <ReviewProof id={reviewing} onDone={() => setReviewing(null)} />}
      </Modal>

      <Modal open={recording} onClose={() => setRecording(false)} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
        <h2 className="mb-1 text-lg font-semibold">Record a payment</h2>
        <p className="text-muted-foreground mb-4 text-sm">
          For payments a member made in person or years ago. A file is optional. It goes into "Waiting for check" so you can choose its months.
        </p>
        {flats.data && <SubmitProofForm flats={flats.data} requireFile={false} onDone={() => { setRecording(false); setFilter('PENDING') }} />}
      </Modal>
    </div>
  )
}

function ReviewProof({ id, onDone }: { id: string; onDone: () => void }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['proof', id], queryFn: () => apiClient.getProof(id) })
  const proof = q.data
  const unpaidMonths = useMemo(() => (proof?.openBills ?? []).filter((b) => b.type === 'MONTHLY' && b.periodMonth).map((b) => b.periodMonth!), [proof])
  const oneTimeOwed = (proof?.openBills ?? []).filter((b) => b.type === 'ONE_TIME').reduce((s, b) => s + b.total - b.paid, 0)

  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [includeOneTime, setIncludeOneTime] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [rejectNote, setRejectNote] = useState('')

  // Start from the oldest unpaid month and cover as many months as the amount pays for.
  useEffect(() => {
    if (!proof || proof.status !== 'PENDING') return
    setAmount(String(proof.amount / 100))
    const start = unpaidMonths[0]
    if (start) {
      const count = Math.max(1, Math.floor(proof.amount / BHAVIK_RIVERSIDE.monthlyMaintenance))
      setFrom(start)
      setTo(addMonths(start, count - 1))
    }
  }, [proof, unpaidMonths])

  const chosen = from && to ? monthRange(from, to) : []
  const owed = (proof?.openBills ?? [])
    .filter((b) => (b.type === 'MONTHLY' && chosen.includes(b.periodMonth ?? '')) || (b.type === 'ONE_TIME' && includeOneTime))
    .reduce((s, b) => s + b.total - b.paid, 0)
  const paise = toPaise(amount || '0')

  const done = () => {
    qc.invalidateQueries({ queryKey: ['proofs'] })
    qc.invalidateQueries({ queryKey: ['payment-register'] })
    qc.invalidateQueries({ queryKey: ['proof', id] })
    onDone()
  }
  const verify = useMutation({
    mutationFn: () => apiClient.verifyProof(id, { months: chosen, includeOneTime, amount: paise, note: note || undefined }),
    onSuccess: done,
  })
  const reject = useMutation({ mutationFn: () => apiClient.rejectProof(id, rejectNote), onSuccess: done })

  if (!proof) return <QueryState q={q}><span /></QueryState>
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Flat {proof.flat} · {formatPaise(proof.amount)}</h2>
          <p className="text-muted-foreground">
            Sent by {proof.submittedByName} on {formatDate(proof.createdAt)}. Paid {formatDate(proof.paidOn)} by {METHOD_LABEL[proof.method]}
            {proof.reference ? `, ref ${proof.reference}` : ''}.
          </p>
          {proof.memberNote && <p className="mt-1">Member says: “{proof.memberNote}”</p>}
        </div>
        <ViewProofButton fileKey={proof.fileKey} />
      </div>

      {proof.status !== 'PENDING' ? (
        <div className="space-y-2">
          <ProofStatusBadge status={proof.status} />
          {proof.reviewNote && <p>Note: {proof.reviewNote}</p>}
          {proof.allocations.length > 0 && (
            <p>Applied to: {proof.allocations.map((a) => `${a.type === 'ONE_TIME' ? 'One-time' : a.periodMonth} (${formatPaise(a.amount)})`).join(', ')}</p>
          )}
          {proof.reviewedByName && <p className="text-muted-foreground">Checked by {proof.reviewedByName}{proof.reviewedAt ? ` on ${formatDate(proof.reviewedAt)}` : ''}.</p>}
        </div>
      ) : (
        <>
          <div className="bg-muted/40 rounded-md p-3">
            <p className="font-medium">This flat still owes</p>
            <p className="text-muted-foreground">
              {unpaidMonths.length} month{unpaidMonths.length === 1 ? '' : 's'}
              {unpaidMonths.length ? ` (oldest ${unpaidMonths[0]}, latest ${unpaidMonths.at(-1)})` : ''}
              {oneTimeOwed > 0 ? `, plus ${formatPaise(oneTimeOwed)} one-time maintenance` : ''}.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="v-from">Pays from month</Label>
              <Input id="v-from" type="month" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-to">To month</Label>
              <Input id="v-to" type="month" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 sm:col-span-2">
              <input type="checkbox" className="accent-primary size-4" checked={includeOneTime} onChange={(e) => setIncludeOneTime(e.target.checked)} disabled={oneTimeOwed === 0} />
              Also pays the one-time maintenance {oneTimeOwed === 0 ? '(already paid)' : `(${formatPaise(oneTimeOwed)} owed)`}
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="v-amount">Amount on the receipt (₹)</Label>
              <Input id="v-amount" type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-note">Note (optional)</Label>
              <Input id="v-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </div>
          </div>
          <p className={owed === paise ? 'text-emerald-600' : 'text-amber-600'}>
            {chosen.length} month{chosen.length === 1 ? '' : 's'}{includeOneTime ? ' + one-time' : ''}: owed {formatPaise(owed)}, receipt {formatPaise(paise)}.
            {owed > paise && ' The last month will be marked part-paid.'}
            {owed < paise && ' The receipt is more than owed: add months or correct the amount.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => verify.mutate()} disabled={verify.isPending || paise <= 0 || (chosen.length === 0 && !includeOneTime) || owed < paise}>
              {verify.isPending ? 'Saving...' : 'Verify and mark paid'}
            </Button>
          </div>
          {verify.isError && <p className="text-destructive">{(verify.error as Error).message}</p>}

          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="v-reject">Reject with a reason the member will see</Label>
            <Textarea id="v-reject" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} maxLength={500} placeholder="e.g. Screenshot is unreadable, please upload again" />
            <Button variant="destructive" onClick={() => reject.mutate()} disabled={!rejectNote.trim() || reject.isPending}>Reject</Button>
            {reject.isError && <p className="text-destructive">{(reject.error as Error).message}</p>}
          </div>
        </>
      )}
    </div>
  )
}
