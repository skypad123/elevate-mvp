import {
  ANALYTICS_EVENTS,
  type ArtefactView,
  allowedStarts,
  type CourseDraftSummary,
  type CoursePreviewView,
  type CourseStatus,
  type CourseSummary,
  type CourseView,
  type CreateCourse,
  can,
  type DashboardCourse,
  type DashboardDraft,
  type DraftChanges,
  isEmptyDoc,
  type LessonView,
  type PrerequisiteEdge,
  type PublishCheck,
  type PublishInput,
  previewChangesLeft,
  previewIsShown,
  previewState,
  type QuizDefinition,
  quizDefinitionSchema,
  resolvePreview,
  slugify,
  type UpdateCourse,
  validateCourseForPublishing,
  validateDag,
  withSuffix,
} from '@elevate/core'
import { type AnyDb, type DraftDetails, schema as s } from '@elevate/db'
import { and, asc, eq, exists, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { givenCourses, givenCoursesSql } from '../lib/access'
import { datedOnly } from '../lib/class-blocks'
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { recordPlannedLessonDeleted } from './class-plan.service'
import { followToVersion } from './class-templates.service'
import {
  applyDraft,
  changesNothing,
  closeDraft,
  copyAsMajorVersion,
  type DraftCopy,
  type DraftTx,
  draftChanges,
  findDraft,
  needsMajorVersion,
  openDraft,
  withoutIds,
} from './course-drafts.service'
import { CoursePreviewService, isUsableVideo, videosOf } from './course-preview.service'
import { enrolCounts, versionsView } from './course-versions'
import {
  assertNobodyElseEdits,
  clearDraftLock,
  draftLockView,
  editorName,
  releaseDraftLock,
  takeDraftLock,
  useDraftLock,
} from './draft-lock.service'
import { MediaService } from './media.service'
import { forgetCourse, giveMadeCourse } from './member-access.service'
import { courseRunnerEmails } from './recipients'
import type { Tx } from './seat-refunds.service'
import { profileSiteUrl } from './sites.service'

type CourseRow = typeof s.courses.$inferSelect
type LessonRow = typeof s.lessons.$inferSelect
type ArtefactRow = typeof s.artefacts.$inferSelect
type MediaRow = typeof s.mediaAssets.$inferSelect

/** What the preview rule reads of a course's lessons, in learner order. */
type PreviewLesson = {
  title: string
  artefacts: Array<{ type: ArtefactRow['type']; title: string; media: MediaRow | null }>
}

/**
 * Which rows an edit reaches: the course's own rows (`null`), or the draft copy of a course that
 * was published before. Every read and write inside an edit is limited to one of the two.
 */
type Scope = string | null

const inScope = (column: typeof s.lessons.changeSetId, scope: Scope) =>
  scope === null ? isNull(column) : eq(column, scope)
const scopeFilter = (scope: Scope) =>
  scope === null ? { changeSetId: { isNull: true as const } } : { changeSetId: scope }

/** An edit under way: the course's row is locked, and it is a draft. */
type Edit = {
  tx: DraftTx
  course: CourseRow
  scope: Scope
  copy: DraftCopy | null
}

/** The course as its draft has it: the details changed in the copy, over the published ones. */
const withDetails = <T extends CourseRow>(course: T, copy: DraftCopy | null): T =>
  copy ? { ...course, ...copy.details } : course

/** A course's lesson with everything that the publish checklist reads of it. */
type LessonContent = LessonRow & {
  prerequisites: { prerequisiteLessonId: string }[]
  artefacts: (ArtefactRow & {
    media: MediaRow | null
    quiz: typeof s.quizzes.$inferSelect | null
  })[]
}
const LESSON_CONTENT = {
  prerequisites: true,
  artefacts: {
    orderBy: { position: 'asc', createdAt: 'asc' },
    with: { media: true, quiz: true },
  },
} as const

/** What is between a version of a course and its publication. */
function checklistOf(
  course: CourseRow,
  { hasCover, payable }: { hasCover: boolean; payable: boolean },
  lessons: readonly LessonContent[],
): PublishCheck {
  return validateCourseForPublishing({
    title: course.title,
    summary: course.summary,
    category: course.category,
    priceCents: course.priceCents,
    hasThumbnail: hasCover,
    hasDescription: !isEmptyDoc(course.descriptionJson),
    lessons: lessons.map((l) => ({
      id: l.id,
      title: l.title,
      artefacts: l.artefacts.map((a) => {
        const quiz = a.quiz ? quizFromRow(a.quiz) : null
        return {
          id: a.id,
          type: a.type,
          title: a.title,
          mediaStatus: a.media?.status ?? null,
          hasContent: !isEmptyDoc(a.contentJson),
          quizQuestionCount: quiz?.questions.length ?? 0,
          quizComplete: quizDefinitionSchema.safeParse(quiz).success,
        }
      }),
    })),
    prerequisites: lessons.flatMap((l) =>
      l.prerequisites.map((p) => ({ lessonId: l.id, prerequisiteId: p.prerequisiteLessonId })),
    ),
    // Nobody buys a replaced version, and the people who have it still need its corrections.
    payable: payable || course.status === 'replaced',
  })
}

/**
 * The course builder: reads and edits of course content for Teach, the moves between draft, live,
 * on hold and archived, and the read Support uses to look at a course.
 *
 * Only a draft can be edited (ADR 021). Every edit runs through `editing`, which locks the course's
 * row and refuses what is published, so an edit can never land on a course that was published a
 * moment before.
 *
 * This file and `course-drafts.service.ts` are the only two that touch the `lessons`, `artefacts`,
 * `quizzes` and `lesson_prerequisites` tables directly. Those tables hold the draft rows of a course
 * beside its published ones, so everything learner-facing reads the live views through `learnerDb`
 * instead (`schema-guard.test.ts` enforces this).
 */
export class CoursesService {
  private readonly media: MediaService
  private readonly previews: CoursePreviewService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
    this.previews = new CoursePreviewService(deps)
  }

  // ── loading ──────────────────────────────────────────────────────────────

  /**
   * The full builder view of a course.
   *
   * - `actor`: the course must be one that they were given; any other is reported as not found.
   * - `published`: the rows that learners have, whatever draft there is beside them. Without it, the
   *   version its teachers work on: the draft if there is one.
   * - `tx`: the transaction to read in, when the caller holds one.
   *
   * This is the one place where a filter in code, not a view, keeps drafts out of a read: a draft
   * artefact always sits under a draft lesson, so choosing the lessons chooses the whole tree.
   */
  async loadCourseView(
    courseId: string,
    options: { actor?: ProfileActor; published?: boolean; tx?: DraftTx } = {},
  ): Promise<CourseView> {
    const db = options.tx ?? this.deps.db
    const row = await db.query.courses.findFirst({
      where: { AND: [{ id: courseId }, options.actor ? givenCourses(options.actor) : {}] },
      with: {
        thumbnail: true,
        profile: { with: { owner: true, payoutAccount: true } },
      },
    })
    if (!row) throw errors.notFound('Course')
    const copy = options.published ? null : await findDraft(db, courseId)
    const course = withDetails(row, copy)
    const cover =
      course.thumbnailMediaId === row.thumbnailMediaId
        ? row.thumbnail
        : course.thumbnailMediaId
          ? await db.query.mediaAssets.findFirst({ where: { id: course.thumbnailMediaId } })
          : null
    const lessonRows = await db.query.lessons.findMany({
      where: { courseId, ...scopeFilter(copy?.id ?? null) },
      orderBy: { position: 'asc', createdAt: 'asc' },
      with: LESSON_CONTENT,
    })

    const lessons: LessonView[] = []
    for (const lesson of lessonRows) {
      const artefacts: ArtefactView[] = []
      for (const a of lesson.artefacts) {
        artefacts.push({
          id: a.id,
          sourceId: a.sourceId,
          lessonId: a.lessonId,
          type: a.type,
          title: a.title,
          position: a.position,
          durationSeconds: a.durationSeconds ?? a.media?.durationSeconds ?? null,
          media: a.media ? await this.media.toView(a.media) : null,
          contentJson: a.contentJson ?? null,
          quiz: a.quiz ? quizFromRow(a.quiz) : null,
        })
      }
      lessons.push({
        id: lesson.id,
        sourceId: lesson.sourceId,
        courseId: lesson.courseId,
        title: lesson.title,
        summary: lesson.summary,
        position: lesson.position,
        prerequisiteIds: lesson.prerequisites.map((p) => p.prerequisiteLessonId),
        artefacts,
      })
    }

    // The stored clip is the published version's, so a draft beside it says nothing about it.
    const preview = await this.previewView(
      copy && course.status === 'live' ? { ...course, status: 'draft' } : course,
      lessonRows,
    )

    const payable = isPayable(course.profile.payoutAccount)
    const thumbnail = cover ? await this.media.toView(cover) : null
    const checklist = checklistOf(
      course,
      { hasCover: thumbnail?.status === 'ready', payable },
      lessonRows,
    )

    return {
      id: course.id,
      versionGroupId: course.versionGroupId,
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      descriptionJson: course.descriptionJson ?? null,
      category: course.category,
      priceCents: course.priceCents,
      currency: course.currency,
      status: course.status,
      version: { major: course.major, minor: course.minor },
      showing: copy || !course.publishedAt ? 'draft' : 'published',
      draft: copy
        ? {
            startedAt: copy.openedAt.toISOString(),
            startedBy: copy.openedBy ? await editorName(db, course.profileId, copy.openedBy) : null,
          }
        : course.publishedAt
          ? null
          : { startedAt: course.createdAt.toISOString(), startedBy: null },
      changes: copy ? await draftChanges(db as DraftTx, row, copy) : null,
      thumbnail,
      preview,
      profile: {
        id: course.profile.id,
        displayName: course.profile.displayName,
        ownerEmail: course.profile.owner.email,
        payable,
      },
      lessons,
      checklist,
      lock:
        !options.published && canBeEdited(course, copy)
          ? await draftLockView(db, course.profileId, courseId, this.deps.now())
          : null,
      versions: await versionsView(db as Deps['db'], course.versionGroupId),
      enrolCount: course.enrolCount,
      publishedAt: course.publishedAt?.toISOString() ?? null,
      createdAt: course.createdAt.toISOString(),
      updatedAt: course.updatedAt.toISOString(),
    }
  }

  /** The course view's `preview`, from the course and its lessons in learner order. */
  private async previewView(
    course: CourseRow,
    lessons: readonly PreviewLesson[],
  ): Promise<CoursePreviewView> {
    const items = lessons.flatMap((l) => l.artefacts.map((a) => ({ ...a, lessonTitle: l.title })))
    const setting = {
      enabled: course.previewEnabled,
      mediaId: course.previewMediaId,
      startSeconds: course.previewStartSeconds,
    }
    const resolved = resolvePreview(setting, videosOf(items))
    const videos: CoursePreviewView['videos'] = []
    for (const item of items) {
      const media = item.media
      if (item.type !== 'video' || !media || !isUsableVideo(media)) continue
      if (videos.some((v) => v.mediaId === media.id)) continue
      const durationSeconds = media.durationSeconds ?? 0
      videos.push({
        mediaId: media.id,
        lessonTitle: item.lessonTitle,
        itemTitle: item.title,
        durationSeconds,
        starts: allowedStarts(durationSeconds),
        changesLeft: previewChangesLeft(media.previewFetches),
      })
    }
    const previewsOn = this.deps.env.COURSE_PREVIEWS
    const source =
      course.previewSourceMediaId !== null && course.previewSourceStartSeconds !== null
        ? { mediaId: course.previewSourceMediaId, startSeconds: course.previewSourceStartSeconds }
        : null
    const shown = previewIsShown({
      enabled: course.previewEnabled,
      previewKey: course.previewKey,
      sourceMediaId: course.previewSourceMediaId,
      previewsOn,
    })
    return {
      ...setting,
      resolved,
      videos,
      clipUrl:
        shown && course.previewKey ? await this.deps.storage.getUrl(course.previewKey) : null,
      state: previewState({
        setting,
        resolved,
        courseStatus: course.status,
        previewKey: course.previewKey,
        source,
        previewsOn,
        changesLeft: resolved
          ? (videos.find((v) => v.mediaId === resolved.mediaId)?.changesLeft ?? 0)
          : 0,
      }),
    }
  }

  /** Support's read of a course: any profile's, with no actor. Always what its learners have. */
  async loadForSupport(courseId: string): Promise<CourseView> {
    return this.loadCourseView(courseId, { published: true })
  }

  /**
   * Lists courses, optionally narrowed to one status and/or one profile, or to what an actor was given. One that was published is
   * listed as its learners have it, whatever draft there is beside it.
   */
  async listSummaries(
    filter: { status?: CourseStatus; profileId?: string; actor?: ProfileActor } = {},
  ): Promise<CourseSummary[]> {
    const { db } = this.deps
    const rows = await db.query.courses.findMany({
      // Drizzle rejects a filter key whose value is undefined, so absent ones are left out.
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.profileId ? { profileId: filter.profileId } : {}),
        ...(filter.actor ? givenCourses(filter.actor) : {}),
      },
      with: {
        thumbnail: true,
        profile: { with: { owner: true } },
        lessons: {
          where: { changeSetId: { isNull: true } },
          with: { artefacts: { columns: { id: true } } },
          columns: { id: true },
        },
        changeSets: { where: { status: 'open' }, columns: { id: true } },
      },
      orderBy: { updatedAt: 'desc' },
    })
    const out: CourseSummary[] = []
    for (const c of rows) {
      out.push({
        id: c.id,
        versionGroupId: c.versionGroupId,
        slug: c.slug,
        title: c.title,
        category: c.category,
        status: c.status,
        version: { major: c.major, minor: c.minor },
        hasDraft: c.publishedAt !== null && c.changeSets.length > 0,
        drafts: [],
        priceCents: c.priceCents,
        thumbnailUrl: await this.media.publicUrl(c.thumbnail),
        lessonCount: c.lessons.length,
        artefactCount: c.lessons.reduce((n, l) => n + l.artefacts.length, 0),
        enrolCount: c.enrolCount,
        profileId: c.profileId,
        profileName: c.profile.displayName,
        ownerEmail: c.profile.owner.email,
        publishedAt: c.publishedAt?.toISOString() ?? null,
        updatedAt: c.updatedAt.toISOString(),
      })
    }
    return out
  }

  /**
   * The actor's own profile's courses, for Teach: one entry for each course, whatever its versions,
   * with the learners of all of them and every draft there is. The entry is the newest version that
   * was published, or the only one there is.
   */
  async listForProfile(actor: ProfileActor): Promise<CourseSummary[]> {
    const all = await this.listSummaries({ actor })
    const rows = await this.deps.db.query.courses.findMany({
      where: givenCourses(actor),
      columns: {
        id: true,
        versionGroupId: true,
        major: true,
        minor: true,
        publishedAt: true,
        createdAt: true,
      },
      with: {
        changeSets: { where: { status: 'open' }, columns: { openedAt: true, openedBy: true } },
      },
      orderBy: { major: 'asc' },
    })
    const counts = await enrolCounts(this.deps.db, [...new Set(rows.map((r) => r.versionGroupId))])
    const draftsOf = async (groupId: string): Promise<CourseDraftSummary[]> => {
      const drafts: CourseDraftSummary[] = []
      for (const row of rows) {
        const copy = row.changeSets[0]
        if (row.versionGroupId !== groupId || (row.publishedAt && !copy)) continue
        const lock = await draftLockView(this.deps.db, actor.profileId, row.id, this.deps.now())
        drafts.push({
          courseId: row.id,
          version: { major: row.major, minor: row.publishedAt ? row.minor + 1 : row.minor },
          startedAt: (copy?.openedAt ?? row.createdAt).toISOString(),
          startedBy: copy?.openedBy
            ? await editorName(this.deps.db, actor.profileId, copy.openedBy)
            : null,
          editor: lock?.name ?? null,
        })
      }
      return drafts
    }
    const out: CourseSummary[] = []
    for (const c of all) {
      // `all` is read first: a course that was made in between is in the next answer.
      if (!rows.some((r) => r.id === c.id) || c.status === 'replaced') continue
      if (!c.publishedAt && c.version.major > 1) continue
      out.push({
        ...c,
        enrolCount: counts.get(c.versionGroupId) ?? c.enrolCount,
        drafts: await draftsOf(c.versionGroupId),
      })
    }
    return out
  }

  /**
   * The actor's courses for the dashboard: every draft there is with what it still needs, and the
   * published ones that have none. What was archived is in neither.
   */
  async forDashboard(
    actor: ProfileActor,
  ): Promise<{ drafts: DashboardDraft[]; published: DashboardCourse[] }> {
    const { db } = this.deps
    const now = this.deps.now()
    const rows = await db.query.courses.findMany({
      where: { ...givenCourses(actor), status: { ne: 'archived' } },
      with: {
        thumbnail: true,
        profile: { columns: { id: true }, with: { payoutAccount: true } },
        changeSets: { where: { status: 'open' } },
      },
      orderBy: { major: 'desc' },
    })
    const open = rows.flatMap((row) => {
      const copy = row.changeSets[0] ?? null
      return copy || !row.publishedAt ? [{ row, copy, course: withDetails(row, copy) }] : []
    })
    const lessons = open.length
      ? await db.query.lessons.findMany({
          where: {
            courseId: { in: open.map(({ row }) => row.id) },
            OR: [
              { changeSetId: { isNull: true } },
              { changeSetId: { in: open.flatMap(({ copy }) => (copy ? [copy.id] : [])) } },
            ],
          },
          orderBy: { position: 'asc', createdAt: 'asc' },
          with: LESSON_CONTENT,
        })
      : []
    const drafts: DashboardDraft[] = []
    for (const { row, copy, course } of open) {
      const own = lessons.filter(
        (l) => l.courseId === row.id && l.changeSetId === (copy?.id ?? null),
      )
      const cover =
        course.thumbnailMediaId === row.thumbnailMediaId
          ? row.thumbnail
          : course.thumbnailMediaId
            ? ((await db.query.mediaAssets.findFirst({
                where: { id: course.thumbnailMediaId },
              })) ?? null)
            : null
      const checklist = checklistOf(
        course,
        { hasCover: cover?.status === 'ready', payable: isPayable(row.profile.payoutAccount) },
        own,
      )
      const lock = await draftLockView(db, actor.profileId, row.id, now)
      const unchanged =
        checklist.ok &&
        copy !== null &&
        changesNothing(await draftChanges(db as DraftTx, row, copy))
      drafts.push({
        courseId: row.id,
        title: course.title,
        thumbnailUrl: await this.media.publicUrl(cover),
        version: { major: row.major, minor: row.publishedAt ? row.minor + 1 : row.minor },
        state: unchanged ? 'unchanged' : checklist.ok ? 'ready' : 'unfinished',
        problems: checklist.problems.map(({ code, lessonId, artefactId }) => {
          const number = own.findIndex((l) => l.id === lessonId)
          const lesson = own[number]
          const item = lesson?.artefacts.find((a) => a.id === artefactId)
          return {
            code,
            lesson: lesson
              ? { key: lesson.sourceId ?? lesson.id, number: number + 1, title: lesson.title }
              : null,
            item: item
              ? {
                  key: item.sourceId ?? item.id,
                  title: item.title,
                  type: item.type,
                  file:
                    code !== 'media_not_ready'
                      ? null
                      : !item.media
                        ? 'missing'
                        : item.media.status === 'errored'
                          ? 'failed'
                          : 'processing',
                }
              : null,
          }
        }),
        editedAt: (row.draftEditedAt ?? copy?.openedAt ?? row.createdAt).toISOString(),
        lastEditedByViewer: row.draftEditedBy === actor.userId,
        editor: lock ? { name: lock.name, isViewer: lock.userId === actor.userId } : null,
      })
    }
    drafts.sort(
      (a, b) =>
        Number(b.state === 'ready') - Number(a.state === 'ready') ||
        b.editedAt.localeCompare(a.editedAt),
    )

    // The newest published version stands for the course, as in its list.
    const drafted = new Set(open.map(({ row }) => row.versionGroupId))
    const current = rows.filter(
      (row) => row.publishedAt && row.status !== 'replaced' && !drafted.has(row.versionGroupId),
    )
    const counts = await enrolCounts(
      db,
      current.map((row) => row.versionGroupId),
    )
    const published = await Promise.all(
      current.map(async (row) => ({
        courseId: row.id,
        title: row.title,
        thumbnailUrl: await this.media.publicUrl(row.thumbnail),
        version: { major: row.major, minor: row.minor },
        publishedAt: (row.publishedAt as Date).toISOString(),
        enrolCount: counts.get(row.versionGroupId) ?? row.enrolCount,
        onSale: row.status === 'live',
      })),
    )
    published.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return { drafts, published }
  }

  /** The draft if there is one, unless the published version is asked for. */
  async view(
    actor: ProfileActor,
    courseId: string,
    options: { published?: boolean } = {},
  ): Promise<CourseView> {
    return this.loadCourseView(courseId, { actor, ...options })
  }

  private async profileCourse(actor: ProfileActor, courseId: string): Promise<CourseRow> {
    const course = await this.deps.db.query.courses.findFirst({
      where: { AND: [{ id: courseId }, givenCourses(actor)] },
    })
    if (!course) throw errors.notFound('Course')
    return course
  }

  /** Locks the course's row, which is found among the courses the actor was given. */
  private async lockCourse(tx: DraftTx, actor: ProfileActor, courseId: string): Promise<CourseRow> {
    const [course] = await tx
      .select()
      .from(s.courses)
      .where(and(eq(s.courses.id, courseId), givenCoursesSql(actor)))
      .for('update')
    if (!course) throw errors.notFound('Course')
    return course
  }

  /** The other versions of the course. */
  private otherVersions(tx: DraftTx, course: CourseRow): Promise<CourseRow[]> {
    return tx
      .select()
      .from(s.courses)
      .where(and(eq(s.courses.versionGroupId, course.versionGroupId), ne(s.courses.id, course.id)))
  }

  /** As `lockCourse`, with every version of the course, always locked in the same order. */
  private async lockVersions(
    tx: DraftTx,
    actor: ProfileActor,
    courseId: string,
  ): Promise<{ course: CourseRow; others: CourseRow[] }> {
    const found = await tx.query.courses.findFirst({
      where: { AND: [{ id: courseId }, givenCourses(actor)] },
      columns: { versionGroupId: true },
    })
    if (!found) throw errors.notFound('Course')
    const lock = () =>
      tx
        .select()
        .from(s.courses)
        .where(eq(s.courses.versionGroupId, found.versionGroupId))
        .orderBy(asc(s.courses.major))
        .for('update')
    // Twice: a statement that waited for the lock does not see a version that whoever held it added.
    // The second one does, and nobody can add another while the first one's rows are locked.
    await lock()
    const rows = await lock()
    const course = rows.find((row) => row.id === courseId)
    if (!course) throw errors.notFound('Course')
    return { course, others: rows.filter((row) => row !== course) }
  }

  /**
   * Runs one edit of a draft, in a transaction that holds the course's row. Publishing and
   * archiving hold it too, so the course cannot change state while the edit is made. Inside,
   * only `tx` may be used.
   */
  private async editing(
    actor: ProfileActor,
    courseId: string,
    edit: (e: Edit) => Promise<void>,
  ): Promise<CourseView> {
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      const copy = await findDraft(tx, course.id)
      assertEditable(course, copy)
      await useDraftLock(tx, actor, course.id, this.deps.now(), true)
      await edit({ tx, course, copy, scope: copy?.id ?? null })
      await this.leftOff(tx, actor, course.id)
    })
    return this.loadCourseView(courseId)
  }

  /** Notes who was in the draft last, and when. */
  private async leftOff(tx: DraftTx, actor: ProfileActor, courseId: string): Promise<void> {
    await tx
      .update(s.courses)
      .set({ draftEditedAt: this.deps.now(), draftEditedBy: actor.userId })
      .where(eq(s.courses.id, courseId))
  }

  /** As `editing`, for a lesson of the version being edited. */
  private async editingLesson(
    actor: ProfileActor,
    lessonId: string,
    edit: (e: Edit & { lesson: LessonRow }) => Promise<void>,
  ): Promise<CourseView> {
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    const found = await this.deps.db.query.lessons.findFirst({
      where: { id: lessonId, course: givenCourses(actor) },
      columns: { courseId: true },
    })
    if (!found) throw errors.notFound('Lesson')
    return this.editing(actor, found.courseId, async (e) => {
      const lesson = await e.tx.query.lessons.findFirst({
        where: { id: lessonId, ...scopeFilter(e.scope) },
      })
      if (!lesson) throw errors.notFound('Lesson')
      await edit({ ...e, lesson })
    })
  }

  /** As `editing`, for an artefact of the version being edited. */
  private async editingArtefact(
    actor: ProfileActor,
    artefactId: string,
    edit: (e: Edit & { artefact: ArtefactRow }) => Promise<void>,
  ): Promise<CourseView> {
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    const found = await this.deps.db.query.artefacts.findFirst({
      where: { id: artefactId, lesson: { course: givenCourses(actor) } },
      columns: { id: true },
      with: { lesson: { columns: { courseId: true } } },
    })
    if (!found?.lesson) throw errors.notFound('Artefact')
    return this.editing(actor, found.lesson.courseId, async (e) => {
      const artefact = await e.tx.query.artefacts.findFirst({
        where: { id: artefactId, ...scopeFilter(e.scope) },
      })
      if (!artefact) throw errors.notFound('Artefact')
      await edit({ ...e, artefact })
    })
  }

  /** Saves details of the course: in its copy, if its learners have a published version. */
  private async saveDetails({ tx, course, copy }: Edit, values: DraftDetails): Promise<void> {
    if (Object.keys(values).length === 0) return
    if (!copy) {
      await tx.update(s.courses).set(values).where(eq(s.courses.id, course.id))
      return
    }
    await tx
      .update(s.courseChangeSets)
      .set({ details: { ...copy.details, ...values } })
      .where(eq(s.courseChangeSets.id, copy.id))
    await tx.update(s.courses).set({ updatedAt: new Date() }).where(eq(s.courses.id, course.id))
  }

  private async uniqueSlug(base: string, db: AnyDb = this.deps.db): Promise<string> {
    for (let n = 1; n < 100; n++) {
      const candidate = withSuffix(base, n)
      const taken = await (db as Deps['db']).query.courses.findFirst({
        where: { slug: candidate },
        columns: { id: true },
      })
      if (!taken) return candidate
    }
    return `${base}-${Date.now().toString(36)}`
  }

  async create(actor: ProfileActor, input: CreateCourse): Promise<CourseView> {
    const slug = await this.uniqueSlug(slugify(input.title))
    const id = await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const [course] = await tx
        .insert(s.courses)
        .values({
          profileId: actor.profileId,
          title: input.title,
          slug,
          category: input.category,
        })
        .returning()
      if (!course) throw new Error('failed to create course')
      await giveMadeCourse(tx, actor, course.versionGroupId)
      await this.leftOff(tx, actor, course.id)
      return course.id
    })
    return this.loadCourseView(id)
  }

  /**
   * Course details: title, summary, description, category, thumbnail and the hover-preview
   * setting. Price is not among them (see `setPrice`).
   */
  async update(actor: ProfileActor, courseId: string, patch: UpdateCourse): Promise<CourseView> {
    // The files are looked up first: inside the transaction only `tx` may be used.
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    await this.profileCourse(actor, courseId)
    if (patch.thumbnailMediaId) {
      await this.media.getProfileAsset(actor, patch.thumbnailMediaId, {
        ready: true,
        kind: 'image',
      })
    }
    if (patch.previewMediaId && patch.previewEnabled !== false)
      await this.media.getProfileAsset(actor, patch.previewMediaId, { kind: 'video' })
    const slug = patch.title ? await this.uniqueSlug(slugify(patch.title)) : null
    const change: { preview: { from: PreviewChoice; to: PreviewChoice } | null } = { preview: null }
    const view = await this.editing(actor, courseId, async (e) => {
      const course = withDetails(e.course, e.copy)
      const values: DraftDetails = {}
      if (patch.title !== undefined) values.title = patch.title
      if (patch.summary !== undefined) values.summary = patch.summary
      if (patch.descriptionJson !== undefined) values.descriptionJson = patch.descriptionJson
      if (patch.category !== undefined) values.category = patch.category
      if (patch.thumbnailMediaId !== undefined) values.thumbnailMediaId = patch.thumbnailMediaId
      const preview = await this.previewValues(e, course, patch)
      await this.saveDetails(e, { ...values, ...preview })
      // The address follows the title until the course is published, and stays from then on. A later
      // major version takes over the address there is.
      const follows = !e.course.publishedAt && e.course.major === 1
      if (slug && patch.title !== course.title && follows)
        await e.tx.update(s.courses).set({ slug }).where(eq(s.courses.id, courseId))
      const from = previewChoice(course)
      const to = previewChoice({ ...course, ...preview })
      if (Object.keys(preview).length) change.preview = { from, to }
    })
    if (change.preview) {
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'course.preview',
        entityType: 'course',
        entityId: courseId,
        profileId: actor.profileId,
        metadata: change.preview,
      })
    }
    return view
  }

  /**
   * The preview fields of a save that differ from the stored ones.
   * - Turning off saves only the switch: a video or start in the same request is ignored.
   * - A chosen video is checked only when it changes, so a stored choice whose video has since
   *   left the course is not refused.
   */
  private async previewValues(
    { tx, scope }: Edit,
    course: CourseRow,
    patch: UpdateCourse,
  ): Promise<DraftDetails> {
    if (patch.previewEnabled === false) {
      return course.previewEnabled ? { previewEnabled: false } : {}
    }
    const values: DraftDetails = {}
    if (patch.previewEnabled === true && !course.previewEnabled) values.previewEnabled = true
    if (patch.previewMediaId !== undefined && patch.previewMediaId !== course.previewMediaId) {
      if (patch.previewMediaId) {
        const [onCourse] = await tx
          .select({ id: s.artefacts.id })
          .from(s.artefacts)
          .innerJoin(s.lessons, eq(s.lessons.id, s.artefacts.lessonId))
          .where(
            and(
              eq(s.lessons.courseId, course.id),
              inScope(s.lessons.changeSetId, scope),
              eq(s.artefacts.type, 'video'),
              eq(s.artefacts.mediaAssetId, patch.previewMediaId),
            ),
          )
          .limit(1)
        if (!onCourse) {
          throw errors.unprocessable(
            'preview_video_not_on_course',
            'Choose a video that is on this course',
          )
        }
      }
      values.previewMediaId = patch.previewMediaId
    }
    if (
      patch.previewStartSeconds !== undefined &&
      patch.previewStartSeconds !== course.previewStartSeconds
    ) {
      values.previewStartSeconds = patch.previewStartSeconds
    }
    return values
  }

  /**
   * "Make clip" on a live course whose clip is not up to date, because Mux failed when it was
   * published. It changes nothing about the course. The route requires `course.publish`.
   */
  async makePreview(actor: ProfileActor, courseId: string): Promise<CourseView> {
    const course = await this.profileCourse(actor, courseId)
    if (course.status !== 'live') throw notLive()
    await this.previews.refresh(courseId)
    return this.loadCourseView(courseId)
  }

  /** The route requires `course.setPrice`; a price change is always written to the audit log. */
  async setPrice(actor: ProfileActor, courseId: string, priceCents: number): Promise<CourseView> {
    return this.editing(actor, courseId, async (e) => {
      const from = withDetails(e.course, e.copy).priceCents
      if (priceCents === from) return
      await this.saveDetails(e, { priceCents })
      await e.tx.insert(s.auditLog).values({
        actorId: actor.userId,
        action: 'course.price',
        entityType: 'course',
        entityId: courseId,
        profileId: actor.profileId,
        metadata: { from, to: priceCents },
      })
    })
  }

  async remove(actor: ProfileActor, courseId: string): Promise<void> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status === 'live')
        throw errors.conflict('course_live', 'Live courses cannot be deleted')
      await assertNobodyElseEdits(tx, actor, courseId, this.deps.now())
      // One that was published holds the course's address and its log, or is what came before.
      if (course.publishedAt && (await this.otherVersions(tx, course)).length)
        throw errors.conflict(
          'has_versions',
          'This course has other versions, so its published ones cannot be deleted',
        )
      const [{ count }] = (await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(s.enrollments)
        .where(eq(s.enrollments.courseId, courseId))) as [{ count: number }]
      if (count > 0)
        throw errors.conflict('has_enrollments', 'Courses with enrolments cannot be deleted')
      const [linked] = await tx
        .select({ classId: s.classCourses.classId })
        .from(s.classCourses)
        .where(eq(s.classCourses.courseId, courseId))
        .limit(1)
      if (linked)
        throw errors.conflict(
          'has_classes',
          'A class is linked to this course, so it cannot be deleted. Unlink it there first.',
        )
      const [planned] = await tx
        .select({ templateId: s.classTemplateCourses.templateId })
        .from(s.classTemplateCourses)
        .where(eq(s.classTemplateCourses.courseId, courseId))
        .limit(1)
      if (planned)
        throw errors.conflict(
          'has_class_templates',
          'A class template is linked to this course, so it cannot be deleted. Unlink it there first.',
        )
      const last = (await this.otherVersions(tx, course)).length === 0
      await tx.delete(s.courses).where(eq(s.courses.id, courseId))
      if (last) await forgetCourse(tx, course.versionGroupId)
    })
  }

  // ── who is editing (ADR 022) ─────────────────────────────────────────────
  //
  // Each of these holds the course's row, as every edit does, so a lock never changes hands halfway
  // through a save.

  /**
   * Makes the caller's tab the one that edits the draft. With `takeOverFrom`, someone who may publish
   * takes the lock from that person. Answers the course as it is now, for the tab to start from.
   */
  async takeLock(
    actor: ProfileActor,
    courseId: string,
    takeOverFrom: string | null,
  ): Promise<{ token: string; course: CourseView }> {
    const token = await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      assertEditable(await this.lockCourse(tx, actor, courseId), await findDraft(tx, courseId))
      return takeDraftLock(tx, actor, courseId, {
        takeOverFrom,
        mayTakeOver: can(actor, 'course.publish'),
        now: this.deps.now(),
      })
    })
    return { token, course: await this.loadCourseView(courseId) }
  }

  async renewLock(actor: ProfileActor, courseId: string): Promise<void> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      await this.lockCourse(tx, actor, courseId)
      await useDraftLock(tx, actor, courseId, this.deps.now(), false)
    })
  }

  async releaseLock(actor: ProfileActor, courseId: string): Promise<void> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      await this.lockCourse(tx, actor, courseId)
      await releaseDraftLock(tx, actor, courseId)
    })
  }

  // ── draft, live, on hold, archived ─────────────────────────────────────────────────
  //
  // The teacher makes every move on their own (ADR 017, ADR 025), and each one is in the audit log.
  // None of them touches an enrolment: whoever has the course keeps it, as it was last published.

  /**
   * Opens the draft of a published course, for its next minor version. The course stays as it is.
   * Asking again answers the draft there is.
   */
  async startDraft(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (!course.publishedAt)
        throw errors.conflict('not_published', 'This course is a draft already')
      if (course.status === 'archived') throw archived('edit')
      const open = await findDraft(tx, course.id)
      if (open) return
      await openDraft(tx, course, actor.userId, this.deps.now())
      await this.leftOff(tx, actor, course.id)
    })
    return this.loadCourseView(courseId)
  }

  /**
   * Starts the next major version, as a copy of what is published. The version on sale stays as it
   * is until the copy is published. A course has one unpublished version at a time.
   */
  async startMajorVersion(actor: ProfileActor, courseId: string): Promise<CourseView> {
    const id = await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const { course, others } = await this.lockVersions(tx, actor, courseId)
      if (!course.publishedAt)
        throw errors.conflict('not_published', 'Publish this version before you start another')
      if (course.status === 'archived') throw archived('copy')
      if (course.status === 'replaced') throw replaced('Start the next version from the newest one')
      if (others.some((other) => !other.publishedAt))
        throw errors.conflict(
          'major_version_exists',
          'The next version of this course is being written already',
        )
      const major = course.major + 1
      const next = await copyAsMajorVersion(tx, course, {
        major,
        slug: await this.uniqueSlug(`${course.slug}-v${major}`, tx),
        now: this.deps.now(),
      })
      await this.leftOff(tx, actor, next)
      await recordMove(tx, actor, next, 'course.major_version', {
        from: `${course.major}.${course.minor}`,
        courseId,
      })
      return next
    })
    return this.loadCourseView(id)
  }

  /** What publishing will change, and the version it will be. */
  async draftChanges(actor: ProfileActor, courseId: string): Promise<DraftChanges> {
    return this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const { course, others } = await this.lockVersions(tx, actor, courseId)
      if (course.publishedAt) {
        const copy = await findDraft(tx, courseId)
        if (!copy) throw noDraft()
        return {
          version: { major: course.major, minor: course.minor + 1 },
          ...(await draftChanges(tx, course, copy)),
          replaces: null,
        }
      }
      const before = versionBefore(others)
      return {
        version: { major: course.major, minor: course.minor },
        added: [],
        changed: [],
        details: [],
        price: null,
        order: false,
        prerequisites: false,
        replaces: before && {
          id: before.id,
          version: { major: before.major, minor: before.minor },
          enrolCount: before.enrolCount,
          classes: await this.openClasses(tx, before.id),
        },
      }
    })
  }

  /** The published classes linked to a course that have not ended. */
  private async openClasses(tx: DraftTx, courseId: string) {
    const now = this.deps.now()
    const classes = await tx.query.classes.findMany({
      where: { courses: { courseId }, status: 'published' },
      with: { blocks: { orderBy: { startsAt: 'asc' } } },
    })
    return classes
      .map((c) => ({ ...c, blocks: datedOnly(c.blocks) }))
      .filter((c) => c.blocks.some((block) => block.endsAt > now))
      .map((c) => ({
        id: c.id,
        name: c.name,
        startsAt: c.blocks[0]?.startsAt.toISOString() ?? null,
      }))
  }

  /** Throws the draft of a published course away. Nothing that was published changes. */
  async discardDraft(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      const copy = await findDraft(tx, course.id)
      if (!copy) throw noDraft()
      if (course.status === 'archived') throw archived('edit')
      await assertNobodyElseEdits(tx, actor, courseId, this.deps.now())
      await closeDraft(tx, copy.id, 'discarded', actor.userId, this.deps.now())
      await clearDraftLock(tx, courseId)
      await recordMove(tx, actor, courseId, 'course.draft_discarded')
    })
    return this.loadCourseView(courseId)
  }

  /**
   * Publishes the draft. The checklist is the only condition.
   *
   * - A course that was never published goes on sale, as the first release of its version. If it is a
   *   later major version, it takes over the address, and the version before it is `replaced`: still
   *   there for its learners, and never on sale again.
   * - The draft of a published course becomes its next minor version, and this is the moment its
   *   learners get what changed.
   * - A course that is on hold stays on hold, its next major version too: only `resume` opens it.
   */
  async publish(
    actor: ProfileActor,
    courseId: string,
    input: PublishInput = {},
  ): Promise<CourseView> {
    const { db, mailer } = this.deps
    const now = this.deps.now()
    const { first, before, view, live } = await db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const { course, others } = await this.lockVersions(tx, actor, courseId)
      const copy = await findDraft(tx, courseId)
      if (course.status === 'archived') throw archived('publish')
      // Two presses at once: the second waits for the first, finds the draft gone, and sends
      // nothing again.
      if (course.status !== 'draft' && !copy)
        throw errors.conflict('already_live', 'This course is already published')
      await assertNobodyElseEdits(tx, actor, courseId, now)
      const view = await this.loadCourseView(courseId, { tx })
      if (!view.checklist.ok)
        throw errors.unprocessable(
          'not_ready',
          'Fix the checklist before publishing',
          view.checklist.problems,
        )
      const first = course.publishedAt === null
      // The first publication of a later major version takes over from the one before.
      const before = first ? versionBefore(others) : null
      if (before?.status === 'archived')
        throw errors.conflict(
          'previous_version_archived',
          `Version ${before.major} of this course is archived. Restore it before you publish this one`,
        )
      const changes = copy ? await draftChanges(tx, course, copy) : null
      // Applied before anything is refused for having no changes, since a draft that has lost
      // something published is refused for that.
      const details = copy ? await applyDraft(tx, course, copy, actor.userId, now) : {}
      if (changes && changesNothing(changes))
        throw errors.conflict('nothing_changed', 'This draft changes nothing yet')
      const minor = first ? course.minor : course.minor + 1
      const status: CourseStatus = !first
        ? course.status
        : before?.status === 'on_hold'
          ? 'on_hold'
          : 'live'
      if (before)
        await tx
          .update(s.courses)
          .set({
            status: 'replaced',
            slug: await this.uniqueSlug(`${before.slug}-v${before.major}`, tx),
          })
          .where(eq(s.courses.id, before.id))
      await tx
        .update(s.courses)
        .set({
          ...details,
          ...(before ? { slug: before.slug } : {}),
          minor,
          status,
          publishedAt: course.publishedAt ?? now,
        })
        .where(eq(s.courses.id, courseId))
      // No new class can be linked to the version before, so the templates go on with this one.
      if (before) await followToVersion(tx as unknown as Tx, before, courseId, now)
      await tx.insert(s.courseReleases).values({
        courseId,
        major: course.major,
        minor,
        note: input.note || null,
        changes: changes && withoutIds(changes),
        publishedBy: actor.userId,
        publishedAt: now,
      })
      await clearDraftLock(tx, courseId)
      await recordMove(tx, actor, courseId, 'course.publish', {
        version: `${course.major}.${minor}`,
        ...(before ? { replaces: before.id } : {}),
      })
      return { first, before, view, live: status === 'live' }
    })
    // After the audit row, so a crash while waiting on Mux can't leave a publication unrecorded;
    // before the emails, which are awaited without a catch. `refresh` never throws.
    const preview = await this.previews.refresh(courseId)
    if (before) await this.previews.remove(before.id)
    if (first)
      await trackEvent(this.deps, {
        userId: actor.userId,
        name: ANALYTICS_EVENTS.coursePublished,
        properties: { courseId, profileId: actor.profileId },
      })
    // An update is not news to the people who run the course, and neither is a version on hold.
    if (first && live) {
      const site = await profileSiteUrl(this.deps, actor.profileId)
      // Everyone who runs the course hears of it, whoever of them pressed the button.
      for (const to of await courseRunnerEmails(this.deps, actor.profileId, view.versionGroupId)) {
        await mailer.send(
          simpleEmail({
            to,
            title: before
              ? `Version ${view.version.major} of "${view.title}" is live on Elevate`
              : `"${view.title}" is live on Elevate`,
            paragraphs: [
              before
                ? `It is now what learners who enrol on ${view.profile.displayName}'s course site get. Those who have version ${before.major} keep it.`
                : `The course is now on ${view.profile.displayName}'s course site, and learners can enrol.`,
              'Share the course page to start enrolments. Earnings appear in Elevate Teach as learners pay.',
              ...(preview === 'made'
                ? [
                    "Its course card shows a short silent preview of your course's video when a visitor rests the mouse on it. To change the preview or turn it off, edit the course in Elevate Teach and open its Details tab.",
                  ]
                : []),
            ],
            cta: { href: `${site}/course/${before?.slug ?? view.slug}`, label: 'View course page' },
          }),
        )
      }
    }
    return this.loadCourseView(courseId)
  }

  /**
   * Puts a live course on hold: it takes no new learners and leaves the course site. Its learners
   * keep it, and a draft beside it goes on as it was, whoever is editing it.
   */
  async hold(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status !== 'live') throw notLive()
      await tx.update(s.courses).set({ status: 'on_hold' }).where(eq(s.courses.id, courseId))
      await recordMove(tx, actor, courseId, 'course.hold')
    })
    return this.loadCourseView(courseId)
  }

  /**
   * Opens a course that is on hold to new learners again, as it was last published. What is sold has
   * to pass the checklist as it stands now: its payout account may have closed in the meantime.
   */
  async resume(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status !== 'on_hold')
        throw errors.conflict('not_on_hold', 'This course is not on hold')
      const { checklist } = await this.loadCourseView(courseId, { tx, published: true })
      if (!checklist.ok)
        throw errors.unprocessable(
          'not_ready',
          `This course cannot take new learners yet: ${checklist.problems.map((p) => p.message).join(' ')}`,
          checklist.problems,
        )
      await tx.update(s.courses).set({ status: 'live' }).where(eq(s.courses.id, courseId))
      await recordMove(tx, actor, courseId, 'course.resume')
    })
    await this.previews.refresh(courseId)
    return this.loadCourseView(courseId)
  }

  /**
   * Puts a course away, whatever state it is in. It leaves the course site and the list of courses,
   * and keeps any draft it had. Its public clip is deleted, because the course is no longer shown
   * to anyone who has not enrolled.
   */
  async archive(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status === 'archived')
        throw errors.conflict('course_archived', 'This course is already archived')
      if (course.status === 'replaced')
        throw replaced('It is not on sale, and its learners keep it')
      await assertNobodyElseEdits(tx, actor, courseId, this.deps.now())
      await clearDraftLock(tx, courseId)
      await tx.update(s.courses).set({ status: 'archived' }).where(eq(s.courses.id, courseId))
      await recordMove(tx, actor, courseId, 'course.archive', { from: course.status })
    })
    await this.previews.remove(courseId)
    return this.loadCourseView(courseId)
  }

  /**
   * Takes a course back out of the archive: on hold, or as a draft if it was never published. It
   * never takes new learners straight away.
   */
  async restore(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status !== 'archived')
        throw errors.conflict('not_archived', 'This course is not archived')
      const status = course.publishedAt ? 'on_hold' : 'draft'
      await tx.update(s.courses).set({ status }).where(eq(s.courses.id, courseId))
      await recordMove(tx, actor, courseId, 'course.restore')
    })
    return this.loadCourseView(courseId)
  }

  // lessons

  async addLesson(
    actor: ProfileActor,
    courseId: string,
    input: { title: string; summary?: string | null },
  ): Promise<CourseView> {
    return this.editing(actor, courseId, async ({ tx, scope }) => {
      const [{ max }] = (await tx
        .select({ max: sql<number>`coalesce(max(${s.lessons.position}), -1)::int` })
        .from(s.lessons)
        .where(and(eq(s.lessons.courseId, courseId), inScope(s.lessons.changeSetId, scope)))) as [
        { max: number },
      ]
      await tx.insert(s.lessons).values({
        courseId,
        title: input.title,
        summary: input.summary ?? null,
        position: max + 1,
        changeSetId: scope,
      })
    })
  }

  async updateLesson(
    actor: ProfileActor,
    lessonId: string,
    patch: { title?: string; summary?: string | null },
  ): Promise<CourseView> {
    return this.editingLesson(actor, lessonId, async ({ tx, lesson }) => {
      await tx.update(s.lessons).set(patch).where(eq(s.lessons.id, lesson.id))
    })
  }

  async removeLesson(actor: ProfileActor, lessonId: string): Promise<CourseView> {
    return this.editingLesson(actor, lessonId, async ({ tx, lesson, scope }) => {
      if (lesson.sourceId) throw needsMajorVersion()
      // A published item can have been moved into a new lesson, and would go with it.
      const published = await tx.query.artefacts.findFirst({
        where: { lessonId: lesson.id, sourceId: { isNotNull: true } },
        columns: { id: true },
      })
      if (published) throw needsMajorVersion()
      // A class can plan a lesson of a course that was never published, and gets an audit entry in
      // the same transaction (D10); the database removes the plan rows.
      if (scope === null) {
        await recordPlannedLessonDeleted(tx as unknown as Tx, {
          lessonId: lesson.id,
          title: lesson.title,
          actorId: actor.userId,
          via: 'course_edit',
        })
      }
      await tx.delete(s.lessons).where(eq(s.lessons.id, lesson.id))
    })
  }

  async reorderLessons(actor: ProfileActor, courseId: string, ids: string[]): Promise<CourseView> {
    return this.editing(actor, courseId, async ({ tx, scope }) => {
      const existing = await tx
        .select({ id: s.lessons.id })
        .from(s.lessons)
        .where(and(eq(s.lessons.courseId, courseId), inScope(s.lessons.changeSetId, scope)))
      assertSameSet(
        existing.map((l) => l.id),
        ids,
        'lessons',
      )
      for (const [index, id] of ids.entries()) {
        await tx.update(s.lessons).set({ position: index }).where(eq(s.lessons.id, id))
      }
    })
  }

  async setPrerequisites(
    actor: ProfileActor,
    lessonId: string,
    prerequisiteIds: string[],
  ): Promise<CourseView> {
    return this.editingLesson(actor, lessonId, async ({ tx, lesson, scope }) => {
      const courseLessons = await tx
        .select({ id: s.lessons.id })
        .from(s.lessons)
        .where(and(eq(s.lessons.courseId, lesson.courseId), inScope(s.lessons.changeSetId, scope)))
      const lessonIds = courseLessons.map((l) => l.id)
      const links = await tx
        .select()
        .from(s.lessonPrerequisites)
        .where(inArray(s.lessonPrerequisites.lessonId, lessonIds))
      const wanted = [...new Set(prerequisiteIds)]
      const edges = links
        .filter((link) => link.lessonId !== lesson.id)
        .map((link) => ({ lessonId: link.lessonId, prerequisiteId: link.prerequisiteLessonId }))
        .concat(wanted.map((prerequisiteId) => ({ lessonId: lesson.id, prerequisiteId })))
      const result = validateDag(lessonIds, edges)
      if (!result.ok) throw errors.unprocessable('prerequisite_cycle', result.message, result)
      await tx.delete(s.lessonPrerequisites).where(eq(s.lessonPrerequisites.lessonId, lesson.id))
      if (wanted.length) {
        await tx.insert(s.lessonPrerequisites).values(
          wanted.map((prerequisiteLessonId) => ({
            lessonId: lesson.id,
            prerequisiteLessonId,
            changeSetId: scope,
          })),
        )
      }
    })
  }

  /** Replaces every prerequisite of the course at once, so that no step in between can be a loop. */
  async setPaths(
    actor: ProfileActor,
    courseId: string,
    links: PrerequisiteEdge[],
  ): Promise<CourseView> {
    return this.editing(actor, courseId, async ({ tx, scope }) => {
      const lessons = await tx
        .select({ id: s.lessons.id })
        .from(s.lessons)
        .where(and(eq(s.lessons.courseId, courseId), inScope(s.lessons.changeSetId, scope)))
      const ids = lessons.map((l) => l.id)
      const wanted = [
        ...new Map(links.map((link) => [`${link.lessonId} ${link.prerequisiteId}`, link])).values(),
      ]
      const result = validateDag(ids, wanted)
      if (!result.ok) throw errors.unprocessable('prerequisite_cycle', result.message, result)
      if (ids.length)
        await tx.delete(s.lessonPrerequisites).where(inArray(s.lessonPrerequisites.lessonId, ids))
      if (wanted.length)
        await tx.insert(s.lessonPrerequisites).values(
          wanted.map(({ lessonId, prerequisiteId }) => ({
            lessonId,
            prerequisiteLessonId: prerequisiteId,
            changeSetId: scope,
          })),
        )
    })
  }

  // artefacts

  async addArtefact(
    actor: ProfileActor,
    lessonId: string,
    input: { type: ArtefactView['type']; title: string },
  ): Promise<CourseView> {
    return this.editingLesson(actor, lessonId, async ({ tx, lesson, scope }) => {
      const [{ max }] = (await tx
        .select({ max: sql<number>`coalesce(max(${s.artefacts.position}), -1)::int` })
        .from(s.artefacts)
        .where(eq(s.artefacts.lessonId, lesson.id))) as [{ max: number }]
      const [artefact] = await tx
        .insert(s.artefacts)
        .values({
          lessonId: lesson.id,
          type: input.type,
          title: input.title,
          position: max + 1,
          changeSetId: scope,
        })
        .returning()
      if (!artefact) throw new Error('failed to create artefact')
      if (input.type === 'quiz') {
        await tx.insert(s.quizzes).values({
          artefactId: artefact.id,
          passMarkPercent: 70,
          maxAttempts: 1,
          questionsJson: [],
          changeSetId: scope,
        })
      }
    })
  }

  async updateArtefact(
    actor: ProfileActor,
    artefactId: string,
    patch: {
      title?: string
      mediaAssetId?: string | null
      contentJson?: ArtefactView['contentJson']
      durationSeconds?: number | null
    },
  ): Promise<CourseView> {
    // Looked up first: inside the transaction only `tx` may be used.
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    const asset = patch.mediaAssetId
      ? await this.media.getProfileAsset(actor, patch.mediaAssetId)
      : null
    return this.editingArtefact(actor, artefactId, async ({ tx, artefact }) => {
      const values: Partial<typeof s.artefacts.$inferInsert> = {}
      if (patch.title !== undefined) values.title = patch.title
      if (patch.durationSeconds !== undefined) values.durationSeconds = patch.durationSeconds
      if (patch.contentJson !== undefined) {
        if (artefact.type !== 'text')
          throw errors.badRequest('wrong_type', 'Only text artefacts have rich text content')
        values.contentJson = patch.contentJson
      }
      if (patch.mediaAssetId !== undefined) {
        if (artefact.type !== 'video' && artefact.type !== 'audio')
          throw errors.badRequest('wrong_type', 'Only video and audio artefacts have media')
        if (asset) {
          if (asset.kind !== artefact.type)
            throw errors.badRequest('wrong_kind', `Expected a ${artefact.type} file`)
          // A file that is still being processed has no length yet. The one before it must not
          // lend it its own: until then the item has none, and after that the file's is read.
          if (patch.durationSeconds === undefined && asset.id !== artefact.mediaAssetId)
            values.durationSeconds = asset.durationSeconds
        }
        values.mediaAssetId = patch.mediaAssetId
      }
      if (Object.keys(values).length)
        await tx.update(s.artefacts).set(values).where(eq(s.artefacts.id, artefact.id))
    })
  }

  async removeArtefact(actor: ProfileActor, artefactId: string): Promise<CourseView> {
    return this.editingArtefact(actor, artefactId, async ({ tx, artefact }) => {
      if (artefact.sourceId) throw needsMajorVersion()
      await tx.delete(s.artefacts).where(eq(s.artefacts.id, artefact.id))
    })
  }

  /** Puts an item at the end of another lesson of the same draft. */
  async moveArtefact(
    actor: ProfileActor,
    artefactId: string,
    lessonId: string,
  ): Promise<CourseView> {
    return this.editingArtefact(actor, artefactId, async ({ tx, artefact, course, scope }) => {
      const lesson = await tx.query.lessons.findFirst({
        where: { id: lessonId, courseId: course.id, ...scopeFilter(scope) },
        columns: { id: true },
      })
      if (!lesson) throw errors.notFound('Lesson')
      if (lesson.id === artefact.lessonId) return
      const [{ max }] = (await tx
        .select({ max: sql<number>`coalesce(max(${s.artefacts.position}), -1)::int` })
        .from(s.artefacts)
        .where(eq(s.artefacts.lessonId, lesson.id))) as [{ max: number }]
      await tx
        .update(s.artefacts)
        .set({ lessonId: lesson.id, position: max + 1 })
        .where(eq(s.artefacts.id, artefact.id))
    })
  }

  async reorderArtefacts(
    actor: ProfileActor,
    lessonId: string,
    ids: string[],
  ): Promise<CourseView> {
    return this.editingLesson(actor, lessonId, async ({ tx, lesson }) => {
      const existing = await tx
        .select({ id: s.artefacts.id })
        .from(s.artefacts)
        .where(eq(s.artefacts.lessonId, lesson.id))
      assertSameSet(
        existing.map((a) => a.id),
        ids,
        'artefacts',
      )
      for (const [index, id] of ids.entries()) {
        await tx.update(s.artefacts).set({ position: index }).where(eq(s.artefacts.id, id))
      }
    })
  }

  async upsertQuiz(
    actor: ProfileActor,
    artefactId: string,
    definition: QuizDefinition,
  ): Promise<CourseView> {
    return this.editingArtefact(actor, artefactId, async ({ tx, artefact, scope }) => {
      if (artefact.type !== 'quiz')
        throw errors.badRequest('wrong_type', 'Only quiz artefacts have questions')
      const values = {
        passMarkPercent: definition.passMarkPercent,
        maxAttempts: definition.maxAttempts,
        timeLimitMinutes: definition.timeLimitMinutes,
        questionsJson: definition.questions,
      }
      // A draft artefact has its own quiz row, so this never touches the published quiz.
      await tx
        .insert(s.quizzes)
        .values({ artefactId: artefact.id, changeSetId: scope, ...values })
        .onConflictDoUpdate({ target: s.quizzes.artefactId, set: values })
      await tx
        .update(s.artefacts)
        .set({ durationSeconds: Math.max(60, definition.questions.length * 45) })
        .where(eq(s.artefacts.id, artefact.id))
    })
  }
}

