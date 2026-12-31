import {
  checkoutRequestSchema,
  classCheckoutRequestSchema,
  quoteRequestSchema,
} from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import { type AppEnv, ensureUser, requireUser } from '../middleware/auth'
import { requireClasses } from '../middleware/classes-enabled'
import { rateLimit } from '../middleware/rate-limit'
import { ensureSite, onSite, requireSite } from '../middleware/site'
import { ClassCheckoutService } from '../services/class-checkout.service'
import { PaymentsService } from '../services/payments.service'
import { SitesService } from '../services/sites.service'

/** Buying on a course site: only that profile's courses and classes can be bought (ADR 016). */
export const checkoutRoutes = (deps: Deps) => {
  const payments = new PaymentsService(deps)
  const classCheckout = new ClassCheckoutService(deps)
  const classId = onSite(deps, 'classId', 'class')
  const courseId = onSite(deps, 'id', 'course')
  const sites = new SitesService(deps)
  return (
    new Hono<AppEnv>()
      .post(
        '/quote',
        requireUser(),
        requireSite(),
        rateLimit({ name: 'quote', limit: 60, windowMs: 60_000 }),
        validate('json', quoteRequestSchema),
        async (c) => {
          const body = c.req.valid('json')
          await sites.assertCourse(ensureSite(c.get('site')), body.courseId)
          return c.json(await payments.quoteFor(body.courseId, body.promoCode), 200)
        },
      )

      .post(
        '/courses/:id',
        requireUser(),
        courseId,
        validate('json', checkoutRequestSchema),
        async (c) => {
          const body = c.req.valid('json')
          const result = await payments.startCheckout(
            ensureUser(c.get('user')),
            c.req.param('id'),
            {
              promoCode: body.promoCode,
              locale: body.locale,
            },
          )
          return c.json(result, 200)
        },
      )
      // A seat in a class (docs/designs/scheduled-classes-selling.md, "Buying a seat"). Like every
      // class route, these answer 404 while `CLASSES` is off.
      .get('/classes/:classId', requireUser(), requireClasses(deps), classId, async (c) => {
        const promoCode = c.req.query('promoCode') || undefined
        const view = await classCheckout.view(c.req.param('classId'), promoCode)
        return c.json(view, 200)
      })
      .post(
        '/classes/:classId',
        requireUser(),
        requireClasses(deps),
        classId,
        validate('json', classCheckoutRequestSchema),
        async (c) => {
          const result = await classCheckout.start(
            ensureUser(c.get('user')),
            c.req.param('classId'),
            c.req.valid('json'),
          )
          return c.json(result, 200)
        },
      )
      .get('/sessions/:id/sync', requireUser(), requireSite(), async (c) => {
        const result = await payments.syncSession(
          ensureUser(c.get('user')),
          ensureSite(c.get('site')),
          c.req.param('id'),
        )
        return c.json(result, 200)
      })
  )
}
