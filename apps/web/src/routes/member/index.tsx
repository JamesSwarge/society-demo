import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { formatPaise } from '@opensociety/shared'

import { apiClient } from '@/lib/api'
import { PageHeader, QueryState } from '@/components/admin/ui'
import { METHOD_LABEL, ProofStatusBadge, SubmitProofForm, ViewProofButton, formatDate } from '@/components/proofs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const Route = createFileRoute('/member/')({ component: MyPayments })

function MyPayments() {
  const me = useQuery({ queryKey: ['me'], queryFn: apiClient.getMe })
  const register = useQuery({ queryKey: ['payment-register', 'all'], queryFn: () => apiClient.getPaymentRegister() })
  const proofs = useQuery({ queryKey: ['proofs', 'mine'], queryFn: () => apiClient.listProofs() })
  const flats = me.data?.flats ?? []

  if (me.data && flats.length === 0) {
    return <p className="text-muted-foreground text-sm">Your account is not linked to a flat yet. Ask the secretary to link it.</p>
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My payments" description="Upload a copy of each maintenance payment. The secretary checks it and marks the months paid." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {flats.map((f) => {
          const row = register.data?.rows.find((r) => r.apartmentId === f.id)
          return (
            <Card key={f.id}>
              <CardContent className="pt-6">
                <p className="text-muted-foreground text-xs">Flat {f.tower}-{f.apartmentNo}</p>
                {row ? (
                  <>
                    <p className="text-sm">Paid: <span className="font-semibold">{formatPaise(row.paid)}</span></p>
                    <p className="text-sm">Still due: <span className={row.due > 0 ? 'text-destructive font-semibold' : 'font-semibold'}>{formatPaise(row.due)}</span></p>
                    <p className="text-muted-foreground mt-1 text-xs">Since {register.data!.from}, including the one-time maintenance.</p>
                  </>
                ) : <p className="text-muted-foreground text-sm">{register.isLoading ? 'Loading...' : 'No bills yet.'}</p>}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card>
        <CardHeader><CardTitle>Upload a payment proof</CardTitle></CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4 text-sm">
            Monthly maintenance is ₹1,500. If you paid several months together (3, 6 or 12 months), upload it once and write which months it covers.
          </p>
          {flats.length > 0 && <SubmitProofForm flats={flats} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>What I have sent</CardTitle></CardHeader>
        <CardContent>
          <QueryState q={proofs} empty={proofs.isSuccess && proofs.data.length === 0} emptyText="Nothing sent yet.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sent</TableHead>
                  <TableHead>Flat</TableHead>
                  <TableHead>Paid on</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>File</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proofs.data?.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDate(p.createdAt)}</TableCell>
                    <TableCell>{p.flat}</TableCell>
                    <TableCell>{formatDate(p.paidOn)} · {METHOD_LABEL[p.method]}</TableCell>
                    <TableCell className="text-right">{formatPaise(p.amount)}</TableCell>
                    <TableCell className="max-w-56 text-xs">{p.memberNote ?? '-'}</TableCell>
                    <TableCell>
                      <ProofStatusBadge status={p.status} />
                      {p.reviewNote && <p className="text-muted-foreground mt-1 text-xs">{p.reviewNote}</p>}
                    </TableCell>
                    <TableCell><ViewProofButton fileKey={p.fileKey} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </QueryState>
        </CardContent>
      </Card>
    </div>
  )
}