/** Whether there is a draft to edit: the course itself until it is published, then its open copy. */
const canBeEdited = (course: CourseRow, copy: DraftCopy | null): boolean =>
  course.status === 'draft' || (copy !== null && course.status !== 'archived')

function assertEditable(course: CourseRow, copy: DraftCopy | null): void {
  if (canBeEdited(course, copy)) return
  if (course.status === 'archived') throw archived('edit')
  throw errors.conflict('course_live', 'This course is published. Start a draft before you edit it')
}

/** The published version that the next major version takes over from. */
const versionBefore = (others: CourseRow[]): CourseRow | null =>
  others.filter((o) => o.publishedAt && o.status !== 'replaced').at(-1) ?? null

const replaced = (then: string) =>
  errors.conflict('course_replaced', `A newer version replaced this one. ${then}`)
const archived = (what: 'edit' | 'publish' | 'copy') =>
  errors.conflict('course_archived', `This course is archived. Restore it before you ${what} it`)
const noDraft = () => errors.conflict('no_draft', 'This course has no draft')
const notLive = () => errors.conflict('not_live', 'This course is not live')

type PreviewChoice = { enabled: boolean; mediaId: string | null; startSeconds: number | null }
const previewChoice = (
  course: Pick<CourseRow, 'previewEnabled' | 'previewMediaId' | 'previewStartSeconds'>,
): PreviewChoice => ({
  enabled: course.previewEnabled,
  mediaId: course.previewMediaId,
  startSeconds: course.previewStartSeconds,
})

