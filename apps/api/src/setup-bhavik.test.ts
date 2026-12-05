import { afterAll, beforeAll, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { eq } from 'drizzle-orm'
import { apartments, billConfig, journalEntries, maintenanceBills, societyConfig, type Database } from '@opensociety/db'
import { setupBhavikRiverside } from './setup/bhavik-riverside'

const postgres = new PGlite()
const pg = drizzle(postgres)
const db = pg as unknown as Database

beforeAll(async () => {
  const directory = new URL('../../../packages/db/drizzle/', import.meta.url)
  const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', directory), 'utf8'))
  for (const entry of journal.entries) await postgres.exec(readFileSync(new URL(`${entry.tag}.sql`, directory), 'utf8'))
}, 30_000)
afterAll(async () => postgres.close())

it('creates the society, 28 flats, monthly bills since 2015 and the one-time charge, and is safe to re-run', async () => {
  const first = await setupBhavikRiverside(db, { throughMonth: '2015-12' })
  expect(first).toEqual({ flatsAdded: 28, monthlyBillsAdded: 28 * 12, oneTimeAdded: 28, months: 12 })

  expect((await pg.select().from(societyConfig))[0].name).toBe('Bhavik Riverside')
  expect(await pg.select().from(apartments)).toHaveLength(28)
  expect((await pg.select().from(billConfig))[0].lineItems).toEqual([{ description: 'Monthly maintenance', amount: 150000, taxRatePct: 0 }])

  const monthly = await pg.select().from(maintenanceBills).where(eq(maintenanceBills.type, 'MONTHLY'))
  expect(monthly.every((b) => b.totalAmount === 150000)).toBe(true)
  const march = monthly.find((b) => b.periodMonth === '2015-03')!
  expect(march.issuedAt.toISOString()).toBe('2015-03-01T00:00:00.000Z')
  const oneTime = await pg.select().from(maintenanceBills).where(eq(maintenanceBills.type, 'ONE_TIME'))
  expect(oneTime.every((b) => b.totalAmount === 5000000)).toBe(true)
  // Every bill is posted to the ledger.
  expect(await pg.select().from(journalEntries)).toHaveLength(28 * 12 + 28)

  // Re-running adds only the new months.
  const again = await setupBhavikRiverside(db, { throughMonth: '2016-01' })
  expect(again).toEqual({ flatsAdded: 0, monthlyBillsAdded: 28, oneTimeAdded: 0, months: 13 })
  expect(await pg.select().from(maintenanceBills)).toHaveLength(28 * 13 + 28)
}, 60_000)
