import { createDb } from '@opensociety/db'
import { setupBhavikRiverside } from './bhavik-riverside'

// Usage (from apps/api, with DATABASE_URL in apps/api/.env or the shell):
//   pnpm setup:bhavik            -> bills every month from 2015-01 to this month
//   pnpm setup:bhavik 2026-12    -> bills through the given month
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Put it in apps/api/.env or your shell first.')
  process.exit(1)
}
const throughMonth = process.argv[2]
if (throughMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(throughMonth)) {
  console.error('The month must look like 2026-12.')
  process.exit(1)
}

setupBhavikRiverside(createDb(url), { throughMonth, log: (line) => console.log(line) })
  .then(() => console.log('Bhavik Riverside setup complete.'))
  .catch((error) => {
    console.error('Setup failed:', error)
    process.exit(1)
  })
