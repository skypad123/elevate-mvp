/**
 * Who may do what in an organisation (a row of `profiles`; ADR 018). Pure rules, shared by the API (which enforces them) and
 * the Teach portal (which hides what the API would refuse).
 *
 * A request is first resolved to an actor: the organisation's owner, a member with a role, or platform
 * staff. Every guarded Teach action then asks `can(actor, capability)`.
 */

export const CAPABILITIES = [
  'profile.read',
  'profile.edit',
  'course.create',
  'course.editDraft',
  'course.editLive',
  'course.proposeLiveEdit',
  'course.setPrice',
  'course.publish',
  'course.delete',
  'changeSet.review',
  'media.upload',
  'earnings.read',
  'members.read',
  'members.manageWriters',
  'members.manageManagers',
  'stripe.links',
  // Scheduled classes. `attendance.take` also needs the actor to be the class's assigned
  // instructor; the API checks that separately.
  'class.read',
  'class.manage',
  'attendance.read',
  'attendance.take',
  'attendance.review',
  // Selling classes: a discretionary refund of a seat spends the profile's money, so only the
  // owner and managers hold it.
  'class.refund',
  // The organisation's plan, and what it uses of it (ADR 018). Choosing a plan is the owner's.
  'plan.read',
  'plan.manage',
  // Deleting a file that nothing uses, which frees storage for good.
  'media.delete',
] as const
export type Capability = (typeof CAPABILITIES)[number]

/**
 * `approved` is an open organisation: its site is up and it can teach. It is created open (ADR
 * 017). The other two are from when Support decided, and mean closed; the owner opens such an
 * organisation by sending its form again.
 */
export type ProfileStatus = 'applied' | 'approved' | 'rejected'

/** `staff` is a `super_admin` acting inside Teach; it is never stored on a profile. */
export type ActorRole = 'owner' | 'manager' | 'writer' | 'staff'
/** The roles a user can hold on a profile. */
export type ProfileRole = Exclude<ActorRole, 'staff'>

export type Actor = {
  role: ActorRole
  profileStatus: ProfileStatus
}

const ALL: readonly Capability[] = CAPABILITIES

/** What only an owner does: Stripe links, choosing managers and choosing the plan. */
const OWNER_ONLY: ReadonlySet<Capability> = new Set<Capability>([
  'stripe.links',
  'members.manageManagers',
  'plan.manage',
])
const MANAGER: readonly Capability[] = ALL.filter((capability) => !OWNER_ONLY.has(capability))

const WRITER: readonly Capability[] = [
  'profile.read',
  'course.create',
  'course.editDraft',
  'course.proposeLiveEdit',
  'media.upload',
  'class.read',
  'attendance.take',
]

/**
 * Staff fix content and can read the profile, its members, its earnings, its plan, its classes
 * and their attendance. Money, publishing, membership and taking attendance stay with the teacher.
 */
const STAFF: readonly Capability[] = [
  'profile.read',
  'profile.edit',
  'course.editDraft',
  'course.editLive',
  'media.upload',
  'earnings.read',
  'members.read',
  'class.read',
  'attendance.read',
  'plan.read',
]

const TABLE: Record<ActorRole, ReadonlySet<Capability>> = {
  owner: new Set(ALL),
  manager: new Set(MANAGER),
  writer: new Set(WRITER),
  staff: new Set(STAFF),
}

/**
 * The most that the owner and members of a closed profile get. A role never gains from this: a
 * writer cannot edit the profile when it is open, so not while it is closed either.
 */
const CLOSED: ReadonlySet<Capability> = new Set<Capability>(['profile.read', 'profile.edit'])

export function can(actor: Actor, capability: Capability): boolean {
  const granted = TABLE[actor.role].has(capability)
  if (actor.profileStatus !== 'approved' && actor.role !== 'staff') {
    return granted && CLOSED.has(capability)
  }
  return granted
}
