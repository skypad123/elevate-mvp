import { type Actor, type Capability, can } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

/**
 * Every route under `/teach/profiles/:profileId`, with the capability it needs. This is the route
 * table from the design, written out: a route that is added without a row here fails the first
 * test, and a route that enforces a different capability fails one of the others.
 *
 * These markers stand for rules that are not one fixed capability:
 * - `membership`: leaving. It needs no capability, only a membership, and has its own test.
 * - `owner`: opening an organisation that is closed. `profile.edit` lets the request in, and then
 *   only the owner may do it.
 * - `instructor`: the code, venue-location, overturn and manual-mark routes of a class.
 *   `attendance.take`, and the actor must be the class's assigned instructor. The fixture's class
 *   is taught by a standard member, so here that is "a member with `attendance.take`".
 * - `roster`: a block's roster. `class.read`, then `attendance.read` or being the instructor.
 * - `joining`: a class's joining details, read. `class.read`, then `class.manage` or being the
 *   assigned instructor, so staff are refused. The fixture's class is taught by a standard
 *   member, so here that is "a member".
 */
type Status = 'draft' | 'live' | 'archived'
type Fixture = Awaited<ReturnType<TestApp['createCourse']>> & {
  /** A pending invitation of a standard member. */
  invitationId: string
  /** A standard member of the profile, other than whoever is calling. */
  memberId: string
  /** A published, in-person class of the course, with its venue set and one block open now. */
  classId: string
  blockId: string
  /** The class's instructor: a standard member of the profile. */
  instructorUserId: string
  /** A class learner whose check-in in the block is flagged. */
  flaggedEnrollmentId: string
  /** A class learner with no events in the block. */
  absentEnrollmentId: string
  /** A class learner's dispute of a manual mark, with no decision. */
  disputeEventId: string
  /** A draft class with no blocks. */
  deletableClassId: string
  /** A second published class of the course, for a move. */
  moveTargetClassId: string
  /** A ready PDF of the profile, on no class. */
  documentMediaId: string
  /** A PDF of the profile that nothing uses. */
  unusedMediaId: string
  /** A file on the fixture's class, in "before the class". */
  fileId: string
  /** A class template linked to the course, with one session and a file in it. */
  templateId: string
  templateSessionId: string
  templateFileId: string
}
type Route = {
  method: string
  /** As registered, after `/teach/profiles/:profileId/`. */
  pattern: string
  capability: Capability | 'membership' | 'owner' | 'instructor' | 'roster' | 'joining'
  path: (f: Fixture) => string
  body?: (f: Fixture) => unknown
  /**
   * What an actor the table allows gets back, where the row's answer is fixed. It runs straight
   * after the call, before the next route changes the fixture.
   */
  answer?: (
    res: { status: number; body: { error?: { code?: string } } },
    f: Fixture,
  ) => void | Promise<void>
}

const quiz = {
  passMarkPercent: 50,
  questions: [
    {
      id: 'q1',
      prompt: 'One plus one?',
      options: [
        { id: 'a', text: 'Two', correct: true },
        { id: 'b', text: 'Three', correct: false },
      ],
    },
  ],
}

