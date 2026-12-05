import { and, eq, inArray } from 'drizzle-orm'
import { apartments, billConfig, billLineItems, maintenanceBills, societyConfig, type Database } from '@opensociety/db'
import { BHAVIK_RIVERSIDE, bhavikRiversideFlats, dueDateForPeriod, monthRange, periodMonthOf } from '@opensociety/shared'
import { ensureChartOfAccounts } from '../lib/coa'
import { generateMonthlyBills } from '../lib/generate-bills'
import { postMonthlyBills, postBill } from '../lib/ledger-posting'

const DUE_DAY = 10
const MAINTENANCE_LINE = { description: 'Monthly maintenance', amount: BHAVIK_RIVERSIDE.monthlyMaintenance, taxRatePct: 0 }

export type SetupOptions = {
  // Last month to bill (YYYY-MM); defaults to the current month.
  throughMonth?: string
  // When the one-time charge was due; defaults to the first billing month.
  oneTimeDueDate?: Date
  log?: (line: string) => void
}

// One-off, repeatable setup for Bhavik Riverside: society details, the 28 flats,
// the chart of accounts, the ₹1,500 monthly bill template, one monthly bill per
// flat for every month since January 2015, and the ₹50,000 one-time charge per
// flat. Safe to run again: anything that already exists is left alone, so it
// can also be re-run later to add missing months.
export async function setupBhavikRiverside(db: Database, options: SetupOptions = {}) {
  const log = options.log ?? (() => {})
  const through = options.throughMonth ?? periodMonthOf(new Date())

  const [society] = await db.select({ id: societyConfig.id }).from(societyConfig).limit(1)
  if (!society) {
    // Address fields are required; the admin fills them in on the Society page.
    await db.insert(societyConfig).values({ name: BHAVIK_RIVERSIDE.name, address: '-', city: '-', state: '-', pincode: '-' })
    log('Created society details (edit the address on the Society page)')
  }

  const inserted = await db.insert(apartments).values(bhavikRiversideFlats()).onConflictDoNothing().returning({ id: apartments.id })
  log(`Flats: ${inserted.length} added, ${28 - inserted.length} already there`)

  await ensureChartOfAccounts(db)

  const [config] = await db.select({ id: billConfig.id }).from(billConfig).limit(1)
  if (!config) {
    await db.insert(billConfig).values({ dueDayOfMonth: DUE_DAY, lineItems: [MAINTENANCE_LINE], interestEnabled: false })
    log('Saved the ₹1,500 monthly bill template')
  }

  let created = 0
  const months = monthRange(BHAVIK_RIVERSIDE.firstBillingMonth, through)
  for (const month of months) {
    const result = await generateMonthlyBills(db, {
      periodMonth: month,
      title: `Maintenance ${month}`,
      dueDate: new Date(dueDateForPeriod(month, DUE_DAY)),
      lineItems: [MAINTENANCE_LINE],
    })
    if (result.created) {
      // Date back-filled bills to their own month so ledger reports by year are right.
      await db
        .update(maintenanceBills)
        .set({ issuedAt: new Date(`${month}-01T00:00:00.000Z`) })
        .where(inArray(maintenanceBills.id, result.billIds))
      await postMonthlyBills(db, month)
    }
    created += result.created
  }
  log(`Monthly bills: ${created} added for ${months.length} months (${BHAVIK_RIVERSIDE.firstBillingMonth} to ${through})`)

  const flats = await db.select({ id: apartments.id }).from(apartments).where(eq(apartments.isActive, true))
  const dueDate = options.oneTimeDueDate ?? new Date(dueDateForPeriod(BHAVIK_RIVERSIDE.firstBillingMonth, DUE_DAY))
  let oneTime = 0
  for (const flat of flats) {
    const [existing] = await db
      .select({ id: maintenanceBills.id })
      .from(maintenanceBills)
      .where(and(eq(maintenanceBills.apartmentId, flat.id), eq(maintenanceBills.type, 'ONE_TIME'), eq(maintenanceBills.title, BHAVIK_RIVERSIDE.oneTimeTitle)))
      .limit(1)
    if (existing) continue
    const [bill] = await db
      .insert(maintenanceBills)
      .values({
        apartmentId: flat.id, type: 'ONE_TIME', title: BHAVIK_RIVERSIDE.oneTimeTitle, dueDate, issuedAt: dueDate,
        subtotal: BHAVIK_RIVERSIDE.oneTimeMaintenance, totalAmount: BHAVIK_RIVERSIDE.oneTimeMaintenance,
      })
      .returning({ id: maintenanceBills.id })
    await db.insert(billLineItems).values({ billId: bill.id, description: BHAVIK_RIVERSIDE.oneTimeTitle, amount: BHAVIK_RIVERSIDE.oneTimeMaintenance })
    await postBill(db, bill.id)
    oneTime++
  }
  log(`One-time charges: ${oneTime} added`)
  return { flatsAdded: inserted.length, monthlyBillsAdded: created, oneTimeAdded: oneTime, months: months.length }
}