/** The audit row of a course's move, in the transaction that makes it. */
async function recordMove(
  tx: DraftTx,
  actor: ProfileActor,
  courseId: string,
  action:
    | 'course.publish'
    | 'course.hold'
    | 'course.resume'
    | 'course.archive'
    | 'course.restore'
    | 'course.draft_discarded'
    | 'course.major_version',
  metadata?: Record<string, unknown>,
): Promise<void> {
  await tx.insert(s.auditLog).values({
    actorId: actor.userId,
    action,
    entityType: 'course',
    entityId: courseId,
    profileId: actor.profileId,
    ...(metadata ? { metadata } : {}),
  })
}

export function quizFromRow(row: typeof s.quizzes.$inferSelect): QuizDefinition {
  const parsed = quizDefinitionSchema.safeParse({
    passMarkPercent: row.passMarkPercent,
    maxAttempts: row.maxAttempts,
    timeLimitMinutes: row.timeLimitMinutes,
    questions: row.questionsJson,
  })
  if (parsed.success) return parsed.data
  // An empty quiz (no questions yet) fails the schema's min(1); return it unvalidated so the builder can show it.
  return {
    passMarkPercent: row.passMarkPercent,
    maxAttempts: row.maxAttempts,
    timeLimitMinutes: row.timeLimitMinutes,
    questions: row.questionsJson,
  }
}