// Deletions are last, so every other route still has its course, lesson and artefact.
const ROUTES: Route[] = [
  { method: 'GET', pattern: 'profile', capability: 'profile.read', path: () => '/profile' },
  { method: 'GET', pattern: 'dashboard', capability: 'profile.read', path: () => '/dashboard' },
  {
    method: 'PATCH',
    pattern: 'profile',
    capability: 'profile.edit',
    path: () => '/profile',
    body: () => ({ headline: 'A headline that is long enough' }),
  },
  {
    // 409 for the owner of an open organisation, which has nothing to open, and for the owner of a
    // closed one, whose address is taken: so the table does not open it for the routes after it.
    method: 'PUT',
    pattern: 'apply',
    capability: 'owner',
    path: () => '/apply',
    body: () => ({
      ...TERMS,
      displayName: 'Reopened',
      headline: 'A headline that is long enough',
      bio: 'A biography that is comfortably longer than the fifty characters the form asks for.',
      siteSlug: 'taken-by-another',
    }),
  },
  {
    // Already accepted, so nothing changes. As `apply`: only the owner may.
    method: 'POST',
    pattern: 'terms/accept',
    capability: 'owner',
    path: () => '/terms/accept',
    body: () => TERMS,
  },
  {
    method: 'GET',
    pattern: 'stripe/status',
    capability: 'payouts.read',
    path: () => '/stripe/status',
  },
  {
    method: 'POST',
    pattern: 'stripe/onboarding-link',
    capability: 'stripe.links',
    path: () => '/stripe/onboarding-link',
    body: () => ({ payee: { kind: 'individual' } }),
  },
  {
    method: 'POST',
    pattern: 'stripe/login-link',
    capability: 'stripe.links',
    path: () => '/stripe/login-link',
  },
  // ── the plan and the files it pays for (ADR 018) ──
  { method: 'GET', pattern: 'plan', capability: 'plan.read', path: () => '/plan' },
  {
    // The plan it is on already, so nothing changes.
    method: 'PUT',
    pattern: 'plan',
    capability: 'plan.manage',
    path: () => '/plan',
    body: () => ({ planId: founderId }),
  },
  { method: 'GET', pattern: 'files', capability: 'plan.read', path: () => '/files' },
  // ── class sales ──
  {
    method: 'GET',
    pattern: 'class-sales',
    capability: 'payouts.read',
    path: () => '/class-sales',
  },
  {
    // The owner starts on the first call; later calls answer 409 already_opted_in.
    method: 'POST',
    pattern: 'class-sales/start',
    capability: 'stripe.links',
    path: () => '/class-sales/start',
  },
  {
    // The owner gives notice on the first call; later calls answer 409 not_opted_in.
    method: 'POST',
    pattern: 'class-sales/leave',
    capability: 'stripe.links',
    path: () => '/class-sales/leave',
  },
  { method: 'GET', pattern: 'earnings', capability: 'earnings.read', path: () => '/earnings' },
  {
    method: 'GET',
    pattern: 'earnings/reconcile',
    capability: 'payouts.read',
    path: () => '/earnings/reconcile',
  },
  {
    method: 'GET',
    pattern: 'earnings/courses/:id',
    capability: 'earnings.read',
    path: (f) => `/earnings/courses/${f.courseId}`,
  },
  { method: 'GET', pattern: 'members', capability: 'members.read', path: () => '/members' },
  {
    method: 'POST',
    pattern: 'invitations',
    capability: 'members.manage',
    path: () => '/invitations',
    body: () => ({ email: 'invited-by-the-table@example.com', role: 'member' }),
  },
  {
    method: 'POST',
    pattern: 'invitations/:id/resend',
    capability: 'members.manage',
    path: (f) => `/invitations/${f.invitationId}/resend`,
  },
  {
    // The fixture's invitation is not waiting for confirmation, so the owner gets a 409 here.
    method: 'POST',
    pattern: 'invitations/:id/confirm',
    capability: 'members.manage',
    path: (f) => `/invitations/${f.invitationId}/confirm`,
  },
  {
    method: 'PATCH',
    pattern: 'invitations/:id',
    capability: 'members.manage',
    path: (f) => `/invitations/${f.invitationId}`,
    body: () => ({ access: { allCourses: true } }),
  },
  {
    method: 'GET',
    pattern: 'courses/:id/people',
    capability: 'course.people',
    path: (f) => `/courses/${f.courseId}/people`,
  },
  {
    method: 'PUT',
    pattern: 'courses/:id/people',
    capability: 'members.manage',
    path: (f) => `/courses/${f.courseId}/people`,
    body: () => ({ userIds: [] }),
  },
  {
    method: 'GET',
    pattern: 'instructors',
    capability: 'class.manage',
    path: () => '/instructors',
  },
  {
    method: 'PATCH',
    pattern: 'members/:userId',
    capability: 'members.manage',
    path: (f) => `/members/${f.memberId}`,
    body: () => ({ role: 'admin' }),
  },
  { method: 'DELETE', pattern: 'members/me', capability: 'membership', path: () => '/members/me' },
  { method: 'GET', pattern: 'courses', capability: 'profile.read', path: () => '/courses' },
  {
    method: 'POST',
    pattern: 'courses',
    capability: 'course.create',
    path: () => '/courses',
    body: () => ({ title: 'A brand new course', category: 'craft-making' }),
  },
  {
    method: 'GET',
    pattern: 'courses/:id',
    capability: 'profile.read',
    path: (f) => `/courses/${f.courseId}`,
  },
  {
    method: 'PATCH',
    pattern: 'courses/:id',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}`,
    body: () => ({ summary: 'A summary for the course.' }),
  },
  {
    method: 'PUT',
    pattern: 'courses/:id/price',
    capability: 'course.setPrice',
    path: (f) => `/courses/${f.courseId}/price`,
    body: () => ({ priceCents: 6000 }),
  },
  {
    method: 'POST',
    pattern: 'courses/:id/lock',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/lock`,
    body: () => ({}),
  },
  {
    method: 'PUT',
    pattern: 'courses/:id/lock',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/lock`,
  },
  {
    method: 'DELETE',
    pattern: 'courses/:id/lock',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/lock`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/publish',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/publish`,
    body: () => ({}),
  },
  {
    method: 'POST',
    pattern: 'courses/:id/lessons',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/lessons`,
    body: () => ({ title: 'Another lesson' }),
  },
  {
    method: 'PATCH',
    pattern: 'lessons/:id',
    capability: 'course.editDraft',
    path: (f) => `/lessons/${f.lessonA}`,
    body: () => ({ title: 'First lesson, renamed' }),
  },
  {
    method: 'PUT',
    pattern: 'lessons/:id/prerequisites',
    capability: 'course.editDraft',
    path: (f) => `/lessons/${f.lessonB}/prerequisites`,
    body: (f) => ({ prerequisiteIds: [f.lessonA] }),
  },
  {
    method: 'POST',
    pattern: 'lessons/:id/artefacts',
    capability: 'course.editDraft',
    path: (f) => `/lessons/${f.lessonA}/artefacts`,
    body: () => ({ type: 'text', title: 'Another artefact' }),
  },
  {
    method: 'PUT',
    pattern: 'lessons/:id/artefacts/order',
    capability: 'course.editDraft',
    path: (f) => `/lessons/${f.lessonB}/artefacts/order`,
    body: (f) => ({ ids: [f.quizArtefactId] }),
  },
  {
    method: 'PATCH',
    pattern: 'artefacts/:id',
    capability: 'course.editDraft',
    path: (f) => `/artefacts/${f.textArtefactId}`,
    body: () => ({ title: 'Read this, renamed' }),
  },
  {
    method: 'PUT',
    pattern: 'artefacts/:id/lesson',
    capability: 'course.editDraft',
    path: (f) => `/artefacts/${f.textArtefactId}/lesson`,
    body: (f) => ({ lessonId: f.lessonA }),
  },
  {
    method: 'PUT',
    pattern: 'courses/:id/prerequisites',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/prerequisites`,
    body: () => ({ links: [] }),
  },
  {
    method: 'PUT',
    pattern: 'artefacts/:id/quiz',
    capability: 'course.editDraft',
    path: (f) => `/artefacts/${f.quizArtefactId}/quiz`,
    body: () => quiz,
  },
  {
    method: 'PUT',
    pattern: 'courses/:id/lessons/order',
    capability: 'course.editDraft',
    // Rejected as a mismatch once lessons have been added above; it is still not a 403 or 404.
    path: (f) => `/courses/${f.courseId}/lessons/order`,
    body: (f) => ({ ids: [f.lessonB, f.lessonA] }),
  },
  // ── classes ──
  { method: 'GET', pattern: 'classes', capability: 'class.read', path: () => '/classes' },
  {
    method: 'POST',
    pattern: 'classes',
    capability: 'class.manage',
    path: () => '/classes',
    body: (f) => ({
      courseIds: [f.courseId],
      category: 'design',
      priceCents: 5000,
      name: 'A class made by the table',
      delivery: 'remote',
      seats: 10,
      instructorUserId: f.instructorUserId,
      blocks: [{ date: '2026-12-01', startTime: '09:00', endTime: '12:00' }],
    }),
  },
  {
    method: 'GET',
    pattern: 'classes/:id',
    capability: 'class.read',
    path: (f) => `/classes/${f.classId}`,
  },
  {
    method: 'PATCH',
    pattern: 'classes/:id',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}`,
    body: () => ({ name: 'Renamed by the table' }),
  },
  {
    // Already published, so it answers 200 and changes nothing.
    method: 'POST',
    pattern: 'classes/:id/publish',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/publish`,
  },
  {
    method: 'POST',
    pattern: 'classes/:id/hold',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/hold`,
  },
  {
    // Which puts it back as the routes after it expect it.
    method: 'POST',
    pattern: 'classes/:id/resume',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/resume`,
  },
  {
    // The course it is linked to already, so nothing changes.
    method: 'PUT',
    pattern: 'classes/:id/courses',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/courses`,
    body: (f) => ({ courseIds: [f.courseId] }),
  },
  {
    // The instructor it already has, so nothing changes.
    method: 'PUT',
    pattern: 'classes/:id/instructor',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/instructor`,
    body: (f) => ({ userId: f.instructorUserId }),
  },
  {
    method: 'GET',
    pattern: 'classes/:id/blocks/:blockId/roster',
    capability: 'roster',
    path: (f) => `/classes/${f.classId}/blocks/${f.blockId}/roster`,
  },
  {
    method: 'GET',
    pattern: 'classes/:id/blocks/:blockId/code',
    capability: 'instructor',
    path: (f) => `/classes/${f.classId}/blocks/${f.blockId}/code`,
  },
  {
    method: 'PUT',
    pattern: 'classes/:id/venue-location',
    capability: 'instructor',
    path: (f) => `/classes/${f.classId}/venue-location`,
    body: () => ({ lat: 1.29, lng: 103.85, accuracyM: 10 }),
  },
  {
    method: 'POST',
    pattern: 'classes/:id/blocks/:blockId/learners/:enrollmentId/overturn',
    capability: 'instructor',
    path: (f) =>
      `/classes/${f.classId}/blocks/${f.blockId}/learners/${f.flaggedEnrollmentId}/overturn`,
    body: () => ({ reasonCode: 'not_in_room' }),
  },
  {
    method: 'POST',
    pattern: 'classes/:id/blocks/:blockId/learners/:enrollmentId/manual-mark',
    capability: 'instructor',
    path: (f) =>
      `/classes/${f.classId}/blocks/${f.blockId}/learners/${f.absentEnrollmentId}/manual-mark`,
    body: () => ({ reasonCode: 'no_phone', idDocumentType: 'nric' }),
  },
  {
    method: 'GET',
    pattern: 'classes/:id/disputes',
    capability: 'attendance.review',
    path: (f) => `/classes/${f.classId}/disputes`,
  },
  {
    method: 'POST',
    pattern: 'classes/:id/disputes/:eventId/decision',
    capability: 'attendance.review',
    path: (f) => `/classes/${f.classId}/disputes/${f.disputeEventId}/decision`,
    body: () => ({ decision: 'upheld', reason: 'Checked with the instructor.' }),
  },
  // ── seats (scheduled-classes-selling.md, 4.7) ──
  {
    method: 'GET',
    pattern: 'classes/:id/seats',
    capability: 'earnings.read',
    path: (f) => `/classes/${f.classId}/seats`,
  },
  {
    method: 'GET',
    pattern: 'classes/:id/learners/:enrollmentId/move-targets',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/learners/${f.absentEnrollmentId}/move-targets`,
  },
  {
    // The fixture's seats were given without a payment: 409 seat_has_no_payment.
    method: 'POST',
    pattern: 'classes/:id/learners/:enrollmentId/move',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/learners/${f.absentEnrollmentId}/move`,
    body: (f) => ({ toClassId: f.moveTargetClassId }),
  },
  {
    // As for the move: 409 seat_has_no_payment.
    method: 'POST',
    pattern: 'classes/:id/learners/:enrollmentId/refund',
    capability: 'class.refund',
    path: (f) => `/classes/${f.classId}/learners/${f.absentEnrollmentId}/refund`,
    body: () => ({ amountCents: 100, reason: 'A goodwill refund.' }),
  },
  // ── class materials (scheduled-classes-materials.md, 3.15) ──
  {
    method: 'GET',
    pattern: 'classes/:id/plan',
    capability: 'class.read',
    path: (f) => `/classes/${f.classId}/plan`,
  },
  {
    // The fixture's plan, so nothing moves.
    method: 'PUT',
    pattern: 'classes/:id/plan/lessons',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/plan/lessons`,
    body: (f) => ({ lessons: [{ lessonId: f.lessonA, blockId: f.blockId }] }),
    answer: async (res, f) => {
      expect(res.status).toBe(200)
      const rows = await t.db.query.classPlanLessons.findMany({
        where: { classId: f.classId },
        columns: { lessonId: true, blockId: true },
      })
      expect(rows).toEqual([{ lessonId: f.lessonA, blockId: f.blockId }])
    },
  },
  {
    method: 'POST',
    pattern: 'classes/:id/files',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/files`,
    body: (f) => ({ mediaAssetId: f.documentMediaId, blockId: null, title: 'Worksheet' }),
  },
  {
    method: 'PATCH',
    pattern: 'classes/:id/files/:fileId',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/files/${f.fileId}`,
    body: () => ({ title: 'Renamed by the table' }),
  },
  {
    // `{ joining: null }`: the fixture's class has no joining details.
    method: 'GET',
    pattern: 'classes/:id/joining-details',
    capability: 'joining',
    path: (f) => `/classes/${f.classId}/joining-details`,
    answer: (res) => {
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ joining: null })
    },
  },
  {
    // 422 class_not_remote: the fixture's class is in person.
    method: 'PUT',
    pattern: 'classes/:id/joining-details',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/joining-details`,
    body: () => ({ url: 'https://example.com/room' }),
    answer: (res) => {
      expect(res.status).toBe(422)
      expect(res.body.error?.code).toBe('class_not_remote')
    },
  },
  // ── class templates (ADR 028): the reads too are for the owner and the managers ──
  {
    method: 'GET',
    pattern: 'class-templates',
    capability: 'class.manage',
    path: () => '/class-templates',
  },
  {
    method: 'POST',
    pattern: 'class-templates',
    capability: 'class.manage',
    path: () => '/class-templates',
    body: () => ({
      name: 'A template made by the table',
      category: 'design',
      priceCents: 5000,
      delivery: 'remote',
      seats: 10,
      sessions: [{}],
    }),
  },
  {
    method: 'POST',
    pattern: 'classes/:id/template',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/template`,
    body: () => ({ name: 'Saved by the table' }),
  },
  {
    method: 'GET',
    pattern: 'class-templates/:id',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}`,
  },
  {
    method: 'PATCH',
    pattern: 'class-templates/:id',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}`,
    body: () => ({ name: 'Renamed by the table' }),
  },
  {
    // The course it is linked to already, so nothing changes.
    method: 'PUT',
    pattern: 'class-templates/:id/courses',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/courses`,
    body: (f) => ({ courseIds: [f.courseId] }),
  },
  {
    method: 'GET',
    pattern: 'class-templates/:id/plan',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/plan`,
  },
  {
    method: 'PUT',
    pattern: 'class-templates/:id/plan/lessons',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/plan/lessons`,
    body: (f) => ({ lessons: [{ lessonId: f.lessonA, blockId: f.templateSessionId }] }),
  },
  {
    method: 'POST',
    pattern: 'class-templates/:id/files',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/files`,
    body: (f) => ({ mediaAssetId: f.documentMediaId, blockId: null, title: 'Worksheet' }),
  },
  {
    method: 'PATCH',
    pattern: 'class-templates/:id/files/:fileId',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/files/${f.templateFileId}`,
    body: () => ({ title: 'Renamed by the table' }),
  },
  {
    method: 'DELETE',
    pattern: 'class-templates/:id/files/:fileId',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}/files/${f.templateFileId}`,
  },
  {
    method: 'DELETE',
    pattern: 'class-templates/:id',
    capability: 'class.manage',
    path: (f) => `/class-templates/${f.templateId}`,
  },
  {
    // Last of the class routes: the fixture's class is closed once it is cancelled.
    method: 'POST',
    pattern: 'classes/:id/cancel',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/cancel`,
    body: () => ({ reason: 'The teacher is unwell.' }),
  },
  {
    // After the cancel: a file can still be taken off a cancelled class (S4).
    method: 'DELETE',
    pattern: 'classes/:id/files/:fileId',
    capability: 'class.manage',
    path: (f) => `/classes/${f.classId}/files/${f.fileId}`,
  },
  {
    method: 'DELETE',
    pattern: 'invitations/:id',
    capability: 'members.manage',
    path: (f) => `/invitations/${f.invitationId}`,
  },
  {
    method: 'DELETE',
    pattern: 'members/:userId',
    capability: 'members.manage',
    path: (f) => `/members/${f.memberId}`,
  },
  {
    method: 'DELETE',
    pattern: 'artefacts/:id',
    capability: 'course.editDraft',
    path: (f) => `/artefacts/${f.textArtefactId}`,
  },
  {
    method: 'DELETE',
    pattern: 'lessons/:id',
    capability: 'course.editDraft',
    path: (f) => `/lessons/${f.lessonA}`,
  },
  // After every content route: a draft of a live course has lessons and items with new IDs.
  {
    method: 'POST',
    pattern: 'courses/:id/major-version',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/major-version`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/draft',
    capability: 'course.editDraft',
    path: (f) => `/courses/${f.courseId}/draft`,
  },
  {
    method: 'GET',
    pattern: 'courses/:id/draft',
    capability: 'profile.read',
    path: (f) => `/courses/${f.courseId}/draft`,
  },
  {
    method: 'DELETE',
    pattern: 'courses/:id/draft',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/draft`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/hold',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/hold`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/resume',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/resume`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/archive',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/archive`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/restore',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/restore`,
  },
  {
    method: 'POST',
    pattern: 'courses/:id/preview-clip',
    capability: 'course.publish',
    path: (f) => `/courses/${f.courseId}/preview-clip`,
  },
  {
    method: 'DELETE',
    pattern: 'courses/:id',
    capability: 'course.delete',
    path: (f) => `/courses/${f.courseId}`,
  },
  {
    method: 'DELETE',
    pattern: 'files/:id',
    capability: 'media.delete',
    path: (f) => `/files/${f.unusedMediaId}`,
  },
  {
    method: 'DELETE',
    pattern: 'classes/:id',
    capability: 'class.manage',
    path: (f) => `/classes/${f.deletableClassId}`,
  },
]

