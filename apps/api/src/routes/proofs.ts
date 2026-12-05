import { Hono } from 'hono'
import type { Context } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { apartments, maintenanceBills, paymentProofs, payments, residencies, users } from '@opensociety/db'
import {
  allocateProofPayment,
  flatLabel,
  proofStatusSchema,
  rejectProofSchema,
  submitProofSchema,
  verifyProofSchema,
  type AllocatableBill,
} from '@opensociety/shared'
import { withDb, withAuth, requireAuth, requireApproved, requireRole, actingUserId } from '../middleware'
import { safePostPayment } from '../lib/ledger-posting'
import type { AppEnv } from '../types'

// Payment proofs: members upload a receipt for their flat; the admin verifies it
// and says which months (and/or the one-time charge) it pays for. Verifying
// creates ordinary `payments` rows, so statements, dues and the ledger all see it.
export const proofRoutes = new Hono<AppEnv>()
proofRoutes.use('*', withDb)
proofRoutes.use('*', withAuth)
proofRoutes.use('*', requireAuth)
proofRoutes.use('*', requireApproved)

const isAdmin = (c: Context<AppEnv>) => c.get('userRole') === 'ADMIN'

async function myApartmentIds(c: Context<AppEnv>): Promise<string[]> {
  const rows = await c
    .get('db')
    .select({ id: residencies.apartmentId })
    .from(residencies)
    .where(and(eq(residencies.userId, actingUserId(c)!), isNull(residencies.endDate)))
  return rows.map((r) => r.id)
}

const reviewer = alias(users, 'reviewer')
const proofColumns = {
  id: paymentProofs.id,
  apartmentId: paymentProofs.apartmentId,
  tower: apartments.tower,
  apartmentNo: apartments.apartmentNo,
  submittedBy: paymentProofs.submittedBy,
  submittedByName: users.name,
  amount: paymentProofs.amount,
  paidOn: paymentProofs.paidOn,
  method: paymentProofs.method,
  reference: paymentProofs.reference,
  memberNote: paymentProofs.memberNote,
  fileKey: paymentProofs.fileKey,
  fileType: paymentProofs.fileType,
  status: paymentProofs.status,
  reviewNote: paymentProofs.reviewNote,
  reviewedByName: reviewer.name,
  reviewedAt: paymentProofs.reviewedAt,
  createdAt: paymentProofs.createdAt,
}

function withFlat<T extends { tower: string; apartmentNo: string }>(row: T) {
  return { ...row, flat: flatLabel(row.tower, row.apartmentNo) }
}

// Submit a proof. Members may only submit for their own flat and must attach a
// file; the admin may submit for any flat, with or without a file (old cash).
proofRoutes.post('/', zValidator('json', submitProofSchema), async (c) => {
  const db = c.get('db')
  const input = c.req.valid('json')
  if (!isAdmin(c)) {
    if (!(await myApartmentIds(c)).includes(input.apartmentId)) return c.json({ error: 'not your flat' }, 403)
    if (!input.fileKey) return c.json({ error: 'attach a copy of the payment' }, 400)
  }
  const [apt] = await db.select({ id: apartments.id }).from(apartments).where(eq(apartments.id, input.apartmentId)).limit(1)
  if (!apt) return c.json({ error: 'flat not found' }, 404)
  const [proof] = await db
    .insert(paymentProofs)
    .values({
      apartmentId: input.apartmentId,
      submittedBy: actingUserId(c)!,
      amount: input.amount,
      paidOn: new Date(input.paidOn),
      method: input.method,
      reference: input.reference || null,
      memberNote: input.memberNote || null,
      fileKey: input.fileKey ?? null,
      fileType: input.fileType ?? null,
    })
    .returning()
  return c.json(proof, 201)
})

