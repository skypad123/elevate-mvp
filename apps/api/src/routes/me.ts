import { updateMeSchema } from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import { validate } from '../lib/validate'
import { type AppEnv, ensureUser, requireUser } from '../middleware/auth'
import { ensureSite, requireSite } from '../middleware/site'
import { AccountService } from '../services/account.service'
import { AuthService } from '../services/auth.service'
import { EnrollmentsService } from '../services/enrollments.service'
import { MediaService } from '../services/media.service'

export const meRoutes = (deps: Deps) => {
  const auth = new AuthService(deps)
  const account = new AccountService(deps)
  const media = new MediaService(deps)
  const enrollments = new EnrollmentsService(deps)
  return (
    new Hono<AppEnv>()
      .get('/enrollments', requireUser(), requireSite(), async (c) => {
        const items = await enrollments.listForUser(
          ensureUser(c.get('user')).id,
          ensureSite(c.get('site')),
        )
        return c.json({ items }, 200)
      })
      // The person's own roles, for the tabs of their settings in every portal. No course data.
      .get('/roles', requireUser(), async (c) => {
        const roles = await account.roles(ensureUser(c.get('user')))
        return c.json({ roles }, 200)
      })
      .patch('/', requireUser(), validate('json', updateMeSchema), async (c) => {
        const user = ensureUser(c.get('user'))
        const { avatarMediaId, ...change } = c.req.valid('json')
        // Support stands alone: what its staff set there is set from there.
        if (change.support && user.audience !== 'support')
          throw errors.forbidden('Support settings are changed in Support')
        const pictureOf = async (id: string | null | undefined) =>
          id ? await media.publicUrl(await media.getOwnedReadyAsset(user, id, 'image')) : id
        await account.update(user.id, {
          ...change,
          avatarUrl: await pictureOf(avatarMediaId),
          supportAvatarUrl: await pictureOf(change.support?.avatarMediaId),
        })
        return c.json({ user: await auth.buildAuthUser(user.id) }, 200)
      })
  )
}