function assertSameSet(existing: string[], incoming: string[], what: string): void {
  const a = new Set(existing)
  const b = new Set(incoming)
  if (a.size !== b.size || [...a].some((id) => !b.has(id))) {
    throw errors.badRequest(
      'order_mismatch',
      `The new order must include every one of the ${what} exactly once`,
    )
  }
}

/**
 * Whether a course uses the media asset of the query this is put in: a lesson item, live or in a
 * draft, a course's picture or preview, or a picture inside a text. With an actor, only the courses
 * they were given count (ADR 029).
 */
export function usedInCourses(db: Deps['db'], actor?: ProfileActor): SQL | undefined {
  const id = s.mediaAssets.id
  const one = { one: sql`1` }
  const given = actor && givenCoursesSql(actor)
  return or(
    exists(
      db
        .select(one)
        .from(s.artefacts)
        .innerJoin(s.lessons, eq(s.lessons.id, s.artefacts.lessonId))
        .innerJoin(s.courses, eq(s.courses.id, s.lessons.courseId))
        .where(and(eq(s.artefacts.mediaAssetId, id), given)),
    ),
    exists(
      db
        .select(one)
        .from(s.courses)
        .where(
          and(
            or(
              eq(s.courses.thumbnailMediaId, id),
              eq(s.courses.previewMediaId, id),
              eq(s.courses.previewSourceMediaId, id),
            ),
            given,
          ),
        ),
    ),
    // The draft of a published course names its picture, its preview video and the pictures in its
    // description in `details`.
    exists(
      db
        .select(one)
        .from(s.courseChangeSets)
        .innerJoin(s.courses, eq(s.courses.id, s.courseChangeSets.courseId))
        .where(
          and(
            eq(s.courses.profileId, s.mediaAssets.profileId),
            given,
            eq(s.courseChangeSets.status, 'open'),
            sql`${s.courseChangeSets.details}::text like '%' || ${id} || '%'`,
          ),
        ),
    ),
    // A picture inside a text is there by its address, which carries the file's ID.
    and(
      eq(s.mediaAssets.kind, 'image'),
      or(
        exists(
          db
            .select(one)
            .from(s.courses)
            .where(
              and(
                eq(s.courses.profileId, s.mediaAssets.profileId),
                given,
                sql`${s.courses.descriptionJson}::text like '%' || ${id} || '%'`,
              ),
            ),
        ),
        exists(
          db
            .select(one)
            .from(s.artefacts)
            .innerJoin(s.lessons, eq(s.lessons.id, s.artefacts.lessonId))
            .innerJoin(s.courses, eq(s.courses.id, s.lessons.courseId))
            .where(
              and(
                eq(s.courses.profileId, s.mediaAssets.profileId),
                given,
                sql`${s.artefacts.contentJson}::text like '%' || ${id} || '%'`,
              ),
            ),
        ),
      ),
    ),
  )
}
