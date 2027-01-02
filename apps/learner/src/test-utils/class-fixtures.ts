import {
  type AuthUser,
  type CertificateView,
  type CourseProgressView,
  emptyDoc,
  type LearnerClass,
  type LearnerClassFile,
  type LearnerClassLesson,
  type LearnerClassMaterials,
  type LearnerClassPage,
  type LearnerClassSet,
  type LearnerSeat,
  type LessonContentView,
} from '@elevate/core'
import { jsonResponse } from './api'

/**
 * Typed builders for the class page, a seat's lesson and a class certificate, shared by the
 * learner tests of docs/designs/scheduled-classes-materials.md. Each builder spreads its
 * overrides over the defaults (a shallow merge). Not a test: Jest collects only `__tests__`.
 */

export const ENROLLMENT_ID = '7a1f2c3e-0000-4000-8000-0000000000e1'

/** The signed-in learner. */
export const user: AuthUser = {
  id: 'u1',
  email: 'learner@example.com',
  name: 'Ada Learner',
  avatarUrl: null,
  roles: [],
  profiles: [],
  locale: 'en',
  localeChosen: true,
  settings: {
    global: { theme: 'system', locale: 'en' },
    student: { name: null, preferences: { theme: null, locale: null } },
    teaching: { name: null, preferences: { theme: null, locale: null } },
    support: { name: null, avatarUrl: null, preferences: { theme: 'system' } },
  },
  createdAt: '2026-01-01T00:00:00.000Z',
}

type Block = LearnerClass['blocks'][number]

/** One session: 19 Dec 2026, 9:00 am to 12:00 pm in Singapore, not checked in. */
export const block = (overrides: Partial<Block> = {}): Block => ({
  id: 'b1',
  name: null,
  startsAt: '2026-12-19T01:00:00.000Z',
  endsAt: '2026-12-19T04:00:00.000Z',
  checkInOpen: false,
  state: 'not_arrived',
  flagReason: null,
  manualMark: null,
  overturn: null,
  ...overrides,
})

/** A seat with nothing to say: no withdrawal, no refund, no open mark. */
export const seat = (overrides: Partial<LearnerSeat> = {}): LearnerSeat => ({
  withdrawKind: null,
  withdrawRefundCents: null,
  withdrawClosesAt: null,
  movedAt: null,
  classChangedAt: null,
  classCancelled: false,
  refund: null,
  openMarks: [],
  ...overrides,
})

/** An open lesson of a set, with one text item. */
export const setLesson = (overrides: Partial<LearnerClassLesson> = {}): LearnerClassLesson => ({
  id: 'l1',
  title: 'Centering',
  summary: null,
  position: 0,
  prerequisiteIds: [],
  status: 'available',
  percent: 0,
  blockedBy: [],
  courseTitle: 'Wheel throwing',
  artefacts: [
    {
      id: 'a1',
      type: 'text',
      title: 'Read me',
      durationSeconds: null,
      progress: { status: 'not_started', positionSeconds: 0, completedAt: null },
    },
  ],
  open: true,
  reason: null,
  ...overrides,
})

/** An open file of a set. */
export const setFile = (overrides: Partial<LearnerClassFile> = {}): LearnerClassFile => ({
  id: 'f1',
  title: 'Worksheet',
  open: true,
  reason: null,
  ...overrides,
})

/** An open, empty "before the class" set. */
export const classSet = (overrides: Partial<LearnerClassSet> = {}): LearnerClassSet => ({
  blockId: null,
  open: true,
  reason: null,
  lessons: [],
  files: [],
  ...overrides,
})

/** Progress over `total` planned lessons, `completed` of them done. */
export const progress = (completed: number, total: number): CourseProgressView => ({
  percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  completedLessons: completed,
  totalLessons: total,
  isComplete: total > 0 && completed === total,
  resume: null,
})

/** An empty "before the class" set, the session's set not started, and no certificate yet. */
export const materials = (
  overrides: Partial<LearnerClassMaterials> = {},
): LearnerClassMaterials => ({
  sets: [classSet(), classSet({ blockId: 'b1', open: false, reason: 'not_started' })],
  progress: progress(0, 0),
  certificate: { issued: null, needs: ['class_not_ended', 'lessons'], uncountedBlocks: [] },
  ...overrides,
})

/** The class page of an in-person class with one session and an active seat. */
export const classPage = (overrides: Partial<LearnerClassPage> = {}): LearnerClassPage => ({
  enrollmentId: ENROLLMENT_ID,
  class: {
    id: 'c1',
    name: 'Saturday mornings',
    thumbnailUrl: null,
    delivery: 'in_person',
    venueAddress: '1 Fixture Road',
    timeZone: 'Asia/Singapore',
  },
  blocks: [block()],
  seat: seat(),
  courses: [{ id: 'course-1', slug: 'wheel-throwing', title: 'Wheel throwing' }],
  classStatus: 'published',
  instructorName: 'Mei Tan',
  joining: null,
  materials: materials(),
  ...overrides,
})

/** A self-paced certificate; give it `class: certificateClass` for a class certificate. */
export const certificateView = (overrides: Partial<CertificateView> = {}): CertificateView => ({
  id: 'cert-1',
  token: 'tok123',
  learnerName: 'Ada Learner',
  courseTitle: 'Wheel throwing',
  teacherName: 'Clay Studio',
  class: null,
  issuedAt: '2026-12-27T02:00:00.000Z',
  revokedAt: null,
  verifyUrl: 'https://elevate.test/c/tok123',
  pdfUrl: 'https://files.elevate.test/certificates/tok123.pdf',
  ...overrides,
})

/** The class a class certificate records: two sessions, earliest first. */
export const certificateClass: NonNullable<CertificateView['class']> = {
  name: 'Saturday mornings',
  timeZone: 'Asia/Singapore',
  sessions: [
    { startsAt: '2026-12-19T01:00:00.000Z', endsAt: '2026-12-19T04:00:00.000Z' },
    { startsAt: '2026-12-26T01:00:00.000Z', endsAt: '2026-12-26T04:00:00.000Z' },
  ],
}

/** A lesson with a text item and a one-question quiz, and an available next lesson. */
export const lessonContent = (overrides: Partial<LessonContentView> = {}): LessonContentView => ({
  lesson: { id: 'l1', title: 'Centering', summary: null, position: 0 },
  course: { id: 'course-1', slug: 'wheel-throwing', title: 'Wheel throwing' },
  artefacts: [
    {
      id: 'a1',
      type: 'text',
      title: 'Read me',
      durationSeconds: null,
      progress: { status: 'not_started', positionSeconds: 0, completedAt: null },
      content: emptyDoc(),
    },
    {
      id: 'a2',
      type: 'quiz',
      title: 'Timed check',
      durationSeconds: null,
      progress: { status: 'not_started', positionSeconds: 0, completedAt: null },
      quizId: 'quiz-1',
      quiz: {
        passMarkPercent: 50,
        maxAttempts: 3,
        timeLimitMinutes: null,
        questions: [{ id: 'q1', prompt: 'Which?', options: [{ id: 'a', text: 'A' }] }],
      },
      attempts: { used: 0, max: 3, bestScore: null, passed: false, open: null },
    },
  ],
  previous: null,
  next: { lessonId: 'l2', title: 'Pulling walls', status: 'available' },
  ...overrides,
})

/** An API error as a mocked call answers it; the app words it from `code`, never the message. */
export const errorResponse = (status: number, code: string, details?: unknown) =>
  jsonResponse({ error: { code, message: 'English from the API', details } }, status)
