import { randomUUID } from 'node:crypto'
import type { CourseChanges } from '@elevate/core'
import { type AnyDb, type DraftDetails, schema as s } from '@elevate/db'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { errors } from '../lib/errors'

/**
 * The draft copy of a course that was published before (ADR 021, ADR 023).
 *
 * A course that was never published is edited in its own rows. Once a course has been published,
 * those rows are what its learners have, so they are never edited again. Opening a draft copies
 * them into draft rows, the teacher edits the copies, and publishing applies the copies to the
 * published rows, all of them or none, as the next minor version. Learners keep the published
 * version in between, and the course can stay on sale.
 *
 * A published row keeps its ID, so learners' progress and quiz attempts stay attached. A row that
 * was added to the draft keeps its own ID when it is published.
 *
 * Only `CoursesService` calls these functions, each time inside a transaction that holds the
 * course's row. Nothing else can therefore change the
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

/** The course's open copy, or a new one of what is published. */
export async function openDraft(
  tx: DraftTx,
  course: Course,
  userId: string,
  now: Date,
): Promise<DraftCopy> {
  const open = await findDraft(tx, course.id)
  if (open) return open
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

/**
 * The next major version of a published course (ADR 023): a course record of its own, with a full
 * copy of what is published. The files are the same ones. The hover-preview clip, the classes and
 * the learners stay with the version they belong to. Each lesson remembers the one it was copied
 * from, so that class templates can follow the course when this version is published (ADR 028).
 */
export async function copyAsMajorVersion(
  tx: DraftTx,
  course: typeof s.courses.$inferSelect,
  values: { major: number; slug: string; now: Date },
): Promise<string> {
  const { lessons, artefacts, quizzes, links } = await contentOf(tx, course.id, null)
  const [next] = await tx
    .insert(s.courses)
    .values({
      profileId: course.profileId,
      versionGroupId: course.versionGroupId,
      major: values.major,
      slug: values.slug,
      title: course.title,
      summary: course.summary,
      descriptionJson: course.descriptionJson,
      category: course.category,
      priceCents: course.priceCents,
      currency: course.currency,
      thumbnailMediaId: course.thumbnailMediaId,
      previewEnabled: course.previewEnabled,
      previewMediaId: course.previewMediaId,
      previewStartSeconds: course.previewStartSeconds,
      createdAt: values.now,
    })
    .returning()
  if (!next) throw new Error('failed to copy the course')
  const fresh = { createdAt: values.now, updatedAt: values.now }
  const lessonCopy = new Map(lessons.map((l) => [l.id, randomUUID() as string]))
  const artefactCopy = new Map(artefacts.map((a) => [a.id, randomUUID() as string]))
  if (lessons.length)
    await tx.insert(s.lessons).values(
      lessons.map((l) => ({
        ...l,
        ...fresh,
        id: lessonCopy.get(l.id) as string,
        courseId: next.id,
        originId: l.id,
      })),
    )
  if (artefacts.length)
    await tx.insert(s.artefacts).values(
      artefacts.map((a) => ({
        ...a,
        ...fresh,
        id: artefactCopy.get(a.id) as string,
        lessonId: lessonCopy.get(a.lessonId) as string,
      })),
    )
  if (quizzes.length)
    await tx.insert(s.quizzes).values(
      quizzes.map((q) => ({
        ...q,
        ...fresh,
        id: randomUUID() as string,
        artefactId: artefactCopy.get(q.artefactId) as string,
      })),
    )
  if (links.length)
    await tx.insert(s.lessonPrerequisites).values(
      links.map((link) => ({
        lessonId: lessonCopy.get(link.lessonId) as string,
        prerequisiteLessonId: lessonCopy.get(link.prerequisiteLessonId) as string,
      })),
    )
  return next.id
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

type Content = Awaited<ReturnType<typeof contentOf>>
type LessonRow = Content['lessons'][number]
type ArtefactRow = Content['artefacts'][number]
type QuizRow = Content['quizzes'][number]

const lessonDiffers = (a: LessonRow, b: LessonRow) => a.title !== b.title || a.summary !== b.summary
const artefactDiffers = (a: ArtefactRow, b: ArtefactRow) =>
  a.type !== b.type ||
  a.title !== b.title ||
  a.mediaAssetId !== b.mediaAssetId ||
  a.durationSeconds !== b.durationSeconds ||
  !sameJson(a.contentJson, b.contentJson)
const quizDiffers = (a: QuizRow, b: QuizRow) =>
  a.passMarkPercent !== b.passMarkPercent ||
  a.maxAttempts !== b.maxAttempts ||
  a.timeLimitMinutes !== b.timeLimitMinutes ||
  !sameJson(a.questionsJson, b.questionsJson)

/** The fields of the course that a draft can change, by the name the publish dialog gives them. */
const DETAILS: Record<
  Exclude<keyof DraftDetails, 'priceCents'>,
  CourseChanges['details'][number]
> = {
  title: 'title',
  summary: 'summary',
  descriptionJson: 'description',
  category: 'category',
  thumbnailMediaId: 'thumbnail',
  previewEnabled: 'preview',
  previewMediaId: 'preview',
  previewStartSeconds: 'preview',
}

/** What publishing the copy will change for the people who have the course. */
export async function draftChanges(
  tx: DraftTx,
  course: typeof s.courses.$inferSelect,
  copy: DraftCopy,
): Promise<CourseChanges> {
  const live = await contentOf(tx, course.id, null)
  const draft = await contentOf(tx, course.id, copy.id)
  const liveLesson = new Map(live.lessons.map((l) => [l.id, l]))
  const liveArtefact = new Map(live.artefacts.map((a) => [a.id, a]))
  const liveQuiz = new Map(live.quizzes.map((q) => [q.artefactId, q]))
  const quizOf = new Map(draft.quizzes.map((q) => [q.artefactId, q]))
  const added: CourseChanges['added'] = []
  const changed: CourseChanges['changed'] = []
  let order = false
  for (const lesson of [...draft.lessons].sort((a, b) => a.position - b.position)) {
    const was = lesson.sourceId ? liveLesson.get(lesson.sourceId) : undefined
    const entry = { id: lesson.id, kind: 'lesson' as const, title: lesson.title }
    if (!was) added.push(entry)
    else if (lessonDiffers(was, lesson)) changed.push(entry)
    if (was && was.position !== lesson.position) order = true
    const items = draft.artefacts
      .filter((a) => a.lessonId === lesson.id)
      .sort((a, b) => a.position - b.position)
    for (const item of items) {
      const before = item.sourceId ? liveArtefact.get(item.sourceId) : undefined
      const entry = { id: item.id, kind: item.type, title: item.title }
      if (!before) {
        // A new lesson stands for everything in it.
        if (was) added.push(entry)
        continue
      }
      if (before.position !== item.position || before.lessonId !== lesson.sourceId) order = true
      const quiz = quizOf.get(item.id)
      const quizBefore = liveQuiz.get(before.id)
      const quizChanged = quiz && (!quizBefore || quizDiffers(quizBefore, quiz))
      if (artefactDiffers(before, item) || quizChanged) changed.push(entry)
    }
  }
  const target = new Map(draft.lessons.map((l) => [l.id, l.sourceId ?? l.id]))
  const edges = (links: Content['links'], name: (id: string) => string) =>
    links.map((l) => `${name(l.lessonId)} ${name(l.prerequisiteLessonId)}`).sort()
  const { priceCents, ...details } = copy.details
  return {
    added,
    changed,
    details: [
      ...new Set(
        (Object.keys(details) as Array<keyof typeof details>)
          .filter((key) => !sameJson(details[key], course[key]))
          .map((key) => DETAILS[key]),
      ),
    ],
    price:
      priceCents !== undefined && priceCents !== course.priceCents
        ? { from: course.priceCents, to: priceCents }
        : null,
    order,
    prerequisites: !sameJson(
      edges(live.links, (id) => id),
      edges(draft.links, (id) => target.get(id) ?? id),
    ),
  }
}

/** The same for the log: a draft's rows are gone once it is published. */
export const withoutIds = ({ added, changed, ...rest }: CourseChanges): CourseChanges => {
  const plain = (items: CourseChanges['added']) => items.map(({ kind, title }) => ({ kind, title }))
  return { added: plain(added), changed: plain(changed), ...rest }
}

export const changesNothing = (changes: CourseChanges): boolean =>
  changes.added.length + changes.changed.length + changes.details.length === 0 &&
  !changes.price &&
  !changes.order &&
  !changes.prerequisites

/** A minor version never takes away what its learners have (ADR 023). */
export const needsMajorVersion = () =>
  errors.conflict(
    'needs_major_version',
    'This is published, and the learners who have the course keep it. Start a new major version to leave it out',
  )

/**
 * Applies the copy to the published rows and closes it. Returns the copy's details, for the caller
 * to write on the course. Refuses a copy in which a published lesson, item or quiz is missing.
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
  const kept = new Set(
    [...draft.lessons, ...draft.artefacts, ...draft.quizzes].map((row) => row.sourceId),
  )
  if ([...live.lessons, ...live.artefacts, ...live.quizzes].some((row) => !kept.has(row.id)))
    throw needsMajorVersion()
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
    } else if (lessonDiffers(was, d) || was.position !== d.position) {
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
      was.position !== d.position ||
      artefactDiffers(was, d)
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
    } else if (quizDiffers(was, d)) {
      await tx.update(s.quizzes).set(values).where(eq(s.quizzes.id, was.id))
    }
  }

  // 3. The prerequisites, as the draft has them.
  const links = draft.links.flatMap((link) => {
    const lessonId = lessonTarget.get(link.lessonId)
    const prerequisiteLessonId = lessonTarget.get(link.prerequisiteLessonId)
    return lessonId && prerequisiteLessonId ? [{ lessonId, prerequisiteLessonId }] : []
  })
  if (links.length) await tx.insert(s.lessonPrerequisites).values(links)

  // 4. Every row that still carries the copy's ID has done its work.
  await closeDraft(tx, copy.id, 'approved', userId, now)
  return copy.details
}

/** Deletes the copy's rows and closes it. The published rows are not touched. */
export async function closeDraft(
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
