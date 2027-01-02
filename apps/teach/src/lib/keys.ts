/**
 * Query keys. Every key carries the profile, so two profiles a user belongs to never share a
 * cache entry.
 */
export const teachKeys = {
  profile: (profileId: string) => ['teach', profileId, 'profile'] as const,
  dashboard: (profileId: string) => ['teach', profileId, 'dashboard'] as const,
  stripe: (profileId: string) => ['teach', profileId, 'stripe'] as const,
  earnings: (profileId: string) => ['teach', profileId, 'earnings'] as const,
  courseEarnings: (profileId: string, courseId: string) =>
    ['teach', profileId, 'earnings', 'course', courseId] as const,
  reconciliation: (profileId: string) => ['teach', profileId, 'earnings', 'reconcile'] as const,
  plan: (profileId: string) => ['teach', profileId, 'plan'] as const,
  files: (profileId: string) => ['teach', profileId, 'files'] as const,
  members: (profileId: string) => ['teach', profileId, 'members'] as const,
  /** Who can be chosen to teach a class. */
  instructors: (profileId: string) => ['teach', profileId, 'instructors'] as const,
  /** Who can open one course. Under `members`, so that it goes when someone's courses change. */
  coursePeople: (profileId: string, courseId: string) =>
    ['teach', profileId, 'members', 'course', courseId] as const,
}

export const courseKeys = {
  list: (profileId: string) => ['teach', profileId, 'courses'] as const,
  /** Every view of every course below. */
  all: (profileId: string) => ['teach', profileId, 'course'] as const,
  detail: (profileId: string, courseId: string) =>
    ['teach', profileId, 'course', courseId] as const,
  /** What learners have, beside a draft. Under `detail`, so it goes with it. */
  published: (profileId: string, courseId: string) =>
    ['teach', profileId, 'course', courseId, 'published'] as const,
  /** What publishing the draft would change. */
  changes: (profileId: string, courseId: string) =>
    ['teach', profileId, 'course', courseId, 'changes'] as const,
}

/** Class templates. A template's plan is under its own key, and both go with `all`. */
export const templateKeys = {
  all: (profileId: string) => ['teach', profileId, 'class-templates'] as const,
  list: (profileId: string) => ['teach', profileId, 'class-templates', 'list'] as const,
  detail: (profileId: string, id: string) => ['teach', profileId, 'class-templates', id] as const,
  plan: (profileId: string, id: string) =>
    ['teach', profileId, 'class-templates', id, 'plan'] as const,
}

/** Scheduled classes. Everything under one class starts with `detail`, so it can go at once. */
export const classKeys = {
  list: (profileId: string) => ['teach', profileId, 'classes'] as const,
  detail: (profileId: string, id: string) => ['teach', profileId, 'class', id] as const,
  roster: (profileId: string, id: string, blockId: string) =>
    ['teach', profileId, 'class', id, 'block', blockId, 'roster'] as const,
  codes: (profileId: string, id: string, blockId: string) =>
    ['teach', profileId, 'class', id, 'block', blockId, 'codes'] as const,
  disputes: (profileId: string, id: string) =>
    ['teach', profileId, 'class', id, 'disputes'] as const,
  /** The seats bought in a class, with their money and refunds. */
  seats: (profileId: string, id: string) => ['teach', profileId, 'class', id, 'seats'] as const,
  /** The class's plan: its lessons by set, and its files. */
  plan: (profileId: string, id: string) => ['teach', profileId, 'class', id, 'plan'] as const,
  /** A remote class's joining link and note. */
  joining: (profileId: string, id: string) =>
    ['teach', profileId, 'class', id, 'joining-details'] as const,
  /** The classes one learner of this class can be moved to. */
  moveTargets: (profileId: string, id: string, enrollmentId: string) =>
    ['teach', profileId, 'class', id, 'move-targets', enrollmentId] as const,
  /** The profile's class-sales status: opted in, switching, leaving. */
  sales: (profileId: string) => ['teach', profileId, 'class-sales'] as const,
}
