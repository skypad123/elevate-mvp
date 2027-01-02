/**
 * The learning functions that the self-paced service (`learning.service.ts`) and the class
 * service (`class-learning.service.ts`) share (docs/designs/scheduled-classes-materials.md, D17).
 * A change here changes both.
 *
 * Nothing here loads an enrollment, tests `lesson_locked`, tests whether a lesson is open to a
 * seat, or records completion: those stay with the service that calls these. A function that
 * takes a last `seat` parameter behaves exactly as the self-paced service needs when it is left
 * out; only the class service passes it.
 */
import {
  ANALYTICS_EVENTS,
  type ArtefactContentView,
  type ArtefactProgressView,
  type CourseProgress,
  type CourseProgressView,
  computeLessonStates,
  gradeQuiz,
  type LessonContentView,
  type LessonProgressView,
  type ProgressUpdate,
  type QuizAnswers,
  type QuizAttemptStart,
  type QuizAttemptSummary,
  type QuizGrade,
  type QuizSubmitResult,
  stripAnswers,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors, HttpError } from '../lib/errors'
import { trackEvent } from './audit.service'
import { quizFromRow } from './courses.service'
import type { MediaService } from './media.service'

// ── Types and constants ─────────────────────────────────────────────────────

/** A course with its live lessons, artefacts, media, quizzes and prerequisites, in course order. */
export const COURSE_GRAPH = {
  thumbnail: true,
  profile: true,
  liveLessons: {
    orderBy: { position: 'asc', createdAt: 'asc' },
    with: {
      livePrerequisites: true,
      liveArtefacts: {
        orderBy: { position: 'asc', createdAt: 'asc' },
        with: { media: true, liveQuiz: true },
      },
    },
  },
} as const

/** A course's graph through the learner client. Only the class service calls it. */
export function loadCourseGraph(deps: Deps, courseId: string) {
  return deps.learnerDb.query.courses.findFirst({ where: { id: courseId }, with: COURSE_GRAPH })
}

export type CourseGraph = NonNullable<Awaited<ReturnType<typeof loadCourseGraph>>>
export type ArtefactProgressRow = typeof s.artefactProgress.$inferSelect
export type QuizAttemptRow = typeof s.quizAttempts.$inferSelect

/**
 * What every function below reads: an enrollment, what it teaches and its own rows. For a class seat
 * `course` is the class itself, with the lessons of every course it is linked to (ADR 027).
 */
export type LearnerGraph = {
  id: string
  userId: string
  course: Pick<CourseGraph, 'id' | 'slug' | 'title' | 'liveLessons'>
  progress: ArtefactProgressRow[]
  attempts: QuizAttemptRow[]
}

type GraphLesson = CourseGraph['liveLessons'][number]
type GraphArtefact = GraphLesson['liveArtefacts'][number]
type GraphQuiz = NonNullable<GraphArtefact['liveQuiz']>

/** A class seat's options. Absent, a function behaves as the self-paced service needs. */
export type SeatOptions = { classId: string; closedLessonIds: ReadonlySet<string> }

export type ScoredAttempt = { grade: QuizGrade; expired: boolean; attemptsRemaining: number }

// ── Functions ───────────────────────────────────────────────────────────────

export const artefactProgressView = (
  row: ArtefactProgressRow | undefined,
): ArtefactProgressView => ({
  status: row?.status ?? 'not_started',
  positionSeconds: row?.positionSeconds ?? 0,
  completedAt: row?.completedAt?.toISOString() ?? null,
})

/** Prerequisites do not apply through a seat (S2); its closed lessons are locked instead. */
export function lessonStates(graph: LearnerGraph, seat?: SeatOptions): CourseProgress {
  const lessons = graph.course.liveLessons.map((l) => ({
    id: l.id,
    position: l.position,
    artefactIds: l.liveArtefacts.map((a) => a.id),
    prerequisiteIds: seat ? [] : l.livePrerequisites.map((p) => p.prerequisiteLessonId),
  }))
  const progress = graph.progress.map((p) => ({
    artefactId: p.artefactId,
    status: p.status,
    positionSeconds: p.positionSeconds,
    updatedAt: p.updatedAt,
  }))
  return seat
    ? computeLessonStates(lessons, progress, { closedLessonIds: seat.closedLessonIds })
    : computeLessonStates(lessons, progress)
}