let t: TestApp
let founderId: string
/** An open organisation, owned by owner@example.com, with writer@example.com as a standard member. */
let approved: string
/** An open organisation that is a company, with superadmin@example.com and admin@example.com on it. */
let company: string
/** An organisation that is still closed (ADR 017). */
let closed: string

const STATUSES: Status[] = ['draft', 'live', 'archived']

/**
 * What the role table says about a route for an actor. A course's status does not change it: an edit
 * of a live or archived course answers 409 to someone who may edit drafts (ADR 021), not 403.
 */
function allowed(actor: Actor, route: Route): boolean {
  if (route.capability === 'membership') throw new Error('leaving has its own test')
  if (route.capability === 'owner') return actor.role === 'owner' && can(actor, 'profile.edit')
  if (route.capability === 'instructor') {
    return can(actor, 'attendance.take') && actor.role === 'member'
  }
  if (route.capability === 'roster') {
    return can(actor, 'class.read') && (can(actor, 'attendance.read') || actor.role === 'member')
  }
  if (route.capability === 'joining') {
    return can(actor, 'class.read') && (can(actor, 'class.manage') || actor.role === 'member')
  }
  return can(actor, route.capability)
}

let fixtures = 0

/** One attendance row, written straight to the database. */
async function attendanceRow(
  values: Pick<
    typeof s.attendanceEvents.$inferInsert,
    'classId' | 'blockId' | 'enrollmentId' | 'learnerUserId' | 'type' | 'actorUserId' | 'actorRole'
  > &
    Partial<typeof s.attendanceEvents.$inferInsert>,
) {
  const [row] = await t.db
    .insert(s.attendanceEvents)
    .values({ requestId: 'fixture', createdAt: t.now(), ...values })
    .returning()
  if (!row) throw new Error('failed to write an attendance row')
  return row
}

