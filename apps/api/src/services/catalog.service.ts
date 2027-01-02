import {
  type CatalogQuery,
  type CategoryCount,
  type ClassForSale,
  COURSE_CATEGORIES,
  type CourseCard,
  type CoursePublicView,
  type Page,
  previewIsShown,
  seatsLeft,
  type ViewerClassSeat,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, EmptyFilter, eq, ilike, or, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import { hasRole, type SessionUser } from '../middleware/auth'
import { loadActor } from './auth.service'
import {
  FOR_SALE_RELATIONS,
  onSale,
  planCoverage,
  seatsTaken,
  toClassForSale,
} from './class-checkout.service'
import { enrolCountOf, enrolCounts, versionIds } from './course-versions'
import { MediaService } from './media.service'
import { profileAvatarUrl } from './profiles.service'
import type { Site } from './sites.service'

type CourseWithCard = typeof s.courses.$inferSelect & {
  thumbnail: typeof s.mediaAssets.$inferSelect | null
  profile: Pick<typeof s.profiles.$inferSelect, 'displayName'>
  liveLessons: Array<{ id: string }>
}

/** Who is looking: only used to show courses that are not on sale to the people who may see them. */
type Viewer = Pick<SessionUser, 'id' | 'roles'>

const encodeOffset = (offset: number) => Buffer.from(String(offset)).toString('base64url')
const decodeOffset = (cursor?: string) => {
  if (!cursor) return 0
  const n = Number(Buffer.from(cursor, 'base64url').toString('utf8'))
  return Number.isInteger(n) && n >= 0 ? n : 0
}

/**
 * The courses of one profile's site (ADR 016). Course content is read through `learnerDb`, which sees only published
 * rows: the draft of an unpublished course is not part of what a learner is shown or sold.
 */
export class CatalogService {
  private readonly media: MediaService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
  }

  /** `previewUrl` is given only by `list`; My Learning's cards show no clip. */
  async toCard(course: CourseWithCard, previewUrl: string | null = null): Promise<CourseCard> {
    return {
      id: course.id,
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      category: course.category,
      priceCents: course.priceCents,
      thumbnailUrl: await this.media.publicUrl(course.thumbnail),
      previewUrl,
      teacherName: course.profile.displayName,
      enrolCount: course.enrolCount,
      lessonCount: course.liveLessons.length,
      publishedAt: course.publishedAt?.toISOString() ?? null,
    }
  }

  /** The categories the profile has live courses in, and none that would come up empty. */
  async categories(site: Site): Promise<CategoryCount[]> {
    const rows = await this.deps.db
      .select({ category: s.courses.category, count: sql<number>`count(*)::int` })
      .from(s.courses)
      .where(and(eq(s.courses.status, 'live'), eq(s.courses.profileId, site.profileId)))
      .groupBy(s.courses.category)
    const counts = new Map(rows.map((r) => [r.category, r.count]))
    return COURSE_CATEGORIES.flatMap((c) => {
      const count = counts.get(c.slug) ?? 0
      return count > 0 ? [{ slug: c.slug, label: c.label, count }] : []
    })
  }

  async list(site: Site, query: CatalogQuery): Promise<Page<CourseCard>> {
    const { learnerDb: db } = this.deps
    const like = query.q ? `%${query.q.replace(/[%_]/g, '\\$&')}%` : null
    const offset = decodeOffset(query.cursor)
    const rows = await db.query.courses.findMany({
      where: {
        status: 'live',
        profileId: site.profileId,
        ...(query.category ? { category: query.category } : {}),
        // Search matches the title or the summary. The teacher's name is not searched: every
        // course here is theirs.
        ...(like
          ? {
              RAW: (course) =>
                or(ilike(course.title, like), ilike(course.summary, like)) ?? EmptyFilter,
            }
          : {}),
      },
      with: {
        thumbnail: true,
        profile: true,
        liveLessons: { columns: { id: true } },
      },
      orderBy: (course, { desc }) =>
        query.sort === 'popular'
          ? [desc(enrolCountOf(course.versionGroupId)), desc(course.publishedAt)]
          : [desc(course.publishedAt), desc(course.createdAt)],
      limit: query.limit + 1,
      offset,
    })
    const counts = await enrolCounts(
      this.deps.db,
      rows.map((row) => row.versionGroupId),
    )
    const items: CourseCard[] = []
    const previewsOn = this.deps.env.COURSE_PREVIEWS
    for (const row of rows.slice(0, query.limit)) {
      // Whether the clip's video is still on the course is settled when the course is edited,
      // not here (ADR 011).
      const { previewKey } = row
      const shown = previewIsShown({
        enabled: row.previewEnabled,
        previewKey,
        sourceMediaId: row.previewSourceMediaId,
        previewsOn,
      })
      const previewUrl = shown && previewKey ? await this.deps.storage.getUrl(previewKey) : null
      items.push(
        await this.toCard(
          { ...row, enrolCount: counts.get(row.versionGroupId) ?? row.enrolCount },
          previewUrl,
        ),
      )
    }
    return {
      items,
      nextCursor: rows.length > query.limit ? encodeOffset(offset + query.limit) : null,
    }
  }

  /**
   * The version of the course that an address opens (ADR 023): the one the learner has, then for the
   * people on its profile and for staff the one they asked for, and for everyone else the one on
   * sale. So an old link to an earlier version never ends nowhere.
   */
  private async versionFor(site: Site, slug: string, viewer: Viewer | null): Promise<string> {
    const { learnerDb } = this.deps
    const asked = await learnerDb.query.courses.findFirst({
      where: { slug, profileId: site.profileId },
      columns: { id: true, profileId: true, versionGroupId: true },
    })
    if (!asked) throw errors.notFound('Course')
    const versions = await learnerDb.query.courses.findMany({
      where: { versionGroupId: asked.versionGroupId },
      columns: { id: true, status: true },
      orderBy: { major: 'desc' },
    })
    if (versions.length === 1) return asked.id
    const ids = versions.map((v) => v.id)
    if (viewer) {
      const mine = await learnerDb.query.enrollments.findMany({
        where: { userId: viewer.id, status: 'active', courseId: { in: ids } },
        columns: { courseId: true },
      })
      const has = ids.find((id) => mine.some((e) => e.courseId === id))
      if (has) return has
      if (await this.maySeeAll(viewer, asked.profileId)) return asked.id
    }
    return versions.find((v) => v.status === 'live')?.id ?? asked.id
  }

  /** Staff, and the people on the profile, also see a course that is not on sale. */
  private async maySeeAll(viewer: Viewer, profileId: string): Promise<boolean> {
    return (
      hasRole(viewer, 'support_agent') || (await loadActor(this.deps, viewer, profileId)) !== null
    )
  }

  async detail(site: Site, slug: string, viewer: Viewer | null): Promise<CoursePublicView> {
    const { learnerDb } = this.deps
    const courseId = await this.versionFor(site, slug, viewer)
    const course = await learnerDb.query.courses.findFirst({
      where: { id: courseId, profileId: site.profileId },
      with: {
        thumbnail: true,
        profile: { with: { owner: true, avatar: true } },
        liveLessons: {
          orderBy: { position: 'asc' },
          with: {
            livePrerequisites: true,
            liveArtefacts: {
              orderBy: { position: 'asc' },
              with: { media: { columns: { durationSeconds: true } } },
            },
          },
        },
      },
    })
    if (!course) throw errors.notFound('Course')
    // Through the learner client, so only the self-paced enrollment is reported: a class
    // enrollment for the same course is not this course page's to show.
    const enrollment = viewer
      ? await learnerDb.query.enrollments.findFirst({
          where: { courseId: course.id, userId: viewer.id },
        })
      : null
    // A course that is not on sale is still there for the learners who have it, as it was last
    // published, and for the people on its profile and staff; for everyone else there is no such
    // page.
    if (course.status !== 'live' && enrollment?.status !== 'active') {
      if (!viewer || !(await this.maySeeAll(viewer, course.profileId)))
        throw errors.notFound('Course')
    }
    const lessons = course.liveLessons.map((l) => ({
      id: l.id,
      title: l.title,
      summary: l.summary,
      position: l.position,
      prerequisiteIds: l.livePrerequisites.map((p) => p.prerequisiteLessonId),
      artefacts: l.liveArtefacts.map((a) => ({
        id: a.id,
        type: a.type,
        title: a.title,
        durationSeconds: a.durationSeconds ?? a.media?.durationSeconds ?? null,
      })),
    }))
    const { classes, viewerClassSeats } = await this.classesOf(
      await versionIds(this.deps.db, course.id),
      viewer,
    )
    const artefactCount = lessons.reduce((n, l) => n + l.artefacts.length, 0)
    const durationSeconds = lessons.reduce(
      (n, l) => n + l.artefacts.reduce((m, a) => m + (a.durationSeconds ?? 0), 0),
      0,
    )
    return {
      id: course.id,
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      descriptionJson: course.descriptionJson ?? null,
      category: course.category,
      priceCents: course.priceCents,
      currency: course.currency,
      thumbnailUrl: await this.media.publicUrl(course.thumbnail),
      publishedAt: course.publishedAt?.toISOString() ?? null,
      enrolCount:
        (await enrolCounts(this.deps.db, [course.versionGroupId])).get(course.versionGroupId) ??
        course.enrolCount,
      lessonCount: lessons.length,
      artefactCount,
      durationSeconds,
      // The public card keeps its field names; `id` is the profile's ID.
      teacher: {
        id: course.profile.id,
        displayName: course.profile.displayName,
        headline: course.profile.headline,
        bio: course.profile.bio,
        avatarUrl: await profileAvatarUrl(this.media, course.profile),
      },
      lessons,
      viewer: enrollment
        ? {
            enrollmentId: enrollment.id,
            status: enrollment.status,
            completedAt: enrollment.completedAt?.toISOString() ?? null,
          }
        : null,
      classes,
      viewerClassSeats,
    }
  }

  /**
   * The classes of every version of the course that are on sale, with seats left (a full class is listed, with none),
   * and the signed-in learner's seats in classes of the course. Class rows are not course
   * content, so they are read with `db`; the self-paced `viewer` is left as it is.
   */
  private async classesOf(
    courseIds: string[],
    viewer: Viewer | null,
  ): Promise<{ classes: ClassForSale[]; viewerClassSeats: ViewerClassSeat[] }> {
    const { db } = this.deps
    const now = this.deps.now()
    const rows = await db.query.classes.findMany({
      where: { courseId: { in: courseIds }, status: 'published' },
      with: FOR_SALE_RELATIONS,
    })
    const coverage = await planCoverage(db, rows)
    const classes: ClassForSale[] = []
    for (const row of rows) {
      const c = coverage.get(row.id)
      if (!c) continue
      if (onSale(this.deps, row, now, c.meetsMinimum) !== true) continue
      classes.push(toClassForSale(row, seatsLeft(row.seats, await seatsTaken(db, row.id, now)), c))
    }
    classes.sort((a, b) => (a.blocks[0]?.startsAt ?? '').localeCompare(b.blocks[0]?.startsAt ?? ''))
    const seats = viewer
      ? await db.query.enrollments.findMany({
          where: {
            userId: viewer.id,
            courseId: { in: courseIds },
            classId: { isNotNull: true },
            status: 'active',
          },
          columns: { id: true, classId: true, status: true },
          orderBy: { createdAt: 'asc' },
        })
      : []
    return {
      classes,
      viewerClassSeats: seats.flatMap((seat) =>
        seat.classId ? [{ classId: seat.classId, enrollmentId: seat.id, status: seat.status }] : [],
      ),
    }
  }
}
