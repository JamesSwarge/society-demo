import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { allocateProofPayment, bhavikRiversideFlats, buildPaymentRegister, monthRange } from '@opensociety/shared'

const { holder } = vi.hoisted(() => ({ holder: { db: undefined as unknown } }))
vi.mock('@opensociety/db', async (orig) => ({
  ...(await orig<typeof import('@opensociety/db')>()),
  createDb: () => holder.db,
}))

const db = await import('@opensociety/db')
const { apartments, maintenanceBills, paymentProofs, payments, residencies, users } = db
const { generateMonthlyBills } = await import('./lib/generate-bills')
const { proofRoutes } = await import('./routes/proofs')
const { registerRoutes } = await import('./routes/register')
const { meRoutes } = await import('./routes/me')
const { isAdminEmail } = await import('./routes/webhooks')
import type { AppEnv } from './types'

const postgres = new PGlite()
const pg = drizzle(postgres)
holder.db = pg
const env = { DATABASE_URL: 'test' } as AppEnv['Bindings']
const MONTHLY = 150000

const call = (routes: typeof proofRoutes, user: string, path: string, body?: unknown) =>
  routes.request(path, body === undefined ? { headers: { 'x-user-id': user } } : {
    method: 'POST', headers: { 'x-user-id': user, 'content-type': 'application/json' }, body: JSON.stringify(body),
  }, env)

let admin: string, member: string, pending: string, flatA101: string, flatB104: string

beforeAll(async () => {
  const directory = new URL('../../../packages/db/drizzle/', import.meta.url)
  const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', directory), 'utf8'))
  for (const entry of journal.entries) await postgres.exec(readFileSync(new URL(`${entry.tag}.sql`, directory), 'utf8'))
}, 30_000)
afterAll(async () => postgres.close())

beforeEach(async () => {
  await postgres.exec('TRUNCATE apartments, users, accounts, journal_entries CASCADE')
  const flats = await pg.insert(apartments).values(bhavikRiversideFlats()).returning()
  flatA101 = flats.find((f) => f.tower === 'A' && f.apartmentNo === '101')!.id
  flatB104 = flats.find((f) => f.tower === 'B' && f.apartmentNo === '104')!.id
  const [a, m, p] = await pg.insert(users).values([
    { clerkId: 'c1', name: 'Secretary', role: 'ADMIN', status: 'APPROVED' },
    { clerkId: 'c2', name: 'Member A-101', status: 'APPROVED' },
    { clerkId: 'c3', name: 'New sign-up' },
  ]).returning()
  admin = a.id; member = m.id; pending = p.id
  await pg.insert(residencies).values({ userId: member, apartmentId: flatA101 })
  for (const month of monthRange('2024-01', '2024-12')) {
    await generateMonthlyBills(pg as never, {
      periodMonth: month, title: `Maintenance ${month}`, lineItems: [{ description: 'Maintenance', amount: MONTHLY, taxRatePct: 0 }],
    })
  }
  await pg.insert(maintenanceBills).values({ apartmentId: flatA101, type: 'ONE_TIME', title: 'One-time maintenance', subtotal: 5000000, totalAmount: 5000000 })
}, 30_000)

const proofBody = (over: Record<string, unknown> = {}) => ({
  apartmentId: flatA101, amount: MONTHLY * 6, paidOn: '2024-07-05T00:00:00.000Z', method: 'UPI',
  reference: 'UPI123', fileKey: 'abc.jpg', fileType: 'image/jpeg', ...over,
})

describe('Bhavik Riverside layout', () => {
  it('has 28 flats, x01/x02 in A wing and x03/x04 in B wing', () => {
    const flats = bhavikRiversideFlats()
    expect(flats).toHaveLength(28)
    expect(flats.filter((f) => f.tower === 'A')).toHaveLength(14)
    expect(flats.find((f) => f.apartmentNo === '102')?.tower).toBe('A')
    expect(flats.find((f) => f.apartmentNo === '103')?.tower).toBe('B')
    expect(flats.at(-1)).toEqual({ tower: 'B', apartmentNo: '704', floor: 7 })
  })
})

describe('allocateProofPayment', () => {
  const bills = [
    { id: 'm2', type: 'MONTHLY' as const, periodMonth: '2024-02', total: 100, paid: 0 },
    { id: 'm1', type: 'MONTHLY' as const, periodMonth: '2024-01', total: 100, paid: 40 },
    { id: 'ot', type: 'ONE_TIME' as const, periodMonth: null, total: 500, paid: 0 },
  ]
  it('pays the one-time charge first, then the oldest month, leaving a part-paid last bill', () => {
    expect(allocateProofPayment(580, bills)).toEqual({ allocations: [{ billId: 'ot', amount: 500 }, { billId: 'm1', amount: 60 }, { billId: 'm2', amount: 20 }], leftover: 0 })
  })
  it('reports money left over when the payment exceeds the dues', () => {
    expect(allocateProofPayment(800, bills).leftover).toBe(140)
  })
})

