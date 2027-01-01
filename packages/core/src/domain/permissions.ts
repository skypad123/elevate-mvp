/**
 * Who may do what on a teaching profile. Pure rules, shared by the API (which enforces them) and
 * the Teach portal (which hides what the API would refuse).
 *
 * A request is first resolved to an actor: the profile's owner, a member with a role, or platform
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
] as const
export type Capability = (typeof CAPABILITIES)[number]

export type ProfileType = 'personal' | 'corporate'
/**
 * `approved` is an open profile: its site is up and it can teach. A profile is created open (ADR
 * 017). The other two are from when Support decided, and mean closed; the owner opens such a
 * profile by sending its form again.
 */
export type ProfileStatus = 'applied' | 'approved' | 'rejected'

/** `staff` is a `super_admin` acting inside Teach; it is never stored on a profile. */
export type ActorRole = 'owner' | 'manager' | 'writer' | 'staff'
/** The roles a user can hold on a profile. */
export type ProfileRole = Exclude<ActorRole, 'staff'>

export type Actor = {
  role: ActorRole
  profileType: ProfileType
  profileStatus: ProfileStatus
}

const ALL: readonly Capability[] = CAPABILITIES

/** Everything except the two things only an owner does: Stripe links and choosing managers. */
const MANAGER: readonly Capability[] = ALL.filter(
  (capability) => capability !== 'stripe.links' && capability !== 'members.manageManagers',
)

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
 * Staff fix content and can read the profile, its members, its earnings, its classes and their
 * attendance. Money, publishing, membership and taking attendance stay with the teacher.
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
]

const NONE: readonly Capability[] = []

const TABLE: Record<ActorRole, Record<ProfileType, ReadonlySet<Capability>>> = {
  owner: { personal: new Set(ALL), corporate: new Set(ALL) },
  // Managers exist only on corporate profiles.
  manager: { personal: new Set(NONE), corporate: new Set(MANAGER) },
  writer: { personal: new Set(WRITER), corporate: new Set(WRITER) },
  staff: { personal: new Set(STAFF), corporate: new Set(STAFF) },
}

/**
 * The most that the owner and members of a closed profile get. A role never gains from this: a
 * writer cannot edit the profile when it is open, so not while it is closed either.
 */
const CLOSED: ReadonlySet<Capability> = new Set<Capability>(['profile.read', 'profile.edit'])

export function can(actor: Actor, capability: Capability): boolean {
  const granted = TABLE[actor.role][actor.profileType].has(capability)
  if (actor.profileStatus !== 'approved' && actor.role !== 'staff') {
    return granted && CLOSED.has(capability)
  }
  return granted
}
