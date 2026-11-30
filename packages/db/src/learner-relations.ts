import { defineRelations } from 'drizzle-orm'
import { userRoles, users } from './schema/auth'
import { selfPacedEnrollments } from './schema/commerce'
import {
  courses,
  liveArtefacts,
  liveLessonPrerequisites,
  liveLessons,
  liveQuizzes,
} from './schema/courses'
import { artefactProgress, certificates, quizAttempts } from './schema/learning'
import { mediaAssets } from './schema/media'
import { profiles } from './schema/profiles'

/**
 * The relations learner-facing code reads through. Course content is reachable only by the four
 * views (`live_lessons`, `live_artefacts`, `live_quizzes`, `live_lesson_prerequisites`), which
 * leave out a writer's draft rows, so a client built from this set cannot return a draft.
 * Its `enrollments` is the `self_paced_enrollments` view, which leaves out class enrollments, so
 * a read through it cannot return one either (docs/designs/scheduled-classes-attendance.md).
 *
 * The content keys are named `live…` on purpose: they differ from the raw relations' keys
 * (`lessons`, `artefacts`, `quiz`, `prerequisites`), which is how `schema-guard.test.ts` tells a
 * learner read from a raw one.
 *
 * A class seat is never read through this set. The class services (`class-access.service.ts`,
 * `class-learning.service.ts`, `class-certificates.service.ts`) read the seat through the full
 * client and the course's live lessons through this one
 * (docs/designs/scheduled-classes-materials.md, D17). `certificates` has class columns, which are
 * null on every row this client reaches through an enrollment.
 */
const tables = {
  users,
  userRoles,
  profiles,
  mediaAssets,
  courses,
  liveLessons,
  liveArtefacts,
  liveQuizzes,
  liveLessonPrerequisites,
  // The view of self-paced enrollments, under the table's key: learner code reads `enrollments`
  // and never sees a class enrollment.
  enrollments: selfPacedEnrollments,
  artefactProgress,
  quizAttempts,
  certificates,
}

export const learnerRelations = defineRelations(tables, (r) => ({
  users: {
    roles: r.many.userRoles({ from: r.users.id, to: r.userRoles.userId }),
  },
  profiles: {
    owner: r.one.users({ from: r.profiles.ownerUserId, to: r.users.id, optional: false }),
    avatar: r.one.mediaAssets({ from: r.profiles.avatarMediaId, to: r.mediaAssets.id }),
  },
  courses: {
    profile: r.one.profiles({ from: r.courses.profileId, to: r.profiles.id, optional: false }),
    thumbnail: r.one.mediaAssets({ from: r.courses.thumbnailMediaId, to: r.mediaAssets.id }),
    liveLessons: r.many.liveLessons({ from: r.courses.id, to: r.liveLessons.courseId }),
  },
  liveLessons: {
    liveArtefacts: r.many.liveArtefacts({ from: r.liveLessons.id, to: r.liveArtefacts.lessonId }),
    /** The edges where this lesson is the one that has the prerequisite. */
    livePrerequisites: r.many.liveLessonPrerequisites({
      from: r.liveLessons.id,
      to: r.liveLessonPrerequisites.lessonId,
    }),
  },
  liveArtefacts: {
    media: r.one.mediaAssets({ from: r.liveArtefacts.mediaAssetId, to: r.mediaAssets.id }),
    liveQuiz: r.one.liveQuizzes({ from: r.liveArtefacts.id, to: r.liveQuizzes.artefactId }),
  },
  enrollments: {
    user: r.one.users({ from: r.enrollments.userId, to: r.users.id, optional: false }),
    course: r.one.courses({ from: r.enrollments.courseId, to: r.courses.id, optional: false }),
    progress: r.many.artefactProgress({
      from: r.enrollments.id,
      to: r.artefactProgress.enrollmentId,
    }),
    attempts: r.many.quizAttempts({ from: r.enrollments.id, to: r.quizAttempts.enrollmentId }),
    certificate: r.one.certificates({ from: r.enrollments.id, to: r.certificates.enrollmentId }),
  },
}))