export function courseProgressView(st: CourseProgress): CourseProgressView {
  return {
    percent: st.percent,
    completedLessons: st.completedLessons,
    totalLessons: st.totalLessons,
    isComplete: st.isComplete,
    resume: st.resume,
  }
}

export function lessonViews(
  graph: LearnerGraph,
  st: CourseProgress,
  seat?: SeatOptions,
): LessonProgressView[] {
  const byLesson = new Map(st.lessons.map((l) => [l.id, l]))
  const byArtefact = new Map(graph.progress.map((p) => [p.artefactId, p]))
  const titles = new Map(graph.course.liveLessons.map((l) => [l.id, l.title]))
  return graph.course.liveLessons.map((l) => {
    const state = byLesson.get(l.id)
    return {
      id: l.id,
      title: l.title,
      summary: l.summary,
      position: l.position,
      prerequisiteIds: seat ? [] : l.livePrerequisites.map((p) => p.prerequisiteLessonId),
      status: state?.status ?? 'available',
      percent: state?.percent ?? 0,
      blockedBy: (state?.blockedBy ?? []).map((id) => titles.get(id) ?? 'another lesson'),
      artefacts: l.liveArtefacts.map((a) => ({
        id: a.id,
        type: a.type,
        title: a.title,
        durationSeconds: a.durationSeconds ?? a.media?.durationSeconds ?? null,
        progress: artefactProgressView(byArtefact.get(a.id)),
      })),
    }
  })
}

export function attemptSummary(
  graph: LearnerGraph,
  quizId: string | null,
  max: number,
  now: Date,
): QuizAttemptSummary {
  const attempts = quizId ? graph.attempts.filter((x) => x.quizId === quizId) : []
  const submitted = attempts.filter((x) => x.submittedAt)
  const open = attempts.find((x) => !x.submittedAt && (!x.expiresAt || x.expiresAt > now))
  return {
    used: submitted.length,
    max,
    bestScore: submitted.length ? Math.max(...submitted.map((x) => x.scorePercent ?? 0)) : null,
    passed: submitted.some((x) => x.passed),
    open: open
      ? {
          id: open.id,
          startedAt: open.startedAt.toISOString(),
          expiresAt: open.expiresAt?.toISOString() ?? null,
        }
      : null,
  }
}

export function findLesson(
  graph: LearnerGraph,
  lessonId: string,
): { lesson: GraphLesson; index: number } {
  const lessons = graph.course.liveLessons
  const index = lessons.findIndex((l) => l.id === lessonId)
  const lesson = lessons[index]
  if (!lesson) throw errors.notFound('Lesson')
  return { lesson, index }
}

export function findArtefact(
  graph: LearnerGraph,
  artefactId: string,
): { lesson: GraphLesson; artefact: GraphArtefact } {
  const lesson = graph.course.liveLessons.find((l) =>
    l.liveArtefacts.some((a) => a.id === artefactId),
  )
  const artefact = lesson?.liveArtefacts.find((a) => a.id === artefactId)
  if (!lesson || !artefact) throw errors.notFound('Artefact')
  return { lesson, artefact }
}

export function findQuiz(
  graph: LearnerGraph,
  quizId: string,
): { lesson: GraphLesson; artefact: GraphArtefact; quizRow: GraphQuiz } {
  const lesson = graph.course.liveLessons.find((l) =>
    l.liveArtefacts.some((a) => a.liveQuiz?.id === quizId),
  )
  const artefact = lesson?.liveArtefacts.find((a) => a.liveQuiz?.id === quizId)
  if (!lesson || !artefact?.liveQuiz) throw errors.notFound('Quiz')
  return { lesson, artefact, quizRow: artefact.liveQuiz }
}

