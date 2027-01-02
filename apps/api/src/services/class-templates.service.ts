import { randomUUID } from 'node:crypto'
import {
  type AddClassFile,
  type ClassFileView,
  type ClassPlanLesson,
  type ClassPlanView,
  type ClassTemplateDetail,
  type ClassTemplateSummary,
  type CreateClassTemplate,
  MAX_CLASS_FILES,
  type SetClassCourses,
  type SetPlanLessons,
  type UpdateClassFile,
  type UpdateClassTemplate,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { openClassesSql, runsClass } from '../lib/access'
import { teachingName, teachingNameColumns } from '../lib/account-settings'
import { errors } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit } from './audit.service'
import { asRefs, assertLinkable, type LinkedCourse, linkedCourses } from './class-courses'
import { readyPdf } from './class-plan.service'
import { ClassesService, courseLinks } from './classes.service'
import { MediaService } from './media.service'
import type { Tx } from './seat-refunds.service'

/**
 * Class templates (ADR 028): a class planned once, without dates. This is the only file under
 * `apps/api/src` that writes the `class_template*` tables (`class-materials-guards.test.ts`). Every
 * lookup for Teach goes through `load`, which filters by the actor's profile in the same query, and
 * every write runs under a lock on the template's row. Everyone who sets classes up shares the
 * templates, so an admin sees them all, but of the classes made from one only those they run, and
 * they link only courses they were given (ADR 029).
 *
 * A class made from a template is an ordinary draft that holds a copy (`material`, which
 * `ClassesService.create` asks for). So nothing here ever touches a class.
 */

type TemplateRow = typeof s.classTemplates.$inferSelect
type FileRow = typeof s.classTemplateFiles.$inferSelect
type Missing = TemplateRow['missingLessons'][number]

/** What a template gives each session of a class that is made from it. Null: "before the class". */
export type TemplateMaterial = {
  courseIds: string[]
  lessons: { lessonId: string; courseId: string; sessionId: string | null }[]
  files: { mediaAssetId: string; title: string; position: number; sessionId: string | null }[]
}

const SUMMARY_RELATIONS = {
  thumbnail: { columns: { storageKey: true, status: true } },
  sessions: { orderBy: { position: 'asc' } },
  files: { columns: { id: true } },
  classes: { columns: { id: true } },
} as const

const inOrder = (a: FileRow, b: FileRow) =>
  a.position - b.position ||
  a.createdAt.getTime() - b.createdAt.getTime() ||
  a.id.localeCompare(b.id)

/** The linked courses of each template, in the order they are shown. Every template has an entry. */
async function coursesOf(
  db: Deps['db'],
  templateIds: readonly string[],
): Promise<Map<string, LinkedCourse[]>> {
  const out = new Map<string, LinkedCourse[]>(templateIds.map((id) => [id, []]))
  if (templateIds.length === 0) return out
  const rows = await db
    .select({
      templateId: s.classTemplateCourses.templateId,
      id: s.courses.id,
      title: s.courses.title,
      slug: s.courses.slug,
      status: s.courses.status,
      major: s.courses.major,
      versionGroupId: s.courses.versionGroupId,
    })
    .from(s.classTemplateCourses)
    .innerJoin(s.courses, eq(s.courses.id, s.classTemplateCourses.courseId))
    .where(inArray(s.classTemplateCourses.templateId, [...templateIds]))
    .orderBy(asc(s.classTemplateCourses.position), asc(s.courses.title))
  for (const { templateId, ...course } of rows) out.get(templateId)?.push(course)
  return out
}

/** The live lessons of the template's courses, by course as they are linked, in course order. */
async function liveLessonsOf(
  tx: Deps['db'],
  templateId: string,
): Promise<(ClassPlanLesson & { planned: boolean; sessionId: string | null })[]> {
  const rows = await tx
    .select({
      id: s.liveLessons.id,
      title: s.liveLessons.title,
      position: s.liveLessons.position,
      courseId: s.liveLessons.courseId,
      plannedId: s.classTemplateLessons.lessonId,
      sessionId: s.classTemplateLessons.sessionId,
    })
    .from(s.classTemplateCourses)
    .innerJoin(s.liveLessons, eq(s.liveLessons.courseId, s.classTemplateCourses.courseId))
    .leftJoin(
      s.classTemplateLessons,
      and(
        eq(s.classTemplateLessons.templateId, s.classTemplateCourses.templateId),
        eq(s.classTemplateLessons.lessonId, s.liveLessons.id),
      ),
    )
    .where(eq(s.classTemplateCourses.templateId, templateId))
    .orderBy(
      asc(s.classTemplateCourses.position),
      asc(s.classTemplateCourses.courseId),
      asc(s.liveLessons.position),
      asc(s.liveLessons.createdAt),
    )
  return rows.map(({ plannedId, ...row }) => ({ ...row, planned: plannedId !== null }))
}

