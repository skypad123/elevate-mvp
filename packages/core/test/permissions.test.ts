import { describe, expect, it } from 'vitest'
import { type Actor, type ActorRole, CAPABILITIES, type Capability, can } from '../src'

/**
 * The role table, written out. It is the security boundary for Teach, so it is repeated here in
 * full: a change to the rules has to change this table too.
 *
 * Columns: owner, superadmin, admin, member, staff. Which courses and classes a role acts on is not
 * here: it is what each person was given (ADR 029).
 */
const EXPECTED: Record<
  Capability,
  [owner: boolean, superadmin: boolean, admin: boolean, member: boolean, staff: boolean]
> = {
  'profile.read': [true, true, true, true, true],
  'profile.edit': [true, true, false, false, true],
  'course.create': [true, true, true, false, false],
  'course.editDraft': [true, true, true, true, true],
  'course.setPrice': [true, true, true, false, false],
  'course.publish': [true, true, true, false, false],
  'course.delete': [true, true, true, false, false],
  'media.upload': [true, true, true, true, true],
  'earnings.read': [true, true, true, false, true],
  'payouts.read': [true, true, false, false, true],
  'members.read': [true, true, false, false, true],
  'members.manage': [true, true, false, false, false],
  'members.manageSuperadmins': [true, false, false, false, false],
  'course.people': [true, true, true, false, true],
  'stripe.links': [true, false, false, false, false],
  'class.read': [true, true, true, true, true],
  'class.manage': [true, true, true, false, false],
  'attendance.read': [true, true, true, false, true],
  'attendance.take': [true, true, true, true, false],
  'attendance.review': [true, true, true, false, false],
  'class.refund': [true, true, true, false, false],
  'plan.read': [true, true, false, false, true],
  'plan.manage': [true, true, false, false, false],
  'media.delete': [true, true, false, false, false],
}

const ROLES: ActorRole[] = ['owner', 'superadmin', 'admin', 'member', 'staff']

function actor(role: ActorRole, overrides: Partial<Actor> = {}): Actor {
  return { role, profileStatus: 'approved', ...overrides }
}

describe('can', () => {
  it('has an expected row for every capability', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...CAPABILITIES].sort())
  })

  for (const [index, role] of ROLES.entries()) {
    it(`matches the table for ${role} in an open organisation`, () => {
      for (const capability of CAPABILITIES)
        expect(can(actor(role), capability), `${role} ${capability}`).toBe(
          EXPECTED[capability][index],
        )
    })
  }

  it('keeps bank details and choosing superadmins with the owner alone', () => {
    for (const role of ROLES)
      for (const capability of ['stripe.links', 'members.manageSuperadmins'] as const)
        expect(can(actor(role), capability), `${role} ${capability}`).toBe(role === 'owner')
  })

  it('lets the owner and members at most read and edit an organisation that is closed', () => {
    for (const profileStatus of ['applied', 'rejected'] as const)
      for (const [index, role] of (['owner', 'superadmin', 'admin', 'member'] as const).entries())
        for (const capability of CAPABILITIES) {
          const open = ['profile.read', 'profile.edit', 'payouts.read'].includes(capability)
          // Never more than the role has in an open one: a member still cannot edit it.
          expect(
            can(actor(role, { profileStatus }), capability),
            `${role} ${profileStatus} ${capability}`,
          ).toBe(open && EXPECTED[capability][index])
        }
  })

  it('gives staff the same row whatever the status', () => {
    for (const profileStatus of ['applied', 'approved', 'rejected'] as const)
      for (const capability of CAPABILITIES)
        expect(can(actor('staff', { profileStatus }), capability), capability).toBe(
          EXPECTED[capability][4],
        )
  })

  it('grants no class or attendance capability in a closed organisation, except to staff', () => {
    const classCapabilities = CAPABILITIES.filter(
      (capability) => capability.startsWith('class.') || capability.startsWith('attendance.'),
    )
    expect(classCapabilities).toHaveLength(6)
    for (const profileStatus of ['applied', 'rejected'] as const)
      for (const role of ['owner', 'superadmin', 'admin', 'member'] as const)
        for (const capability of classCapabilities)
          expect(
            can(actor(role, { profileStatus }), capability),
            `${role} ${profileStatus} ${capability}`,
          ).toBe(false)
  })

  it('never lets staff touch money, publishing, membership, the plan, files or attendance', () => {
    const forbidden: Capability[] = [
      'course.create',
      'course.setPrice',
      'course.publish',
      'course.delete',
      'members.manage',
      'members.manageSuperadmins',
      'plan.manage',
      'media.delete',
      'stripe.links',
      'class.manage',
      'class.refund',
      'attendance.take',
      'attendance.review',
    ]
    for (const capability of forbidden)
      expect(can(actor('staff'), capability), capability).toBe(false)
  })
})
