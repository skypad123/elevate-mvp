import { defineRelations } from 'drizzle-orm'
import { identities, magicLinks, sessions, userRoles, users } from './auth'
import { classFiles, classJoiningDetails, classPlanLessons } from './class-materials'
import {
  classTemplateCourses,
  classTemplateFiles,
  classTemplateLessons,
  classTemplateSessions,
  classTemplates,
} from './class-templates'
import {
  attendanceEventLocations,
  attendanceEvents,
  classBlocks,
  classCourses,
  classes,
} from './classes'
import { enrollments, payments, promoCodes, refunds } from './commerce'
import {
  artefacts,
  courseChangeSets,
  courseDraftLocks,
  courseReleases,
  courses,
  lessonPrerequisites,
  lessons,
  quizzes,
} from './courses'
import { artefactProgress, certificates, quizAttempts } from './learning'
import { mediaAssets } from './media'
import { memberClasses, memberCourses } from './member-access'
import { classCancellations, payoutAdjustments, payoutRuns, payouts, seatRefunds } from './payouts'
import { plans, subscriptions } from './plans'
import {
  legalEntities,
  payoutAccounts,
  profileInvitations,
  profileMemberships,
  profiles,
  termsAcceptances,
} from './profiles'
import { analyticsEvents, auditLog, webhookEvents } from './system'

/**
 * Every table, keyed by the name services use in `db.query.<name>`. Listed here rather than taken
 * from `./index`, which re-exports this file.
 */
const tables = {
  users,
  identities,
  sessions,
  magicLinks,
  userRoles,
  profiles,
  termsAcceptances,
  legalEntities,
  payoutAccounts,
  profileMemberships,
  memberCourses,
  memberClasses,
  profileInvitations,
  plans,
  subscriptions,
  mediaAssets,
  courses,
  courseChangeSets,
  courseDraftLocks,
  courseReleases,
  lessons,
  lessonPrerequisites,
  artefacts,
  quizzes,
  promoCodes,
  enrollments,
  payments,
  refunds,
  artefactProgress,
  quizAttempts,
  certificates,
  classes,
  classCourses,
  classBlocks,
  attendanceEvents,
  attendanceEventLocations,
  classPlanLessons,
  classFiles,
  classJoiningDetails,
  classTemplates,
  classTemplateSessions,
  classTemplateCourses,
  classTemplateLessons,
  classTemplateFiles,
  seatRefunds,
  classCancellations,
  payoutRuns,
  payouts,
  payoutAdjustments,
  webhookEvents,
  auditLog,
  analyticsEvents,
}

/**
 * Relations for `db.query`. Each one names its own columns (`from` → `to`), so two relations
 * between the same pair of tables never depend on a matching name. `optional: false` marks a
 * foreign key that is NOT NULL: the related row always exists, so its type has no `null`.
 */
