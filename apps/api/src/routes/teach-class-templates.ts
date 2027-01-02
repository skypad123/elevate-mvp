import {
  addClassFileSchema,
  createClassTemplateSchema,
  saveAsTemplateSchema,
  setClassCoursesSchema,
  setPlanLessonsSchema,
  updateClassFileSchema,
  updateClassTemplateSchema,
} from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import { type AppEnv, ensureActor, requireProfile, uuidParam } from '../middleware/auth'
import { requireClasses } from '../middleware/classes-enabled'
import { ClassTemplatesService } from '../services/class-templates.service'

/**
 * Class templates in Elevate Teach (ADR 028), mounted at `/teach` beside `teach-classes.ts`. Whoever
 * sets classes up, admins included, shares the templates, and they alone see and change templates: every route here, the
 * reads too, needs `class.manage`. All of them answer 404 while the `CLASSES` setting is off.
 */
export const teachClassTemplateRoutes = (deps: Deps) => {
  const templates = new ClassTemplatesService(deps)
  const enabled = requireClasses(deps)
  const manage = requireProfile(deps, 'class.manage')
  const templateId = uuidParam('id', 'Template')
  const fileId = uuidParam('fileId', 'File')
  const base = '/profiles/:profileId/class-templates'

  return new Hono<AppEnv>()
    .get(base, enabled, manage, async (c) =>
      c.json({ items: await templates.list(ensureActor(c.get('actor'))) }, 200),
    )
    .post(base, enabled, manage, validate('json', createClassTemplateSchema), async (c) => {
      const template = await templates.create(ensureActor(c.get('actor')), c.req.valid('json'))
      return c.json({ template }, 200)
    })
    .post(
      '/profiles/:profileId/classes/:id/template',
      enabled,
      manage,
      uuidParam('id', 'Class'),
      validate('json', saveAsTemplateSchema),
      async (c) => {
        const actor = ensureActor(c.get('actor'))
        const template = await templates.saveClass(actor, c.req.param('id'), c.req.valid('json'))
        return c.json({ template }, 200)
      },
    )
    .get(`${base}/:id`, enabled, manage, templateId, async (c) => {
      const template = await templates.get(ensureActor(c.get('actor')), c.req.param('id'))
      return c.json({ template }, 200)
    })
    .patch(
      `${base}/:id`,
      enabled,
      manage,
      templateId,
      validate('json', updateClassTemplateSchema),
      async (c) => {
        const actor = ensureActor(c.get('actor'))
        const template = await templates.update(actor, c.req.param('id'), c.req.valid('json'))
        return c.json({ template }, 200)
      },
    )
    .delete(`${base}/:id`, enabled, manage, templateId, async (c) => {
      await templates.remove(ensureActor(c.get('actor')), c.req.param('id'))
      return c.json({ ok: true as const }, 200)
    })
    .put(
      `${base}/:id/courses`,
      enabled,
      manage,
      templateId,
      validate('json', setClassCoursesSchema),
      async (c) => {
        const actor = ensureActor(c.get('actor'))
        const template = await templates.setCourses(actor, c.req.param('id'), c.req.valid('json'))
        return c.json({ template }, 200)
      },
    )
    .get(`${base}/:id/plan`, enabled, manage, templateId, async (c) => {
      const plan = await templates.plan(ensureActor(c.get('actor')), c.req.param('id'))
      return c.json({ plan }, 200)
    })
    .put(
      `${base}/:id/plan/lessons`,
      enabled,
      manage,
      templateId,
      validate('json', setPlanLessonsSchema),
      async (c) => {
        const actor = ensureActor(c.get('actor'))
        const plan = await templates.setLessons(actor, c.req.param('id'), c.req.valid('json'))
        return c.json({ plan }, 200)
      },
    )
    .post(
      `${base}/:id/files`,
      enabled,
      manage,
      templateId,
      validate('json', addClassFileSchema),
      async (c) => {
        const actor = ensureActor(c.get('actor'))
        const plan = await templates.addFile(actor, c.req.param('id'), c.req.valid('json'))
        return c.json({ plan }, 200)
      },
    )
    .patch(
      `${base}/:id/files/:fileId`,
      enabled,
      manage,
      templateId,
      fileId,
      validate('json', updateClassFileSchema),
      async (c) => {
        const plan = await templates.updateFile(
          ensureActor(c.get('actor')),
          c.req.param('id'),
          c.req.param('fileId'),
          c.req.valid('json'),
        )
        return c.json({ plan }, 200)
      },
    )
    .delete(`${base}/:id/files/:fileId`, enabled, manage, templateId, fileId, async (c) => {
      const plan = await templates.removeFile(
        ensureActor(c.get('actor')),
        c.req.param('id'),
        c.req.param('fileId'),
      )
      return c.json({ plan }, 200)
    })
}