/** A lesson's content, with each artefact's progress and its neighbours' states. */
export async function lessonContentView(
  media: MediaService,
  graph: LearnerGraph,
  index: number,
  st: CourseProgress,
  now: Date,
): Promise<LessonContentView> {
  const lessons = graph.course.liveLessons
  const lesson = lessons[index]
  if (!lesson) throw errors.notFound('Lesson')
  const byArtefact = new Map(graph.progress.map((p) => [p.artefactId, p]))
  const artefacts: ArtefactContentView[] = []
  for (const a of lesson.liveArtefacts) {
    const base = {
      id: a.id,
      type: a.type,
      title: a.title,
      durationSeconds: a.durationSeconds ?? a.media?.durationSeconds ?? null,
      progress: artefactProgressView(byArtefact.get(a.id)),
    }
    if (a.type === 'text') artefacts.push({ ...base, type: 'text', content: a.contentJson ?? null })
    else if (a.type === 'quiz') {
      const quiz = a.liveQuiz ? quizFromRow(a.liveQuiz) : null
      artefacts.push({
        ...base,
        type: 'quiz',
        quizId: a.liveQuiz?.id ?? null,
        quiz: quiz?.questions.length ? stripAnswers(quiz) : null,
        attempts: attemptSummary(graph, a.liveQuiz?.id ?? null, quiz?.maxAttempts ?? 1, now),
      })
    } else {
      let playback = null
      if (a.media?.status === 'ready') {
        try {
          playback = await media.playbackFor(a.media)
        } catch {
          playback = null
        }
      }
      artefacts.push({ ...base, type: a.type, playback, mediaStatus: a.media?.status ?? null })
    }
  }
  const neighbour = (i: number) => {
    const l = lessons[i]
    if (!l) return null
    return {
      lessonId: l.id,
      title: l.title,
      status: st.lessons.find((x) => x.id === l.id)?.status ?? 'available',
    }
  }
  return {
    lesson: {
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      position: lesson.position,
    },
    course: {
      id: graph.course.id,
      slug: graph.course.slug,
      title: graph.course.title,
    },
    artefacts,
    previous: neighbour(index - 1),
    next: neighbour(index + 1),
  }
}

/** The properties of a `lessonStarted` event, with the class of a seat. */
const startedProperties = (lesson: GraphLesson, seat?: SeatOptions) => ({
  courseId: lesson.courseId,
  lessonId: lesson.id,
  ...(seat ? { classId: seat.classId } : {}),
})

/** Progress is monotonic: a completed artefact stays completed; positions always update. */
export async function writeProgress(
  deps: Deps,
  graph: LearnerGraph,
  found: { lesson: GraphLesson; artefact: GraphArtefact },
  input: ProgressUpdate,
  seat?: SeatOptions,
): Promise<ArtefactProgressRow | undefined> {
  const { lesson, artefact } = found
  if (artefact.type === 'quiz' && input.status === 'completed')
    throw errors.badRequest('quiz_completion', 'Quizzes are completed by passing them')

  const existing = graph.progress.find((p) => p.artefactId === artefact.id)
  const now = deps.now()
  const status =
    existing?.status === 'completed'
      ? 'completed'
      : (input.status ??
        (existing?.status === 'not_started' || !existing ? 'in_progress' : existing.status))
  const values = {
    status,
    positionSeconds: input.positionSeconds ?? existing?.positionSeconds ?? 0,
    completedAt: status === 'completed' ? (existing?.completedAt ?? now) : null,
    updatedAt: now,
  }
  const [row] = await deps.db
    .insert(s.artefactProgress)
    .values({ enrollmentId: graph.id, artefactId: artefact.id, ...values })
    .onConflictDoUpdate({
      target: [s.artefactProgress.enrollmentId, s.artefactProgress.artefactId],
      set: values,
    })
    .returning()
  if (!existing)
    await trackEvent(deps, {
      userId: graph.userId,
      name: ANALYTICS_EVENTS.lessonStarted,
      properties: startedProperties(lesson, seat),
    })
  return row
}

/** The quiz an attempt is answered and graded on: as it was when the attempt started. */
const quizOfAttempt = (attempt: QuizAttemptRow | undefined, quizRow: GraphQuiz) =>
  attempt?.quizJson ?? quizFromRow(quizRow)