/**
 * A published, in-person class of the course with its venue set and one block open now, taught
 * by `instructorUserId`: a learner with a flagged check-in, a learner with nothing, and a learner
 * whose manual mark is disputed.
 */
async function classFixture(profileId: string, courseId: string, instructorUserId: string) {
  const n = ++fixtures
  const { classId, blockId } = await t.createClass(profileId, courseId, { instructorUserId })
  const flagged = await t.enrolInClass(`class-flagged-${n}@example.com`, classId)
  const absent = await t.enrolInClass(`class-absent-${n}@example.com`, classId)
  const disputing = await t.enrolInClass(`class-disputing-${n}@example.com`, classId)
  const of = (e: { id: string; userId: string }) => ({
    classId,
    blockId,
    enrollmentId: e.id,
    learnerUserId: e.userId,
  })
  await attendanceRow({
    ...of(flagged),
    type: 'check_in',
    actorUserId: flagged.userId,
    actorRole: 'learner',
    method: 'typed_code',
    locationStatus: 'out_of_range',
    accuracyM: 20,
    distanceM: 4000,
  })
  const mark = await attendanceRow({
    ...of(disputing),
    type: 'manual_mark',
    actorUserId: instructorUserId,
    actorRole: 'member',
    reasonCode: 'phone_not_working',
    idDocumentType: 'nric',
  })
  const dispute = await attendanceRow({
    ...of(disputing),
    type: 'dispute',
    actorUserId: disputing.userId,
    actorRole: 'learner',
    reason: 'This was not me.',
    refersToEventId: mark.id,
  })
  return {
    classId,
    blockId,
    flaggedEnrollmentId: flagged.id,
    absentEnrollmentId: absent.id,
    disputeEventId: dispute.id,
  }
}

