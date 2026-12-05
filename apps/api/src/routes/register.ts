import { Hono } from 'hono'
import { and, between, eq, ne, or, sql } from 'drizzle-orm'
import { apartments, maintenanceBills, payments } from '@opensociety/db'
import { buildPaymentRegister, BHAVIK_RIVERSIDE, monthRange, periodMonthOf } from '@opensociety/shared'
import { withDb, withAuth, requireAuth, requireApproved } from '../middleware'
import type { AppEnv } from '../types'

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const MAX_MONTHS = 600

// The society-wide payment register: every flat x every month, paid or not.
// Open to every approved member (read-only), not only the admin.
export const registerRoutes = new Hono<AppEnv>()
registerRoutes.use('*', withDb)
registerRoutes.use('*', withAuth)
registerRoutes.use('*', requireAuth)
registerRoutes.use('*', requireApproved)

registerRoutes.get('/', async (c) => {
  const from = c.req.query('from') ?? BHAVIK_RIVERSIDE.firstBillingMonth
  const to = c.req.query('to') ?? periodMonthOf(new Date())
  if (!MONTH.test(from) || !MONTH.test(to)) return c.json({ error: 'from and to must be YYYY-MM' }, 400)
  const span = monthRange(from, to).length
  if (span === 0 || span > MAX_MONTHS) return c.json({ error: `choose between 1 and ${MAX_MONTHS} months` }, 400)

  const db = c.get('db')
  const flats = await db
    .select({ id: apartments.id, tower: apartments.tower, apartmentNo: apartments.apartmentNo, floor: apartments.floor })
    .from(apartments)
    .where(eq(apartments.isActive, true))
  const bills = await db
    .select({
      apartmentId: maintenanceBills.apartmentId,
      type: maintenanceBills.type,
      periodMonth: maintenanceBills.periodMonth,
      total: maintenanceBills.totalAmount,
      paid: sql<number>`coalesce(sum(${payments.amount}), 0)`,
    })
    .from(maintenanceBills)
    .leftJoin(payments, eq(payments.billId, maintenanceBills.id))
    .where(and(
      ne(maintenanceBills.status, 'CANCELLED'),
      or(eq(maintenanceBills.type, 'ONE_TIME'), between(maintenanceBills.periodMonth, from, to)),
    ))
    .groupBy(maintenanceBills.id)
  return c.json(buildPaymentRegister(from, to, flats, bills.map((b) => ({ ...b, paid: Number(b.paid) }))))
})
