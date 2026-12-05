import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/admin/ui'
import { PaymentRegisterView } from '@/components/payment-register'

export const Route = createFileRoute('/admin/payment-register')({ component: AdminPaymentRegister })

function AdminPaymentRegister() {
  return (
    <div>
      <PageHeader title="Payment report" description="Every flat, every month since 2015. Members see the same report on their portal." />
      <PaymentRegisterView />
    </div>
  )
}
