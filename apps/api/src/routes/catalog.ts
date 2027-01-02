import { catalogQuerySchema, classListQuerySchema } from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import type { AppEnv } from '../middleware/auth'
import { requireClasses } from '../middleware/classes-enabled'
import { ensureSite, onSite, requireSite } from '../middleware/site'
import { CatalogService } from '../services/catalog.service'
import { SitesService } from '../services/sites.service'

/**
 * One profile's public course site. Authentication is optional and only adds the viewer's
 * enrollment state. There is no catalogue across profiles: without a site every route is a 404.
 */
export const catalogRoutes = (deps: Deps) => {
  const catalog = new CatalogService(deps)
  const sites = new SitesService(deps)
  return (
    new Hono<AppEnv>()
      .use(requireSite())
      .get('/site', async (c) => c.json({ site: await sites.view(ensureSite(c.get('site'))) }, 200))
      .get('/categories', async (c) =>
        c.json({ items: await catalog.categories(ensureSite(c.get('site'))) }, 200),
      )
      .get('/courses', validate('query', catalogQuerySchema), async (c) =>
        c.json(await catalog.list(ensureSite(c.get('site')), c.req.valid('query')), 200),
      )
      .get('/courses/:slug', async (c) => {
        const course = await catalog.detail(
          ensureSite(c.get('site')),
          c.req.param('slug'),
          c.get('user'),
        )
        return c.json({ course }, 200)
      })
      // Classes stand on their own beside the courses (ADR 027). With classes off the list is empty.
      .get('/classes', validate('query', classListQuerySchema), async (c) =>
        c.json(await catalog.classes(ensureSite(c.get('site')), c.req.valid('query')), 200),
      )
      .get('/classes/:id', requireClasses(deps), onSite(deps, 'id', 'class'), async (c) => {
        const cls = await catalog.classPage(
          ensureSite(c.get('site')),
          c.req.param('id'),
          c.get('user'),
        )
        return c.json({ class: cls }, 200)
      })
  )
}
