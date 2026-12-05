import { z } from 'zod'
import { paymentMethodSchema } from './enums'

// Money is integer paise (₹1 = 100 paise) everywhere.

const periodMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'expected YYYY-MM')

export const proofStatusSchema = z.enum(['PENDING', 'VERIFIED', 'REJECTED'])
export type ProofStatus = z.infer<typeof proofStatusSchema>

// Uploaded file types accepted as proof (same list the uploads route stores).
export const PROOF_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const

// A member (or the admin) reporting a payment for a flat.
export const submitProofSchema = z.object({
  apartmentId: z.string().uuid(),
  amount: z.number().int().positive(),
  paidOn: z.string().datetime(),
  method: paymentMethodSchema,
  reference: z.string().trim().max(200).optional(),
  memberNote: z.string().trim().max(500).optional(),
  fileKey: z.string().min(1).max(200).optional(),
  fileType: z.enum(PROOF_FILE_TYPES).optional(),
}).refine((v) => !v.fileKey === !v.fileType, { message: 'fileKey and fileType go together', path: ['fileType'] })
export type SubmitProofInput = z.infer<typeof submitProofSchema>

// Admin verifying a proof: which months (and/or the one-time charge) it pays for.
// `amount` corrects the submitted amount when the receipt shows a different figure.
export const verifyProofSchema = z.object({
  months: z.array(periodMonth).max(600).default([]),
  includeOneTime: z.boolean().default(false),
  amount: z.number().int().positive().optional(),
  note: z.string().trim().max(500).optional(),
}).refine((v) => v.months.length > 0 || v.includeOneTime, { message: 'choose at least one month or the one-time charge', path: ['months'] })
export type VerifyProofInput = z.infer<typeof verifyProofSchema>

export const rejectProofSchema = z.object({ note: z.string().trim().min(1).max(500) })

// ----- ProofAllocation -----

export type AllocatableBill = { id: string; type: 'MONTHLY' | 'ONE_TIME'; periodMonth: string | null; total: number; paid: number }
export type ProofAllocation = { billId: string; amount: number }

// Spreads a payment over bills: the one-time charge first, then months oldest
// first. Each bill takes at most what is still owed on it, so the last bill may be
// part-paid. `leftover` > 0 means the payment is larger than the chosen dues.
export function allocateProofPayment(amount: number, bills: AllocatableBill[]): { allocations: ProofAllocation[]; leftover: number } {
  const ordered = [...bills].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'ONE_TIME' ? -1 : 1
    return (a.periodMonth ?? '').localeCompare(b.periodMonth ?? '')
  })
  let remaining = amount
  const allocations: ProofAllocation[] = []
  for (const bill of ordered) {
    if (remaining <= 0) break
    const owed = Math.max(bill.total - bill.paid, 0)
    if (owed === 0) continue
    const take = Math.min(owed, remaining)
    allocations.push({ billId: bill.id, amount: take })
    remaining -= take
  }
  return { allocations, leftover: remaining }
}

// ----- Months -----

// Inclusive list of 'YYYY-MM' from `from` to `to`; empty when from > to.
export function monthRange(from: string, to: string): string[] {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  const out: string[] = []
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
  }
  return out
}

// ----- Payment register (the report every member can see) -----

export type CellStatus = 'PAID' | 'PARTIAL' | 'DUE' | 'NONE'
export type RegisterApartment = { id: string; tower: string; apartmentNo: string; floor: number | null }
export type RegisterBill = { apartmentId: string; type: 'MONTHLY' | 'ONE_TIME'; periodMonth: string | null; total: number; paid: number }

export type RegisterRow = {
  apartmentId: string
  flat: string
  wing: string
  floor: number | null
  months: Record<string, CellStatus>
  oneTime: CellStatus
  billed: number
  paid: number
  due: number
}

export type PaymentRegister = { from: string; to: string; months: string[]; rows: RegisterRow[]; totals: { billed: number; paid: number; due: number } }

export function cellStatus(total: number, paid: number): CellStatus {
  if (paid <= 0) return 'DUE'
  return paid >= total ? 'PAID' : 'PARTIAL'
}

export function flatLabel(tower: string, apartmentNo: string): string {
  return `${tower}-${apartmentNo}`
}

