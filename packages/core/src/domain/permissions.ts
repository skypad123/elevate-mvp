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
  'course.setPrice',
  // Every move between draft, live and archived (ADR 021).
  'course.publish',
  'course.delete',
  'media.upload',
  // What the actor's courses and classes sold (ADR 029): an admin sees that of the ones they were given.
  'earnings.read',
  // The organisation's money as a whole: payouts, held money, debts, Stripe's state, the fee rate.
  'payouts.read',
  'members.read',
  // Inviting people, removing them, and choosing their role, courses and classes.
  'members.manage',
  // Making someone a superadmin, or taking that away.
  'members.manageSuperadmins',
  // Who can open a course, on the course's own page.
  'course.people',
  'stripe.links',
  // Scheduled classes. `attendance.take` also needs the actor to be the class's assigned
  // instructor; the API checks that separately.
  'class.read',
  'class.manage',
  'attendance.read',
  'attendance.take',
  'attendance.review',
  // Selling classes: a discretionary refund of a seat spends the profile's money, so a standard
  // member does not hold it.
  'class.refund',
  // The organisation's plan, and what it uses of it (ADR 018).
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

/**
 * Who someone is in an organisation (ADR 029). The owner and superadmins have everything in it. An
 * admin runs, and a member edits, the courses they were given; `can` says what a role may do, and
 * the API says to which courses and classes. `superadmin` has nothing to do with Elevate's own
 * `super_admin`, who acts inside Teach as `staff` and is never stored on a profile.
 */
export type ActorRole = 'owner' | 'superadmin' | 'admin' | 'member' | 'staff'
/** The roles a user can hold on a profile. */
export type ProfileRole = Exclude<ActorRole, 'staff'>

export type Actor = {
  role: ActorRole
  profileStatus: ProfileStatus
}

const ALL: readonly Capability[] = CAPABILITIES

/** What only the owner does: bank details and choosing superadmins. So is accepting the terms. */
const OWNER_ONLY: ReadonlySet<Capability> = new Set<Capability>([
  'stripe.links',
  'members.manageSuperadmins',
])
const SUPERADMIN: readonly Capability[] = ALL.filter((capability) => !OWNER_ONLY.has(capability))

/** What belongs to the organisation and not to a course or class of it. */
const NOT_ADMIN: ReadonlySet<Capability> = new Set<Capability>([
  'profile.edit',
  'payouts.read',
  'members.read',
  'members.manage',
  'plan.read',
  'plan.manage',
  'media.delete',
])
const ADMIN: readonly Capability[] = SUPERADMIN.filter((capability) => !NOT_ADMIN.has(capability))

/** A standard member. They reach a class only by teaching it. */
const MEMBER: readonly Capability[] = [
  'profile.read',
  'course.editDraft',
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
  'media.upload',
  'earnings.read',
  'payouts.read',
  'members.read',
  'course.people',
  'class.read',
  'attendance.read',
  'plan.read',
]

const TABLE: Record<ActorRole, ReadonlySet<Capability>> = {
  owner: new Set(ALL),
  superadmin: new Set(SUPERADMIN),
  admin: new Set(ADMIN),
  member: new Set(MEMBER),
  staff: new Set(STAFF),
}

/**
 * The most that the owner and members of a closed profile get. A role never gains from this: a
 * member cannot edit the profile when it is open, so not while it is closed either.
 */
const CLOSED: ReadonlySet<Capability> = new Set<Capability>([
  'profile.read',
  'profile.edit',
  'payouts.read',
])

export function can(actor: Actor, capability: Capability): boolean {
  const granted = TABLE[actor.role].has(capability)
  if (actor.profileStatus !== 'approved' && actor.role !== 'staff') {
    return granted && CLOSED.has(capability)
  }
  return granted
}
