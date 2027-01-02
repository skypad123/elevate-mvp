import {
  ANALYTICS_EVENTS,
  CLASS_FILE_LINK_SECONDS,
  type ClassFileDownload,
  type CourseProgress,
  type CourseProgressView,
  classCertificateEarned,
  type LearnerClassCertificate,
  type LearnerClassPage,
  type LearnerClassSet,
  type LessonContentView,
  type ProgressUpdate,
  type ProgressUpdateResult,
  type QuizAnswers,
  type QuizAttemptStart,
  type QuizSubmitResult,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, isNull } from 'drizzle-orm'
import type { Deps } from '../deps'
import { teachingNameOnly } from '../lib/account-settings'
import { errors, HttpError } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { AttendanceService } from './attendance.service'
import { recordAudit, trackEvent } from './audit.service'
import { CertificatesService } from './certificates.service'
import { ClassAccessService, type EnrollmentRow, type SeatFacts } from './class-access.service'
import { type LinkedCourse, linkedCourses, openCourses } from './class-courses'
import { ClassJoiningService } from './class-joining.service'
import {
  type ArtefactProgressRow,
  artefactProgressView,
  courseProgressView,
  findArtefact,
  findLesson,
  findQuiz,
  type LearnerGraph,
  lessonContentView,
  lessonStates,
  lessonViews,
  loadCourseGraph,
  type QuizAttemptRow,
  type SeatOptions,
  scoreQuizAttempt,
  startQuizAttempt,
  submitResult,
  writeProgress,
} from './learning-core'
import { MediaService } from './media.service'

type CertificateRow = typeof s.certificates.$inferSelect

/** A class seat with its own progress, attempts and certificate rows. */
type SeatRow = EnrollmentRow & {
  progress: ArtefactProgressRow[]
  attempts: QuizAttemptRow[]
  certificate: CertificateRow | null
}

/** A seat, what is open to it, its course graph over the planned lessons, and its options. */
type LoadedSeat = {
  row: SeatRow
  facts: SeatFacts
  graph: LearnerGraph
  seat: SeatOptions
  courses: LinkedCourse[]
}

/**
 * A certificate row whose PDF or email is still owed (S45). A seat's certificate row is always a
 * class certificate, so a null `emailedAt` never means a self-paced row here.
 */
function unfinished(certificate: CertificateRow): boolean {
  return (
    certificate.revokedAt === null &&
    (certificate.pdfStorageKey === null || certificate.emailedAt === null)
  )
}

/** Control characters, and the characters a file name cannot hold on some systems. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters is the point.
const UNSAFE_NAME = /[\u0000-\u001f\u007f-\u009f/\\:*?"<>|]/g

/**
 * The name a class file downloads as: no control characters or `/ \ : * ? " < > |`, white space
 * collapsed, one trailing `.pdf` dropped, at most 120 characters, `file` when nothing is left,
 * then `.pdf`. So `Week 1: notes` gives `Week 1 notes.pdf` and `Handout.PDF` gives `Handout.pdf`.
 */
export function downloadName(title: string): string {
  // White space first, so a tab or newline between two words leaves a space, not nothing.
  let name = title.replace(/\s+/g, ' ').replace(UNSAFE_NAME, '').replace(/\s+/g, ' ').trim()
  name = name.replace(/\.pdf$/i, '').trim()
  // Cut by code points, so a surrogate pair is never split.
  name = Array.from(name).slice(0, 120).join('').trim()
  return `${name || 'file'}.pdf`
}

/**
 * Learning through a class seat (docs/designs/scheduled-classes-materials.md, "Learning through
 * a seat", D17). It extends nothing: it shares `learning-core.ts` with `LearningService` and
 * passes the seat's options to every shared function that takes them. Only the planned live
 * lessons are in a seat's graph, so a lesson outside the plan is not listed, not counted, and
 * answers 404. Prerequisites do not apply (S2); a closed lesson answers 403 `lesson_not_open`.
 *
 * Nothing here inserts, updates or deletes `attendance_events`, or sets an enrollment's
 * `class_id`. Lesson, artefact and quiz rows come only through the live views.
 */