export const relations = defineRelations(tables, (r) => ({
  users: {
    identities: r.many.identities({ from: r.users.id, to: r.identities.userId }),
    sessions: r.many.sessions({ from: r.users.id, to: r.sessions.userId }),
    roles: r.many.userRoles({ from: r.users.id, to: r.userRoles.userId }),
    ownedProfiles: r.many.profiles({ from: r.users.id, to: r.profiles.ownerUserId }),
    /** The profiles this user is a manager or writer of. */
    memberships: r.many.profileMemberships({
      from: r.users.id,
      to: r.profileMemberships.userId,
    }),
    enrollments: r.many.enrollments({ from: r.users.id, to: r.enrollments.userId }),
  },
  identities: {
    user: r.one.users({ from: r.identities.userId, to: r.users.id, optional: false }),
  },
  sessions: {
    user: r.one.users({ from: r.sessions.userId, to: r.users.id, optional: false }),
  },
  userRoles: {
    user: r.one.users({ from: r.userRoles.userId, to: r.users.id, optional: false }),
  },
  profiles: {
    owner: r.one.users({ from: r.profiles.ownerUserId, to: r.users.id, optional: false }),
    courses: r.many.courses({ from: r.profiles.id, to: r.courses.profileId }),
    /** At most one for now; a profile with none cannot be paid. */
    payoutAccount: r.one.payoutAccounts({ from: r.profiles.id, to: r.payoutAccounts.profileId }),
    avatar: r.one.mediaAssets({ from: r.profiles.avatarMediaId, to: r.mediaAssets.id }),
    logo: r.one.mediaAssets({ from: r.profiles.logoMediaId, to: r.mediaAssets.id }),
    teachingSample: r.one.mediaAssets({
      from: r.profiles.teachingSampleMediaId,
      to: r.mediaAssets.id,
    }),
    memberships: r.many.profileMemberships({
      from: r.profiles.id,
      to: r.profileMemberships.profileId,
    }),
    invitations: r.many.profileInvitations({
      from: r.profiles.id,
      to: r.profileInvitations.profileId,
    }),
    /** Every plan it has been on; the one with no `endedAt` is its plan now. */
    subscriptions: r.many.subscriptions({ from: r.profiles.id, to: r.subscriptions.profileId }),
    /** The company it is paid as, when it is one. */
    legalEntity: r.one.legalEntities({
      from: r.profiles.legalEntityId,
      to: r.legalEntities.id,
    }),
  },
  plans: {
    /** The organisation a custom plan is for. */
    profile: r.one.profiles({ from: r.plans.profileId, to: r.profiles.id }),
    subscriptions: r.many.subscriptions({ from: r.plans.id, to: r.subscriptions.planId }),
  },
  subscriptions: {
    profile: r.one.profiles({
      from: r.subscriptions.profileId,
      to: r.profiles.id,
      optional: false,
    }),
    plan: r.one.plans({ from: r.subscriptions.planId, to: r.plans.id, optional: false }),
    starter: r.one.users({ from: r.subscriptions.startedBy, to: r.users.id }),
  },
  legalEntities: {
    profile: r.one.profiles({ from: r.legalEntities.id, to: r.profiles.legalEntityId }),
    registryDocument: r.one.mediaAssets({
      from: r.legalEntities.registryDocumentMediaId,
      to: r.mediaAssets.id,
    }),
    checker: r.one.users({ from: r.legalEntities.checkedBy, to: r.users.id }),
  },
  profileMemberships: {
    profile: r.one.profiles({
      from: r.profileMemberships.profileId,
      to: r.profiles.id,
      optional: false,
    }),
    user: r.one.users({ from: r.profileMemberships.userId, to: r.users.id, optional: false }),
    adder: r.one.users({ from: r.profileMemberships.addedBy, to: r.users.id }),
    courses: r.many.memberCourses({
      from: [r.profileMemberships.profileId, r.profileMemberships.userId],
      to: [r.memberCourses.profileId, r.memberCourses.userId],
    }),
    classes: r.many.memberClasses({
      from: [r.profileMemberships.profileId, r.profileMemberships.userId],
      to: [r.memberClasses.profileId, r.memberClasses.userId],
    }),
  },
  profileInvitations: {
    profile: r.one.profiles({
      from: r.profileInvitations.profileId,
      to: r.profiles.id,
      optional: false,
    }),
    inviter: r.one.users({ from: r.profileInvitations.invitedBy, to: r.users.id }),
    accepter: r.one.users({ from: r.profileInvitations.acceptedBy, to: r.users.id }),
  },
  payoutAccounts: {
    profile: r.one.profiles({
      from: r.payoutAccounts.profileId,
      to: r.profiles.id,
      optional: false,
    }),
    nameVerifier: r.one.users({ from: r.payoutAccounts.nameVerifiedBy, to: r.users.id }),
  },
  mediaAssets: {
    uploader: r.one.users({ from: r.mediaAssets.uploaderId, to: r.users.id }),
    profile: r.one.profiles({ from: r.mediaAssets.profileId, to: r.profiles.id }),
  },
  courses: {
    profile: r.one.profiles({ from: r.courses.profileId, to: r.profiles.id, optional: false }),
    thumbnail: r.one.mediaAssets({ from: r.courses.thumbnailMediaId, to: r.mediaAssets.id }),
    /** Published and draft rows alike: filter on `changeSetId` to pick one. */
    lessons: r.many.lessons({ from: r.courses.id, to: r.lessons.courseId }),
    changeSets: r.many.courseChangeSets({ from: r.courses.id, to: r.courseChangeSets.courseId }),
    releases: r.many.courseReleases({ from: r.courses.id, to: r.courseReleases.courseId }),
    enrollments: r.many.enrollments({ from: r.courses.id, to: r.enrollments.courseId }),
    payments: r.many.payments({ from: r.courses.id, to: r.payments.courseId }),
  },
  courseDraftLocks: {
    user: r.one.users({
      from: r.courseDraftLocks.userId,
      to: r.users.id,
      optional: false,
    }),
  },
  courseReleases: {
    publisher: r.one.users({ from: r.courseReleases.publishedBy, to: r.users.id }),
  },
  courseChangeSets: {
    course: r.one.courses({
      from: r.courseChangeSets.courseId,
      to: r.courses.id,
      optional: false,
    }),
    opener: r.one.users({ from: r.courseChangeSets.openedBy, to: r.users.id }),
  },
  lessons: {
    course: r.one.courses({ from: r.lessons.courseId, to: r.courses.id, optional: false }),
    artefacts: r.many.artefacts({ from: r.lessons.id, to: r.artefacts.lessonId }),
    /** The edges where this lesson is the one that has the prerequisite. */
    prerequisites: r.many.lessonPrerequisites({
      from: r.lessons.id,
      to: r.lessonPrerequisites.lessonId,
    }),
  },
  lessonPrerequisites: {
    lesson: r.one.lessons({
      from: r.lessonPrerequisites.lessonId,
      to: r.lessons.id,
      optional: false,
    }),
    prerequisite: r.one.lessons({
      from: r.lessonPrerequisites.prerequisiteLessonId,
      to: r.lessons.id,
      optional: false,
    }),
  },
  artefacts: {
    lesson: r.one.lessons({ from: r.artefacts.lessonId, to: r.lessons.id, optional: false }),
    media: r.one.mediaAssets({ from: r.artefacts.mediaAssetId, to: r.mediaAssets.id }),
    quiz: r.one.quizzes({ from: r.artefacts.id, to: r.quizzes.artefactId }),
  },
  quizzes: {
    artefact: r.one.artefacts({ from: r.quizzes.artefactId, to: r.artefacts.id, optional: false }),
    attempts: r.many.quizAttempts({ from: r.quizzes.id, to: r.quizAttempts.quizId }),
  },
  promoCodes: {
    course: r.one.courses({ from: r.promoCodes.courseId, to: r.courses.id }),
  },
  enrollments: {
    user: r.one.users({ from: r.enrollments.userId, to: r.users.id, optional: false }),
    /** Null for a class enrollment. */
    course: r.one.courses({ from: r.enrollments.courseId, to: r.courses.id }),
    promoCode: r.one.promoCodes({ from: r.enrollments.promoCodeId, to: r.promoCodes.id }),
    progress: r.many.artefactProgress({
      from: r.enrollments.id,
      to: r.artefactProgress.enrollmentId,
    }),
    attempts: r.many.quizAttempts({ from: r.enrollments.id, to: r.quizAttempts.enrollmentId }),
    payments: r.many.payments({ from: r.enrollments.id, to: r.payments.enrollmentId }),
    certificate: r.one.certificates({ from: r.enrollments.id, to: r.certificates.enrollmentId }),
    /** Null for a self-paced enrollment. */
    class: r.one.classes({ from: r.enrollments.classId, to: r.classes.id }),
    attendanceEvents: r.many.attendanceEvents({
      from: r.enrollments.id,
      to: r.attendanceEvents.enrollmentId,
    }),
  },
  payments: {
    enrollment: r.one.enrollments({
      from: r.payments.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    /** Null for a class sale. */
    course: r.one.courses({ from: r.payments.courseId, to: r.courses.id }),
    user: r.one.users({ from: r.payments.userId, to: r.users.id, optional: false }),
    profile: r.one.profiles({ from: r.payments.profileId, to: r.profiles.id, optional: false }),
    payoutAccount: r.one.payoutAccounts({
      from: r.payments.payoutAccountId,
      to: r.payoutAccounts.id,
      optional: false,
    }),
    promoCode: r.one.promoCodes({ from: r.payments.promoCodeId, to: r.promoCodes.id }),
    refunds: r.many.refunds({ from: r.payments.id, to: r.refunds.paymentId }),
    /** Null for a self-paced payment. */
    class: r.one.classes({ from: r.payments.classId, to: r.classes.id }),
    releaseRun: r.one.payoutRuns({ from: r.payments.releasedRunId, to: r.payoutRuns.id }),
    /** The payout that paid this payment (decision R1's mark). */
    payout: r.one.payouts({ from: r.payments.payoutId, to: r.payouts.id }),
    seatRefunds: r.many.seatRefunds({ from: r.payments.id, to: r.seatRefunds.paymentId }),
  },
  refunds: {
    payment: r.one.payments({ from: r.refunds.paymentId, to: r.payments.id, optional: false }),
    /** Set when the release job made this refund for a seat refund row. */
    seatRefund: r.one.seatRefunds({ from: r.refunds.seatRefundId, to: r.seatRefunds.id }),
  },
  artefactProgress: {
    enrollment: r.one.enrollments({
      from: r.artefactProgress.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    artefact: r.one.artefacts({
      from: r.artefactProgress.artefactId,
      to: r.artefacts.id,
      optional: false,
    }),
  },
  quizAttempts: {
    enrollment: r.one.enrollments({
      from: r.quizAttempts.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    quiz: r.one.quizzes({ from: r.quizAttempts.quizId, to: r.quizzes.id, optional: false }),
  },
  certificates: {
    enrollment: r.one.enrollments({
      from: r.certificates.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    /** Null on a self-paced certificate. */
    class: r.one.classes({ from: r.certificates.classId, to: r.classes.id }),
  },
  classes: {
    profile: r.one.profiles({ from: r.classes.profileId, to: r.profiles.id, optional: false }),
    thumbnail: r.one.mediaAssets({ from: r.classes.thumbnailMediaId, to: r.mediaAssets.id }),
    /** The courses it is linked to, if any. */
    courses: r.many.classCourses({ from: r.classes.id, to: r.classCourses.classId }),
    instructor: r.one.users({
      from: r.classes.instructorUserId,
      to: r.users.id,
      optional: false,
    }),
    blocks: r.many.classBlocks({ from: r.classes.id, to: r.classBlocks.classId }),
    enrollments: r.many.enrollments({ from: r.classes.id, to: r.enrollments.classId }),
    cancellation: r.one.classCancellations({
      from: r.classes.id,
      to: r.classCancellations.classId,
    }),
    planLessons: r.many.classPlanLessons({ from: r.classes.id, to: r.classPlanLessons.classId }),
    files: r.many.classFiles({ from: r.classes.id, to: r.classFiles.classId }),
    // No relation to `classJoiningDetails`, on purpose: no `with: { ... }` on a class can load the
    // joining link. `ClassJoiningService` queries that table by `classId`.
  },
  classCourses: {
    class: r.one.classes({ from: r.classCourses.classId, to: r.classes.id, optional: false }),
    course: r.one.courses({ from: r.classCourses.courseId, to: r.courses.id, optional: false }),
  },
  classBlocks: {
    class: r.one.classes({ from: r.classBlocks.classId, to: r.classes.id, optional: false }),
    events: r.many.attendanceEvents({ from: r.classBlocks.id, to: r.attendanceEvents.blockId }),
    planLessons: r.many.classPlanLessons({
      from: r.classBlocks.id,
      to: r.classPlanLessons.blockId,
    }),
    files: r.many.classFiles({ from: r.classBlocks.id, to: r.classFiles.blockId }),
  },
  attendanceEvents: {
    class: r.one.classes({ from: r.attendanceEvents.classId, to: r.classes.id, optional: false }),
    block: r.one.classBlocks({
      from: r.attendanceEvents.blockId,
      to: r.classBlocks.id,
      optional: false,
    }),
    enrollment: r.one.enrollments({
      from: r.attendanceEvents.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    learner: r.one.users({
      from: r.attendanceEvents.learnerUserId,
      to: r.users.id,
      optional: false,
    }),
    actor: r.one.users({ from: r.attendanceEvents.actorUserId, to: r.users.id, optional: false }),
    /** Absent when no reading was sent, or once the coordinates are erased. */
    location: r.one.attendanceEventLocations({
      from: r.attendanceEvents.id,
      to: r.attendanceEventLocations.eventId,
    }),
  },
  classPlanLessons: {
    class: r.one.classes({
      from: r.classPlanLessons.classId,
      to: r.classes.id,
      optional: false,
    }),
    /** Null is "before the class". */
    block: r.one.classBlocks({ from: r.classPlanLessons.blockId, to: r.classBlocks.id }),
    // No relation to `lessons`, on purpose: readers match `lessonId` against the `live_lessons`
    // view, so a plan row cannot return a draft or raw lesson row.
  },
  classFiles: {
    class: r.one.classes({ from: r.classFiles.classId, to: r.classes.id, optional: false }),
    /** Null is "before the class". */
    block: r.one.classBlocks({ from: r.classFiles.blockId, to: r.classBlocks.id }),
    media: r.one.mediaAssets({
      from: r.classFiles.mediaAssetId,
      to: r.mediaAssets.id,
      optional: false,
    }),
  },
  classJoiningDetails: {
    class: r.one.classes({
      from: r.classJoiningDetails.classId,
      to: r.classes.id,
      optional: false,
    }),
  },
  classTemplates: {
    thumbnail: r.one.mediaAssets({
      from: r.classTemplates.thumbnailMediaId,
      to: r.mediaAssets.id,
    }),
    /** Null when nobody usually teaches it. */
    instructor: r.one.users({ from: r.classTemplates.instructorUserId, to: r.users.id }),
    sessions: r.many.classTemplateSessions({
      from: r.classTemplates.id,
      to: r.classTemplateSessions.templateId,
    }),
    files: r.many.classTemplateFiles({
      from: r.classTemplates.id,
      to: r.classTemplateFiles.templateId,
    }),
    /** The classes started from it. */
    classes: r.many.classes({ from: r.classTemplates.id, to: r.classes.templateId }),
  },
  classTemplateFiles: {
    media: r.one.mediaAssets({
      from: r.classTemplateFiles.mediaAssetId,
      to: r.mediaAssets.id,
      optional: false,
    }),
  },
  seatRefunds: {
    enrollment: r.one.enrollments({
      from: r.seatRefunds.enrollmentId,
      to: r.enrollments.id,
      optional: false,
    }),
    payment: r.one.payments({ from: r.seatRefunds.paymentId, to: r.payments.id, optional: false }),
    class: r.one.classes({ from: r.seatRefunds.classId, to: r.classes.id, optional: false }),
    cancellation: r.one.classCancellations({
      from: r.seatRefunds.cancellationId,
      to: r.classCancellations.id,
    }),
  },
  classCancellations: {
    class: r.one.classes({
      from: r.classCancellations.classId,
      to: r.classes.id,
      optional: false,
    }),
    seatRefunds: r.many.seatRefunds({
      from: r.classCancellations.id,
      to: r.seatRefunds.cancellationId,
    }),
  },
  payoutRuns: {
    payouts: r.many.payouts({ from: r.payoutRuns.id, to: r.payouts.runId }),
  },
  payouts: {
    run: r.one.payoutRuns({ from: r.payouts.runId, to: r.payoutRuns.id, optional: false }),
    payoutAccount: r.one.payoutAccounts({
      from: r.payouts.payoutAccountId,
      to: r.payoutAccounts.id,
      optional: false,
    }),
    payments: r.many.payments({ from: r.payouts.id, to: r.payments.payoutId }),
    adjustments: r.many.payoutAdjustments({
      from: r.payouts.id,
      to: r.payoutAdjustments.payoutId,
    }),
  },
  payoutAdjustments: {
    payoutAccount: r.one.payoutAccounts({
      from: r.payoutAdjustments.payoutAccountId,
      to: r.payoutAccounts.id,
      optional: false,
    }),
    payment: r.one.payments({ from: r.payoutAdjustments.paymentId, to: r.payments.id }),
    refund: r.one.refunds({ from: r.payoutAdjustments.refundId, to: r.refunds.id }),
    payout: r.one.payouts({ from: r.payoutAdjustments.payoutId, to: r.payouts.id }),
  },
}))