// List proofs, newest first. Admin sees every flat (?status, ?apartmentId);
// members see only their own flats' proofs.
proofRoutes.get('/', async (c) => {
  const db = c.get('db')
  const conds = []
  const status = c.req.query('status')
  if (status) {
    const parsed = proofStatusSchema.safeParse(status)
    if (!parsed.success) return c.json({ error: 'invalid status' }, 400)
    conds.push(eq(paymentProofs.status, parsed.data))
  }
  if (isAdmin(c)) {
    const apt = c.req.query('apartmentId')
    if (apt) conds.push(eq(paymentProofs.apartmentId, apt))
  } else {
    const mine = await myApartmentIds(c)
    if (mine.length === 0) return c.json([])
    conds.push(inArray(paymentProofs.apartmentId, mine))
  }
  const rows = await db
    .select(proofColumns)
    .from(paymentProofs)
    .innerJoin(apartments, eq(apartments.id, paymentProofs.apartmentId))
    .innerJoin(users, eq(users.id, paymentProofs.submittedBy))
    .leftJoin(reviewer, eq(reviewer.id, paymentProofs.reviewedBy))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(paymentProofs.createdAt))
  return c.json(rows.map(withFlat))
})

// Unpaid or part-paid bills of a flat, oldest first, for the admin's verify form.
async function openBills(c: Context<AppEnv>, apartmentId: string) {
  const rows = await c
    .get('db')
    .select({
      id: maintenanceBills.id,
      type: maintenanceBills.type,
      title: maintenanceBills.title,
      periodMonth: maintenanceBills.periodMonth,
      total: maintenanceBills.totalAmount,
      paid: sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.billId} = ${maintenanceBills.id}), 0)`,
    })
    .from(maintenanceBills)
    .where(and(eq(maintenanceBills.apartmentId, apartmentId), ne(maintenanceBills.status, 'CANCELLED'), ne(maintenanceBills.status, 'PAID')))
    .orderBy(asc(maintenanceBills.type), asc(maintenanceBills.periodMonth))
  return rows.map((r) => ({ ...r, paid: Number(r.paid) }))
}

// One proof with the flat's open bills (admin) or just the proof (its member).
proofRoutes.get('/:id', async (c) => {
  const db = c.get('db')
  const [row] = await db
    .select(proofColumns)
    .from(paymentProofs)
    .innerJoin(apartments, eq(apartments.id, paymentProofs.apartmentId))
    .innerJoin(users, eq(users.id, paymentProofs.submittedBy))
    .leftJoin(reviewer, eq(reviewer.id, paymentProofs.reviewedBy))
    .where(eq(paymentProofs.id, c.req.param('id')))
    .limit(1)
  if (!row) return c.json({ error: 'not found' }, 404)
  if (!isAdmin(c) && !(await myApartmentIds(c)).includes(row.apartmentId)) return c.json({ error: 'not found' }, 404)
  const allocations = await db
    .select({ billId: payments.billId, amount: payments.amount, periodMonth: maintenanceBills.periodMonth, type: maintenanceBills.type })
    .from(payments)
    .innerJoin(maintenanceBills, eq(maintenanceBills.id, payments.billId))
    .where(eq(payments.proofId, row.id))
    .orderBy(asc(maintenanceBills.type), asc(maintenanceBills.periodMonth))
  return c.json({ ...withFlat(row), allocations, openBills: isAdmin(c) ? await openBills(c, row.apartmentId) : undefined })
})

// Verify: apply the payment to the chosen months / one-time charge.
proofRoutes.post('/:id/verify', requireRole('ADMIN'), zValidator('json', verifyProofSchema), async (c) => {
  const db = c.get('db')
  const id = c.req.param('id')
  const input = c.req.valid('json')
  const [proof] = await db.select().from(paymentProofs).where(eq(paymentProofs.id, id)).limit(1)
  if (!proof) return c.json({ error: 'not found' }, 404)
  if (proof.status !== 'PENDING') return c.json({ error: `proof is already ${proof.status.toLowerCase()}` }, 409)

  const months = [...new Set(input.months)]
  const scope = []
  if (months.length) scope.push(and(eq(maintenanceBills.type, 'MONTHLY'), inArray(maintenanceBills.periodMonth, months)))
  if (input.includeOneTime) scope.push(eq(maintenanceBills.type, 'ONE_TIME'))
  const bills = await db
    .select({
      id: maintenanceBills.id,
      type: maintenanceBills.type,
      periodMonth: maintenanceBills.periodMonth,
      total: maintenanceBills.totalAmount,
      paid: sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.billId} = ${maintenanceBills.id}), 0)`,
    })
    .from(maintenanceBills)
    .where(and(eq(maintenanceBills.apartmentId, proof.apartmentId), ne(maintenanceBills.status, 'CANCELLED'), or(...scope)))
  const found = new Set(bills.map((b) => b.periodMonth))
  const missing = months.filter((m) => !found.has(m))
  if (missing.length) return c.json({ error: 'no bill for some months; generate bills for them first', missing }, 400)
  if (input.includeOneTime && !bills.some((b) => b.type === 'ONE_TIME')) {
    return c.json({ error: 'this flat has no one-time charge' }, 400)
  }

  const amount = input.amount ?? proof.amount
  const allocatable: AllocatableBill[] = bills.map((b) => ({ ...b, paid: Number(b.paid) }))
  const { allocations, leftover } = allocateProofPayment(amount, allocatable)
  if (allocations.length === 0) return c.json({ error: 'the chosen months are already fully paid' }, 400)
  if (leftover > 0) {
    return c.json({ error: 'the amount is more than what is owed for the chosen months; add months or correct the amount', leftover }, 400)
  }

  // Claim the proof first so two admins cannot verify it twice.
  const reviewerId = actingUserId(c)!
  const [claimed] = await db
    .update(paymentProofs)
    .set({ status: 'VERIFIED', amount, reviewNote: input.note || null, reviewedBy: reviewerId, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(paymentProofs.id, id), eq(paymentProofs.status, 'PENDING')))
    .returning()
  if (!claimed) return c.json({ error: 'proof was reviewed by someone else' }, 409)

  let created: { id: string }[]
  try {
    created = await db
      .insert(payments)
      .values(allocations.map((a) => ({
        billId: a.billId,
        apartmentId: proof.apartmentId,
        amount: a.amount,
        method: proof.method,
        reference: proof.reference,
        notes: `Proof ${proof.id}`,
        paidAt: proof.paidOn,
        recordedBy: reviewerId,
        proofId: proof.id,
      })))
      .returning({ id: payments.id })
  } catch (error) {
    await db
      .update(paymentProofs)
      .set({ status: 'PENDING', amount: proof.amount, reviewNote: null, reviewedBy: null, reviewedAt: null, updatedAt: new Date() })
      .where(eq(paymentProofs.id, id))
    throw error
  }

  // Recompute the status of every bill this payment touched in one statement.
  const billIds = allocations.map((a) => a.billId)
  await db.execute(sql`
    update maintenance_bills b
    set status = case when p.paid >= b.total_amount then 'PAID'::bill_status
                      when p.paid > 0 then 'PARTIALLY_PAID'::bill_status
                      else 'ISSUED'::bill_status end,
        updated_at = now()
    from (select bill_id, sum(amount) as paid from payments where bill_id in (${sql.join(billIds.map((b) => sql`${b}::uuid`), sql`, `)}) group by bill_id) p
    where b.id = p.bill_id
  `)
  for (const payment of created) await safePostPayment(db, payment.id, reviewerId)

  return c.json({ proof: claimed, allocations })
})

// Reject a pending proof with a reason the member can read.
proofRoutes.post('/:id/reject', requireRole('ADMIN'), zValidator('json', rejectProofSchema), async (c) => {
  const [updated] = await c
    .get('db')
    .update(paymentProofs)
    .set({ status: 'REJECTED', reviewNote: c.req.valid('json').note, reviewedBy: actingUserId(c)!, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(paymentProofs.id, c.req.param('id')), eq(paymentProofs.status, 'PENDING')))
    .returning()
  if (!updated) return c.json({ error: 'not found or already reviewed' }, 409)
  return c.json(updated)
})
