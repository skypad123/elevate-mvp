import { randomUUID } from 'node:crypto'
import { type AnyDb, type DraftDetails, schema as s } from '@elevate/db'
import { and, eq, inArray, isNull, notInArray } from 'drizzle-orm'
import { recordPlannedLessonDeleted } from './class-plan.service'
import type { Tx as ClientTx } from './seat-refunds.service'

/**
 * The draft copy of a course that was published before (ADR 021).
 *
 * A course that was never published is edited in its own rows. Once a course has been published,
 * those rows are what its learners have, so they are never edited again. Unpublishing copies them
 * into draft rows, the teacher edits the copies, and publishing applies the copies to the published
 * rows, all of them or none. Learners keep the published version in between.
 *
 * A published row keeps its ID, so learners' progress and quiz attempts stay attached. A row that
 * was added to the draft keeps its own ID when it is published.
 *
 * Only a draft or archived course has a copy, and only `CoursesService` calls these functions, each
 * time inside a transaction that holds the course's row. Nothing else can therefore change the
 * published rows while a copy is open, and there is never anything to merge.
 */

export type DraftTx = Parameters<Parameters<AnyDb['transaction']>[0]>[0]
export type DraftCopy = typeof s.courseChangeSets.$inferSelect
type Course = Pick<typeof s.courses.$inferSelect, 'id'>

/** The course's open copy, if it has one. */
export async function findDraft(db: AnyDb | DraftTx, courseId: string): Promise<DraftCopy | null> {
  const [open] = await db
    .select()
    .from(s.courseChangeSets)
    .where(and(eq(s.courseChangeSets.courseId, courseId), eq(s.courseChangeSets.status, 'open')))
  return open ?? null
}

/** The rows of one version of a course: the published rows (`null`), or those of its copy. */
async function contentOf(tx: DraftTx, courseId: string, copyId: string | null) {
  const lessons = await tx
    .select()
    .from(s.lessons)
    .where(
      and(
        eq(s.lessons.courseId, courseId),
        copyId === null ? isNull(s.lessons.changeSetId) : eq(s.lessons.changeSetId, copyId),
      ),
    )
  const lessonIds = lessons.map((l) => l.id)
  if (lessonIds.length === 0) return { lessons, artefacts: [], quizzes: [], links: [] }
  // Everything under a lesson is of the same version as the lesson.
  const artefacts = await tx
    .select()
    .from(s.artefacts)
    .where(inArray(s.artefacts.lessonId, lessonIds))
  const artefactIds = artefacts.map((a) => a.id)
  const quizzes = artefactIds.length
    ? await tx.select().from(s.quizzes).where(inArray(s.quizzes.artefactId, artefactIds))
    : []
  const links = await tx
    .select()
    .from(s.lessonPrerequisites)
    .where(inArray(s.lessonPrerequisites.lessonId, lessonIds))
  return { lessons, artefacts, quizzes, links }
}