/** A class template of the course, written straight to the database. */
async function templateFixture(profileId: string, courseId: string) {
  const [template] = await t.db
    .insert(s.classTemplates)
    .values({
      profileId,
      name: 'Fixture',
      category: 'design',
      priceCents: 5000,
      seats: 8,
      delivery: 'remote',
    })
    .returning()
  const templateId = template?.id as string
  await t.db.insert(s.classTemplateCourses).values({ templateId, courseId })
  const [session] = await t.db
    .insert(s.classTemplateSessions)
    .values({ templateId, position: 0 })
    .returning()
  const templateSessionId = session?.id as string
  const [file] = await t.db
    .insert(s.classTemplateFiles)
    .values({
      templateId,
      sessionId: templateSessionId,
      mediaAssetId: await t.createDocumentMedia(profileId),
      title: 'Handout',
    })
    .returning()
  return { templateId, templateSessionId, templateFileId: file?.id as string }
}

/** A course in the given status, a pending invitation and a standard member, all on the profile. */
async function fixture(profileId: string, status: Status = 'draft'): Promise<Fixture> {
  const n = ++fixtures
  const course = await t.createCourse(profileId, { status })
  const member = await t.addMember(profileId, `fixture-writer-${n}@example.com`, 'member')
  // The class is taught by writer@example.com where that user is a member, else by a member
  // added for it; never by `member`, whom a route removes.
  const instructor =
    profileId === approved
      ? await t.ensureUser('writer@example.com')
      : await t.addMember(profileId, `fixture-instructor-${n}@example.com`, 'member')
  const classes = await classFixture(profileId, course.courseId, instructor.id)
  const deletable = await t.createClass(profileId, course.courseId, {
    status: 'draft',
    blocks: [],
  })
  const moveTarget = await t.createClass(profileId, course.courseId, {
    instructorUserId: instructor.id,
    blocks: [{ startMs: 10 * 24 * 60 * 60_000, endMs: 10 * 24 * 60 * 60_000 + 60 * 60_000 }],
  })
  // One PDF for the add row, and another already on the class, so the add is not a duplicate.
  const documentMediaId = await t.createDocumentMedia(profileId)
  const fileId = await t.classFile(classes.classId, null, await t.createDocumentMedia(profileId))
  const template = await templateFixture(profileId, course.courseId)
  const [invitation] = await t.db
    .insert(s.profileInvitations)
    .values({
      profileId,
      email: `fixture-invitee-${n}@example.com`,
      role: 'member',
      tokenHash: `fixture-token-${n}`,
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      // Old enough not to count toward the profile's sending limit.
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    })
    .returning()
  if (!invitation) throw new Error('failed to create the invitation')
  return {
    ...course,
    ...classes,
    invitationId: invitation.id,
    memberId: member.id,
    instructorUserId: instructor.id,
    deletableClassId: deletable.classId,
    moveTargetClassId: moveTarget.classId,
    documentMediaId,
    unusedMediaId: await t.createDocumentMedia(profileId),
    fileId,
    ...template,
  }
}

/**
 * Calls every route as `token` on `profileId` and returns the status of each, by route. Leaving
 * is left out unless asked for: a member who has left is not on the profile for the next route.
 * A route's `answer` is checked when `allowedTo` says the caller may use it.
 */
async function callAll(
  token: string,
  profileId: string,
  f: Fixture,
  leaving = false,
  allowedTo: (route: Route) => boolean = () => false,
) {
  const statuses = new Map<Route, number>()
  for (const route of ROUTES) {
    if (route.capability === 'membership' && !leaving) continue
    const res = await t.api(route.method, `/api/teach/profiles/${profileId}${route.path(f)}`, {
      token,
      body: route.body?.(f),
    })
    if (route.answer && allowedTo(route)) await route.answer(res, f)
    statuses.set(route, res.status)
  }
  return statuses
}

const label = (route: Route) => `${route.method} ${route.pattern}`

/** One session per person for the whole file: sign-in links are limited per address. */
const sessions = new Map<string, string>()
async function signIn(email: string): Promise<string> {
  const existing = sessions.get(email)
  if (existing) return existing
  const token = (await t.signIn(email, 'teach')).token as string
  sessions.set(email, token)
  return token
}

/**
 * Calls every route and checks each answer against the role table: a route the actor may use is
 * never 401, 403 or 404, and one they may not use is exactly 403. Returns the refused routes.
 */