export async function startQuizAttempt(
  deps: Deps,
  graph: LearnerGraph,
  found: { lesson: GraphLesson; artefact: GraphArtefact; quizRow: GraphQuiz },
  seat?: SeatOptions,
): Promise<QuizAttemptStart> {
  const { lesson, artefact, quizRow } = found
  const quiz = quizFromRow(quizRow)
  if (!quiz.questions.length) throw errors.conflict('quiz_empty', 'This quiz has no questions yet')
  const summary = attemptSummary(graph, quizRow.id, quiz.maxAttempts, deps.now())
  if (summary.passed) throw errors.conflict('already_passed', 'You have already passed this quiz')
  const { open } = summary
  if (open) {
    const attempt = graph.attempts.find((x) => x.id === open.id)
    return { attempt: open, quiz: stripAnswers(quizOfAttempt(attempt, quizRow)) }
  }
  if (summary.used >= quiz.maxAttempts)
    throw errors.conflict('no_attempts_left', 'You have used all attempts for this quiz')
  const now = deps.now()
  const expiresAt = quiz.timeLimitMinutes
    ? new Date(now.getTime() + quiz.timeLimitMinutes * 60_000)
    : null
  const [attempt] = await deps.db
    .insert(s.quizAttempts)
    .values({
      enrollmentId: graph.id,
      quizId: quizRow.id,
      quizJson: quiz,
      startedAt: now,
      expiresAt,
    })
    .returning()
  if (!attempt) throw new Error('failed to start attempt')
  if (!graph.progress.some((p) => p.artefactId === artefact.id))
    await trackEvent(deps, {
      userId: graph.userId,
      name: ANALYTICS_EVENTS.lessonStarted,
      properties: startedProperties(lesson, seat),
    })
  return {
    attempt: {
      id: attempt.id,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt?.toISOString() ?? null,
    },
    quiz: stripAnswers(quiz),
  }
}

/** Grades and stores an attempt; an expired one scores zero, with a 15-second allowance. */
export async function scoreQuizAttempt(
  deps: Deps,
  graph: LearnerGraph,
  found: { lesson: GraphLesson; artefact: GraphArtefact; quizRow: GraphQuiz },
  attemptId: string,
  answers: QuizAnswers,
  seat?: SeatOptions,
): Promise<ScoredAttempt> {
  const { artefact, quizRow } = found
  const quizId = quizRow.id
  const attempt = graph.attempts.find((x) => x.id === attemptId && x.quizId === quizId)
  if (!attempt) throw errors.notFound('Attempt')
  if (attempt.submittedAt)
    throw errors.conflict('already_submitted', 'This attempt was already submitted')
  const now = deps.now()
  const quiz = quizOfAttempt(attempt, quizRow)
  const expired = !!attempt.expiresAt && attempt.expiresAt.getTime() + 15_000 < now.getTime()
  const grade = expired
    ? { ...gradeQuiz(quiz, {}), scorePercent: 0, passed: false, correctCount: 0 }
    : gradeQuiz(quiz, answers)

  await deps.db
    .update(s.quizAttempts)
    .set({
      answersJson: answers,
      scorePercent: grade.scorePercent,
      passed: grade.passed,
      submittedAt: now,
    })
    .where(eq(s.quizAttempts.id, attemptId))
  if (grade.passed) {
    await deps.db
      .insert(s.artefactProgress)
      .values({
        enrollmentId: graph.id,
        artefactId: artefact.id,
        status: 'completed',
        positionSeconds: 0,
        completedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [s.artefactProgress.enrollmentId, s.artefactProgress.artefactId],
        set: { status: 'completed', completedAt: now, updatedAt: now },
      })
  } else {
    await deps.db
      .insert(s.artefactProgress)
      .values({
        enrollmentId: graph.id,
        artefactId: artefact.id,
        status: 'in_progress',
        positionSeconds: 0,
        updatedAt: now,
      })
      .onConflictDoNothing()
  }
  await trackEvent(deps, {
    userId: graph.userId,
    name: ANALYTICS_EVENTS.quizSubmitted,
    properties: {
      courseId: found.lesson.courseId,
      quizId,
      score: grade.scorePercent,
      passed: grade.passed,
      expired,
      ...(seat ? { classId: seat.classId } : {}),
    },
  })
  const used = graph.attempts.filter((x) => x.quizId === quizId && x.submittedAt).length + 1
  // How many more there are is the quiz's own rule, as it is now.
  return { grade, expired, attemptsRemaining: Math.max(0, quizRow.maxAttempts - used) }
}

/** The answer to a submitted attempt; an expired one answers 409 `attempt_expired`. */
export function submitResult(
  scored: ScoredAttempt,
  progress: CourseProgressView,
): QuizSubmitResult {
  if (scored.expired)
    throw new HttpError(409, 'attempt_expired', 'Time ran out for this attempt', {
      attemptsRemaining: scored.attemptsRemaining,
    })
  return {
    grade: scored.grade,
    passed: scored.grade.passed,
    attemptsRemaining: scored.grade.passed ? 0 : scored.attemptsRemaining,
    progress,
  }
}