/** The version that took over from this one, if one has. */
async function nextVersionOf(tx: Tx, course: LinkedCourse): Promise<LinkedCourse | null> {
  if (course.status !== 'replaced') return null
  const [next] = await tx
    .select({
      id: s.courses.id,
      title: s.courses.title,
      slug: s.courses.slug,
      status: s.courses.status,
      major: s.courses.major,
      versionGroupId: s.courses.versionGroupId,
    })
    .from(s.courses)
    .where(
      and(
        eq(s.courses.versionGroupId, course.versionGroupId),
        gt(s.courses.major, course.major),
        isNotNull(s.courses.publishedAt),
      ),
    )
    .orderBy(asc(s.courses.major))
    .limit(1)
  return next ?? null
}

/**
 * Moves one template from a course's version to the next: each lesson to the one that was copied from
 * it, in the same session. Answers the lessons that the next version no longer has.
 */
async function followCourse(
  tx: Tx,
  templateId: string,
  from: Pick<LinkedCourse, 'id' | 'title'>,
  toId: string,
): Promise<Missing[]> {
  const planned = await tx
    .select({
      lessonId: s.classTemplateLessons.lessonId,
      sessionId: s.classTemplateLessons.sessionId,
      title: s.liveLessons.title,
    })
    .from(s.classTemplateLessons)
    .innerJoin(s.liveLessons, eq(s.liveLessons.id, s.classTemplateLessons.lessonId))
    .where(
      and(eq(s.classTemplateLessons.templateId, templateId), eq(s.liveLessons.courseId, from.id)),
    )
    .orderBy(asc(s.liveLessons.position))
  const copies = await tx
    .select({ id: s.liveLessons.id, originId: s.liveLessons.originId })
    .from(s.liveLessons)
    .where(and(eq(s.liveLessons.courseId, toId), isNotNull(s.liveLessons.originId)))
  const copyOf = new Map(copies.map((copy) => [copy.originId, copy.id]))
  const missing: Missing[] = []
  for (const { lessonId, sessionId, title } of planned) {
    const next = copyOf.get(lessonId)
    const row = and(
      eq(s.classTemplateLessons.templateId, templateId),
      eq(s.classTemplateLessons.lessonId, lessonId),
    )
    if (next) await tx.update(s.classTemplateLessons).set({ lessonId: next }).where(row)
    else {
      await tx.delete(s.classTemplateLessons).where(row)
      missing.push({ title, courseTitle: from.title, sessionId })
    }
  }
  await tx
    .update(s.classTemplateCourses)
    .set({ courseId: toId })
    .where(
      and(
        eq(s.classTemplateCourses.templateId, templateId),
        eq(s.classTemplateCourses.courseId, from.id),
      ),
    )
  return missing
}

/**
 * Every template that is linked to a course goes with it to its next major version, which is being
 * published in this transaction: a class that is made from now on cannot be linked to the one before.
 */
export async function followToVersion(
  tx: Tx,
  from: Pick<LinkedCourse, 'id' | 'title'>,
  toId: string,
  now: Date,
): Promise<number> {
  const linked = await tx
    .select({ id: s.classTemplates.id, missingLessons: s.classTemplates.missingLessons })
    .from(s.classTemplates)
    .innerJoin(s.classTemplateCourses, eq(s.classTemplateCourses.templateId, s.classTemplates.id))
    .where(eq(s.classTemplateCourses.courseId, from.id))
    .orderBy(asc(s.classTemplates.id))
    .for('update', { of: s.classTemplates })
  for (const template of linked) {
    const missing = await followCourse(tx, template.id, from, toId)
    await tx
      .update(s.classTemplates)
      .set({ missingLessons: [...template.missingLessons, ...missing], updatedAt: now })
      .where(eq(s.classTemplates.id, template.id))
  }
  return linked.length
}