export class ClassLearningService {
  private readonly media: MediaService
  private readonly access: ClassAccessService
  private readonly attendance: AttendanceService
  private readonly joining: ClassJoiningService
  private readonly certificates: CertificatesService

  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
    this.access = new ClassAccessService(deps)
    this.attendance = new AttendanceService(deps)
    this.joining = new ClassJoiningService(deps)
    this.certificates = new CertificatesService(deps)
  }

  /** Hook for the class certificate (set by the classes routes in Phase 5). */
  onCompleted: ((enrollmentId: string) => Promise<void>) | null = null

  // ── Loading ───────────────────────────────────────────────────────────────

  /**
   * A class seat in any status, with what is open to it and its graph over the planned live
   * lessons. No such seat, another user's, or a self-paced id answers 404 `Class`.
   */
  private async loadSeat(enrollmentId: string, userId?: string): Promise<LoadedSeat> {
    const row = await this.deps.db.query.enrollments.findFirst({
      where: {
        id: enrollmentId,
        classId: { isNotNull: true },
        ...(userId ? { userId } : {}),
      },
      with: { progress: true, attempts: true, certificate: true },
    })
    if (!row) throw errors.notFound('Class')
    const facts = await this.access.forSeat(enrollmentId, userId ? { userId } : {})
    const { classRow } = facts
    const courses = (await linkedCourses(this.deps.db, [classRow.id])).get(classRow.id) ?? []
    const graphs = await Promise.all(courses.map((c) => loadCourseGraph(this.deps, c.id)))
    // One list over every linked course: a course's lessons come after those of the course before it.
    let before = 0
    const lessons = graphs.flatMap((course) => {
      if (!course) return []
      const moved = course.liveLessons.map((l) => ({ ...l, position: before + l.position }))
      before = Math.max(before, ...moved.map((l) => l.position + 1))
      return moved
    })
    const planned = new Set(facts.access.plannedLessonIds)
    const graph: LearnerGraph = {
      id: row.id,
      userId: row.userId,
      progress: row.progress,
      attempts: row.attempts,
      course: {
        id: classRow.id,
        slug: '',
        title: classRow.name,
        liveLessons: lessons.filter((l) => planned.has(l.id)),
      },
    }
    const seat: SeatOptions = {
      classId: facts.classRow.id,
      closedLessonIds: new Set(facts.access.closedLessonIds),
    }
    return { row, facts, graph, seat, courses }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** A seat that is not active answers as the self-paced path does, so `seat_inactive` never travels. */
  private requireActive(loaded: LoadedSeat): void {
    if (!loaded.facts.access.seatActive)
      throw new HttpError(403, 'enrollment_inactive', 'This enrollment is not active')
  }

  /** A closed lesson answers 403 `lesson_not_open`, even one already completed. */
  private assertOpen(loaded: LoadedSeat, lessonId: string): void {
    const entry = loaded.facts.access.lessons.find((l) => l.lessonId === lessonId)
    if (!entry) throw errors.notFound('Lesson')
    if (!entry.open)
      throw new HttpError(403, 'lesson_not_open', 'This lesson is not open', {
        reason: entry.reason,
        blockId: entry.blockId,
      })
  }

  /**
   * Records the seat's completion once; the column is never cleared (D11). The actor is the
   * learner on every path: their own progress made the seat complete. True when this call wrote it.
   */
  private async markComplete(row: SeatRow, now: Date): Promise<boolean> {
    const [updated] = await this.deps.db
      .update(s.enrollments)
      .set({ completedAt: now })
      .where(and(eq(s.enrollments.id, row.id), isNull(s.enrollments.completedAt)))
      .returning({ id: s.enrollments.id })
    if (!updated) return false
    await trackEvent(this.deps, {
      userId: row.userId,
      name: ANALYTICS_EVENTS.courseCompleted,
      properties: { classId: row.classId },
    })
    await recordAudit(this.deps, {
      actorId: row.userId,
      action: 'enrollment.completed',
      entityType: 'enrollment',
      entityId: row.id,
      metadata: { classId: row.classId },
    })
    return true
  }

  /**
   * The one completion test (S23, S44): every planned lesson complete, with at least one, and the
   * seat active. Answers the completion time, recorded now when it was not already.
   */
  private async settleCompletion(loaded: LoadedSeat, st: CourseProgress): Promise<Date | null> {
    const { row } = loaded
    if (row.completedAt) return row.completedAt
    if (!st.isComplete || row.status !== 'active') return null
    const now = this.deps.now()
    await this.markComplete(row, now)
    return now
  }

  /** Asks the hook for the certificate. It never throws (S45). */
  private async issue(enrollmentId: string): Promise<void> {
    if (!this.onCompleted) return
    try {
      await this.onCompleted(enrollmentId)
    } catch (error) {
      this.deps.log.warn('class certificate hook failed', {
        enrollmentId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  /**
   * After a write: reload so the write is counted, settle completion, and ask for the
   * certificate when the seat is complete and has none, or its row lacks its PDF or email.
   */
  private async afterWrite(enrollmentId: string, userId: string): Promise<CourseProgressView> {
    const loaded = await this.loadSeat(enrollmentId, userId)
    const st = lessonStates(loaded.graph, loaded.seat)
    const completedAt = await this.settleCompletion(loaded, st)
    const certificate = loaded.row.certificate
    if (completedAt !== null && (certificate === null || unfinished(certificate)))
      await this.issue(enrollmentId)
    return courseProgressView(st)
  }

  // ── Lessons, progress and quizzes ─────────────────────────────────────────

  async lessonContent(
    user: SessionUser,
    enrollmentId: string,
    lessonId: string,
  ): Promise<LessonContentView> {
    const loaded = await this.loadSeat(enrollmentId, user.id)
    this.requireActive(loaded)
    const { lesson, index } = findLesson(loaded.graph, lessonId)
    this.assertOpen(loaded, lessonId)
    const st = lessonStates(loaded.graph, loaded.seat)
    const view = await lessonContentView(this.media, loaded.graph, index, st, this.deps.now())
    const course = loaded.courses.find((c) => c.id === lesson.courseId)
    return course
      ? { ...view, course: { id: course.id, slug: course.slug, title: course.title } }
      : view
  }

  async updateProgress(
    user: SessionUser,
    enrollmentId: string,
    artefactId: string,
    input: ProgressUpdate,
  ): Promise<ProgressUpdateResult> {
    const loaded = await this.loadSeat(enrollmentId, user.id)
    this.requireActive(loaded)
    const found = findArtefact(loaded.graph, artefactId)
    this.assertOpen(loaded, found.lesson.id)
    const row = await writeProgress(this.deps, loaded.graph, found, input, loaded.seat)
    const progress = await this.afterWrite(enrollmentId, user.id)
    return { artefact: artefactProgressView(row), progress }
  }

  async startAttempt(
    user: SessionUser,
    enrollmentId: string,
    quizId: string,
  ): Promise<QuizAttemptStart> {
    const loaded = await this.loadSeat(enrollmentId, user.id)
    this.requireActive(loaded)
    const found = findQuiz(loaded.graph, quizId)
    this.assertOpen(loaded, found.lesson.id)
    return startQuizAttempt(this.deps, loaded.graph, found, loaded.seat)
  }

  async submitAttempt(
    user: SessionUser,
    enrollmentId: string,
    quizId: string,
    attemptId: string,
    answers: QuizAnswers,
  ): Promise<QuizSubmitResult> {
    const loaded = await this.loadSeat(enrollmentId, user.id)
    this.requireActive(loaded)
    const found = findQuiz(loaded.graph, quizId)
    // Before the attempt is looked up, so a closed lesson answers 403 whatever the attempt id.
    this.assertOpen(loaded, found.lesson.id)
    const scored = await scoreQuizAttempt(
      this.deps,
      loaded.graph,
      found,
      attemptId,
      answers,
      loaded.seat,
    )
    const progress = await this.afterWrite(enrollmentId, user.id)
    return submitResult(scored, progress)
  }

  // ── Completion, for the certificate issuer and task ───────────────────────

  /** Records a seat's completion when the test passes. It takes no user and does not call the hook. */
  async recordCompletion(
    enrollmentId: string,
  ): Promise<{ completedAt: Date | null; recorded: boolean }> {
    const loaded = await this.loadSeat(enrollmentId)
    const { row } = loaded
    if (row.completedAt) return { completedAt: row.completedAt, recorded: false }
    const st = lessonStates(loaded.graph, loaded.seat)
    if (!st.isComplete || row.status !== 'active') return { completedAt: null, recorded: false }
    const now = this.deps.now()
    const recorded = await this.markComplete(row, now)
    return { completedAt: now, recorded }
  }

  // ── The class page ────────────────────────────────────────────────────────

  /**
   * `GET /me/classes/:enrollmentId`. A seat that is not active still answers, with every set
   * closed (CUJ 7). A read records completion (S23) and tries an unfinished certificate again
   * (S45).
   */
  async page(user: SessionUser, enrollmentId: string): Promise<LearnerClassPage> {
    const base = await this.attendance.learnerClass(user, enrollmentId)
    if (!base) throw errors.notFound('Class')
    const loaded = await this.loadSeat(enrollmentId, user.id)
    const { facts, graph, seat, courses } = loaded
    const st = lessonStates(graph, seat)
    const completedAt = await this.settleCompletion(loaded, st)

    // Never the email address (S35).
    const instructor = await this.deps.db.query.users.findFirst({
      where: { id: facts.classRow.instructorUserId },
      columns: { name: true, teachingName: true },
    })
    const instructorName = instructor ? teachingNameOnly(instructor) : null

    const joining = await this.joining.forLearner(facts.classRow, facts.access.seatActive)

    const titles = new Map(courses.map((c) => [c.id, c.title]))
    const courseTitles = new Map(
      graph.course.liveLessons.map((l) => [l.id, titles.get(l.courseId) ?? '']),
    )
    const views = new Map(lessonViews(graph, st, seat).map((v) => [v.id, v]))
    const lessonAccess = new Map(facts.access.lessons.map((l) => [l.lessonId, l]))
    const fileAccess = new Map(facts.access.files.map((f) => [f.fileId, f]))
    const fileTitles = new Map(facts.files.map((f) => [f.id, f.title]))
    const sets: LearnerClassSet[] = facts.access.sets.map((set) => ({
      blockId: set.blockId,
      open: set.open,
      reason: set.reason,
      lessons: set.lessonIds.flatMap((id) => {
        const view = views.get(id)
        const entry = lessonAccess.get(id)
        return view && entry
          ? [
              {
                ...view,
                courseTitle: courseTitles.get(id) ?? '',
                open: entry.open,
                reason: entry.reason,
              },
            ]
          : []
      }),
      files: set.fileIds.flatMap((id) => {
        const title = fileTitles.get(id)
        const entry = fileAccess.get(id)
        return title !== undefined && entry
          ? [{ id, title, open: entry.open, reason: entry.reason }]
          : []
      }),
    }))

    const certificate = await this.pageCertificate(loaded, enrollmentId, completedAt)

    return {
      ...base,
      courses: openCourses(courses),
      classStatus: facts.classRow.status,
      instructorName,
      joining,
      materials: { sets, progress: courseProgressView(st), certificate },
    }
  }

  /** Step 8 of the page: the issued certificate, or what the seat still needs. */
  private async pageCertificate(
    loaded: LoadedSeat,
    enrollmentId: string,
    completedAt: Date | null,
  ): Promise<LearnerClassCertificate> {
    const reread = () => this.deps.db.query.certificates.findFirst({ where: { enrollmentId } })
    const held = loaded.row.certificate
    if (held) {
      let row = held
      if (unfinished(held)) {
        await this.issue(enrollmentId)
        row = (await reread()) ?? held
      }
      return { issued: this.certificates.view(row), needs: [], uncountedBlocks: [] }
    }
    const { input } = loaded.facts
    const status = classCertificateEarned({ ...input, seat: { ...input.seat, completedAt } })
    if (status.earned) {
      await this.issue(enrollmentId)
      const row = await reread()
      if (row) return { issued: this.certificates.view(row), needs: [], uncountedBlocks: [] }
    }
    return { issued: null, needs: status.needs, uncountedBlocks: status.uncountedBlocks }
  }

  // ── Class files ───────────────────────────────────────────────────────────

  /**
   * `GET /me/classes/:enrollmentId/files/:fileId`: a short-lived link to an open file. The file is
   * found by its id and the seat's class in one query, so another class's file answers 404.
   */
  async fileDownload(
    user: SessionUser,
    enrollmentId: string,
    fileId: string,
  ): Promise<ClassFileDownload> {
    const facts = await this.access.forSeat(enrollmentId, { userId: user.id })
    if (!facts.access.seatActive)
      throw new HttpError(403, 'enrollment_inactive', 'This enrollment is not active')
    const file = await this.deps.db.query.classFiles.findFirst({
      where: { id: fileId, classId: facts.classRow.id },
      with: { media: true },
    })
    if (!file?.media) throw errors.notFound('File')
    const entry = facts.access.files.find((f) => f.fileId === file.id)
    if (!entry) throw errors.notFound('File')
    if (!entry.open)
      throw new HttpError(403, 'file_not_open', 'This file is not open', {
        reason: entry.reason,
        blockId: entry.blockId,
      })
    return this.media.downloadFor(file.media, downloadName(file.title), CLASS_FILE_LINK_SECONDS)
  }
}