// One row per flat (wing, then flat number), one column per month in range.
// Totals cover the monthly bills in range plus the one-time charge.
export function buildPaymentRegister(from: string, to: string, apartments: RegisterApartment[], bills: RegisterBill[]): PaymentRegister {
  const months = monthRange(from, to)
  const inRange = new Set(months)
  const rows = new Map<string, RegisterRow>()
  const sorted = [...apartments].sort((a, b) => a.tower.localeCompare(b.tower) || a.apartmentNo.localeCompare(b.apartmentNo, undefined, { numeric: true }))
  for (const apt of sorted) {
    rows.set(apt.id, {
      apartmentId: apt.id, flat: flatLabel(apt.tower, apt.apartmentNo), wing: apt.tower, floor: apt.floor,
      months: Object.fromEntries(months.map((m) => [m, 'NONE' as CellStatus])), oneTime: 'NONE', billed: 0, paid: 0, due: 0,
    })
  }
  for (const bill of bills) {
    const row = rows.get(bill.apartmentId)
    if (!row) continue
    if (bill.type === 'ONE_TIME') {
      row.oneTime = row.oneTime === 'NONE' ? cellStatus(bill.total, bill.paid) : worse(row.oneTime, cellStatus(bill.total, bill.paid))
    } else if (bill.periodMonth && inRange.has(bill.periodMonth)) {
      row.months[bill.periodMonth] = cellStatus(bill.total, bill.paid)
    } else continue
    row.billed += bill.total
    row.paid += Math.min(bill.paid, bill.total)
    row.due += Math.max(bill.total - bill.paid, 0)
  }
  const list = [...rows.values()]
  const totals = list.reduce((t, r) => ({ billed: t.billed + r.billed, paid: t.paid + r.paid, due: t.due + r.due }), { billed: 0, paid: 0, due: 0 })
  return { from, to, months, rows: list, totals }
}

// ----- Year summaries and export tables -----

export type YearSummary = { months: number; paid: number; partial: number; due: number }

export function registerYears(register: PaymentRegister): string[] {
  return [...new Set(register.months.map((m) => m.slice(0, 4)))]
}

// How many of a flat's billed months in `year` are paid, part-paid or unpaid.
export function yearSummary(row: RegisterRow, year: string): YearSummary {
  const out = { months: 0, paid: 0, partial: 0, due: 0 }
  for (const [month, status] of Object.entries(row.months)) {
    if (!month.startsWith(year) || status === 'NONE') continue
    out.months++
    if (status === 'PAID') out.paid++
    else if (status === 'PARTIAL') out.partial++
    else out.due++
  }
  return out
}

const STATUS_TEXT: Record<CellStatus, string> = { PAID: 'Paid', PARTIAL: 'Part', DUE: 'Due', NONE: '' }
const rupees = (paise: number) => Math.round(paise) / 100

// Rows for spreadsheet/PDF export: a by-year summary and a full by-month grid.
// Amounts are in rupees.
export function registerTables(register: PaymentRegister): { byYear: (string | number)[][]; byMonth: (string | number)[][] } {
  const years = registerYears(register)
  const byYear: (string | number)[][] = [
    ['Flat', 'Wing', ...years, 'One-time', 'Billed (Rs)', 'Paid (Rs)', 'Due (Rs)'],
    ...register.rows.map((r) => [
      r.flat, r.wing,
      ...years.map((y) => { const s = yearSummary(r, y); return s.months ? `${s.paid}/${s.months}${s.partial ? ` +${s.partial} part` : ''}` : '' }),
      STATUS_TEXT[r.oneTime], rupees(r.billed), rupees(r.paid), rupees(r.due),
    ]),
    ['Total', '', ...years.map(() => ''), '', rupees(register.totals.billed), rupees(register.totals.paid), rupees(register.totals.due)],
  ]
  const byMonth: (string | number)[][] = [
    ['Flat', 'Wing', 'One-time', ...register.months],
    ...register.rows.map((r) => [r.flat, r.wing, STATUS_TEXT[r.oneTime], ...register.months.map((m) => STATUS_TEXT[r.months[m]])]),
  ]
  return { byYear, byMonth }
}

function worse(a: CellStatus, b: CellStatus): CellStatus {
  const rank: Record<CellStatus, number> = { DUE: 0, PARTIAL: 1, PAID: 2, NONE: 3 }
  return rank[a] <= rank[b] ? a : b
}

// ----- Bhavik Riverside -----

// 7 floors, 4 flats per floor numbered x01..x04. On every floor x01 and x02 are
// A wing, x03 and x04 are B wing: 14 flats per wing, 28 in all.
export const BHAVIK_RIVERSIDE = {
  name: 'Bhavik Riverside',
  floors: 7,
  monthlyMaintenance: 150000, // ₹1,500
  oneTimeMaintenance: 5000000, // ₹50,000
  firstBillingMonth: '2015-01',
  oneTimeTitle: 'One-time maintenance',
} as const

export function bhavikRiversideFlats(): { tower: string; apartmentNo: string; floor: number }[] {
  const flats: { tower: string; apartmentNo: string; floor: number }[] = []
  for (let floor = 1; floor <= BHAVIK_RIVERSIDE.floors; floor++) {
    for (let unit = 1; unit <= 4; unit++) {
      flats.push({ tower: unit <= 2 ? 'A' : 'B', apartmentNo: `${floor}0${unit}`, floor })
    }
  }
  return flats
}