export class ClassTemplatesService {
  private readonly classes: ClassesService
  private readonly media: MediaService
  constructor(private readonly deps: Deps) {
    this.classes = new ClassesService(deps)
    this.media = new MediaService(deps)
  }

  /** The one template lookup. */
  private async load(actor: ProfileActor, id: string): Promise<TemplateRow> {
    const row = await this.deps.db.query.classTemplates.findFirst({
      where: { id, profileId: actor.profileId },
    })
    if (!row) throw errors.notFound('Template')
    return row
  }

  /** Runs a write under a lock on the template's row, which another write may have changed since. */
  private async change(
    actor: ProfileActor,
    id: string,
    write: (tx: Tx, row: TemplateRow) => Promise<unknown>,
  ): Promise<void> {
    const loaded = await this.load(actor, id)
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const [row] = await tx
        .select()
        .from(s.classTemplates)
        .where(eq(s.classTemplates.id, loaded.id))
        .for('update')
      if (!row) throw errors.notFound('Template')
      await write(tx, row)
      await tx
        .update(s.classTemplates)
        .set({ updatedAt: this.deps.now() })
        .where(eq(s.classTemplates.id, row.id))
    })
  }

  async list(actor: ProfileActor): Promise<ClassTemplateSummary[]> {
    const { db } = this.deps
    const rows = await db.query.classTemplates.findMany({
      where: { profileId: actor.profileId },
      orderBy: { name: 'asc', createdAt: 'asc' },
      with: SUMMARY_RELATIONS,
    })
    const ids = rows.map((row) => row.id)
    const [refs, lessons, next] = await Promise.all([
      coursesOf(db, ids).then((linked) => asRefs(db, linked)),
      this.lessonCounts(ids),
      this.nextStarts(actor, ids),
    ])
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        thumbnailUrl: await this.media.publicUrl(row.thumbnail),
        priceCents: row.priceCents,
        seats: row.seats,
        courses: refs.get(row.id) ?? [],
        sessions: row.sessions.map(({ id, name, durationMinutes }) => ({
          id,
          name,
          durationMinutes,
        })),
        lessons: lessons.get(row.id) ?? 0,
        files: row.files.length,
        missing: row.missingLessons.length,
        classes: row.classes.filter((c) => runsClass(actor, c.id)).length,
        nextStartsAt: next.get(row.id)?.toISOString() ?? null,
        updatedAt: row.updatedAt.toISOString(),
      })),
    )
  }

  async get(actor: ProfileActor, id: string): Promise<ClassTemplateDetail> {
    const { db } = this.deps
    await this.load(actor, id)
    const row = await db.query.classTemplates.findFirst({
      where: { id },
      with: {
        ...SUMMARY_RELATIONS,
        classes: { columns: { id: true }, orderBy: { createdAt: 'desc' } },
        instructor: { columns: { id: true, ...teachingNameColumns } },
      },
    })
    if (!row) throw errors.notFound('Template')
    const [linked, live, next, made, there] = await Promise.all([
      coursesOf(db, [id]),
      liveLessonsOf(db, id),
      this.nextStarts(actor, [id]),
      this.classes.summaries(
        row.classes.map((c) => c.id),
        actor,
      ),
      row.instructor ? this.classes.isOwnerOrMember(actor.profileId, row.instructor.id) : false,
    ])
    const refs = (await asRefs(db, linked)).get(id) ?? []
    const sessionIds = new Set(row.sessions.map((session) => session.id))
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      thumbnailMediaId: row.thumbnailMediaId,
      thumbnailUrl: await this.media.publicUrl(row.thumbnail),
      priceCents: row.priceCents,
      seats: row.seats,
      delivery: row.delivery,
      venueAddress: row.venueAddress,
      instructor:
        row.instructor && there
          ? { userId: row.instructor.id, displayName: teachingName(row.instructor) }
          : null,
      courses: courseLinks(refs, usedBy(live), false),
      sessions: row.sessions.map(({ id: sessionId, name, durationMinutes }) => ({
        id: sessionId,
        name,
        durationMinutes,
      })),
      lessons: live.filter((lesson) => lesson.planned).length,
      files: row.files.length,
      missing: row.missingLessons.length,
      missingLessons: row.missingLessons.map((lesson) => ({
        ...lesson,
        sessionId: lesson.sessionId && sessionIds.has(lesson.sessionId) ? lesson.sessionId : null,
      })),
      classes: row.classes.flatMap((c) => made.get(c.id) ?? []),
      nextStartsAt: next.get(id)?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  async create(actor: ProfileActor, input: CreateClassTemplate): Promise<ClassTemplateDetail> {
    const courseIds = input.courseIds ?? []
    await assertLinkable(this.deps.db, actor, courseIds)
    await this.assertParts(actor, input)
    const now = this.deps.now()
    const id = await this.deps.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(s.classTemplates)
        .values({
          profileId: actor.profileId,
          name: input.name,
          description: input.description || null,
          category: input.category,
          thumbnailMediaId: input.thumbnailMediaId ?? null,
          priceCents: input.priceCents,
          seats: input.seats,
          delivery: input.delivery,
          venueAddress: input.venueAddress || null,
          instructorUserId: input.instructorUserId ?? null,
          createdBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!created) throw new Error('failed to create the template')
      await tx.insert(s.classTemplateSessions).values(
        input.sessions.map(({ name, durationMinutes }, position) => ({
          templateId: created.id,
          position,
          name: name || null,
          durationMinutes: durationMinutes ?? null,
        })),
      )
      if (courseIds.length)
        await tx
          .insert(s.classTemplateCourses)
          .values(
            courseIds.map((courseId, position) => ({ templateId: created.id, courseId, position })),
          )
      return created.id
    })
    await this.record(actor, 'class_template.created', id)
    return this.get(actor, id)
  }

  /**
   * `POST classes/:id/template`: the class as a template, without its dates, its joining link and the
   * people in it. A course that has a newer version since is followed to it, and one that is archived
   * is left out, since no new class can be linked to either. The class is only read.
   */
  async saveClass(
    actor: ProfileActor,
    classId: string,
    input: { name: string },
  ): Promise<ClassTemplateDetail> {
    const row = await this.classes.load(actor, classId)
    const now = this.deps.now()
    const id = await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const [blocks, lessons, files] = await Promise.all([
        tx.query.classBlocks.findMany({
          where: { classId: row.id },
          orderBy: { position: 'asc' },
        }),
        tx.query.classPlanLessons.findMany({ where: { classId: row.id } }),
        tx.query.classFiles.findMany({ where: { classId: row.id } }),
      ])
      const linked = (await linkedCourses(tx, [row.id])).get(row.id) ?? []
      const [created] = await tx
        .insert(s.classTemplates)
        .values({
          profileId: row.profileId,
          name: input.name,
          description: row.description,
          category: row.category,
          thumbnailMediaId: row.thumbnailMediaId,
          priceCents: row.priceCents,
          seats: row.seats,
          delivery: row.delivery,
          venueAddress: row.venueAddress,
          instructorUserId: row.instructorUserId,
          createdBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!created) throw new Error('failed to create the template')
      const templateId = created.id
      const sessionOf = new Map(blocks.map((block) => [block.id, randomUUID() as string]))
      const at = (blockId: string | null) => (blockId && sessionOf.get(blockId)) || null
      if (blocks.length)
        await tx.insert(s.classTemplateSessions).values(
          blocks.map((block, position) => ({
            id: sessionOf.get(block.id) as string,
            templateId,
            position,
            name: block.name,
            durationMinutes: block.durationMinutes,
          })),
        )
      if (linked.length)
        await tx
          .insert(s.classTemplateCourses)
          .values(linked.map((course, position) => ({ templateId, courseId: course.id, position })))
      if (lessons.length)
        await tx.insert(s.classTemplateLessons).values(
          lessons.map(({ lessonId, blockId }) => ({
            templateId,
            lessonId,
            sessionId: at(blockId),
          })),
        )
      if (files.length)
        await tx.insert(s.classTemplateFiles).values(
          files.map(({ mediaAssetId, title, position, blockId }) => ({
            templateId,
            mediaAssetId,
            title,
            position,
            sessionId: at(blockId),
          })),
        )
      const missing: Missing[] = []
      for (const course of linked) {
        let now = course
        for (let next = await nextVersionOf(tx, now); next; next = await nextVersionOf(tx, now)) {
          missing.push(...(await followCourse(tx, templateId, now, next.id)))
          now = next
        }
        if (now.status === 'archived') missing.push(...(await this.unlink(tx, templateId, now)))
      }
      if (missing.length)
        await tx
          .update(s.classTemplates)
          .set({ missingLessons: missing })
          .where(eq(s.classTemplates.id, templateId))
      return templateId
    })
    await this.record(actor, 'class_template.created', id, { fromClassId: row.id })
    return this.get(actor, id)
  }

  /** Edits the fields and the sessions. What a removed session held goes to "before the class". */
  async update(
    actor: ProfileActor,
    id: string,
    input: UpdateClassTemplate,
  ): Promise<ClassTemplateDetail> {
    await this.load(actor, id)
    await this.assertParts(actor, input)
    await this.change(actor, id, async (tx, row) => {
      const fields = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.thumbnailMediaId !== undefined
          ? { thumbnailMediaId: input.thumbnailMediaId }
          : {}),
        ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
        ...(input.seats !== undefined ? { seats: input.seats } : {}),
        ...(input.delivery !== undefined ? { delivery: input.delivery } : {}),
        ...(input.venueAddress !== undefined ? { venueAddress: input.venueAddress || null } : {}),
        ...(input.instructorUserId !== undefined
          ? { instructorUserId: input.instructorUserId }
          : {}),
        ...(input.missingSeen ? { missingLessons: [] } : {}),
      }
      if (Object.keys(fields).length)
        await tx.update(s.classTemplates).set(fields).where(eq(s.classTemplates.id, row.id))
      if (input.sessions) await this.replaceSessions(tx, row.id, input.sessions)
    })
    return this.get(actor, id)
  }

  /** Deletes the template. The classes made from it stay as they are. */
  async remove(actor: ProfileActor, id: string): Promise<void> {
    const row = await this.load(actor, id)
    await this.deps.db.delete(s.classTemplates).where(eq(s.classTemplates.id, row.id))
    await this.record(actor, 'class_template.deleted', id, { name: row.name })
  }

  /** Links the template to these courses, in this order, and to no others. */
  async setCourses(
    actor: ProfileActor,
    id: string,
    input: SetClassCourses,
  ): Promise<ClassTemplateDetail> {
    await this.change(actor, id, async (tx, row) => {
      const linked = (await coursesOf(tx, [row.id])).get(row.id) ?? []
      await assertLinkable(tx, actor, input.courseIds, {
        kept: new Set(linked.map((course) => course.id)),
      })
      for (const course of linked)
        if (!input.courseIds.includes(course.id)) await this.unlink(tx, row.id, course)
      for (const [position, courseId] of input.courseIds.entries())
        await tx
          .insert(s.classTemplateCourses)
          .values({ templateId: row.id, courseId, position })
          .onConflictDoUpdate({
            target: [s.classTemplateCourses.templateId, s.classTemplateCourses.courseId],
            set: { position },
          })
    })
    return this.get(actor, id)
  }

  // ── its material ─────────────────────────────────────────────────────────

  /** The lessons and files by session, in the shape of a class's plan. */
  async plan(actor: ProfileActor, id: string): Promise<ClassPlanView> {
    const row = await this.load(actor, id)
    const { db } = this.deps
    const [sessions, live, files, linked] = await Promise.all([
      db.query.classTemplateSessions.findMany({
        where: { templateId: row.id },
        orderBy: { position: 'asc' },
      }),
      liveLessonsOf(db, row.id),
      db.query.classTemplateFiles.findMany({
        where: { templateId: row.id },
        with: { media: { columns: { filename: true, sizeBytes: true } } },
      }),
      coursesOf(db, [row.id]),
    ])
    const refs = (await asRefs(db, linked)).get(row.id) ?? []
    const lessonView = ({ planned: _p, sessionId: _s, ...lesson }: (typeof live)[number]) => lesson
    const fileView = (file: (typeof files)[number]): ClassFileView => ({
      id: file.id,
      blockId: file.sessionId,
      title: file.title,
      position: file.position,
      mediaAssetId: file.mediaAssetId,
      filename: file.media.filename,
      sizeBytes: file.media.sizeBytes,
      createdAt: file.createdAt.toISOString(),
    })
    const sorted = [...files].sort(inOrder)
    return {
      classId: row.id,
      courses: courseLinks(refs, usedBy(live), false),
      sets: [null, ...sessions].map((session) => {
        const sessionId = session?.id ?? null
        return {
          blockId: sessionId,
          name: session?.name ?? null,
          startsAt: null,
          endsAt: null,
          started: false,
          lessons: live.filter((l) => l.planned && l.sessionId === sessionId).map(lessonView),
          files: sorted.filter((file) => file.sessionId === sessionId).map(fileView),
        }
      }),
      unplannedLessons: live.filter((l) => !l.planned).map(lessonView),
      editable: true,
      filesCount: files.length,
      maxFiles: MAX_CLASS_FILES,
    }
  }

  /** The whole wanted plan, as `ClassPlanService.setLessons` takes it. */
  async setLessons(actor: ProfileActor, id: string, input: SetPlanLessons): Promise<ClassPlanView> {
    await this.change(actor, id, async (tx, row) => {
      const live = new Set((await liveLessonsOf(tx, row.id)).map((lesson) => lesson.id))
      const strangers = input.lessons.filter((l) => !live.has(l.lessonId)).map((l) => l.lessonId)
      if (strangers.length)
        throw errors.unprocessable(
          'lesson_not_in_course',
          'Some of these lessons are not in a course linked to this template. Check them and save again.',
          { lessonIds: strangers },
        )
      for (const { blockId } of input.lessons) await this.assertSession(tx, row.id, blockId)
      await tx.delete(s.classTemplateLessons).where(eq(s.classTemplateLessons.templateId, row.id))
      if (input.lessons.length)
        await tx.insert(s.classTemplateLessons).values(
          input.lessons.map(({ lessonId, blockId }) => ({
            templateId: row.id,
            lessonId,
            sessionId: blockId,
          })),
        )
    })
    return this.plan(actor, id)
  }

  /** Puts one of the organisation's ready PDFs on the template, last in its session. */
  async addFile(actor: ProfileActor, id: string, input: AddClassFile): Promise<ClassPlanView> {
    await this.load(actor, id)
    const asset = await readyPdf(this.deps, actor, input.mediaAssetId)
    await this.change(actor, id, async (tx, row) => {
      await this.assertSession(tx, row.id, input.blockId)
      const files = await this.filesOf(tx, row.id)
      if (files.length >= MAX_CLASS_FILES)
        throw errors.unprocessable(
          'too_many_class_files',
          'A template can have at most 50 files.',
          { max: MAX_CLASS_FILES },
        )
      if (files.some((file) => file.mediaAssetId === asset.id))
        throw errors.conflict('file_already_on_class', 'That file is already on this template.')
      await tx.insert(s.classTemplateFiles).values({
        templateId: row.id,
        sessionId: input.blockId,
        mediaAssetId: asset.id,
        title: input.title,
        position: files.filter((file) => file.sessionId === input.blockId).length,
        createdAt: this.deps.now(),
      })
    })
    return this.plan(actor, id)
  }

  /** A new title, session or place among the files of its session. */
  async updateFile(
    actor: ProfileActor,
    id: string,
    fileId: string,
    input: UpdateClassFile,
  ): Promise<ClassPlanView> {
    await this.change(actor, id, async (tx, row) => {
      const files = await this.filesOf(tx, row.id)
      const file = files.find((f) => f.id === fileId)
      if (!file) throw errors.notFound('File')
      const target = input.blockId !== undefined ? input.blockId : file.sessionId
      await this.assertSession(tx, row.id, target)
      const others = files.filter((f) => f.sessionId === target && f.id !== file.id)
      const stays = target === file.sessionId
      const was = files.filter((f) => f.sessionId === target).findIndex((f) => f.id === file.id)
      const place = Math.min(input.position ?? (stays ? was : others.length), others.length)
      await tx
        .update(s.classTemplateFiles)
        .set({ title: input.title ?? file.title, sessionId: target })
        .where(eq(s.classTemplateFiles.id, file.id))
      await this.renumber(tx, [...others.slice(0, place), file, ...others.slice(place)])
      if (!stays)
        await this.renumber(
          tx,
          files.filter((f) => f.sessionId === file.sessionId && f.id !== file.id),
        )
    })
    return this.plan(actor, id)
  }

  /** Takes a file off the template. The file stays among the organisation's. */
  async removeFile(actor: ProfileActor, id: string, fileId: string): Promise<ClassPlanView> {
    await this.change(actor, id, async (tx, row) => {
      const files = await this.filesOf(tx, row.id)
      const file = files.find((f) => f.id === fileId)
      if (!file) throw errors.notFound('File')
      await tx.delete(s.classTemplateFiles).where(eq(s.classTemplateFiles.id, file.id))
      await this.renumber(
        tx,
        files.filter((f) => f.sessionId === file.sessionId && f.id !== file.id),
      )
    })
    return this.plan(actor, id)
  }

  /** What a class that is being made from the template starts with (`ClassesService.create`). */
  async material(actor: ProfileActor, id: string): Promise<TemplateMaterial> {
    const row = await this.load(actor, id)
    const [linked, live, files] = await Promise.all([
      coursesOf(this.deps.db, [row.id]),
      liveLessonsOf(this.deps.db, row.id),
      this.filesOf(this.deps.db, row.id),
    ])
    return {
      courseIds: (linked.get(row.id) ?? []).map((course) => course.id),
      lessons: live
        .filter((lesson) => lesson.planned)
        .map(({ id: lessonId, courseId, sessionId }) => ({ lessonId, courseId, sessionId })),
      files: files.map(({ mediaAssetId, title, position, sessionId }) => ({
        mediaAssetId,
        title,
        position,
        sessionId,
      })),
    }
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  private async assertParts(
    actor: ProfileActor,
    input: Pick<UpdateClassTemplate, 'thumbnailMediaId' | 'instructorUserId'>,
  ): Promise<void> {
    if (input.thumbnailMediaId)
      await this.media.getProfileAsset(actor, input.thumbnailMediaId, { kind: 'image' })
    if (
      input.instructorUserId &&
      !(await this.classes.isOwnerOrMember(actor.profileId, input.instructorUserId))
    )
      throw errors.unprocessable(
        'instructor_not_member',
        'The usual instructor must be the owner or a member of the organisation',
      )
  }

  private async assertSession(tx: Tx, templateId: string, sessionId: string | null) {
    if (sessionId === null) return
    const session = await tx.query.classTemplateSessions.findFirst({
      where: { id: sessionId, templateId },
      columns: { id: true },
    })
    if (!session) throw errors.notFound('Session')
  }

  private async filesOf(tx: Deps['db'], templateId: string): Promise<FileRow[]> {
    const rows = await tx
      .select()
      .from(s.classTemplateFiles)
      .where(eq(s.classTemplateFiles.templateId, templateId))
    return rows.sort(inOrder)
  }

  private async renumber(tx: Tx, files: readonly Pick<FileRow, 'id'>[]): Promise<void> {
    for (const [position, file] of files.entries())
      await tx
        .update(s.classTemplateFiles)
        .set({ position })
        .where(eq(s.classTemplateFiles.id, file.id))
  }

  private async replaceSessions(
    tx: Tx,
    templateId: string,
    wanted: NonNullable<UpdateClassTemplate['sessions']>,
  ): Promise<void> {
    const stored = await tx.query.classTemplateSessions.findMany({ where: { templateId } })
    const byId = new Map(stored.map((session) => [session.id, session]))
    const kept = wanted.flatMap((session) => (session.id ? [session.id] : []))
    if (new Set(kept).size !== kept.length || kept.some((id) => !byId.has(id)))
      throw errors.notFound('Session')
    const gone = stored.filter((session) => !kept.includes(session.id)).map((session) => session.id)
    if (gone.length) {
      // The keys would leave the rows in "before the class" too, but with their old places.
      const files = await this.filesOf(tx, templateId)
      const moving = files.filter((file) => file.sessionId && gone.includes(file.sessionId))
      if (moving.length)
        await tx
          .update(s.classTemplateFiles)
          .set({ sessionId: null })
          .where(
            inArray(
              s.classTemplateFiles.id,
              moving.map((file) => file.id),
            ),
          )
      await this.renumber(tx, [...files.filter((file) => file.sessionId === null), ...moving])
      await tx.delete(s.classTemplateSessions).where(inArray(s.classTemplateSessions.id, gone))
    }
    // Out of the way first, so the new order never collides with the old one.
    await tx
      .update(s.classTemplateSessions)
      .set({ position: sql`-1 - ${s.classTemplateSessions.position}` })
      .where(eq(s.classTemplateSessions.templateId, templateId))
    for (const [position, { id, name, durationMinutes }] of wanted.entries()) {
      const was = id ? byId.get(id) : undefined
      const values = {
        position,
        name: (name === undefined ? was?.name : name) || null,
        durationMinutes:
          (durationMinutes === undefined ? was?.durationMinutes : durationMinutes) ?? null,
      }
      if (id)
        await tx
          .update(s.classTemplateSessions)
          .set(values)
          .where(eq(s.classTemplateSessions.id, id))
      else await tx.insert(s.classTemplateSessions).values({ ...values, templateId })
    }
  }

  /** Takes a course off the template, with its lessons. Answers the lessons that go. */
  private async unlink(
    tx: Tx,
    templateId: string,
    course: Pick<LinkedCourse, 'id' | 'title'>,
  ): Promise<Missing[]> {
    const planned = (await liveLessonsOf(tx, templateId)).filter(
      (lesson) => lesson.planned && lesson.courseId === course.id,
    )
    if (planned.length)
      await tx.delete(s.classTemplateLessons).where(
        and(
          eq(s.classTemplateLessons.templateId, templateId),
          inArray(
            s.classTemplateLessons.lessonId,
            planned.map((lesson) => lesson.id),
          ),
        ),
      )
    await tx
      .delete(s.classTemplateCourses)
      .where(
        and(
          eq(s.classTemplateCourses.templateId, templateId),
          eq(s.classTemplateCourses.courseId, course.id),
        ),
      )
    return planned.map(({ title, sessionId }) => ({ title, courseTitle: course.title, sessionId }))
  }

  private async lessonCounts(templateIds: readonly string[]): Promise<Map<string, number>> {
    if (templateIds.length === 0) return new Map()
    const rows = await this.deps.db
      .select({
        templateId: s.classTemplateLessons.templateId,
        count: sql<number>`count(*)::int`,
      })
      .from(s.classTemplateLessons)
      .innerJoin(s.liveLessons, eq(s.liveLessons.id, s.classTemplateLessons.lessonId))
      .where(inArray(s.classTemplateLessons.templateId, [...templateIds]))
      .groupBy(s.classTemplateLessons.templateId)
    return new Map(rows.map((row) => [row.templateId, row.count]))
  }

  /** The next start, still to come, among the published classes made from each template. */
  private async nextStarts(
    actor: ProfileActor,
    templateIds: readonly string[],
  ): Promise<Map<string, Date>> {
    if (templateIds.length === 0) return new Map()
    const first = this.deps.db
      .select({
        templateId: s.classes.templateId,
        startsAt: sql<Date>`min(${s.classBlocks.startsAt})`
          .mapWith(s.classBlocks.startsAt)
          .as('at'),
      })
      .from(s.classes)
      .innerJoin(s.classBlocks, eq(s.classBlocks.classId, s.classes.id))
      .where(
        and(
          inArray(s.classes.templateId, [...templateIds]),
          eq(s.classes.status, 'published'),
          openClassesSql(actor),
        ),
      )
      .groupBy(s.classes.id)
      .as('first')
    const rows = await this.deps.db.select().from(first).where(gt(first.startsAt, this.deps.now()))
    const out = new Map<string, Date>()
    for (const { templateId, startsAt } of rows) {
      if (!templateId || !startsAt) continue
      const known = out.get(templateId)
      if (!known || startsAt < known) out.set(templateId, startsAt)
    }
    return out
  }

  private async record(
    actor: ProfileActor,
    action: 'class_template.created' | 'class_template.deleted',
    id: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action,
      entityType: 'class_template',
      entityId: id,
      profileId: actor.profileId,
      metadata,
    })
  }
}

/** Of each linked course: its lessons, and how many of them the template has. */
function usedBy(live: readonly { courseId: string; planned: boolean }[]) {
  const out = new Map<string, { lessons: number; planned: number }>()
  for (const { courseId, planned } of live) {
    const counts = out.get(courseId) ?? { lessons: 0, planned: 0 }
    out.set(courseId, {
      lessons: counts.lessons + 1,
      planned: counts.planned + (planned ? 1 : 0),
    })
  }
  return out
}
