import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye } from 'lucide-react'
import { PROOF_FILE_TYPES, paymentMethodSchema, type PaymentMethod, type ProofStatus } from '@opensociety/shared'

import { apiClient } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque', CASH: 'Cash', ONLINE: 'Online',
}

const STATUS: Record<ProofStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' }> = {
  PENDING: { label: 'Waiting for check', variant: 'secondary' },
  VERIFIED: { label: 'Verified', variant: 'default' },
  REJECTED: { label: 'Rejected', variant: 'destructive' },
}

export function ProofStatusBadge({ status }: { status: ProofStatus }) {
  return <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
}

export const toPaise = (rupees: string) => Math.round(Number(rupees) * 100)
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

// Opens an uploaded proof in a new tab. Uploads need the sign-in token, so the
// file is fetched first and shown from a local object URL.
export function ViewProofButton({ fileKey }: { fileKey: string | null }) {
  const [error, setError] = useState(false)
  if (!fileKey) return <span className="text-muted-foreground text-xs">No file</span>
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        const tab = window.open('', '_blank')
        try {
          const url = await apiClient.fetchUploadObjectUrl(`/uploads/${fileKey}`)
          if (tab) tab.location.href = url
          else window.location.href = url
        } catch {
          tab?.close()
          setError(true)
        }
      }}
    >
      <Eye className="size-4" /> {error ? 'Could not open' : 'View'}
    </Button>
  )
}

type Flat = { id: string; tower: string; apartmentNo: string }

// Payment-proof form. Members pick one of their flats and must attach a file;
// the admin (`requireFile` false) can pick any flat and record old cash
// payments without one.
export function SubmitProofForm({ flats, requireFile = true, onDone }: { flats: Flat[]; requireFile?: boolean; onDone?: () => void }) {
  const qc = useQueryClient()
  const [apartmentId, setApartmentId] = useState(flats.length === 1 ? flats[0].id : '')
  const [amount, setAmount] = useState('')
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10))
  const [method, setMethod] = useState<PaymentMethod>('UPI')
  const [reference, setReference] = useState('')
  const [memberNote, setMemberNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [done, setDone] = useState(false)

  const fileError = file && !(PROOF_FILE_TYPES as readonly string[]).includes(file.type)
    ? 'Use a photo (JPG, PNG, WEBP) or a PDF.'
    : file && file.size > 5 * 1024 * 1024 ? 'The file must be 5 MB or smaller.' : null
  const valid = apartmentId && Number(amount) > 0 && paidOn && (!requireFile || file) && !fileError

  const mutation = useMutation({
    mutationFn: async () => {
      const upload = file ? await apiClient.uploadFile(file) : null
      return apiClient.submitProof({
        apartmentId,
        amount: toPaise(amount),
        paidOn: new Date(`${paidOn}T00:00:00.000Z`).toISOString(),
        method,
        reference: reference || undefined,
        memberNote: memberNote || undefined,
        fileKey: upload?.key,
        fileType: file ? (file.type as (typeof PROOF_FILE_TYPES)[number]) : undefined,
      })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['proofs'] })
      setAmount(''); setReference(''); setMemberNote(''); setFile(null); setDone(true)
      onDone?.()
    },
  })

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => { e.preventDefault(); setDone(false); if (valid) mutation.mutate() }}
    >
      <div className="space-y-1.5">
        <Label>Flat</Label>
        <Select value={apartmentId} onValueChange={setApartmentId}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Choose flat" /></SelectTrigger>
          <SelectContent>
            {flats.map((f) => <SelectItem key={f.id} value={f.id}>{f.tower}-{f.apartmentNo}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="proof-amount">Amount paid (₹)</Label>
        <Input id="proof-amount" type="number" inputMode="decimal" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 9000 for 6 months" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="proof-date">Date paid</Label>
        <Input id="proof-date" type="date" min="2015-01-01" max={new Date().toISOString().slice(0, 10)} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>How it was paid</Label>
        <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {paymentMethodSchema.options.map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="proof-ref">UPI / cheque / transaction no. (optional)</Label>
        <Input id="proof-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="proof-file">Copy of payment {requireFile ? '' : '(optional)'}</Label>
        <Input id="proof-file" type="file" accept={PROOF_FILE_TYPES.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {fileError && <p className="text-destructive text-xs">{fileError}</p>}
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="proof-note">Which months is this for?</Label>
        <Textarea id="proof-note" value={memberNote} onChange={(e) => setMemberNote(e.target.value)} maxLength={500} placeholder="e.g. January to June 2019, or the one-time ₹50,000" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={!valid || mutation.isPending}>{mutation.isPending ? 'Sending...' : 'Submit proof'}</Button>
        {done && <p className="text-sm text-emerald-600">Sent. The secretary will check it and mark the months paid.</p>}
        {mutation.isError && <p className="text-destructive text-sm">{(mutation.error as Error).message}</p>}
      </div>
    </form>
  )
}
