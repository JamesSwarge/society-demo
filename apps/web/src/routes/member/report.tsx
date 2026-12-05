import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { apiClient } from '@/lib/api'
import { PageHeader } from '@/components/admin/ui'
import { PaymentRegisterView } from '@/components/payment-register'

export const Route = createFileRoute('/member/report')({ component: MemberReport })

function MemberReport() {
  const me = useQuery({ queryKey: ['me'], queryFn: apiClient.getMe })
  return (
    <div>
      <PageHeader title="Payment report" description="Maintenance paid by every flat, month by month. Your flat is outlined." />
      <PaymentRegisterView highlight={me.data?.flats.map((f) => f.id)} />
    </div>
  )
}
