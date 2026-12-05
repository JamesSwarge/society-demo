import { Hono } from 'hono'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { apartments, residencies, users } from '@opensociety/db'
import { withDb, withAuth, requireAuth, actingUserId } from '../middleware'
import type { AppEnv } from '../types'

// Who the signed-in user is: role, approval status and the flats they belong to.
// Open to PENDING users too, so the web app can show "awaiting approval".
export const meRoutes = new Hono<AppEnv>()
meRoutes.use('*', withDb)
meRoutes.use('*', withAuth)
meRoutes.use('*', requireAuth)

meRoutes.get('/', async (c) => {
  const db = c.get('db')
  const id = actingUserId(c)!
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, id))
    .limit(1)
  if (!user) return c.json({ error: 'not found' }, 404)
  const flats = await db
    .select({ id: apartments.id, tower: apartments.tower, apartmentNo: apartments.apartmentNo, floor: apartments.floor })
    .from(residencies)
    .innerJoin(apartments, eq(apartments.id, residencies.apartmentId))
    .where(and(eq(residencies.userId, id), isNull(residencies.endDate)))
    .orderBy(asc(apartments.tower), asc(apartments.apartmentNo))
  return c.json({ ...user, flats })
})
