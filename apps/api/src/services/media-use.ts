import { can } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, exists, not, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { openClassesSql } from '../lib/access'
import type { ProfileActor } from '../middleware/auth'
import { usedInCourses } from './courses.service'

/**
 * Where a file of an organisation is used. Both answers are conditions on a query of
 * `media_assets`. A new column or text that points at a file goes into both, in every place that
 * is not for everyone: `inUse` keeps it from being deleted, `openFiles` says who may open it.
 */

const id = s.mediaAssets.id
const one = { one: sql`1` }

/** A file or the picture of a class: of any, or only of the classes that `where` leaves. */
function usedInClasses(db: Deps['db'], where?: SQL): SQL {
  return or(
    exists(
      db
        .select(one)
        .from(s.classFiles)
        .innerJoin(s.classes, eq(s.classes.id, s.classFiles.classId))
        .where(and(eq(s.classFiles.mediaAssetId, id), where)),
    ),
    exists(
      db
        .select(one)
        .from(s.classes)
        .where(and(eq(s.classes.thumbnailMediaId, id), where)),
    ),
  ) as SQL
}

/** A file or the picture of a class template. */
function usedInTemplates(db: Deps['db']): SQL {
  return or(
    exists(
      db.select(one).from(s.classTemplateFiles).where(eq(s.classTemplateFiles.mediaAssetId, id)),
    ),
    exists(db.select(one).from(s.classTemplates).where(eq(s.classTemplates.thumbnailMediaId, id))),
  ) as SQL
}

/** The organisation's picture, logo or teaching sample. */
const usedOnProfile = (db: Deps['db']): SQL =>
  exists(
    db
      .select(one)
      .from(s.profiles)
      .where(
        or(
          eq(s.profiles.avatarMediaId, id),
          eq(s.profiles.logoMediaId, id),
          eq(s.profiles.teachingSampleMediaId, id),
        ),
      ),
  )

/**
 * Whether anything still uses a file: a lesson item, live or in a draft, a course's picture or
 * preview, a picture inside a text, a file or the picture of a class or a class template, the
 * organisation's picture, logo or teaching sample, or a company's registry document.
 */
export function inUse(db: Deps['db']): SQL<boolean> {
  return or(
    usedInCourses(db),
    usedInClasses(db),
    usedInTemplates(db),
    usedOnProfile(db),
    exists(
      db.select(one).from(s.legalEntities).where(eq(s.legalEntities.registryDocumentMediaId, id)),
    ),
  ) as SQL<boolean>
}

/**
 * Whether the actor may open a file of their organisation (ADR 029): one on a course they were
 * given, on a class they run or teach, or, for whoever sets classes up, on a template. What they
 * uploaded themselves is theirs until it is put somewhere. Undefined when they may open any.
 */
export function openFiles(db: Deps['db'], actor: ProfileActor): SQL | undefined {
  if (actor.access.courses === 'all' && actor.access.classes === 'all') return undefined
  return or(
    usedInCourses(db, actor),
    usedInClasses(db, openClassesSql(actor)),
    can(actor, 'class.manage') ? usedInTemplates(db) : undefined,
    usedOnProfile(db),
    and(eq(s.mediaAssets.uploaderId, actor.userId), not(inUse(db))),
  )
}
