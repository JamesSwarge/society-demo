import { pgTable, uuid, text, integer, timestamp, index } from 'drizzle-orm/pg-core'
import { apartments } from './apartments'
import { users } from './users'
import { paymentMethod, proofStatus } from './enums'

// A payment a member (or the admin, for old records) reports for a flat, with an
// optional receipt/screenshot in uploads storage. Nothing counts as paid until an
// admin verifies it; verification creates `payments` rows (one per bill covered)
// that point back here through payments.proof_id.
// Money is in paise, like the rest of the finance tables.
export const paymentProofs = pgTable('payment_proofs', {
  id: uuid('id').primaryKey().defaultRandom(),
  apartmentId: uuid('apartment_id')
    .notNull()
    .references(() => apartments.id),
  submittedBy: uuid('submitted_by')
    .notNull()
    .references(() => users.id),
  amount: integer('amount').notNull(),
  paidOn: timestamp('paid_on').notNull(),
  method: paymentMethod('method').notNull(),
  reference: text('reference'),
  // What the member says the payment was for, e.g. "Jan-Jun 2019".
  memberNote: text('member_note'),
  // Uploads storage key and content type. Required for members; the admin may
  // record old cash payments without a receipt.
  fileKey: text('file_key'),
  fileType: text('file_type'),
  status: proofStatus('status').notNull().default('PENDING'),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('payment_proofs_apartment_id_idx').on(t.apartmentId),
  index('payment_proofs_status_idx').on(t.status),
])
