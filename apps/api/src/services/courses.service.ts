import {
  ANALYTICS_EVENTS,
  type ArtefactView,
  allowedStarts,
  type Capability,
  type CoursePreviewView,
  type CourseSummary,
  type CourseView,
  type CreateCourse,
  can,
  isEmptyDoc,
  type LessonView,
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
import { schema as s } from '@elevate/db'
import { and, eq, exists, isNull, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { teachingName } from '../lib/account-settings'
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { ChangeSetsService } from './change-sets.service'
import { recordPlannedLessonDeleted } from './class-plan.service'
import { CoursePreviewService, isUsableVideo, videosOf } from './course-preview.service'
import { MediaService } from './media.service'
import { ownerAndManagerEmails } from './recipients'
import type { Tx } from './seat-refunds.service'
import { profileSiteUrl } from './sites.service'

/** Any one of these lets an actor change course content; which one applies depends on the course. */
const CONTENT_CAPABILITIES: Capability[] = [
  'course.editDraft',
  'course.editLive',
  'course.proposeLiveEdit',
]

type CourseRow = typeof s.courses.$inferSelect
type LessonRow = typeof s.lessons.$inferSelect
type ArtefactRow = typeof s.artefacts.$inferSelect
type MediaRow = typeof s.mediaAssets.$inferSelect

/** What the preview rule reads of a course's live lessons, in learner order. */
type PreviewLesson = {
  title: string
  artefacts: Array<{ type: ArtefactRow['type']; title: string; media: MediaRow | null }>
}

/**
 * Which rows an edit reaches: the live rows (`null`), or the draft rows of a change set. Every
 * read and write inside an edit is limited to one of the two, so a draft and its live row are
 * never mixed.
 */
type Scope = string | null

const inScope = (column: typeof s.lessons.changeSetId, scope: Scope) =>
  scope === null ? isNull(column) : eq(column, scope)

/**
 * The course builder: reads and edits of course content for Teach, and the read Support uses to
 * preview a course.
 *
 * This file and `change-sets.service.ts` are the only two that touch the `lessons`, `artefacts`,
 * `quizzes` and `lesson_prerequisites` tables directly. Those tables hold a writer's draft rows
 * beside the live ones, so everything learner-facing reads the live views through `learnerDb`
 * instead (`schema-guard.test.ts` enforces this).
 */
export class CoursesService {
  private readonly media: MediaService
  private readonly changeSets: ChangeSetsService
  private readonly previews: CoursePreviewService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
    this.changeSets = new ChangeSetsService(deps)
    this.previews = new CoursePreviewService(deps)
  }

  // ── loading ──────────────────────────────────────────────────────────────

  /**
   * The full builder view of a course.
   *
   * - `profileId`: the course must belong to that profile; another profile's course is reported
   *   as not found.
   * - `draft`: show the open change set's rows in place of the live ones. With no open change
   *   set there is nothing else to show, and the live rows are returned.
   *
   * This is the one place where a filter in code, not a view, keeps drafts out of a read: a draft
   * artefact always sits under a draft lesson, so choosing the lessons chooses the whole tree.
   */
  async loadCourseView(
    courseId: string,
    options: { profileId?: string; draft?: boolean } = {},
  ): Promise<CourseView> {
    const { db } = this.deps
    const course = await db.query.courses.findFirst({
      where: { id: courseId, ...(options.profileId ? { profileId: options.profileId } : {}) },
      with: {
        thumbnail: true,
        profile: { with: { owner: true, payoutAccount: true } },
        changeSets: { where: { status: 'open' }, with: { opener: true } },
      },
    })
    if (!course) throw errors.notFound('Course')
    const open = course.changeSets[0] ?? null
    const scope: Scope = options.draft && open ? open.id : null
    const lessonRows = await db.query.lessons.findMany({
      where: {
        courseId,
        removed: false,
        ...(scope ? { changeSetId: scope } : { changeSetId: { isNull: true } }),
      },
      orderBy: { position: 'asc', createdAt: 'asc' },
      with: {
        prerequisites: true,
        artefacts: {
          where: { removed: false },
          orderBy: { position: 'asc', createdAt: 'asc' },
          with: { media: true, quiz: true },
        },
      },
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

    // The preview rule always reads the live rows. The draft view holds a change set's rows, so
    // it loads the live ones once more.
    const liveForPreview: PreviewLesson[] = scope
      ? await db.query.lessons.findMany({
          where: { courseId, changeSetId: { isNull: true } },
          orderBy: { position: 'asc', createdAt: 'asc' },
          columns: { title: true },
          with: {
            artefacts: {
              orderBy: { position: 'asc', createdAt: 'asc' },
              columns: { type: true, title: true },
              with: { media: true },
            },
          },
        })
      : lessonRows
    const preview = await this.previewView(course, liveForPreview)

    const payable = isPayable(course.profile.payoutAccount)
    const thumbnail = course.thumbnail ? await this.media.toView(course.thumbnail) : null
    const checklist = validateCourseForPublishing({
      title: course.title,
      summary: course.summary,
      category: course.category,
      priceCents: course.priceCents,
      hasThumbnail: thumbnail?.status === 'ready',
      hasDescription: !isEmptyDoc(course.descriptionJson),
      lessons: lessons.map((l) => ({
        id: l.id,
        title: l.title,
        artefacts: l.artefacts.map((a) => ({
          id: a.id,
          type: a.type,
          title: a.title,
          mediaStatus: a.media?.status ?? null,
          hasContent: !isEmptyDoc(a.contentJson),
          quizQuestionCount: a.quiz?.questions.length ?? 0,
        })),
      })),
      prerequisites: lessons.flatMap((l) =>
        l.prerequisiteIds.map((prerequisiteId) => ({ lessonId: l.id, prerequisiteId })),
      ),
      payable,
    })

    return {
      id: course.id,
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      descriptionJson: course.descriptionJson ?? null,
      category: course.category,
      priceCents: course.priceCents,
      currency: course.currency,
      status: course.status,
      thumbnail,
      preview,
      profile: {
        id: course.profile.id,
        displayName: course.profile.displayName,
        ownerEmail: course.profile.owner.email,
        payable,
      },
      viewing: scope ? 'draft' : 'live',
      changeSet: open
        ? {
            id: open.id,
            openedBy: open.opener ? teachingName(open.opener) : null,
            openedAt: open.openedAt.toISOString(),
          }
        : null,
      lessons,
      checklist,
      enrolCount: course.enrolCount,
      publishedAt: course.publishedAt?.toISOString() ?? null,
      createdAt: course.createdAt.toISOString(),
      updatedAt: course.updatedAt.toISOString(),
    }
  }

  /** The course view's `preview`, from the course row and its live lessons in learner order. */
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

  /** Support's read of a course: any profile's, with no actor. Always the live rows. */
  async loadForSupport(courseId: string): Promise<CourseView> {
    return this.loadCourseView(courseId)
  }

  /** Lists courses, optionally narrowed to one status and/or one profile. */
  async listSummaries(
    filter: { status?: CourseRow['status']; profileId?: string } = {},
  ): Promise<CourseSummary[]> {
    const { db } = this.deps
    const rows = await db.query.courses.findMany({
      // Drizzle rejects a filter key whose value is undefined, so absent ones are left out.
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.profileId ? { profileId: filter.profileId } : {}),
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
        slug: c.slug,
        title: c.title,
        category: c.category,
        status: c.status,
        priceCents: c.priceCents,
        thumbnailUrl: await this.media.publicUrl(c.thumbnail),
        lessonCount: c.lessons.length,
        artefactCount: c.lessons.reduce((n, l) => n + l.artefacts.length, 0),
        enrolCount: c.enrolCount,
        profileId: c.profileId,
        profileName: c.profile.displayName,
        ownerEmail: c.profile.owner.email,
        pendingChanges: c.changeSets.length > 0,
        updatedAt: c.updatedAt.toISOString(),
      })
    }
    return out
  }

  // ── profile operations ───────────────────────────────────────────────────
  //
  // Every function here takes the actor that `requireProfile` resolved. Each lookup filters by the
  // actor's profile in the same query that loads the row, so a course, lesson or artefact of
  // another profile is simply not found.
  //
  // A content edit (lessons, artefacts, quizzes, prerequisites) first works out its scope: the
  // live rows, or the draft rows of the course's change set. Owners, managers and staff edit a
  // live course's live rows. A writer cannot, so their edit goes to the draft rows, and the first
  // one opens the change set. Course details and price are not part of a change set.

  async listForProfile(actor: ProfileActor): Promise<CourseSummary[]> {
    return this.listSummaries({ profileId: actor.profileId })
  }

  /** `draft` asks for the open change set's rows; see `loadCourseView`. */
  async view(
    actor: ProfileActor,
    courseId: string,
    options: { draft?: boolean } = {},
  ): Promise<CourseView> {
    return this.loadCourseView(courseId, { profileId: actor.profileId, draft: options.draft })
  }

  /** Refuses early when the actor cannot change course content on any course. */
  private assertCanEditContent(actor: ProfileActor): void {
    if (!CONTENT_CAPABILITIES.some((capability) => can(actor, capability))) throw errors.forbidden()
  }

  /**
   * The rows this actor's content edit reaches on this course. An actor who may not edit a live
   * course directly, but may propose edits to it, gets the course's change set, opened here if
   * the course has none.
   */
  private async editScope(actor: ProfileActor, course: CourseRow): Promise<Scope> {
    if (course.status !== 'live') {
      if (!can(actor, 'course.editDraft')) throw errors.forbidden()
      return null
    }
    if (can(actor, 'course.editLive')) return null
    if (!can(actor, 'course.proposeLiveEdit')) throw errors.forbidden()
    return (await this.changeSets.openFor(course, actor.userId)).id
  }

  private async profileCourse(actor: ProfileActor, courseId: string): Promise<CourseRow> {
    const course = await this.deps.db.query.courses.findFirst({
      where: { id: courseId, profileId: actor.profileId },
    })
    if (!course) throw errors.notFound('Course')
    return course
  }

  private async courseForEdit(
    actor: ProfileActor,
    courseId: string,
  ): Promise<{ course: CourseRow; scope: Scope }> {
    this.assertCanEditContent(actor)
    const course = await this.profileCourse(actor, courseId)
    return { course, scope: await this.editScope(actor, course) }
  }

  /**
   * The lesson an edit applies to. With a draft scope the caller may name the live lesson or its
   * draft copy, and gets the copy either way. With the live scope a draft's ID finds nothing.
   */
  private async lessonForEdit(
    actor: ProfileActor,
    lessonId: string,
  ): Promise<{ lesson: LessonRow; course: CourseRow; scope: Scope }> {
    this.assertCanEditContent(actor)
    const { db } = this.deps
    const found = await db.query.lessons.findFirst({
      where: { id: lessonId, course: { profileId: actor.profileId } },
      with: { course: true },
    })
    if (!found) throw errors.notFound('Lesson')
    const { course, ...row } = found
    const scope = await this.editScope(actor, course)
    let lesson: LessonRow | undefined
    if (row.changeSetId === scope) lesson = row
    else if (scope !== null && row.changeSetId === null) {
      lesson = await db.query.lessons.findFirst({ where: { changeSetId: scope, sourceId: row.id } })
    }
    if (!lesson || lesson.removed) throw errors.notFound('Lesson')
    return { lesson, course, scope }
  }

  /** As `lessonForEdit`, for an artefact. An artefact under a removed lesson is gone too. */
  private async artefactForEdit(
    actor: ProfileActor,
    artefactId: string,
  ): Promise<{ artefact: ArtefactRow; course: CourseRow; scope: Scope }> {
    this.assertCanEditContent(actor)
    const { db } = this.deps
    const found = await db.query.artefacts.findFirst({
      where: { id: artefactId, lesson: { course: { profileId: actor.profileId } } },
      with: { lesson: { with: { course: true } } },
    })
    if (!found) throw errors.notFound('Artefact')
    const { lesson: parent, ...row } = found
    const scope = await this.editScope(actor, parent.course)
    let artefact: ArtefactRow | undefined
    if (row.changeSetId === scope) artefact = row
    else if (scope !== null && row.changeSetId === null) {
      artefact = await db.query.artefacts.findFirst({
        where: { changeSetId: scope, sourceId: row.id },
      })
    }
    if (!artefact || artefact.removed) throw errors.notFound('Artefact')
    if (artefact.lessonId !== parent.id) {
      const lesson = await db.query.lessons.findFirst({
        where: { id: artefact.lessonId },
        columns: { removed: true },
      })
      if (!lesson || lesson.removed) throw errors.notFound('Artefact')
    } else if (parent.removed) throw errors.notFound('Artefact')
    return { artefact, course: parent.course, scope }
  }

  /**
   * The course after an edit, showing the rows the edit was made to. Every content edit finishes
   * here. A direct edit (the live scope) may have removed the video a hover-preview clip was cut
   * from, so it deletes that clip; nothing checks again when the catalog is read (ADR 011).
   */
  private async edited(courseId: string, scope: Scope): Promise<CourseView> {
    if (scope === null) await this.previews.retireIfVideoGone(courseId)
    return this.loadCourseView(courseId, { draft: scope !== null })
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = slugify(title)
    for (let n = 1; n < 100; n++) {
      const candidate = withSuffix(base, n)
      const taken = await this.deps.db.query.courses.findFirst({
        where: { slug: candidate },
        columns: { id: true },
      })
      if (!taken) return candidate
    }
    return `${base}-${Date.now().toString(36)}`
  }

  async create(actor: ProfileActor, input: CreateCourse): Promise<CourseView> {
    const [course] = await this.deps.db
      .insert(s.courses)
      .values({
        profileId: actor.profileId,
        title: input.title,
        slug: await this.uniqueSlug(input.title),
        category: input.category,
      })
      .returning()
    if (!course) throw new Error('failed to create course')
    return this.loadCourseView(course.id)
  }

  /**
   * Course details: title, summary, description, category, thumbnail and the hover-preview
   * setting. Price is not among them (see `setPrice`), and they are not part of a change set: on
   * a live course they need `course.editLive`, which a writer does not have.
   */
  async update(actor: ProfileActor, courseId: string, patch: UpdateCourse): Promise<CourseView> {
    this.assertCanEditContent(actor)
    const course = await this.profileCourse(actor, courseId)
    if (!can(actor, course.status === 'live' ? 'course.editLive' : 'course.editDraft')) {
      throw errors.forbidden()
    }
    const values: Partial<typeof s.courses.$inferInsert> = {}
    if (patch.title !== undefined) values.title = patch.title
    if (patch.summary !== undefined) values.summary = patch.summary
    if (patch.descriptionJson !== undefined) values.descriptionJson = patch.descriptionJson
    if (patch.category !== undefined) values.category = patch.category
    if (patch.thumbnailMediaId !== undefined) {
      if (patch.thumbnailMediaId) {
        await this.media.getProfileAsset(actor.profileId, patch.thumbnailMediaId, {
          ready: true,
          kind: 'image',
        })
      }
      values.thumbnailMediaId = patch.thumbnailMediaId
    }
    if (patch.title && patch.title !== course.title && course.status !== 'live')
      values.slug = await this.uniqueSlug(patch.title)
    const previewAsked =
      patch.previewEnabled !== undefined ||
      patch.previewMediaId !== undefined ||
      patch.previewStartSeconds !== undefined
    Object.assign(values, await this.previewValues(actor, course, patch))
    if (Object.keys(values).length)
      await this.deps.db.update(s.courses).set(values).where(eq(s.courses.id, courseId))
    const before = {
      enabled: course.previewEnabled,
      mediaId: course.previewMediaId,
      startSeconds: course.previewStartSeconds,
    }
    const after = {
      enabled: values.previewEnabled ?? before.enabled,
      mediaId: values.previewMediaId !== undefined ? values.previewMediaId : before.mediaId,
      startSeconds:
        values.previewStartSeconds !== undefined ? values.previewStartSeconds : before.startSeconds,
    }
    if (
      after.enabled !== before.enabled ||
      after.mediaId !== before.mediaId ||
      after.startSeconds !== before.startSeconds
    ) {
      // Written before the wait for Mux, so a crash during it can't leave a change unrecorded.
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'course.preview',
        entityType: 'course',
        entityId: courseId,
        profileId: actor.profileId,
        metadata: { from: before, to: after },
      })
    }
    // Any preview field asks for a new attempt, changed or not: this is how "Make clip" works. A
    // failed refresh does not fail the save; the view says the clip is not up to date.
    if (previewAsked) await this.previews.refresh(courseId)
    return this.loadCourseView(courseId)
  }

  /**
   * The preview fields of a save that differ from the stored ones.
   * - Turning off saves only the switch: a video or start in the same request is ignored.
   * - A chosen video is checked only when it changes, so a stored choice whose video has since
   *   left the course is not refused.
   */
  private async previewValues(
    actor: ProfileActor,
    course: CourseRow,
    patch: UpdateCourse,
  ): Promise<Partial<typeof s.courses.$inferInsert>> {
    if (patch.previewEnabled === false) {
      return course.previewEnabled ? { previewEnabled: false } : {}
    }
    const values: Partial<typeof s.courses.$inferInsert> = {}
    if (patch.previewEnabled === true && !course.previewEnabled) values.previewEnabled = true
    if (patch.previewMediaId !== undefined && patch.previewMediaId !== course.previewMediaId) {
      if (patch.previewMediaId) {
        await this.media.getProfileAsset(actor.profileId, patch.previewMediaId, { kind: 'video' })
        const [onCourse] = await this.deps.db
          .select({ id: s.artefacts.id })
          .from(s.artefacts)
          .innerJoin(s.lessons, eq(s.lessons.id, s.artefacts.lessonId))
          .where(
            and(
              eq(s.lessons.courseId, course.id),
              isNull(s.lessons.changeSetId),
              isNull(s.artefacts.changeSetId),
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

  /** The route requires `course.setPrice`; a price change is always written to the audit log. */
  async setPrice(actor: ProfileActor, courseId: string, priceCents: number): Promise<CourseView> {
    const course = await this.profileCourse(actor, courseId)
    if (priceCents !== course.priceCents) {
      await this.deps.db.update(s.courses).set({ priceCents }).where(eq(s.courses.id, courseId))
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'course.price',
        entityType: 'course',
        entityId: courseId,
        profileId: actor.profileId,
        metadata: { from: course.priceCents, to: priceCents },
      })
    }
    return this.loadCourseView(courseId)
  }

  async remove(actor: ProfileActor, courseId: string): Promise<void> {
    const course = await this.profileCourse(actor, courseId)
    if (course.status === 'live')
      throw errors.conflict('course_live', 'Live courses cannot be deleted')
    const [{ count }] = (await this.deps.db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.enrollments)
      .where(eq(s.enrollments.courseId, courseId))) as [{ count: number }]
    if (count > 0)
      throw errors.conflict('has_enrollments', 'Courses with enrolments cannot be deleted')
    await this.deps.db.delete(s.courses).where(eq(s.courses.id, courseId))
  }

  /**
   * Puts a draft on the course site. The teacher does this on their own, and nobody reviews the
   * course (ADR 017): the checklist is the only condition. There is no way back from live.
   */
  async publish(actor: ProfileActor, courseId: string): Promise<CourseView> {
    const { db, mailer } = this.deps
    const course = await this.profileCourse(actor, courseId)
    const alreadyLive = errors.conflict('already_live', 'This course is already live')
    if (course.status === 'live') throw alreadyLive
    const view = await this.loadCourseView(courseId)
    if (!view.checklist.ok)
      throw errors.unprocessable(
        'not_ready',
        'Fix the checklist before publishing',
        view.checklist.problems,
      )
    // Two presses at once: the second finds the course live and sends nothing again.
    const [published] = await db
      .update(s.courses)
      .set({ status: 'live', publishedAt: course.publishedAt ?? this.deps.now() })
      .where(and(eq(s.courses.id, courseId), eq(s.courses.status, 'draft')))
      .returning({ id: s.courses.id })
    if (!published) throw alreadyLive
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'course.publish',
      entityType: 'course',
      entityId: courseId,
      profileId: actor.profileId,
    })
    await trackEvent(this.deps, {
      userId: actor.userId,
      name: ANALYTICS_EVENTS.coursePublished,
      properties: { courseId, profileId: actor.profileId },
    })
    // After the audit row, so a crash while waiting on Mux can't leave a publication unrecorded;
    // before the emails, which are awaited without a catch. `refresh` never throws.
    const preview = await this.previews.refresh(courseId)
    const site = await profileSiteUrl(this.deps, course.profileId)
    // The owner and the managers hear of it, whoever of them pressed the button.
    for (const to of await ownerAndManagerEmails(this.deps, course.profileId)) {
      await mailer.send(
        simpleEmail({
          to,
          title: `"${course.title}" is live on Elevate`,
          paragraphs: [
            `The course is now on ${view.profile.displayName}'s course site, and learners can enrol.`,
            'Share the course page to start enrolments. Earnings appear in Elevate Teach as learners pay.',
            ...(preview === 'made'
              ? [
                  "Its course card shows a short silent preview of your course's video when a visitor rests the mouse on it. You can change the preview or turn it off in Elevate Teach, under the course's Details tab.",
                ]
              : []),
          ],
          cta: { href: `${site}/course/${course.slug}`, label: 'View course page' },
        }),
      )
    }
    return this.loadCourseView(courseId)
  }

  // lessons

  async addLesson(
    actor: ProfileActor,
    courseId: string,
    input: { title: string; summary?: string | null },
  ): Promise<CourseView> {
    const { course, scope } = await this.courseForEdit(actor, courseId)
    const { db } = this.deps
    const [{ max }] = (await db
      .select({ max: sql<number>`coalesce(max(${s.lessons.position}), -1)::int` })
      .from(s.lessons)
      .where(
        and(
          eq(s.lessons.courseId, course.id),
          inScope(s.lessons.changeSetId, scope),
          eq(s.lessons.removed, false),
        ),
      )) as [{ max: number }]
    await db.insert(s.lessons).values({
      courseId: course.id,
      title: input.title,
      summary: input.summary ?? null,
      position: max + 1,
      changeSetId: scope,
    })
    return this.edited(course.id, scope)
  }

  async updateLesson(
    actor: ProfileActor,
    lessonId: string,
    patch: { title?: string; summary?: string | null },
  ): Promise<CourseView> {
    const { lesson, course, scope } = await this.lessonForEdit(actor, lessonId)
    await this.deps.db.update(s.lessons).set(patch).where(eq(s.lessons.id, lesson.id))
    return this.edited(course.id, scope)
  }

  async removeLesson(actor: ProfileActor, lessonId: string): Promise<CourseView> {
    const { lesson, course, scope } = await this.lessonForEdit(actor, lessonId)
    if (scope !== null && lesson.copiedFromLive) {
      // The copy stays as a marker, so approval knows to delete the live lesson. Its links go
      // now, in both directions, as they would with the lesson itself.
      await this.deps.db.transaction(async (tx) => {
        await tx.update(s.lessons).set({ removed: true }).where(eq(s.lessons.id, lesson.id))
        await tx
          .delete(s.lessonPrerequisites)
          .where(
            or(
              eq(s.lessonPrerequisites.lessonId, lesson.id),
              eq(s.lessonPrerequisites.prerequisiteLessonId, lesson.id),
            ),
          )
      })
    } else {
      // A live lesson, or a draft the writer added: nothing else refers to it. A class that plans
      // a live lesson gets an audit entry in the same transaction (D10); the database removes the
      // plan rows. No class can plan a writer's draft.
      await this.deps.db.transaction(async (tx) => {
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
    return this.edited(course.id, scope)
  }

  async reorderLessons(actor: ProfileActor, courseId: string, ids: string[]): Promise<CourseView> {
    const { course, scope } = await this.courseForEdit(actor, courseId)
    const { db } = this.deps
    const existing = await db
      .select({ id: s.lessons.id, sourceId: s.lessons.sourceId })
      .from(s.lessons)
      .where(
        and(
          eq(s.lessons.courseId, course.id),
          inScope(s.lessons.changeSetId, scope),
          eq(s.lessons.removed, false),
        ),
      )
    const order = toScope(existing, ids)
    assertSameSet(
      existing.map((l) => l.id),
      order,
      'lessons',
    )
    for (const [index, id] of order.entries()) {
      await db.update(s.lessons).set({ position: index }).where(eq(s.lessons.id, id))
    }
    return this.edited(course.id, scope)
  }

  async setPrerequisites(
    actor: ProfileActor,
    lessonId: string,
    prerequisiteIds: string[],
  ): Promise<CourseView> {
    const { lesson, course, scope } = await this.lessonForEdit(actor, lessonId)
    const { db } = this.deps
    const courseLessons = await db.query.lessons.findMany({
      where: {
        courseId: course.id,
        removed: false,
        ...(scope ? { changeSetId: scope } : { changeSetId: { isNull: true } }),
      },
      with: { prerequisites: true },
    })
    const wanted = [...new Set(toScope(courseLessons, prerequisiteIds))]
    const edges = courseLessons
      .filter((l) => l.id !== lesson.id)
      .flatMap((l) =>
        l.prerequisites.map((p) => ({ lessonId: l.id, prerequisiteId: p.prerequisiteLessonId })),
      )
      .concat(wanted.map((prerequisiteId) => ({ lessonId: lesson.id, prerequisiteId })))
    const result = validateDag(
      courseLessons.map((l) => l.id),
      edges,
    )
    if (!result.ok) throw errors.unprocessable('prerequisite_cycle', result.message, result)
    await db.transaction(async (tx) => {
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
    return this.edited(course.id, scope)
  }

  // artefacts

  async addArtefact(
    actor: ProfileActor,
    lessonId: string,
    input: { type: ArtefactView['type']; title: string },
  ): Promise<CourseView> {
    const { lesson, course, scope } = await this.lessonForEdit(actor, lessonId)
    const { db } = this.deps
    const [{ max }] = (await db
      .select({ max: sql<number>`coalesce(max(${s.artefacts.position}), -1)::int` })
      .from(s.artefacts)
      .where(and(eq(s.artefacts.lessonId, lesson.id), eq(s.artefacts.removed, false)))) as [
      { max: number },
    ]
    const [artefact] = await db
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
      await db.insert(s.quizzes).values({
        artefactId: artefact.id,
        passMarkPercent: 70,
        maxAttempts: 1,
        questionsJson: [],
        changeSetId: scope,
      })
    }
    return this.edited(course.id, scope)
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
    const { artefact, course, scope } = await this.artefactForEdit(actor, artefactId)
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
      if (patch.mediaAssetId) {
        const asset = await this.media.getProfileAsset(actor.profileId, patch.mediaAssetId)
        if (asset.kind !== artefact.type)
          throw errors.badRequest('wrong_kind', `Expected a ${artefact.type} file`)
        if (asset.durationSeconds && patch.durationSeconds === undefined)
          values.durationSeconds = asset.durationSeconds
      }
      values.mediaAssetId = patch.mediaAssetId
    }
    if (Object.keys(values).length)
      await this.deps.db.update(s.artefacts).set(values).where(eq(s.artefacts.id, artefact.id))
    return this.edited(course.id, scope)
  }

  async removeArtefact(actor: ProfileActor, artefactId: string): Promise<CourseView> {
    const { artefact, course, scope } = await this.artefactForEdit(actor, artefactId)
    const { db } = this.deps
    if (scope !== null && artefact.copiedFromLive) {
      // As with a lesson: the copy stays as a marker for approval.
      await db.update(s.artefacts).set({ removed: true }).where(eq(s.artefacts.id, artefact.id))
    } else {
      await db.delete(s.artefacts).where(eq(s.artefacts.id, artefact.id))
    }
    return this.edited(course.id, scope)
  }

  async reorderArtefacts(
    actor: ProfileActor,
    lessonId: string,
    ids: string[],
  ): Promise<CourseView> {
    const { lesson, course, scope } = await this.lessonForEdit(actor, lessonId)
    const { db } = this.deps
    const existing = await db
      .select({ id: s.artefacts.id, sourceId: s.artefacts.sourceId })
      .from(s.artefacts)
      .where(and(eq(s.artefacts.lessonId, lesson.id), eq(s.artefacts.removed, false)))
    const order = toScope(existing, ids)
    assertSameSet(
      existing.map((a) => a.id),
      order,
      'artefacts',
    )
    for (const [index, id] of order.entries()) {
      await db.update(s.artefacts).set({ position: index }).where(eq(s.artefacts.id, id))
    }
    return this.edited(course.id, scope)
  }

  async upsertQuiz(
    actor: ProfileActor,
    artefactId: string,
    definition: QuizDefinition,
  ): Promise<CourseView> {
    const { artefact, course, scope } = await this.artefactForEdit(actor, artefactId)
    if (artefact.type !== 'quiz')
      throw errors.badRequest('wrong_type', 'Only quiz artefacts have questions')
    const values = {
      passMarkPercent: definition.passMarkPercent,
      maxAttempts: definition.maxAttempts,
      timeLimitMinutes: definition.timeLimitMinutes,
      questionsJson: definition.questions,
    }
    // A draft artefact has its own quiz row, so this never touches the live quiz.
    await this.deps.db
      .insert(s.quizzes)
      .values({ artefactId: artefact.id, changeSetId: scope, ...values })
      .onConflictDoUpdate({ target: s.quizzes.artefactId, set: values })
    await this.deps.db
      .update(s.artefacts)
      .set({ durationSeconds: Math.max(60, definition.questions.length * 45) })
      .where(eq(s.artefacts.id, artefact.id))
    return this.edited(course.id, scope)
  }
}

/**
 * A writer's request may still name live rows, from before their change set was opened. Each
 * live ID stands for its draft copy. On live rows `sourceId` is empty and nothing is changed.
 */
function toScope(rows: Array<{ id: string; sourceId: string | null }>, ids: string[]): string[] {
  const copyOf = new Map(
    rows.flatMap((row) => (row.sourceId ? [[row.sourceId, row.id] as const] : [])),
  )
  return ids.map((id) => copyOf.get(id) ?? id)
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
 * draft, a course's picture or preview, or a picture inside a text.
 */
export function usedInCourses(db: Deps['db']): SQL | undefined {
  const id = s.mediaAssets.id
  const one = { one: sql`1` }
  return or(
    exists(db.select(one).from(s.artefacts).where(eq(s.artefacts.mediaAssetId, id))),
    exists(
      db
        .select(one)
        .from(s.courses)
        .where(
          or(
            eq(s.courses.thumbnailMediaId, id),
            eq(s.courses.previewMediaId, id),
            eq(s.courses.previewSourceMediaId, id),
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
                sql`${s.artefacts.contentJson}::text like '%' || ${id} || '%'`,
              ),
            ),
        ),
      ),
    ),
  )
}
