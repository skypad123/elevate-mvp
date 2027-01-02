import {
  type AddClassFile,
  type ClassFileView,
  type ClassPlanLesson,
  type ClassPlanSetView,
  type ClassPlanView,
  MAX_CLASS_FILES,
  MAX_UPLOAD_BYTES,
  type SetPlanLessons,
  type UpdateClassFile,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import type { Deps } from '../deps'
import { runsClass } from '../lib/access'
import { datedOnly } from '../lib/class-blocks'
import { errors, HttpError } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { seatsTaken } from './class-checkout.service'
import { courseRefs, type PlanCounts, planCounts } from './class-courses'
import { ClassesService, type ClassRow, courseLinks } from './classes.service'
import { MediaService } from './media.service'
import type { Tx } from './seat-refunds.service'

/**
 * A class's plan of lessons and its files (docs/designs/scheduled-classes-materials.md, "The plan
 * and class files"). This is the only file under `apps/api/src` that inserts, updates or deletes
 * `class_plan_lessons` and `class_files`. Every Teach lookup goes through `ClassesService.load`,
 * and every write runs under a lock on the class row. Lesson ids and titles come from the
 * `live_lessons` view only, so a draft lesson can never be planned or shown.
 *
 * A set is "before the class" (`blockId` null) or one block. A started set is what S3 and S40 call
 * an open set: a block whose start has passed, or "before the class" once the class has an active
 * seat. A lesson or a file in a started set can move only to another started set (S3, S40).
 */

type FileRow = typeof s.classFiles.$inferSelect
type PlanRow = typeof s.classPlanLessons.$inferSelect

/** The one message of `plan_set_started`, for a lesson and for a file alike. */
const SET_STARTED_MESSAGE =
  'A lesson or a file that learners can already open can move only to another open set. A lesson cannot leave the class. A file can be removed.'

const setStarted = (details: { lessonIds: string[] } | { fileId: string }) =>
  new HttpError(409, 'plan_set_started', SET_STARTED_MESSAGE, details)

const assetNotReady = () =>
  errors.conflict('asset_not_ready', 'That file has not finished uploading')

/** The bytes every PDF starts with: `%PDF-`. */
const PDF_MARKER = [0x25, 0x50, 0x44, 0x46, 0x2d] as const

/** A class that was cancelled takes no new plan rows or files (S4). */
function assertNotCancelled(row: Pick<ClassRow, 'status' | 'cancelledAt'>): void {
  if (row.status === 'cancelled' || row.cancelledAt !== null) {
    throw errors.conflict('class_cancelled', 'This class was cancelled')
  }
}

/** Files in position order; ties fall back to when they were added, then to the id. */
function byPosition<T extends Pick<FileRow, 'position' | 'createdAt' | 'id'>>(a: T, b: T): number {
  return (
    a.position - b.position ||
    a.createdAt.getTime() - b.createdAt.getTime() ||
    a.id.localeCompare(b.id)
  )
}

/** Locks the class row and reads it again. */
async function lockClass(tx: Tx, classId: string): Promise<ClassRow> {
  const [row] = await tx.select().from(s.classes).where(eq(s.classes.id, classId)).for('update')
  if (!row) throw errors.notFound('Class')
  return row
}

/** The live lessons of the class's linked courses: by course as they are linked, in course order. */
async function liveLessonsOf(tx: Tx, classId: string): Promise<ClassPlanLesson[]> {
  return tx
    .select({
      id: s.liveLessons.id,
      title: s.liveLessons.title,
      position: s.liveLessons.position,
      courseId: s.liveLessons.courseId,
    })
    .from(s.classCourses)
    .innerJoin(s.liveLessons, eq(s.liveLessons.courseId, s.classCourses.courseId))
    .where(eq(s.classCourses.classId, classId))
    .orderBy(
      asc(s.classCourses.position),
      asc(s.classCourses.createdAt),
      asc(s.classCourses.courseId),
      asc(s.liveLessons.position),
      asc(s.liveLessons.createdAt),
    )
}

/** Whether the class has a seat whose status is `active`: "before the class" is then started. */
async function hasActiveSeat(tx: Tx, classId: string): Promise<boolean> {
  const [seat] = await tx
    .select({ id: s.enrollments.id })
    .from(s.enrollments)
    .where(and(eq(s.enrollments.classId, classId), eq(s.enrollments.status, 'active')))
    .limit(1)
  return !!seat
}

/** Which sets of a class are started, read under the caller's lock. */
async function startedSets(tx: Tx, classId: string, now: Date) {
  const [blocks, activeSeat] = await Promise.all([
    tx.query.classBlocks.findMany({
      where: { classId },
      columns: { id: true, startsAt: true, endsAt: true },
    }),
    hasActiveSeat(tx, classId),
  ])
  const blockIds = new Set(blocks.map((b) => b.id))
  const startedBlocks = new Set(
    datedOnly(blocks)
      .filter((b) => b.startsAt.getTime() <= now.getTime())
      .map((b) => b.id),
  )
  return {
    blockIds,
    /** Whether the set is started; a block not of this class reads as not started. */
    started: (blockId: string | null) =>
      blockId === null ? activeSeat : startedBlocks.has(blockId),
  }
}

/** Gives the files of one set positions from 0, in the order given; writes only what changes. */
async function renumber(
  tx: Tx,
  files: readonly Pick<FileRow, 'id' | 'position'>[],
  now: Date,
): Promise<void> {
  for (const [position, file] of files.entries()) {
    if (file.position === position) continue
    await tx
      .update(s.classFiles)
      .set({ position, updatedAt: now })
      .where(eq(s.classFiles.id, file.id))
  }
}

/** The class's files of one set, in position order. */
async function filesOfSet(tx: Tx, classId: string, blockId: string | null): Promise<FileRow[]> {
  const rows = await tx
    .select()
    .from(s.classFiles)
    .where(
      and(
        eq(s.classFiles.classId, classId),
        blockId === null ? isNull(s.classFiles.blockId) : eq(s.classFiles.blockId, blockId),
      ),
    )
  return rows.sort(byPosition)
}

/** The first five bytes of a stored object, without downloading the rest of it. */
async function firstBytes(body: ReadableStream<Uint8Array>, count: number): Promise<number[]> {
  const reader = body.getReader()
  const held: number[] = []
  try {
    while (held.length < count) {
      const { done, value } = await reader.read()
      if (done) break
      for (const byte of value) {
        if (held.length >= count) break
        held.push(byte)
      }
    }
  } finally {
    await reader.cancel()
  }
  return held
}

/**
 * One of the profile's own files, uploaded whole and really a PDF: what a class or a class template
 * can be given. Everything else is refused.
 */
export async function readyPdf(deps: Deps, actor: ProfileActor, assetId: string) {
  const { storage } = deps
  const asset = await new MediaService(deps).getProfileAsset(actor, assetId, {
    ready: true,
    kind: 'document',
  })
  if (!asset.storageKey) throw assetNotReady()
  const head = await storage.head(asset.storageKey)
  if (!head) throw assetNotReady()
  if (head.size > MAX_UPLOAD_BYTES.document) {
    throw errors.unprocessable('file_too_large', 'That file is larger than 25 MB.')
  }
  // `StorageProvider.get` has no range read: read the first bytes, then stop the download.
  const object = await storage.get(asset.storageKey)
  if (!object) throw assetNotReady()
  const marker = await firstBytes(object.body, PDF_MARKER.length)
  if (
    marker.length !== PDF_MARKER.length ||
    PDF_MARKER.some((byte, index) => marker[index] !== byte)
  ) {
    throw errors.unprocessable('not_a_pdf', 'That file is not a PDF.')
  }
  return asset
}

export class ClassPlanService {
  private readonly classes: ClassesService
  constructor(private readonly deps: Deps) {
    this.classes = new ClassesService(deps)
  }

  /** `GET .../plan`: every set with its lessons and files, the unplanned lessons and the counts. */
  async get(actor: ProfileActor, classId: string): Promise<ClassPlanView> {
    const row = await this.classes.loadOpen(actor, classId)
    const { db } = this.deps
    const now = this.deps.now()
    const [blocks, live, planRows, files, activeSeat, counts, refs, taken] = await Promise.all([
      db.query.classBlocks.findMany({
        where: { classId: row.id },
        columns: { id: true, name: true, position: true, startsAt: true, endsAt: true },
        orderBy: { position: 'asc' },
      }),
      liveLessonsOf(db, row.id),
      db.query.classPlanLessons.findMany({ where: { classId: row.id } }),
      db.query.classFiles.findMany({
        where: { classId: row.id },
        orderBy: { position: 'asc', createdAt: 'asc' },
        with: { media: { columns: { filename: true, sizeBytes: true } } },
      }),
      hasActiveSeat(db, row.id),
      this.counts(db, row.id),
      courseRefs(db, [row.id]),
      seatsTaken(db, row.id, now),
    ])
    const setOfLesson = new Map(planRows.map((p) => [p.lessonId, p.blockId]))
    const fileView = (file: (typeof files)[number]): ClassFileView => ({
      id: file.id,
      blockId: file.blockId,
      title: file.title,
      position: file.position,
      mediaAssetId: file.mediaAssetId,
      filename: file.media.filename,
      sizeBytes: file.media.sizeBytes,
      createdAt: file.createdAt.toISOString(),
    })
    const sortedFiles = [...files].sort(byPosition)
    const set = (
      block: (typeof blocks)[number] | null,
      started: boolean,
      blockId = block?.id ?? null,
    ): ClassPlanSetView => ({
      blockId,
      name: block?.name ?? null,
      startsAt: block?.startsAt?.toISOString() ?? null,
      endsAt: block?.endsAt?.toISOString() ?? null,
      started,
      lessons: live.filter((l) => setOfLesson.has(l.id) && setOfLesson.get(l.id) === blockId),
      files: sortedFiles.filter((f) => f.blockId === blockId).map(fileView),
    })
    const sets = [
      set(null, activeSeat),
      ...blocks.map((block) =>
        set(block, block.startsAt !== null && block.startsAt.getTime() <= now.getTime()),
      ),
    ]
    return {
      classId: row.id,
      courses: courseLinks(refs.get(row.id) ?? [], counts.byCourse, taken > 0),
      sets,
      unplannedLessons: live.filter((l) => !setOfLesson.has(l.id)),
      editable: runsClass(actor, row.id) && row.status !== 'cancelled' && row.cancelledAt === null,
      filesCount: files.length,
      maxFiles: MAX_CLASS_FILES,
    }
  }

  /**
   * `PUT .../plan/lessons`: the whole wanted plan. Every check runs under the lock before any
   * write, and only the differences are written. The same body sent again writes nothing.
   */
  async setLessons(
    actor: ProfileActor,
    classId: string,
    input: SetPlanLessons,
  ): Promise<ClassPlanView> {
    const loaded = await this.classes.load(actor, classId)
    const now = this.deps.now()
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const row = await lockClass(tx, loaded.id)
      // 1. Cancelled.
      assertNotCancelled(row)
      // 2. Only live lessons of the linked courses.
      const live = await liveLessonsOf(tx, row.id)
      const liveSet = new Set(live.map((l) => l.id))
      const strangers = input.lessons.filter((l) => !liveSet.has(l.lessonId)).map((l) => l.lessonId)
      if (strangers.length > 0) {
        throw errors.unprocessable(
          'lesson_not_in_course',
          'Some of these lessons are not in a course linked to this class. Check the plan and save again.',
          { lessonIds: strangers },
        )
      }
      // 3. Only blocks of this class.
      const sets = await startedSets(tx, row.id, now)
      if (input.lessons.some((l) => l.blockId !== null && !sets.blockIds.has(l.blockId))) {
        throw errors.notFound('Session')
      }
      // 4. A row in a started set stays in a started set (S3).
      const stored = (await tx
        .select()
        .from(s.classPlanLessons)
        .where(eq(s.classPlanLessons.classId, row.id))) as PlanRow[]
      const storedByLesson = new Map(stored.map((p) => [p.lessonId, p]))
      const wanted = new Map(input.lessons.map((l) => [l.lessonId, l.blockId]))
      const stuck = live
        .filter((lesson) => {
          const current = storedByLesson.get(lesson.id)
          if (!current || !sets.started(current.blockId)) return false
          if (!wanted.has(lesson.id)) return true
          return !sets.started(wanted.get(lesson.id) ?? null)
        })
        .map((lesson) => lesson.id)
      if (stuck.length > 0) throw setStarted({ lessonIds: stuck })

      const added = input.lessons.filter((l) => !storedByLesson.has(l.lessonId))
      const moved = input.lessons.filter((l) => {
        const current = storedByLesson.get(l.lessonId)
        return current !== undefined && current.blockId !== l.blockId
      })
      // A stored row whose lesson is not live is left alone.
      const removed = stored.filter((p) => liveSet.has(p.lessonId) && !wanted.has(p.lessonId))
      if (added.length > 0) {
        await tx.insert(s.classPlanLessons).values(
          added.map((l) => ({
            classId: row.id,
            lessonId: l.lessonId,
            blockId: l.blockId,
            createdBy: actor.userId,
            createdAt: now,
            updatedAt: now,
          })),
        )
      }
      for (const l of moved) {
        await tx
          .update(s.classPlanLessons)
          .set({ blockId: l.blockId, updatedAt: now })
          .where(
            and(
              eq(s.classPlanLessons.classId, row.id),
              eq(s.classPlanLessons.lessonId, l.lessonId),
            ),
          )
      }
      if (removed.length > 0) {
        await tx.delete(s.classPlanLessons).where(
          and(
            eq(s.classPlanLessons.classId, row.id),
            inArray(
              s.classPlanLessons.lessonId,
              removed.map((p) => p.lessonId),
            ),
          ),
        )
      }
      if (added.length + moved.length + removed.length > 0) {
        await tx.insert(s.auditLog).values({
          actorId: actor.userId,
          action: 'class.plan_changed',
          entityType: 'class',
          entityId: row.id,
          profileId: row.profileId,
          metadata: { added: added.length, moved: moved.length, removed: removed.length },
        })
      }
    })
    return this.get(actor, classId)
  }

  /**
   * `POST .../files`: puts one of the profile's ready PDFs on the class, last in its set. Any set
   * takes a new file, a started one included (S40).
   */
  async addFile(actor: ProfileActor, classId: string, input: AddClassFile): Promise<ClassPlanView> {
    const loaded = await this.classes.load(actor, classId)
    const asset = await readyPdf(this.deps, actor, input.mediaAssetId)
    const now = this.deps.now()
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const row = await lockClass(tx, loaded.id)
      assertNotCancelled(row)
      if (input.blockId !== null) {
        const block = await tx.query.classBlocks.findFirst({
          where: { id: input.blockId, classId: row.id },
          columns: { id: true },
        })
        if (!block) throw errors.notFound('Session')
      }
      const onClass = await tx
        .select({ id: s.classFiles.id, mediaAssetId: s.classFiles.mediaAssetId })
        .from(s.classFiles)
        .where(eq(s.classFiles.classId, row.id))
      if (onClass.length >= MAX_CLASS_FILES) {
        throw errors.unprocessable('too_many_class_files', 'A class can have at most 50 files.', {
          max: MAX_CLASS_FILES,
        })
      }
      if (onClass.some((f) => f.mediaAssetId === asset.id)) {
        throw errors.conflict('file_already_on_class', 'That file is already on this class.')
      }
      const inSet = await filesOfSet(tx, row.id, input.blockId)
      const position = inSet.length ? Math.max(...inSet.map((f) => f.position)) + 1 : 0
      const [created] = await tx
        .insert(s.classFiles)
        .values({
          classId: row.id,
          blockId: input.blockId,
          mediaAssetId: asset.id,
          title: input.title,
          position,
          createdBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!created) throw new Error('failed to add the class file')
      await tx.insert(s.auditLog).values({
        actorId: actor.userId,
        action: 'class.file_added',
        entityType: 'class',
        entityId: row.id,
        profileId: row.profileId,
        metadata: { fileId: created.id, mediaAssetId: asset.id, blockId: input.blockId },
      })
    })
    return this.get(actor, classId)
  }

  /**
   * `PATCH .../files/:fileId`: a new title, set or place. A file in a started set moves only to
   * another started set (S40); a new title or place inside the same set is never refused for it.
   * A change that changes nothing writes nothing.
   */
  async updateFile(
    actor: ProfileActor,
    classId: string,
    fileId: string,
    input: UpdateClassFile,
  ): Promise<ClassPlanView> {
    const loaded = await this.classes.load(actor, classId)
    const now = this.deps.now()
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const row = await lockClass(tx, loaded.id)
      // 1. The file, on this class.
      const [file] = await tx
        .select()
        .from(s.classFiles)
        .where(and(eq(s.classFiles.id, fileId), eq(s.classFiles.classId, row.id)))
      if (!file) throw errors.notFound('File')
      // 2. Cancelled.
      assertNotCancelled(row)
      // 3. The target set.
      const sets = await startedSets(tx, row.id, now)
      if (
        input.blockId !== undefined &&
        input.blockId !== null &&
        !sets.blockIds.has(input.blockId)
      ) {
        throw errors.notFound('Session')
      }
      const target = input.blockId !== undefined ? input.blockId : file.blockId
      const setChanges = target !== file.blockId
      // 4. Out of a started set only into another started set (S40).
      if (setChanges && sets.started(file.blockId) && !sets.started(target)) {
        throw setStarted({ fileId: file.id })
      }
      // 5. The place among the target set's other files.
      const others = (await filesOfSet(tx, row.id, target)).filter((f) => f.id !== file.id)
      const currentPlace = setChanges
        ? null
        : (await filesOfSet(tx, row.id, file.blockId)).findIndex((f) => f.id === file.id)
      const place =
        input.position !== undefined
          ? Math.min(input.position, others.length)
          : (currentPlace ?? others.length)
      const title = input.title ?? file.title
      // 6. Nothing changes: nothing is written.
      if (title === file.title && !setChanges && place === currentPlace) return
      // 7. The row keeps its id; both sets are numbered from 0.
      await tx
        .update(s.classFiles)
        .set({ title, blockId: target, updatedAt: now })
        .where(eq(s.classFiles.id, file.id))
      const ordered = [...others.slice(0, place), file, ...others.slice(place)]
      await renumber(tx, ordered, now)
      if (setChanges) {
        await renumber(tx, await filesOfSet(tx, row.id, file.blockId), now)
      }
      const fields = [
        ...(title !== file.title ? ['title'] : []),
        ...(setChanges ? ['blockId'] : []),
        ...(place !== file.position ? ['position'] : []),
      ]
      await tx.insert(s.auditLog).values({
        actorId: actor.userId,
        action: 'class.file_changed',
        entityType: 'class',
        entityId: row.id,
        profileId: row.profileId,
        metadata: { fileId: file.id, fields },
      })
    })
    return this.get(actor, classId)
  }

  /**
   * `DELETE .../files/:fileId`: takes a file off the class, even a cancelled one (S4). The media
   * asset and its stored object stay.
   */
  async removeFile(actor: ProfileActor, classId: string, fileId: string): Promise<ClassPlanView> {
    const loaded = await this.classes.load(actor, classId)
    const now = this.deps.now()
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const row = await lockClass(tx, loaded.id)
      const [file] = await tx
        .select()
        .from(s.classFiles)
        .where(and(eq(s.classFiles.id, fileId), eq(s.classFiles.classId, row.id)))
      if (!file) throw errors.notFound('File')
      await tx.delete(s.classFiles).where(eq(s.classFiles.id, file.id))
      await renumber(tx, await filesOfSet(tx, row.id, file.blockId), now)
      await tx.insert(s.auditLog).values({
        actorId: actor.userId,
        action: 'class.file_removed',
        entityType: 'class',
        entityId: row.id,
        profileId: row.profileId,
        metadata: {
          fileId: file.id,
          mediaAssetId: file.mediaAssetId,
          blockId: file.blockId,
          title: file.title,
        },
      })
    })
    return this.get(actor, classId)
  }

  // ── For ClassesService, inside its own transaction ─────────────────────────
  // None of these calls `load`: the caller has loaded and locked the class.

  /**
   * Moves the plan rows and files of blocks about to be removed to "before the class" (S42). The
   * files go after that set's last file, by their old block's position and then their own. Writes
   * no audit row; the caller does.
   */
  async moveBlockRows(
    tx: Tx,
    classId: string,
    blockIds: readonly string[],
  ): Promise<{ lessons: number; files: number }> {
    if (blockIds.length === 0) return { lessons: 0, files: 0 }
    const now = this.deps.now()
    const ids = [...blockIds]
    const lessons = await tx
      .update(s.classPlanLessons)
      .set({ blockId: null, updatedAt: now })
      .where(and(eq(s.classPlanLessons.classId, classId), inArray(s.classPlanLessons.blockId, ids)))
      .returning({ lessonId: s.classPlanLessons.lessonId })
    const [blocks, moving, before] = await Promise.all([
      tx
        .select({ id: s.classBlocks.id, position: s.classBlocks.position })
        .from(s.classBlocks)
        .where(inArray(s.classBlocks.id, ids)),
      tx
        .select()
        .from(s.classFiles)
        .where(and(eq(s.classFiles.classId, classId), inArray(s.classFiles.blockId, ids))),
      filesOfSet(tx, classId, null),
    ])
    const blockPosition = new Map(blocks.map((b) => [b.id, b.position]))
    const ordered = [...moving].sort(
      (a, b) =>
        (blockPosition.get(a.blockId ?? '') ?? 0) - (blockPosition.get(b.blockId ?? '') ?? 0) ||
        byPosition(a, b),
    )
    let next = before.length ? Math.max(...before.map((f) => f.position)) + 1 : 0
    for (const file of ordered) {
      await tx
        .update(s.classFiles)
        .set({ blockId: null, position: next, updatedAt: now })
        .where(eq(s.classFiles.id, file.id))
      next++
    }
    return { lessons: lessons.length, files: ordered.length }
  }

  /** The ids, among those given, of blocks with at least one plan row or one file. */
  async blocksWithMaterials(tx: Tx, blockIds: readonly string[]): Promise<Set<string>> {
    if (blockIds.length === 0) return new Set()
    const ids = [...blockIds]
    const [lessons, files] = await Promise.all([
      tx
        .selectDistinct({ blockId: s.classPlanLessons.blockId })
        .from(s.classPlanLessons)
        .where(inArray(s.classPlanLessons.blockId, ids)),
      tx
        .selectDistinct({ blockId: s.classFiles.blockId })
        .from(s.classFiles)
        .where(inArray(s.classFiles.blockId, ids)),
    ])
    return new Set(
      [...lessons, ...files].flatMap((row) => (row.blockId === null ? [] : [row.blockId])),
    )
  }

  /** What is in the class: its planned lessons, in all and of each linked course, and its files. */
  async counts(tx: Tx, classId: string): Promise<PlanCounts> {
    return (await planCounts(tx, [classId])).get(classId) as PlanCounts
  }

  /**
   * Puts a template's lessons and files on a class that was just made from it, with each session's
   * ID in place of the template's (ADR 028). The files are shared: no second copy is stored.
   */
  async copyMaterial(
    tx: Tx,
    classId: string,
    material: {
      lessons: readonly { lessonId: string; blockId: string | null }[]
      files: readonly {
        mediaAssetId: string
        title: string
        position: number
        blockId: string | null
      }[]
    },
    createdBy: string,
  ): Promise<void> {
    const now = this.deps.now()
    const made = { classId, createdBy, createdAt: now, updatedAt: now }
    if (material.lessons.length)
      await tx
        .insert(s.classPlanLessons)
        .values(material.lessons.map((lesson) => ({ ...lesson, ...made })))
    if (material.files.length)
      await tx.insert(s.classFiles).values(material.files.map((file) => ({ ...file, ...made })))
  }

  /** Takes the lessons of courses that are being unlinked out of the class. Its files stay. */
  async clearCourses(tx: Tx, classId: string, courseIds: readonly string[]): Promise<void> {
    if (courseIds.length === 0) return
    await tx.delete(s.classPlanLessons).where(
      and(
        eq(s.classPlanLessons.classId, classId),
        inArray(
          s.classPlanLessons.lessonId,
          tx
            .select({ id: s.liveLessons.id })
            .from(s.liveLessons)
            .where(inArray(s.liveLessons.courseId, [...courseIds])),
        ),
      ),
    )
  }
}

