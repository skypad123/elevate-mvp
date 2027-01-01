import { createMiddleware } from 'hono/factory'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import { type Site, SitesService } from '../services/sites.service'
import type { AppEnv } from './auth'

/**
 * For every learner route. `authenticate` has worked out which profile's course site the request
 * is for; without one there is nothing to show, because no route answers across profiles.
 */
export const requireSite = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!c.get('site')) throw errors.siteNotFound()
    await next()
  })

export function ensureSite(site: Site | null): Site {
  if (!site) throw errors.siteNotFound()
  return site
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Kind = 'enrollment' | 'seat' | 'block' | 'event' | 'class' | 'course'
const WHAT: Record<Kind, string> = {
  enrollment: 'Enrollment',
  seat: 'Class',
  block: 'Class',
  event: 'Mark',
  class: 'Class',
  course: 'Course',
}

/**
 * Answers 404 when the thing named in the path belongs to another profile than the site the
 * request came from. It runs before the handler, which then checks whose enrollment it is.
 */
export const onSite = (deps: Deps, param: string, kind: Kind) => {
  const sites = new SitesService(deps)
  const check: Record<Kind, (site: Site, id: string) => Promise<void>> = {
    enrollment: (site, id) => sites.assertEnrollment(site, id),
    seat: (site, id) => sites.assertSeat(site, id),
    block: (site, id) => sites.assertBlock(site, id),
    event: (site, id) => sites.assertAttendanceEvent(site, id),
    class: (site, id) => sites.assertClass(site, id),
    course: (site, id) => sites.assertCourse(site, id),
  }
  return createMiddleware<AppEnv>(async (c, next) => {
    const id = c.req.param(param)
    if (!id || !UUID.test(id)) throw errors.notFound(WHAT[kind])
    await check[kind](ensureSite(c.get('site')), id)
    await next()
  })
}
