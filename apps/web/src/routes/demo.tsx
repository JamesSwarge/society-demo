import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider, MutationCache } from '@tanstack/react-query'
import { AdminLayout } from './admin'

export const Route = createFileRoute('/demo')({
  ssr: false,
  component: DemoLayout,
  head: () => ({ meta: [{ title: 'Try OpenSociety | Interactive demo' }, { name: 'robots', content: 'noindex' }] }),
})

function newDemoQueryClient() {
  const client: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
    mutationCache: new MutationCache({ onSuccess: () => { void client.invalidateQueries() } }),
  })
  return client
}

function DemoLayout() {
  const [client] = useState(newDemoQueryClient)
  return (
    <QueryClientProvider client={client}>
      <AdminLayout />
    </QueryClientProvider>
  )
}