async function checkAgainstTable(
  actor: Actor,
  email: string,
  profileId: string,
  status: Status = 'draft',
): Promise<string[]> {
  const statuses = await callAll(
    await signIn(email),
    profileId,
    await fixture(profileId, status),
    false,
    (route) => allowed(actor, route),
  )
  const refused: string[] = []
  for (const [route, got] of statuses) {
    const where = `${label(route)} on a ${status} course`
    if (allowed(actor, route)) {
      expect([401, 403, 404], where).not.toContain(got)
      expect(got, where).toBeLessThan(500)
    } else {
      expect(got, where).toBe(403)
      refused.push(label(route))
    }
  }
  return refused.sort()
}

const OWNER: Actor = { role: 'owner', profileStatus: 'approved' }
const SUPERADMIN: Actor = { role: 'superadmin', profileStatus: 'approved' }
const ADMIN: Actor = { role: 'admin', profileStatus: 'approved' }
const MEMBER: Actor = { role: 'member', profileStatus: 'approved' }
const STAFF: Actor = { role: 'staff', profileStatus: 'approved' }

/** The owner's choice of plan. */
const PLAN_CHOICE = ['PUT plan']
const PLAN_READ = ['GET plan', 'GET files']
const FILE_DELETE = ['DELETE files/:id']
const MEMBER_ROUTES = [
  'POST invitations',
  'POST invitations/:id/resend',
  'POST invitations/:id/confirm',
  'DELETE invitations/:id',
  'DELETE members/:userId',
  'PATCH members/:userId',
  'PATCH invitations/:id',
  'PUT courses/:id/people',
]
const STRIPE_LINKS = [
  'POST stripe/onboarding-link',
  'POST stripe/login-link',
  'POST class-sales/start',
  'POST class-sales/leave',
]
const PUBLISHING = [
  'PUT courses/:id/price',
  'POST courses/:id/publish',
  'POST courses/:id/hold',
  'POST courses/:id/resume',
  'POST courses/:id/archive',
  'POST courses/:id/restore',
  'DELETE courses/:id/draft',
  'POST courses/:id/major-version',
  'POST courses/:id/preview-clip',
  'DELETE courses/:id',
]
/** The organisation's own money: its payouts, and what Stripe says. */
const PAYOUTS = ['GET stripe/status', 'GET class-sales', 'GET earnings/reconcile']
const EARNINGS = ['GET earnings', 'GET earnings/courses/:id', 'GET classes/:id/seats']
const INSTRUCTOR_ROUTES = [
  'GET classes/:id/blocks/:blockId/code',
  'PUT classes/:id/venue-location',
  'POST classes/:id/blocks/:blockId/learners/:enrollmentId/overturn',
  'POST classes/:id/blocks/:blockId/learners/:enrollmentId/manual-mark',
]
const CLASS_MANAGE_ROUTES = [
  'GET instructors',
  'POST classes',
  'PATCH classes/:id',
  'POST classes/:id/publish',
  'POST classes/:id/hold',
  'POST classes/:id/resume',
  'PUT classes/:id/courses',
  'PUT classes/:id/instructor',
  'DELETE classes/:id',
  'GET classes/:id/learners/:enrollmentId/move-targets',
  'POST classes/:id/learners/:enrollmentId/move',
  'POST classes/:id/cancel',
  'PUT classes/:id/plan/lessons',
  'POST classes/:id/files',
  'PATCH classes/:id/files/:fileId',
  'PUT classes/:id/joining-details',
  'DELETE classes/:id/files/:fileId',
  'POST classes/:id/template',
  'GET class-templates',
  'POST class-templates',
  'GET class-templates/:id',
  'PATCH class-templates/:id',
  'DELETE class-templates/:id',
  'PUT class-templates/:id/courses',
  'GET class-templates/:id/plan',
  'PUT class-templates/:id/plan/lessons',
  'POST class-templates/:id/files',
  'PATCH class-templates/:id/files/:fileId',
  'DELETE class-templates/:id/files/:fileId',
]
/** `class.refund`: whoever runs the class. */
const CLASS_REFUND = ['POST classes/:id/learners/:enrollmentId/refund']
const DISPUTE_ROUTES = ['GET classes/:id/disputes', 'POST classes/:id/disputes/:eventId/decision']
/** The joining details' read: whoever runs the class and the assigned instructor, not staff. */
const JOINING_READ = ['GET classes/:id/joining-details']

beforeAll(async () => {
  t = await createTestApp()
  founderId = (await t.db.query.plans.findFirst({ where: { isDefault: true } }))?.id as string
  approved = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  company = (await t.createProfile('boss@example.com', { company: true, payable: true })).profile.id
  await t.createProfile('another@example.com', { siteSlug: 'taken-by-another' })
  closed = (await t.createProfile('closed@example.com', { status: 'rejected' })).profile.id
  await t.addMember(approved, 'writer@example.com', 'member')
  await t.addMember(company, 'superadmin@example.com', 'superadmin')
  await t.addMember(company, 'admin@example.com', 'admin')
  await t.grantRole('root@example.com', 'super_admin')
})
afterAll(async () => {
  await t.close()
})

