import {
  ANALYTICS_EVENTS,
  type CourseProgressView,
  type EnrollmentDetail,
  type LessonContentView,
  type ProgressUpdate,
  type ProgressUpdateResult,
  type QuizAnswers,
  type QuizAttemptStart,
  type QuizSubmitResult,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors, HttpError } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import {
  artefactProgressView,
  COURSE_GRAPH,
  courseProgressView,
  findArtefact,
  findLesson,
  findQuiz,
  lessonContentView,
  lessonStates,
  lessonViews,
  scoreQuizAttempt,
  startQuizAttempt,
  submitResult,
  writeProgress,
} from './learning-core'
import { MediaService } from './media.service'

type EnrollmentGraph = NonNullable<Awaited<ReturnType<LearningService['loadGraph']>>>

export class LearningService {
  private readonly media: MediaService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
  }

  /**
   * Loads an active enrollment with its course graph and the learner's progress rows.
   *
   * The graph comes through `learnerDb`, so it holds live rows only. Every write below finds its
   * artefact or quiz in this graph first, which is why a draft row's ID answers 404 here with no
   * check of its own.
   */
  private async loadGraph(user: SessionUser, enrollmentId: string) {
    const enrollment = await this.deps.learnerDb.query.enrollments.findFirst({
      where: { id: enrollmentId },
      with: {
        course: { with: COURSE_GRAPH },
        progress: true,
        attempts: true,
        certificate: true,
      },
    })
    if (!enrollment || enrollment.userId !== user.id) throw errors.notFound('Enrollment')
    if (enrollment.status !== 'active')
      throw new HttpError(403, 'enrollment_inactive', 'This enrollment is not active')
    return enrollment
  }

  async detail(user: SessionUser, enrollmentId: string): Promise<EnrollmentDetail> {
    const enrollment = await this.loadGraph(user, enrollmentId)
    const st = lessonStates(enrollment)
    return {
      id: enrollment.id,
      status: enrollment.status,
      enrolledAt: enrollment.enrolledAt?.toISOString() ?? null,
      completedAt: enrollment.completedAt?.toISOString() ?? null,
      course: {
        id: enrollment.course.id,
        slug: enrollment.course.slug,
        title: enrollment.course.title,
        thumbnailUrl: await this.media.publicUrl(enrollment.course.thumbnail),
        teacherName: enrollment.course.profile.displayName,
      },
      lessons: lessonViews(enrollment, st),
      progress: courseProgressView(st),
      certificateId: enrollment.certificate?.id ?? null,
    }
  }

  async lessonContent(
    user: SessionUser,
    enrollmentId: string,
    lessonId: string,
  ): Promise<LessonContentView> {
    const enrollment = await this.loadGraph(user, enrollmentId)
    const lessons = enrollment.course.liveLessons
    const { index } = findLesson(enrollment, lessonId)
    const st = lessonStates(enrollment)
    const state = st.lessons.find((l) => l.id === lessonId)
    if (state?.status === 'locked') {
      const titles = new Map(lessons.map((l) => [l.id, l.title]))
      const blockedByTitles = state.blockedBy.map((id) => titles.get(id) ?? '')
      throw new HttpError(
        403,
        'lesson_locked',
        `Finish ${blockedByTitles.map((title) => title || 'the previous lesson').join(' and ')} first`,
        // The titles travel as data, so a client can word the sentence in its own language.
        { blockedBy: state.blockedBy, blockedByTitles },
      )
    }
    return lessonContentView(this.media, enrollment, index, st, this.deps.now())
  }

  /** Progress is monotonic: a completed artefact stays completed; positions always update. */
  async updateProgress(
    user: SessionUser,
    enrollmentId: string,
    artefactId: string,
    input: ProgressUpdate,
  ): Promise<ProgressUpdateResult> {
    const enrollment = await this.loadGraph(user, enrollmentId)
    const found = findArtefact(enrollment, artefactId)
    const st = lessonStates(enrollment)
    if (st.lessons.find((l) => l.id === found.lesson.id)?.status === 'locked')
      throw new HttpError(403, 'lesson_locked', 'This lesson is locked')
    const row = await writeProgress(this.deps, enrollment, found, input)
    const progress = await this.recomputeCompletion(user, enrollmentId)
    return { artefact: artefactProgressView(row), progress }
  }

  async startAttempt(
    user: SessionUser,
    enrollmentId: string,
    quizId: string,
  ): Promise<QuizAttemptStart> {
    const enrollment = await this.loadGraph(user, enrollmentId)
    const found = findQuiz(enrollment, quizId)
    const st = lessonStates(enrollment)
    if (st.lessons.find((l) => l.id === found.lesson.id)?.status === 'locked')
      throw new HttpError(403, 'lesson_locked', 'This lesson is locked')
    return startQuizAttempt(this.deps, enrollment, found)
  }

  async submitAttempt(
    user: SessionUser,
    enrollmentId: string,
    quizId: string,
    attemptId: string,
    answers: QuizAnswers,
  ): Promise<QuizSubmitResult> {
    const enrollment = await this.loadGraph(user, enrollmentId)
    const found = findQuiz(enrollment, quizId)
    const scored = await scoreQuizAttempt(this.deps, enrollment, found, attemptId, answers)
    const progress = await this.recomputeCompletion(user, enrollmentId)
    return submitResult(scored, progress)
  }

  /** Marks the enrollment complete the first time every lesson (and every quiz) is done. */
  async recomputeCompletion(user: SessionUser, enrollmentId: string): Promise<CourseProgressView> {
    const enrollment: EnrollmentGraph = await this.loadGraph(user, enrollmentId)
    const view = courseProgressView(lessonStates(enrollment))
    if (view.isComplete && !enrollment.completedAt) {
      const now = this.deps.now()
      await this.deps.db
        .update(s.enrollments)
        .set({ completedAt: now })
        .where(and(eq(s.enrollments.id, enrollmentId), eq(s.enrollments.userId, user.id)))
      await trackEvent(this.deps, {
        userId: user.id,
        name: ANALYTICS_EVENTS.courseCompleted,
        properties: { courseId: enrollment.courseId },
      })
      await recordAudit(this.deps, {
        actorId: user.id,
        action: 'enrollment.completed',
        entityType: 'enrollment',
        entityId: enrollmentId,
      })
      await this.onCompleted?.(enrollmentId)
    }
    return view
  }

  /** Hook for certificate issuance (set by the certificates service). */
  onCompleted: ((enrollmentId: string) => Promise<void>) | null = null
}