describe('proof routes', () => {
  it('blocks users the admin has not approved', async () => {
    expect((await call(proofRoutes, pending, '/')).status).toBe(403)
  })

  it('lets a member submit for their own flat only, with a file', async () => {
    expect((await call(proofRoutes, member, '/', proofBody({ apartmentId: flatB104 }))).status).toBe(403)
    expect((await call(proofRoutes, member, '/', proofBody({ fileKey: undefined, fileType: undefined }))).status).toBe(400)
    expect((await call(proofRoutes, member, '/', proofBody())).status).toBe(201)
  })

  it('lets the admin record an old cash payment without a file for any flat', async () => {
    const res = await call(proofRoutes, admin, '/', proofBody({ apartmentId: flatB104, method: 'CASH', fileKey: undefined, fileType: undefined }))
    expect(res.status).toBe(201)
  })

  it('stops members verifying proofs', async () => {
    const proof = await (await call(proofRoutes, member, '/', proofBody())).json() as { id: string }
    expect((await call(proofRoutes, member, `/${proof.id}/verify`, { months: ['2024-01'] })).status).toBe(403)
  })

  it('verifies a 6-month lump sum into six paid months and shows it in the register', async () => {
    const proof = await (await call(proofRoutes, member, '/', proofBody())).json() as { id: string }
    const res = await call(proofRoutes, admin, `/${proof.id}/verify`, { months: monthRange('2024-01', '2024-06') })
    expect(res.status).toBe(200)
    const made = await pg.select().from(payments)
    expect(made).toHaveLength(6)
    expect(made.every((p) => p.amount === MONTHLY && p.proofId === proof.id)).toBe(true)
    expect((await pg.select().from(paymentProofs))[0].status).toBe('VERIFIED')

    const register = await (await registerRoutes.request('/?from=2024-01&to=2024-12', { headers: { 'x-user-id': member } }, env)).json() as ReturnType<typeof buildPaymentRegister>
    expect(register.rows).toHaveLength(28)
    const row = register.rows.find((r) => r.flat === 'A-101')!
    expect(Object.values(row.months).filter((s) => s === 'PAID')).toHaveLength(6)
    expect(row.months['2024-07']).toBe('DUE')
    expect(row.oneTime).toBe('DUE')
    expect(row.paid).toBe(MONTHLY * 6)
    expect(row.due).toBe(MONTHLY * 6 + 5000000)
    expect(register.rows.find((r) => r.flat === 'B-104')!.paid).toBe(0)

    expect((await call(proofRoutes, admin, `/${proof.id}/verify`, { months: ['2024-07'] })).status).toBe(409)
  })

  it('applies a payment to the one-time charge and part-pays the next month', async () => {
    const proof = await (await call(proofRoutes, member, '/', proofBody({ amount: 5000000 + 100000 }))).json() as { id: string }
    expect((await call(proofRoutes, admin, `/${proof.id}/verify`, { months: ['2024-01'], includeOneTime: true })).status).toBe(200)
    const register = await (await registerRoutes.request('/?from=2024-01&to=2024-01', { headers: { 'x-user-id': member } }, env)).json() as ReturnType<typeof buildPaymentRegister>
    const row = register.rows.find((r) => r.flat === 'A-101')!
    expect(row.oneTime).toBe('PAID')
    expect(row.months['2024-01']).toBe('PARTIAL')
  })

  it('refuses an amount larger than the chosen months, and missing months', async () => {
    const proof = await (await call(proofRoutes, member, '/', proofBody())).json() as { id: string }
    const tooMuch = await call(proofRoutes, admin, `/${proof.id}/verify`, { months: ['2024-01'] })
    expect(tooMuch.status).toBe(400)
    expect(await tooMuch.json()).toMatchObject({ leftover: MONTHLY * 5 })
    const missing = await call(proofRoutes, admin, `/${proof.id}/verify`, { months: ['2014-12'] })
    expect(await missing.json()).toMatchObject({ missing: ['2014-12'] })
    expect(await pg.select().from(payments)).toHaveLength(0)
    expect((await pg.select().from(paymentProofs))[0].status).toBe('PENDING')
  })

  it('rejects with a note, after which it cannot be verified', async () => {
    const proof = await (await call(proofRoutes, member, '/', proofBody())).json() as { id: string }
    expect((await call(proofRoutes, admin, `/${proof.id}/reject`, { note: 'Screenshot is unreadable' })).status).toBe(200)
    expect((await call(proofRoutes, admin, `/${proof.id}/verify`, { months: ['2024-01'] })).status).toBe(409)
    const mine = await (await call(proofRoutes, member, '/')).json() as { status: string; reviewNote: string; flat: string }[]
    expect(mine[0]).toMatchObject({ status: 'REJECTED', reviewNote: 'Screenshot is unreadable', flat: 'A-101' })
  })
})

describe('me and admin emails', () => {
  it('returns role, status and flats, also for pending users', async () => {
    const me = await (await meRoutes.request('/', { headers: { 'x-user-id': member } }, env)).json() as { status: string; flats: { apartmentNo: string }[] }
    expect(me.status).toBe('APPROVED')
    expect(me.flats.map((f) => f.apartmentNo)).toEqual(['101'])
    expect((await meRoutes.request('/', { headers: { 'x-user-id': pending } }, env)).status).toBe(200)
  })

  it('matches admin emails case-insensitively', () => {
    expect(isAdminEmail('James.Swarge.FE@gmail.com', 'other@x.com, james.swarge.fe@gmail.com')).toBe(true)
    expect(isAdminEmail('someone@gmail.com', 'james.swarge.fe@gmail.com')).toBe(false)
    expect(isAdminEmail(null, 'james.swarge.fe@gmail.com')).toBe(false)
  })
})