describe('the role table, route by route', () => {
  it('has a row for every route registered under a profile', () => {
    const prefix = '/api/teach/profiles/:profileId/'
    const registered = new Set(
      t.app.routes
        .filter((route) => route.path.startsWith(prefix) && route.method !== 'ALL')
        .map((route) => `${route.method} ${route.path.slice(prefix.length)}`),
    )
    expect([...registered].sort()).toEqual(ROUTES.map(label).sort())
  })

  for (const status of STATUSES) {
    it(`lets the owner of an open profile use every route, on a ${status} course`, async () => {
      // The fixture's class is taught by a member, so the owner may not run it.
      expect(await checkAgainstTable(OWNER, 'owner@example.com', approved, status)).toEqual(
        [...INSTRUCTOR_ROUTES].sort(),
      )
    })

    it(`gives a superadmin everything but bank details and the terms, on a ${status} course`, async () => {
      const refused = await checkAgainstTable(SUPERADMIN, 'superadmin@example.com', company, status)
      expect(refused).toEqual(
        [...STRIPE_LINKS, 'PUT apply', 'POST terms/accept', ...INSTRUCTOR_ROUTES].sort(),
      )
    })

    it(`refuses an admin what is the organisation's own, on a ${status} course`, async () => {
      const refused = await checkAgainstTable(ADMIN, 'admin@example.com', company, status)
      expect(refused).toEqual(
        [
          ...STRIPE_LINKS,
          ...PLAN_READ,
          ...PLAN_CHOICE,
          ...FILE_DELETE,
          ...PAYOUTS,
          'PATCH profile',
          'PUT apply',
          'POST terms/accept',
          'GET members',
          ...MEMBER_ROUTES,
          ...INSTRUCTOR_ROUTES,
        ].sort(),
      )
    })

    it(`refuses a standard member money, publishing and members, on a ${status} course`, async () => {
      const refused = await checkAgainstTable(MEMBER, 'writer@example.com', approved, status)
      // Written out, so a change to what a member may do shows up here as well as in the table.
      expect(refused).toEqual(
        [
          'PATCH profile',
          'PUT apply',
          'POST terms/accept',
          ...STRIPE_LINKS,
          ...PLAN_READ,
          ...PLAN_CHOICE,
          ...FILE_DELETE,
          ...EARNINGS,
          ...PAYOUTS,
          'POST courses',
          'GET courses/:id/people',
          ...PUBLISHING,
          'GET members',
          ...MEMBER_ROUTES,
          ...CLASS_MANAGE_ROUTES,
          ...CLASS_REFUND,
          ...DISPUTE_ROUTES,
        ].sort(),
      )
    })

    it(`gives staff exactly the staff row, on a ${status} course`, async () => {
      const refused = await checkAgainstTable(STAFF, 'root@example.com', approved, status)
      expect(refused).toEqual(
        [
          'PUT apply',
          'POST terms/accept',
          ...STRIPE_LINKS,
          ...PLAN_CHOICE,
          ...FILE_DELETE,
          'POST courses',
          ...PUBLISHING,
          ...MEMBER_ROUTES,
          ...CLASS_MANAGE_ROUTES,
          ...CLASS_REFUND,
          ...INSTRUCTOR_ROUTES,
          ...DISPUTE_ROUTES,
          ...JOINING_READ,
        ].sort(),
      )
    })
  }

  // ADR 029: a role says what someone may do, and what they were given says where.
  const NAMES_ONE = /^(courses|lessons|artefacts|classes)\/:id/
  for (const { actor, email, access } of [
    { actor: ADMIN, email: 'new-admin@example.com', access: {} },
    { actor: MEMBER, email: 'new-member@example.com', access: {} },
  ]) {
    it(`finds no course or class that ${email} was not given, on any route`, async () => {
      const user = await t.addMember(company, email, actor.role as 'admin' | 'member', access)
      const f = await fixture(company)
      const statuses = await callAll(await signIn(email), company, f)
      const named = [...statuses].filter(
        ([route]) => NAMES_ONE.test(route.pattern) && can(actor, 'profile.read'),
      )
      expect(named.length).toBeGreaterThan(50)
      for (const [route, got] of named) {
        // The instructor is given the class by teaching it, which this person does not.
        const may = allowed(actor, route) || route.capability === 'instructor'
        expect(got, label(route)).toBe(may ? 404 : 403)
      }

      // Given the course and the class, they use them as the table says.
      const g = await fixture(company)
      const course = await t.db.query.courses.findFirst({ where: { id: g.courseId } })
      const mine = { profileId: company, userId: user.id }
      await t.db
        .insert(s.memberCourses)
        .values({ ...mine, versionGroupId: course?.versionGroupId as string })
      // A file that is on nothing yet is its uploader's to use.
      await t.db
        .update(s.mediaAssets)
        .set({ uploaderId: user.id })
        .where(eq(s.mediaAssets.id, g.documentMediaId))
      if (actor.role === 'admin')
        for (const classId of [g.classId, g.deletableClassId, g.moveTargetClassId])
          await t.db.insert(s.memberClasses).values({ ...mine, classId })
      const then = await callAll(await signIn(email), company, g)
      for (const [route, got] of then) {
        if (!NAMES_ONE.test(route.pattern) || !allowed(actor, route)) continue
        // A standard member has no class but the ones they teach.
        if (actor.role === 'member' && route.pattern.startsWith('classes'))
          expect(got, label(route)).toBe(404)
        else expect([401, 403, 404], label(route)).not.toContain(got)
      }
    })
  }

  // ADR 024: until the owner accepts, only what is needed to accept, or to stop selling, answers.
  it('refuses every other route of an organisation whose owner has not accepted the terms', async () => {
    const token = await signIn('unaccepted@example.com')
    const second = await t.createProfile('unaccepted@example.com', { terms: false })
    const f = await fixture(second.profile.id, 'draft')
    const leftOpen: string[] = []
    for (const route of ROUTES) {
      if (route.pattern === 'terms/accept') continue
      const res = await t.api(
        route.method,
        `/api/teach/profiles/${second.profile.id}${route.path(f)}`,
        { token, body: route.body?.(f) },
      )
      // The instructor routes refuse an owner before the terms are looked at.
      if (res.body?.error?.code !== 'terms_required' && res.status !== 403)
        leftOpen.push(label(route))
    }
    expect(leftOpen.sort()).toEqual(
      ['GET profile', 'PUT apply', 'GET class-sales', 'POST class-sales/leave'].sort(),
    )
  })

  it('lets the owner of a closed profile read and edit the profile, and nothing else', async () => {
    const actor: Actor = { role: 'owner', profileStatus: 'rejected' }
    // The course is written to the database so each route has a real ID to refuse.
    const refused = await checkAgainstTable(actor, 'closed@example.com', closed)
    const permitted = ROUTES.map(label).filter(
      (route) => !refused.includes(route) && route !== 'DELETE members/me',
    )
    expect(permitted.sort()).toEqual(
      [
        'GET profile',
        'GET dashboard',
        'PATCH profile',
        'PUT apply',
        'POST terms/accept',
        'GET stripe/status',
        'GET class-sales',
        'GET earnings/reconcile',
        'GET courses',
        'GET courses/:id',
        'GET courses/:id/draft',
      ].sort(),
    )
  })

  it('lets a standard member of a closed profile read, and nothing else', async () => {
    await t.addMember(closed, 'early-writer@example.com', 'member')
    const actor: Actor = { role: 'member', profileStatus: 'rejected' }
    const refused = await checkAgainstTable(actor, 'early-writer@example.com', closed)
    const permitted = ROUTES.map(label).filter(
      (route) => !refused.includes(route) && route !== 'DELETE members/me',
    )
    expect(permitted.sort()).toEqual(
      [
        'GET profile',
        'GET dashboard',
        'GET courses',
        'GET courses/:id',
        'GET courses/:id/draft',
      ].sort(),
    )
  })

  it('lets a member leave, and nobody who is not a member', async () => {
    const leave = async (email: string, profileId: string) =>
      (
        await t.api('DELETE', `/api/teach/profiles/${profileId}/members/me`, {
          token: await signIn(email),
        })
      ).status
    // the owner is not a member and cannot leave; staff do not belong to the profile
    expect(await leave('owner@example.com', approved)).toBe(409)
    expect(await leave('root@example.com', approved)).toBe(404)
    await t.addMember(company, 'leaving-manager@example.com', 'admin')
    await t.addMember(approved, 'leaving-writer@example.com', 'member')
    expect(await leave('leaving-manager@example.com', company)).toBe(200)
    expect(await leave('leaving-writer@example.com', approved)).toBe(200)
    // once gone, the profile is not found for them
    expect(await leave('leaving-writer@example.com', approved)).toBe(404)
  })

  it('answers 404 on every route to a signed-in user who is not on the profile', async () => {
    const f = await fixture(approved)
    const statuses = await callAll(await signIn('stranger@example.com'), approved, f, true)
    expect(statuses.size).toBe(ROUTES.length)
    for (const [route, status] of statuses) expect(status, label(route)).toBe(404)
    // a support agent is a stranger here too, and so is a member of another profile
    await t.grantRole('agent@example.com', 'support_agent')
    for (const email of ['agent@example.com', 'admin@example.com']) {
      for (const [route, status] of await callAll(await signIn(email), approved, f, true)) {
        expect(status, `${email}: ${label(route)}`).toBe(404)
      }
    }
    // nothing was changed by any of them
    const course = await t.db.query.courses.findFirst({ where: { id: f.courseId } })
    expect(course).toMatchObject({ title: 'Fixture course', priceCents: 5000, status: 'draft' })
    expect(
      await t.db.query.profileMemberships.findFirst({
        where: { profileId: approved, userId: f.memberId },
      }),
    ).toBeDefined()
    expect(
      (await t.db.query.profileInvitations.findFirst({ where: { id: f.invitationId } }))?.status,
    ).toBe('pending')
  })

  it('answers 401 on every route with no session', async () => {
    const f = await fixture(approved)
    for (const route of ROUTES) {
      const res = await t.api(route.method, `/api/teach/profiles/${approved}${route.path(f)}`, {
        body: route.body?.(f),
      })
      expect(res.status, label(route)).toBe(401)
    }
  })

  it('lets only the assigned instructor run a class, and hides it from a writer who is not', async () => {
    const course = await t.createCourse(approved, { status: 'live' })
    const owner = await t.ensureUser('owner@example.com')
    const f = await classFixture(approved, course.courseId, owner.id)
    const base = `/api/teach/profiles/${approved}/classes/${f.classId}`
    const block = `${base}/blocks/${f.blockId}`
    const instructorRoutes = [
      { method: 'GET', path: `${block}/code` },
      {
        method: 'PUT',
        path: `${base}/venue-location`,
        body: { lat: 1.29, lng: 103.85, accuracyM: 10 },
      },
      {
        method: 'POST',
        path: `${block}/learners/${f.flaggedEnrollmentId}/overturn`,
        body: { reasonCode: 'not_in_room' },
      },
      {
        method: 'POST',
        path: `${block}/learners/${f.absentEnrollmentId}/manual-mark`,
        body: { reasonCode: 'no_phone', idDocumentType: 'nric' },
      },
    ]
    // the owner instructs this class, so the four routes are theirs
    for (const route of instructorRoutes) {
      const res = await t.api(route.method, route.path, {
        token: await signIn('owner@example.com'),
        body: route.body,
      })
      expect(res.status, `${route.method} ${route.path}`).toBe(200)
    }
    // the writer does not, so the class is not found for them at all
    const writer = await signIn('writer@example.com')
    for (const route of [
      { method: 'GET', path: base },
      { method: 'GET', path: `${block}/roster` },
      { method: 'GET', path: `${base}/plan` },
      { method: 'GET', path: `${base}/joining-details` },
      ...instructorRoutes,
    ]) {
      const res = await t.api(route.method, route.path, { token: writer, body: route.body })
      expect(res.status, `${route.method} ${route.path}`).toBe(404)
    }
  })

  it('refuses every edit of a live and of an archived course, whoever makes it', async () => {
    const edits = ROUTES.filter(
      (route) =>
        (route.capability === 'course.editDraft' && !/\/(lock|draft)$/.test(route.pattern)) ||
        route.capability === 'course.setPrice',
    )
    expect(edits).toHaveLength(14)
    for (const status of ['live', 'archived'] as const) {
      const f = await fixture(approved, status)
      const before = await t.db.query.courses.findFirst({
        where: { id: f.courseId },
        with: { lessons: { with: { artefacts: { with: { quiz: true } }, prerequisites: true } } },
      })
      for (const email of ['owner@example.com', 'writer@example.com', 'root@example.com'])
        for (const route of edits) {
          if (route.capability === 'course.setPrice' && email !== 'owner@example.com') continue
          const res = await t.api(route.method, `/api/teach/profiles/${approved}${route.path(f)}`, {
            token: await signIn(email),
            body: route.body?.(f),
          })
          const where = `${email} ${label(route)} on a ${status} course`
          expect(res.status, where).toBe(409)
          expect(res.body.error.code, where).toBe(`course_${status}`)
        }
      expect(
        await t.db.query.courses.findFirst({
          where: { id: f.courseId },
          with: { lessons: { with: { artefacts: { with: { quiz: true } }, prerequisites: true } } },
        }),
      ).toEqual(before)
    }
  })
})
