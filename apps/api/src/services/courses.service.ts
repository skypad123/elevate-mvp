import {
  ANALYTICS_EVENTS,
  type ArtefactView,
  allowedStarts,
  type CoursePreviewView,
  type CourseStatus,
  type CourseSummary,
  type CourseView,
  type CreateCourse,
  can,
  type DraftChanges,
  isEmptyDoc,
  type LessonView,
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
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { recordPlannedLessonDeleted } from './class-plan.service'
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
} from './course-drafts.service'
import { CoursePreviewService, isUsableVideo, videosOf } from './course-preview.service'
import { enrolCounts, versionsView } from './course-versions'
import {
  assertNobodyElseEdits,
  clearDraftLock,
  draftLockView,
  releaseDraftLock,
  takeDraftLock,
  useDraftLock,
} from './draft-lock.service'
import { MediaService } from './media.service'
import { ownerAndManagerEmails } from './recipients'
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

/**
 * The course builder: reads and edits of course content for Teach, the moves between draft, live
 * and archived, and the read Support uses to look at a course.
 *
 * Only a draft can be edited (ADR 021). Every edit runs through `editing`, which locks the course's
 * row and refuses a live or archived one, so an edit can never land on a course that was published
 * a moment before.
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
   * - `profileId`: the course must belong to that profile; another profile's course is reported
   *   as not found.
   * - `published`: the rows that learners have, whatever draft there is beside them. Without it, the
   *   version its teachers work on: the draft if there is one.
   * - `tx`: the transaction to read in, when the caller holds one.
   *
   * This is the one place where a filter in code, not a view, keeps drafts out of a read: a draft
   * artefact always sits under a draft lesson, so choosing the lessons chooses the whole tree.
   */
  async loadCourseView(
    courseId: string,
    options: { profileId?: string; published?: boolean; tx?: DraftTx } = {},
  ): Promise<CourseView> {
    const db = options.tx ?? this.deps.db
    const row = await db.query.courses.findFirst({
      where: { id: courseId, ...(options.profileId ? { profileId: options.profileId } : {}) },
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
      with: {
        prerequisites: true,
        artefacts: {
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

    // The stored clip is the published version's, so a draft beside it says nothing about it.
    const preview = await this.previewView(
      copy && course.status === 'live' ? { ...course, status: 'draft' } : course,
      lessonRows,
    )

    const payable = isPayable(course.profile.payoutAccount)
    const thumbnail = cover ? await this.media.toView(cover) : null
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
          quizComplete: quizDefinitionSchema.safeParse(a.quiz).success,
        })),
      })),
      prerequisites: lessons.flatMap((l) =>
        l.prerequisiteIds.map((prerequisiteId) => ({ lessonId: l.id, prerequisiteId })),
      ),
      // Nobody buys a replaced version, and the people who have it still need its corrections.
      payable: payable || course.status === 'replaced',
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
      version: { major: course.major, minor: course.minor },
      showing: copy || !course.publishedAt ? 'draft' : 'published',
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
   * Lists courses, optionally narrowed to one status and/or one profile. As with
   * `loadCourseView`, `drafts` lists an unpublished course as its teachers have it now, and without
   * it a course is listed as its learners have it. One that is on sale is listed as it is sold.
   */
  async listSummaries(
    filter: { status?: CourseStatus; profileId?: string } = {},
    options: { drafts?: boolean } = {},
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
          with: { artefacts: { columns: { id: true } } },
          columns: { id: true, changeSetId: true },
        },
        changeSets: { where: { status: 'open' } },
      },
      orderBy: { updatedAt: 'desc' },
    })
    const listed = rows.map((row) => {
      const offSale = row.status === 'draft' || row.status === 'archived'
      const copy = options.drafts && offSale ? (row.changeSets[0] ?? null) : null
      return {
        hasDraft: row.publishedAt !== null && row.changeSets.length > 0,
        course: withDetails(row, copy),
        lessons: row.lessons.filter((l) => l.changeSetId === (copy?.id ?? null)),
      }
    })
    // The pictures that drafts have changed.
    const changed = listed.flatMap(({ course }) =>
      course.thumbnailMediaId && course.thumbnailMediaId !== course.thumbnail?.id
        ? [course.thumbnailMediaId]
        : [],
    )
    const covers = new Map(
      changed.length
        ? (await db.query.mediaAssets.findMany({ where: { id: { in: changed } } })).map(
            (asset) => [asset.id, asset] as const,
          )
        : [],
    )
    const out: CourseSummary[] = []
    for (const { course: c, lessons, hasDraft } of listed) {
      const cover = c.thumbnailMediaId ? (covers.get(c.thumbnailMediaId) ?? c.thumbnail) : null
      out.push({
        id: c.id,
        slug: c.slug,
        title: c.title,
        category: c.category,
        status: c.status,
        version: { major: c.major, minor: c.minor },
        hasDraft,
        nextVersionId: null,
        priceCents: c.priceCents,
        thumbnailUrl: await this.media.publicUrl(cover),
        lessonCount: lessons.length,
        artefactCount: lessons.reduce((n, l) => n + l.artefacts.length, 0),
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

  // ── profile operations ───────────────────────────────────────────────────
  //
  // Every function here takes the actor that `requireProfile` resolved. Each lookup filters by the
  // actor's profile in the same query that loads the row, so a course, lesson or artefact of
  // another profile is simply not found.

  async listForProfile(actor: ProfileActor): Promise<CourseSummary[]> {
    const all = await this.listSummaries({ profileId: actor.profileId }, { drafts: true })
    const groups = new Map(
      (
        await this.deps.db
          .select({ id: s.courses.id, group: s.courses.versionGroupId })
          .from(s.courses)
          .where(eq(s.courses.profileId, actor.profileId))
      ).map((c) => [c.id, c.group]),
    )
    const groupOf = (c: CourseSummary) => groups.get(c.id) ?? c.id
    const counts = await enrolCounts(this.deps.db, [...new Set(all.map(groupOf))])
    // One entry for a course: its newest published version, or the only one there is.
    return all.flatMap((c) => {
      if (c.status === 'replaced') return []
      const next = all.find((o) => o !== c && groupOf(o) === groupOf(c) && !o.publishedAt)
      if (!c.publishedAt && c.version.major > 1) return []
      return [
        {
          ...c,
          enrolCount: counts.get(groupOf(c)) ?? c.enrolCount,
          nextVersionId: next?.id ?? null,
        },
      ]
    })
  }

  /** The draft if there is one, unless the published version is asked for. */
  async view(
    actor: ProfileActor,
    courseId: string,
    options: { published?: boolean } = {},
  ): Promise<CourseView> {
    return this.loadCourseView(courseId, { profileId: actor.profileId, ...options })
  }

  private async profileCourse(actor: ProfileActor, courseId: string): Promise<CourseRow> {
    const course = await this.deps.db.query.courses.findFirst({
      where: { id: courseId, profileId: actor.profileId },
    })
    if (!course) throw errors.notFound('Course')
    return course
  }

  /** Locks the course's row, which is found through the actor's profile. */
  private async lockCourse(tx: DraftTx, actor: ProfileActor, courseId: string): Promise<CourseRow> {
    const [course] = await tx
      .select()
      .from(s.courses)
      .where(and(eq(s.courses.id, courseId), eq(s.courses.profileId, actor.profileId)))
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
      where: { id: courseId, profileId: actor.profileId },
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
   * Runs one edit of a draft, in a transaction that holds the course's row. Publishing, unpublishing
   * and archiving hold it too, so the course cannot change state while the edit is made. Inside,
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
      assertEditable(course, await findDraft(tx, course.id))
      await useDraftLock(tx, actor, course.id, this.deps.now(), true)
      // One that was taken off sale and has no copy gets it here, rather than an edit of what its
      // learners have.
      const copy = course.publishedAt
        ? await openDraft(tx, course, actor.userId, this.deps.now())
        : null
      await edit({ tx, course, copy, scope: copy?.id ?? null })
    })
    return this.loadCourseView(courseId)
  }

  /** As `editing`, for a lesson of the version being edited. */
  private async editingLesson(
    actor: ProfileActor,
    lessonId: string,
    edit: (e: Edit & { lesson: LessonRow }) => Promise<void>,
  ): Promise<CourseView> {
    if (!can(actor, 'course.editDraft')) throw errors.forbidden()
    const found = await this.deps.db.query.lessons.findFirst({
      where: { id: lessonId, course: { profileId: actor.profileId } },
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
      where: { id: artefactId, lesson: { course: { profileId: actor.profileId } } },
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
    const [course] = await this.deps.db
      .insert(s.courses)
      .values({
        profileId: actor.profileId,
        title: input.title,
        slug: await this.uniqueSlug(slugify(input.title)),
        category: input.category,
      })
      .returning()
    if (!course) throw new Error('failed to create course')
    return this.loadCourseView(course.id)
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
      await this.media.getProfileAsset(actor.profileId, patch.thumbnailMediaId, {
        ready: true,
        kind: 'image',
      })
    }
    if (patch.previewMediaId && patch.previewEnabled !== false)
      await this.media.getProfileAsset(actor.profileId, patch.previewMediaId, { kind: 'video' })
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
      await tx.delete(s.courses).where(eq(s.courses.id, courseId))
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

  // ── draft, live, archived ─────────────────────────────────────────────────
  //
  // The teacher makes every move on their own (ADR 017, ADR 021), and each one is in the audit log.
  // None of them touches an enrolment: whoever has the course keeps it, as it was last published.

  /**
   * Opens the draft of a published course, for its next minor version. The course stays on sale.
   * Asking again answers the draft there is.
   */
  async startDraft(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (!course.publishedAt)
        throw errors.conflict('not_published', 'This course is a draft already')
      if (course.status === 'archived') throw archived('edit')
      await openDraft(tx, course, actor.userId, this.deps.now())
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

  /** The published classes of a course that have not ended. */
  private async openClasses(tx: DraftTx, courseId: string) {
    const now = this.deps.now()
    const classes = await tx.query.classes.findMany({
      where: { courseId, status: 'published' },
      with: { blocks: { orderBy: { startsAt: 'asc' } } },
    })
    return classes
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
      // Off sale the draft is the only thing to edit, and without it the course could not go back.
      if (course.status !== 'live' && course.status !== 'replaced')
        throw errors.conflict(
          'course_off_sale',
          'This course was taken off sale or archived, so its draft cannot be discarded',
        )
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
   *   learners get what changed. A course that is off sale goes back on sale with it; one that
   *   comes back just as it was is no new version.
   */
  async publish(
    actor: ProfileActor,
    courseId: string,
    input: PublishInput = {},
  ): Promise<CourseView> {
    const { db, mailer } = this.deps
    const now = this.deps.now()
    const { first, before, view } = await db.transaction(async (transaction) => {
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
      const same = !first && (!copy || changesNothing(await draftChanges(tx, course, copy)))
      // Applied before anything is refused for having no changes, since a draft that has lost
      // something published is refused for that.
      const details = copy ? await applyDraft(tx, course, copy, actor.userId, now) : {}
      if (same && course.status !== 'draft')
        throw errors.conflict('nothing_changed', 'This draft changes nothing yet')
      const minor = first || same ? course.minor : course.minor + 1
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
          status: course.status === 'draft' ? 'live' : course.status,
          publishedAt: course.publishedAt ?? now,
        })
        .where(eq(s.courses.id, courseId))
      if (!same)
        await tx.insert(s.courseReleases).values({
          courseId,
          major: course.major,
          minor,
          note: input.note || null,
          publishedBy: actor.userId,
          publishedAt: now,
        })
      await clearDraftLock(tx, courseId)
      await recordMove(tx, actor, courseId, 'course.publish', {
        version: `${course.major}.${minor}`,
        ...(before ? { replaces: before.id } : {}),
      })
      return { first, before, view }
    })
    // After the audit row, so a crash while waiting on Mux can't leave a publication unrecorded;
    // before the emails, which are awaited without a catch. `refresh` never throws.
    const preview = await this.previews.refresh(courseId)
    if (before) await this.previews.remove(before.id)
    // A course that comes back with changes is not news to the people who run it.
    if (first) {
      await trackEvent(this.deps, {
        userId: actor.userId,
        name: ANALYTICS_EVENTS.coursePublished,
        properties: { courseId, profileId: actor.profileId },
      })
      const site = await profileSiteUrl(this.deps, actor.profileId)
      // The owner and the managers hear of it, whoever of them pressed the button.
      for (const to of await ownerAndManagerEmails(this.deps, actor.profileId)) {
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
   * Takes a live course off sale. Its learners keep the published version. A draft that was open
   * beside it stays as it is; without one, it gets one.
   */
  async unpublish(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status !== 'live') throw notLive()
      await assertNobodyElseEdits(tx, actor, courseId, this.deps.now())
      await openDraft(tx, course, actor.userId, this.deps.now())
      await tx.update(s.courses).set({ status: 'draft' }).where(eq(s.courses.id, courseId))
      await recordMove(tx, actor, courseId, 'course.unpublish')
    })
    return this.loadCourseView(courseId)
  }

  /**
   * Puts a course away, from live or from draft. It leaves the course site and the list of courses,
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

  /** Takes an archived course back to draft. It is never put straight back on sale. */
  async restore(actor: ProfileActor, courseId: string): Promise<CourseView> {
    await this.deps.db.transaction(async (transaction) => {
      const tx = transaction as DraftTx
      const course = await this.lockCourse(tx, actor, courseId)
      if (course.status !== 'archived')
        throw errors.conflict('not_archived', 'This course is not archived')
      if (course.publishedAt) await openDraft(tx, course, actor.userId, this.deps.now())
      await tx.update(s.courses).set({ status: 'draft' }).where(eq(s.courses.id, courseId))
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
      ? await this.media.getProfileAsset(actor.profileId, patch.mediaAssetId)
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
          if (asset.durationSeconds && patch.durationSeconds === undefined)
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

/**
 * Whether there is a draft to edit: the course itself until it is published, a course that is off
 * sale, and the open copy of any other.
 */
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
    | 'course.unpublish'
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