/**
 * One audit row per class whose plan holds a live lesson that is being deleted (D10), for the two
 * places one is deleted: an edit of a course that was never published, and the publishing of a draft
 * without it. It deletes
 * nothing: the database removes the plan rows with the lesson. Answers the number of rows written.
 */
export async function recordPlannedLessonDeleted(
  tx: Tx,
  input: {
    lessonId: string
    title: string
    actorId: string
    via: 'course_edit'
  },
): Promise<number> {
  const rows = await tx
    .select({
      classId: s.classPlanLessons.classId,
      blockId: s.classPlanLessons.blockId,
      profileId: s.classes.profileId,
    })
    .from(s.classPlanLessons)
    .innerJoin(s.classes, eq(s.classes.id, s.classPlanLessons.classId))
    .where(eq(s.classPlanLessons.lessonId, input.lessonId))
  if (rows.length === 0) return 0
  await tx.insert(s.auditLog).values(
    rows.map((row) => ({
      actorId: input.actorId,
      action: 'class.plan_lesson_deleted',
      entityType: 'class',
      entityId: row.classId,
      profileId: row.profileId,
      metadata: {
        lessonId: input.lessonId,
        title: input.title,
        blockId: row.blockId,
        via: input.via,
      },
    })),
  )
  return rows.length
}
