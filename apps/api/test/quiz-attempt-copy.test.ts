import { schema as s } from '@elevate/db'
import { seedDatabase } from '@elevate/db/seed'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/** An attempt is answered and graded on the quiz as it was when it started (ADR 023). */
let t: TestApp
let courseId: string
let quizId: string
let original: typeof s.quizzes.$inferSelect
let learner: string
let attempts: string
let n = 0

beforeAll(async () => {
  t = await createTestApp()
  await seedDatabase(t.db, { superAdminEmail: 'admin@test.local', mode: 'demo', storage: null })
  const course = await t.db.query.courses.findFirst({
    where: { slug: 'sourdough-from-scratch' },
    with: {
      lessons: { orderBy: { position: 'asc' }, with: { artefacts: { with: { quiz: true } } } },
    },
  })
  courseId = course?.id as string
  original = course?.lessons[0]?.artefacts.find((a) => a.quiz)?.quiz as typeof original
  quizId = original.id
})
afterAll(async () => {
  await t.close()
})
beforeEach(async () => {
  await t.db.update(s.quizzes).set(original).where(eq(s.quizzes.id, quizId))
  const signed = await t.signIn(`attempt-${n++}@example.com`)
  learner = signed.token as string
  const [enrollment] = await t.db
    .insert(s.enrollments)
    .values({ userId: signed.body.user.id, courseId, status: 'active', enrolledAt: new Date() })
    .returning()
  attempts = `/api/me/enrollments/${enrollment?.id}/quizzes/${quizId}/attempts`
})

const start = () => t.api('POST', attempts, { token: learner })
const submit = (attemptId: string, answers: unknown) =>
  t.api('POST', `${attempts}/${attemptId}/submit`, { token: learner, body: { answers } })
const right = (questions: typeof original.questionsJson) =>
  Object.fromEntries(questions.map((q) => [q.id, q.options.find((o) => o.correct)?.id]))
/** What a minor version may do: other questions, another right answer, a higher pass mark. */
const change = async () => {
  const [first] = original.questionsJson
  if (!first) throw new Error('the seed has no question')
  const questionsJson = [
    {
      ...first,
      options: first.options.map((o, i) => ({
        ...o,
        correct: i === first.options.findIndex((x) => !x.correct),
      })),
    },
    { ...first, id: 'added', prompt: 'Added later' },
  ]
  await t.db
    .update(s.quizzes)
    .set({ questionsJson, passMarkPercent: 100 })
    .where(eq(s.quizzes.id, quizId))
  return questionsJson
}

describe('a quiz that changes while someone is answering it', () => {
  it('is graded on the questions they were given', async () => {
    const started = await start()
    await change()
    const done = await submit(started.body.attempt.id, right(original.questionsJson))
    expect(done.body).toMatchObject({ passed: true, grade: { scorePercent: 100 } })
    expect(done.body.grade.totalQuestions).toBe(original.questionsJson.length)
  })
  it('gives them the same questions when they come back to the attempt', async () => {
    const started = await start()
    await change()
    const again = await start()
    expect(again.body.attempt.id).toBe(started.body.attempt.id)
    expect(again.body.quiz).toEqual(started.body.quiz)
    expect(JSON.stringify(again.body.quiz)).not.toContain('correct')
  })
  it('gives the next attempt the new questions', async () => {
    const started = await start()
    const changed = await change()
    await submit(started.body.attempt.id, {})
    const next = await start()
    expect(next.body.quiz.questions.map((q: { id: string }) => q.id)).toEqual(
      changed.map((q) => q.id),
    )
    expect((await submit(next.body.attempt.id, right(changed))).body.passed).toBe(true)
  })
  it('grades an attempt from before copies were kept on the quiz as it is now', async () => {
    const started = await start()
    await t.db
      .update(s.quizAttempts)
      .set({ quizJson: null })
      .where(eq(s.quizAttempts.id, started.body.attempt.id))
    const changed = await change()
    expect((await submit(started.body.attempt.id, right(changed))).body.passed).toBe(true)
  })
})