/** Copies the published course into a new draft. Any copy that was open is thrown away first. */
export async function openDraft(
  tx: DraftTx,
  course: Course,
  userId: string,
  now: Date,
): Promise<DraftCopy> {
  const left = await findDraft(tx, course.id)
  if (left) await closeDraft(tx, left.id, 'discarded', userId, now)
  const { lessons, artefacts, quizzes, links } = await contentOf(tx, course.id, null)
  const [copy] = await tx
    .insert(s.courseChangeSets)
    .values({ courseId: course.id, openedBy: userId, openedAt: now })
    .returning()
  if (!copy) throw new Error('failed to open a draft copy')

  const draft = { changeSetId: copy.id, copiedFromLive: true }
  const lessonCopy = new Map(lessons.map((l) => [l.id, randomUUID() as string]))
  const artefactCopy = new Map(artefacts.map((a) => [a.id, randomUUID() as string]))
  if (lessons.length)
    await tx.insert(s.lessons).values(
      lessons.map((l) => ({
        ...l,
        ...draft,
        id: lessonCopy.get(l.id) as string,
        sourceId: l.id,
      })),
    )
  if (artefacts.length)
    await tx.insert(s.artefacts).values(
      artefacts.map((a) => ({
        ...a,
        ...draft,
        id: artefactCopy.get(a.id) as string,
        sourceId: a.id,
        lessonId: lessonCopy.get(a.lessonId) as string,
      })),
    )
  if (quizzes.length)
    await tx.insert(s.quizzes).values(
      quizzes.map((q) => ({
        ...q,
        ...draft,
        id: randomUUID() as string,
        sourceId: q.id,
        artefactId: artefactCopy.get(q.artefactId) as string,
      })),
    )
  const linkCopies = links.flatMap((link) => {
    const lessonId = lessonCopy.get(link.lessonId)
    const prerequisiteLessonId = lessonCopy.get(link.prerequisiteLessonId)
    return lessonId && prerequisiteLessonId
      ? [{ lessonId, prerequisiteLessonId, changeSetId: copy.id }]
      : []
  })
  if (linkCopies.length) await tx.insert(s.lessonPrerequisites).values(linkCopies)
  return copy
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Applies the copy to the published rows and closes it. Returns the copy's details, for the caller
 * to write on the course with its new status. A published lesson, item or quiz with no copy left
 * was deleted in the draft, and is deleted here, with what learners had done in it.
 */
export async function applyDraft(
  tx: DraftTx,
  course: Course,
  copy: DraftCopy,
  userId: string,
  now: Date,
): Promise<DraftDetails> {
  const live = await contentOf(tx, course.id, null)
  const draft = await contentOf(tx, course.id, copy.id)
  const asPublished = { changeSetId: null, sourceId: null, copiedFromLive: false, removed: false }

  // The published row a draft row becomes: the one it was copied from, or itself.
  const lessonTarget = new Map(draft.lessons.map((l) => [l.id, l.sourceId ?? l.id]))
  const artefactTarget = new Map(draft.artefacts.map((a) => [a.id, a.sourceId ?? a.id]))
  const liveLesson = new Map(live.lessons.map((l) => [l.id, l]))
  const liveArtefact = new Map(live.artefacts.map((a) => [a.id, a]))
  const liveQuiz = new Map(live.quizzes.map((q) => [q.artefactId, q]))

  // 1. Every prerequisite link goes, and the draft's are written again at the end: a link between
  // two new lessons has the same key before and after.
  const lessonIds = [...live.lessons, ...draft.lessons].map((l) => l.id)
  if (lessonIds.length)
    await tx.delete(s.lessonPrerequisites).where(inArray(s.lessonPrerequisites.lessonId, lessonIds))

  // 2. Lessons, then items, then quizzes, so that each row's parent is published before it. A row
  // that did not change is left alone, with its `updated_at`.
  for (const d of draft.lessons) {
    const was = d.sourceId ? liveLesson.get(d.sourceId) : undefined
    const values = { title: d.title, summary: d.summary, position: d.position }
    if (!was) {
      await tx
        .update(s.lessons)
        .set({ ...values, ...asPublished })
        .where(eq(s.lessons.id, d.id))
    } else if (was.title !== d.title || was.summary !== d.summary || was.position !== d.position) {
      await tx.update(s.lessons).set(values).where(eq(s.lessons.id, was.id))
    }
  }
  for (const d of draft.artefacts) {
    const was = d.sourceId ? liveArtefact.get(d.sourceId) : undefined
    const values = {
      lessonId: lessonTarget.get(d.lessonId) as string,
      type: d.type,
      title: d.title,
      position: d.position,
      mediaAssetId: d.mediaAssetId,
      contentJson: d.contentJson,
      durationSeconds: d.durationSeconds,
    }
    if (!was) {
      await tx
        .update(s.artefacts)
        .set({ ...values, ...asPublished })
        .where(eq(s.artefacts.id, d.id))
    } else if (
      was.lessonId !== values.lessonId ||
      was.type !== d.type ||
      was.title !== d.title ||
      was.position !== d.position ||
      was.mediaAssetId !== d.mediaAssetId ||
      was.durationSeconds !== d.durationSeconds ||
      !sameJson(was.contentJson, d.contentJson)
    ) {
      await tx.update(s.artefacts).set(values).where(eq(s.artefacts.id, was.id))
    }
  }
  for (const d of draft.quizzes) {
    const artefactId = artefactTarget.get(d.artefactId) as string
    const was = liveQuiz.get(artefactId)
    const values = {
      passMarkPercent: d.passMarkPercent,
      maxAttempts: d.maxAttempts,
      timeLimitMinutes: d.timeLimitMinutes,
      questionsJson: d.questionsJson,
    }
    if (!was) {
      await tx
        .update(s.quizzes)
        .set({ ...values, ...asPublished, artefactId })
        .where(eq(s.quizzes.id, d.id))
    } else if (
      was.passMarkPercent !== d.passMarkPercent ||
      was.maxAttempts !== d.maxAttempts ||
      was.timeLimitMinutes !== d.timeLimitMinutes ||
      !sameJson(was.questionsJson, d.questionsJson)
    ) {
      await tx.update(s.quizzes).set(values).where(eq(s.quizzes.id, was.id))
    }
  }

  // 3. What the teacher deleted. A class that plans a deleted lesson gets its audit entry, in this
  // transaction; the database removes the plan rows.
  const keptLessons = new Set(lessonTarget.values())
  for (const lesson of live.lessons) {
    if (keptLessons.has(lesson.id)) continue
    await recordPlannedLessonDeleted(tx as unknown as ClientTx, {
      lessonId: lesson.id,
      title: lesson.title,
      actorId: userId,
      via: 'publish',
    })
    await tx.delete(s.lessons).where(eq(s.lessons.id, lesson.id))
  }
  const liveArtefactIds = live.artefacts.map((a) => a.id)
  const keptArtefacts = [...artefactTarget.values()]
  if (liveArtefactIds.length)
    await tx
      .delete(s.artefacts)
      .where(
        and(
          inArray(s.artefacts.id, liveArtefactIds),
          keptArtefacts.length ? notInArray(s.artefacts.id, keptArtefacts) : undefined,
        ),
      )

  // 4. The prerequisites, as the draft has them.
  const links = draft.links.flatMap((link) => {
    const lessonId = lessonTarget.get(link.lessonId)
    const prerequisiteLessonId = lessonTarget.get(link.prerequisiteLessonId)
    return lessonId && prerequisiteLessonId ? [{ lessonId, prerequisiteLessonId }] : []
  })
  if (links.length) await tx.insert(s.lessonPrerequisites).values(links)

  // 5. Every row that still carries the copy's ID has done its work.
  await closeDraft(tx, copy.id, 'approved', userId, now)
  return copy.details
}

/** Deletes the copy's rows and closes it. The published rows are not touched. */
async function closeDraft(
  tx: DraftTx,
  copyId: string,
  status: 'approved' | 'discarded',
  userId: string,
  now: Date,
): Promise<void> {
  await tx.delete(s.quizzes).where(eq(s.quizzes.changeSetId, copyId))
  await tx.delete(s.artefacts).where(eq(s.artefacts.changeSetId, copyId))
  await tx.delete(s.lessonPrerequisites).where(eq(s.lessonPrerequisites.changeSetId, copyId))
  await tx.delete(s.lessons).where(eq(s.lessons.changeSetId, copyId))
  await tx
    .update(s.courseChangeSets)
    .set({ status, decidedBy: userId, decidedAt: now })
    .where(eq(s.courseChangeSets.id, copyId))
}
