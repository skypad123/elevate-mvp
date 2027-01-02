import {
  type ChangeMember,
  type CoursePeopleView,
  can,
  type InvitationAccepted,
  type InvitationPreview,
  type InvitationStatus,
  type InvitationView,
  type Invite,
  type MemberAccess,
  type MemberAccessView,
  type MembershipRole,
  type MembersView,
  nameIn,
} from '@elevate/core'
import { type InvitedAccess, schema as s } from '@elevate/db'
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { givenCourses } from '../lib/access'
import { type TeachingNamed, teachingName, teachingNameOnly } from '../lib/account-settings'
import { datedOnly } from '../lib/class-blocks'
import { hmacHex, randomToken } from '../lib/crypto'
import { errors } from '../lib/errors'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { recordAudit } from './audit.service'
import { dropDraftLocks, editingNow } from './draft-lock.service'
import { accessFor, accessView, namesOf, setAccess, setCourseFor } from './member-access.service'
import { PlansService } from './plans.service'

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const INVITATION_WINDOW_MS = 24 * 60 * 60 * 1000
/** Invitation emails a profile may send in any 24 hours; a resend counts as one. */
export const INVITATIONS_PER_WINDOW = 20

type InvitationRow = typeof s.profileInvitations.$inferSelect

/** People of an organisation go by their teaching name to each other. */
const nameOf = (person: TeachingNamed | null | undefined): string | null =>
  person ? teachingName(person) : null
/** The same for whoever is signed in. */
const signedInName = (user: SessionUser): string => nameIn(user, 'teaching') || user.email

const ARTICLE: Record<MembershipRole, string> = {
  superadmin: 'a superadmin',
  admin: 'an admin',
  member: 'a standard member',
}

const WHAT_A_ROLE_DOES: Record<MembershipRole, string> = {
  superadmin:
    'Superadmins see and run everything in the organisation with the owner. Only the owner handles bank details, accepts the terms and chooses superadmins.',
  admin:
    'Admins run the courses and classes they are given: content, prices, publishing, learners, refunds and earnings. They can also create new ones.',
  member:
    'Standard members edit the courses they are given, and open the classes they teach. They cannot change prices, publish or see earnings.',
}

/** What someone can open, for an email. Names typed by people are escaped by `simpleEmail`. */
function whatOpens(role: MembershipRole, access: MemberAccessView): string {
  if (role === 'superadmin') return 'You can open every course and class.'
  const list = (every: boolean, names: string[], all: string, none: string) =>
    every ? all : names.length ? names.map((name) => `"${name}"`).join(', ') : none
  const courses = list(
    access.allCourses,
    access.courses.map((c) => c.title),
    'every course',
    'none yet',
  )
  if (role === 'member') return `Courses you can open: ${courses}.`
  const classes = list(
    access.allClasses,
    access.classes.map((c) => c.name),
    'every class',
    'none yet',
  )
  return `Courses you can open: ${courses}. Classes you can open: ${classes}.`
}

function invitationView(
  row: InvitationRow & { inviter: TeachingNamed | null; accepter: TeachingNamed | null },
  names: Awaited<ReturnType<typeof namesOf>>,
): InvitationView {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    access: accessView(row.access, names),
    status: row.status,
    invitedBy: nameOf(row.inviter),
    acceptedByEmail: row.accepter?.email ?? null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }
}

/**
 * Superadmins, admins, standard members and the invitations that bring them in (ADR 029).
 *
 * The owner is not a member: it is a column on the profile, and only Support's recovery changes
 * it. Every function that changes something takes the
 * actor `requireProfile` resolved and checks the capability for the role involved.
 */
export class MembersService {
  private readonly plans: PlansService
  constructor(private readonly deps: Deps) {
    this.plans = new PlansService(deps)
  }

  private hash(token: string): string {
    return hmacHex(this.deps.env.SESSION_SECRET, token)
  }

  private assertCanManage(actor: ProfileActor, role: MembershipRole): void {
    if (!can(actor, role === 'superadmin' ? 'members.manageSuperadmins' : 'members.manage'))
      throw errors.forbidden()
  }

  /** What was chosen for someone, kept as their role needs it. Anything unknown is not found. */
  private async chosen(
    profileId: string,
    role: MembershipRole,
    wanted: MemberAccess | undefined,
  ): Promise<{ access: InvitedAccess; view: MemberAccessView }> {
    const access = accessFor(role, wanted)
    const names = await namesOf(this.deps.db, profileId, [access])
    if (names.courses.size !== access.courseGroupIds.length) throw errors.notFound('Course')
    if (names.classes.size !== access.classIds.length) throw errors.notFound('Class')
    return { access, view: accessView(access, names) }
  }

  private async profile(profileId: string) {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    return profile
  }

  private async membership(profileId: string, userId: string) {
    return this.deps.db.query.profileMemberships.findFirst({
      where: { profileId, userId },
      with: { user: true },
    })
  }

  private async invitation(profileId: string, invitationId: string) {
    const invitation = await this.deps.db.query.profileInvitations.findFirst({
      where: { id: invitationId, profileId },
      with: { accepter: true },
    })
    if (!invitation) throw errors.notFound('Invitation')
    return invitation
  }

  /**
   * Expiry is applied when invitations are read: a pending invitation past its date becomes
   * `expired`. So an expired one never blocks a new invitation to the same address.
   */
  private async expireOverdue(profileId: string): Promise<void> {
    await this.deps.db
      .update(s.profileInvitations)
      .set({ status: 'expired' })
      .where(
        and(
          eq(s.profileInvitations.profileId, profileId),
          eq(s.profileInvitations.status, 'pending'),
          lt(s.profileInvitations.expiresAt, this.deps.now()),
        ),
      )
  }

  private async assertUnderLimit(profileId: string): Promise<void> {
    const since = new Date(this.deps.now().getTime() - INVITATION_WINDOW_MS)
    const [sent] = await this.deps.db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.profileInvitations)
      .where(
        and(
          eq(s.profileInvitations.profileId, profileId),
          gt(s.profileInvitations.createdAt, since),
        ),
      )
    if ((sent?.count ?? 0) >= INVITATIONS_PER_WINDOW) {
      throw errors.tooMany(
        `This organisation has sent ${INVITATIONS_PER_WINDOW} invitations in the last 24 hours. Try again later.`,
      )
    }
  }

  async list(profileId: string): Promise<MembersView> {
    const { db } = this.deps
    await this.expireOverdue(profileId)
    const members = await db.query.profileMemberships.findMany({
      where: { profileId: profileId },
      with: {
        user: true,
        adder: true,
        courses: { columns: { versionGroupId: true } },
        classes: { columns: { classId: true } },
      },
      orderBy: { createdAt: 'asc' },
    })
    const invitations = await db.query.profileInvitations.findMany({
      where: {
        profileId: profileId,
        status: { in: ['pending', 'awaiting_confirmation'] },
      },
      with: { inviter: true, accepter: true },
      orderBy: { createdAt: 'desc' },
    })
    const accessOf = (m: (typeof members)[number]) =>
      accessFor(m.role, {
        allCourses: m.allCourses,
        allClasses: m.allClasses,
        courseGroupIds: m.courses.map((c) => c.versionGroupId),
        classIds: m.classes.map((c) => c.classId),
      })
    const [names, teaches, editing] = await Promise.all([
      namesOf(db, profileId, [...members.map(accessOf), ...invitations.map((i) => i.access)]),
      this.taught(
        profileId,
        members.map((m) => m.userId),
      ),
      editingNow(db as unknown as Parameters<typeof editingNow>[0], profileId, this.deps.now()),
    ])
    return {
      members: members.map((m) => ({
        userId: m.userId,
        name: teachingNameOnly(m.user),
        email: m.user.email,
        role: m.role,
        access: accessView(accessOf(m), names),
        teaches: teaches.get(m.userId) ?? [],
        editing: editing.get(m.userId) ?? null,
        addedAt: m.createdAt.toISOString(),
        addedBy: nameOf(m.adder),
      })),
      invitations: invitations.map((i) => invitationView(i, names)),
      seats: await this.plans.seats(profileId),
    }
  }

  /** The classes each of these people teaches, newest first. */
  private async taught(profileId: string, userIds: string[]) {
    const out = new Map<string, MembersView['members'][number]['teaches']>()
    if (userIds.length === 0) return out
    const rows = await this.deps.db.query.classes.findMany({
      where: { profileId, instructorUserId: { in: userIds } },
      columns: { id: true, name: true, status: true, timeZone: true, instructorUserId: true },
      with: {
        blocks: { columns: { startsAt: true, endsAt: true }, orderBy: { startsAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
    for (const row of rows) {
      const dated = datedOnly(row.blocks)
      const list = out.get(row.instructorUserId) ?? []
      list.push({
        classId: row.id,
        name: row.name,
        status: row.status,
        sessions: row.blocks.length,
        startsAt: dated[0]?.startsAt.toISOString() ?? null,
        endsAt: dated.at(-1)?.endsAt.toISOString() ?? null,
        timeZone: row.timeZone,
      })
      out.set(row.instructorUserId, list)
    }
    return out
  }

  /**
   * Sends an invitation. A second invitation to an address that already has a pending one, for
   * the same role, sends a new link and stops the old one.
   */
  async invite(
    user: SessionUser,
    actor: ProfileActor,
    input: Invite,
  ): Promise<{ invitation: InvitationView; dev?: { link: string } }> {
    const { db } = this.deps
    this.assertCanManage(actor, input.role)
    const profile = await this.profile(actor.profileId)
    const { access } = await this.chosen(profile.id, input.role, input.access)
    const invitee = await db.query.users.findFirst({ where: { email: input.email } })
    if (invitee) {
      if (invitee.id === profile.ownerUserId) {
        throw errors.conflict(
          'already_owner',
          'That address belongs to the owner of this organisation',
        )
      }
      if (await this.membership(profile.id, invitee.id)) {
        throw errors.conflict(
          'already_member',
          'That person is already a member of this organisation',
        )
      }
    }
    await this.expireOverdue(profile.id)
    const pending = await db.query.profileInvitations.findFirst({
      where: { profileId: profile.id, email: input.email, status: 'pending' },
    })
    if (pending && pending.role !== input.role) {
      throw errors.conflict(
        'invitation_pending',
        `That address already has a pending invitation as ${ARTICLE[pending.role]}. Revoke it first to change the role.`,
      )
    }
    return this.send(user, profile, { ...input, access }, pending ?? null)
  }

  /** A new link and a new 7 days for a pending invitation. The old link stops working. */
  async resend(
    user: SessionUser,
    actor: ProfileActor,
    invitationId: string,
  ): Promise<{ invitation: InvitationView; dev?: { link: string } }> {
    const profile = await this.profile(actor.profileId)
    await this.expireOverdue(profile.id)
    const invitation = await this.invitation(profile.id, invitationId)
    this.assertCanManage(actor, invitation.role)
    if (invitation.status !== 'pending') {
      throw errors.conflict(
        `invitation_${invitation.status}`,
        'Only an invitation that is still waiting can be sent again',
      )
    }
    const { email, role, access } = invitation
    return this.send(user, profile, { email, role, access }, invitation)
  }

  private async send(
    user: SessionUser,
    profile: Awaited<ReturnType<MembersService['profile']>>,
    input: { email: string; role: MembershipRole; access: InvitedAccess },
    replaces: InvitationRow | null,
  ): Promise<{ invitation: InvitationView; dev?: { link: string } }> {
    const { db, env, mailer } = this.deps
    await this.assertUnderLimit(profile.id)
    const token = randomToken(32)
    const now = this.deps.now()
    const created = await db.transaction(async (tx) => {
      if (replaces) {
        await tx
          .update(s.profileInvitations)
          .set({ status: 'revoked' })
          .where(
            and(
              eq(s.profileInvitations.id, replaces.id),
              eq(s.profileInvitations.status, 'pending'),
            ),
          )
      } else {
        // A new invitation takes a seat on the plan; sending an open one again does not.
        await this.plans.assertSeat(tx, profile.id)
      }
      // Two invitations to one address at the same moment: the index lets one through.
      const [row] = await tx
        .insert(s.profileInvitations)
        .values({
          profileId: profile.id,
          email: input.email,
          role: input.role,
          access: input.access,
          invitedBy: user.id,
          tokenHash: this.hash(token),
          expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
          createdAt: now,
        })
        .onConflictDoNothing()
        .returning()
      return row
    })
    if (!created) {
      throw errors.conflict('invitation_pending', 'An invitation to that address was just sent')
    }

    const names = await namesOf(db, profile.id, [input.access])
    const inviter = signedInName(user)
    const link = `${env.TEACH_URL}/invitations/${token}`
    await mailer.send(
      simpleEmail({
        to: input.email,
        title: `${inviter} invited you to ${profile.displayName} on Elevate Teach`,
        paragraphs: [
          `${inviter} invited you to join "${profile.displayName}" as ${ARTICLE[input.role]}.`,
          WHAT_A_ROLE_DOES[input.role],
          whatOpens(input.role, accessView(input.access, names)),
          'The link works for 7 days. If you were not expecting this, you can ignore this email.',
        ],
        cta: { href: link, label: 'View the invitation' },
      }),
    )
    await recordAudit(this.deps, {
      actorId: user.id,
      action: replaces ? 'member.invite.resend' : 'member.invite',
      entityType: 'profile_invitation',
      entityId: created.id,
      profileId: profile.id,
      metadata: { email: input.email, role: input.role },
    })
    const invitation = invitationView(
      {
        ...created,
        inviter: { ...user, teachingName: user.settings.teaching.name },
        accepter: null,
      },
      names,
    )
    return env.DEV_ENDPOINTS_ENABLED && !env.isProd ? { invitation, dev: { link } } : { invitation }
  }

  /** Changes what an open invitation will give. Its link stays as it is. */
  async changeInvitation(
    user: SessionUser,
    actor: ProfileActor,
    invitationId: string,
    wanted: MemberAccess,
  ): Promise<MembersView> {
    await this.expireOverdue(actor.profileId)
    const invitation = await this.invitation(actor.profileId, invitationId)
    this.assertCanManage(actor, invitation.role)
    const { access } = await this.chosen(actor.profileId, invitation.role, wanted)
    const [changed] = await this.deps.db
      .update(s.profileInvitations)
      .set({ access })
      .where(
        and(
          eq(s.profileInvitations.id, invitation.id),
          inArray(s.profileInvitations.status, ['pending', 'awaiting_confirmation']),
        ),
      )
      .returning({ id: s.profileInvitations.id })
    if (!changed)
      throw errors.conflict(
        `invitation_${invitation.status}`,
        'Only an invitation that is still waiting can be changed',
      )
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'member.invite.access',
      entityType: 'profile_invitation',
      entityId: invitation.id,
      profileId: actor.profileId,
      metadata: { email: invitation.email, from: invitation.access, to: access },
    })
    return this.list(actor.profileId)
  }

  /** Withdraws an invitation that has not become a membership yet. */
  async revoke(user: SessionUser, actor: ProfileActor, invitationId: string): Promise<MembersView> {
    await this.expireOverdue(actor.profileId)
    const invitation = await this.invitation(actor.profileId, invitationId)
    this.assertCanManage(actor, invitation.role)
    if (invitation.status !== 'pending' && invitation.status !== 'awaiting_confirmation') {
      throw errors.conflict(
        `invitation_${invitation.status}`,
        'Only an invitation that is still waiting can be revoked',
      )
    }
    await this.deps.db
      .update(s.profileInvitations)
      .set({ status: 'revoked' })
      .where(eq(s.profileInvitations.id, invitation.id))
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'member.invite.revoke',
      entityType: 'profile_invitation',
      entityId: invitation.id,
      profileId: actor.profileId,
      metadata: { email: invitation.email, role: invitation.role },
    })
    return this.list(actor.profileId)
  }

  /** Finds an invitation by its link token and applies expiry to it. */
  private async byToken(token: string) {
    const { db } = this.deps
    const invitation = await db.query.profileInvitations.findFirst({
      where: { tokenHash: this.hash(token) },
      with: { profile: { with: { owner: true } }, inviter: true },
    })
    if (!invitation) throw errors.notFound('Invitation')
    let status: InvitationStatus = invitation.status
    if (status === 'pending' && invitation.expiresAt.getTime() < this.deps.now().getTime()) {
      await db
        .update(s.profileInvitations)
        .set({ status: 'expired' })
        .where(
          and(
            eq(s.profileInvitations.id, invitation.id),
            eq(s.profileInvitations.status, 'pending'),
          ),
        )
      status = 'expired'
    }
    return { invitation, status }
  }

  /** What the invitation page shows. Needs no sign-in: the token is the proof. */
  async preview(token: string): Promise<InvitationPreview> {
    const { invitation, status } = await this.byToken(token)
    return {
      profileName: invitation.profile.displayName,
      role: invitation.role,
      invitedByName: nameOf(invitation.inviter),
      expiresAt: invitation.expiresAt.toISOString(),
      status,
    }
  }

  /**
   * The signed-in user takes the invitation. A standard member's invitation, or one used from
   * the invited address, makes them a member at once. A superadmin's or an admin's that is used from
   * another address waits to be confirmed, because it opens money.
   */
  async accept(token: string, user: SessionUser): Promise<InvitationAccepted> {
    const { db, env, mailer } = this.deps
    const { invitation, status } = await this.byToken(token)
    if (status !== 'pending') {
      const why: Record<Exclude<InvitationStatus, 'pending'>, string> = {
        expired: 'This invitation has expired. Ask for a new one.',
        revoked: 'This invitation was withdrawn. Ask for a new one.',
        accepted: 'This invitation was already used.',
        awaiting_confirmation: 'This invitation was already used and is waiting for the owner.',
      }
      throw errors.conflict(`invitation_${status}`, why[status])
    }
    const profile = invitation.profile
    if (profile.status !== 'approved') {
      throw errors.conflict('profile_not_approved', 'This organisation cannot take new members')
    }
    if (profile.ownerUserId === user.id) {
      throw errors.conflict('already_owner', 'You are the owner of this organisation')
    }
    if (await this.membership(profile.id, user.id)) {
      throw errors.conflict('already_member', 'You are already a member of this organisation')
    }

    const sameAddress = user.email.toLowerCase() === invitation.email.toLowerCase()
    const joins = invitation.role === 'member' || sameAddress
    const next = joins ? 'accepted' : 'awaiting_confirmation'
    await db.transaction(async (tx) => {
      const claimed = await tx
        .update(s.profileInvitations)
        .set({ status: next, acceptedBy: user.id })
        .where(
          and(
            eq(s.profileInvitations.id, invitation.id),
            eq(s.profileInvitations.status, 'pending'),
          ),
        )
        .returning()
      if (!claimed[0]) {
        throw errors.conflict('invitation_accepted', 'This invitation was already used.')
      }
      if (joins) {
        await tx.insert(s.profileMemberships).values({
          profileId: profile.id,
          userId: user.id,
          role: invitation.role,
          addedBy: invitation.invitedBy,
          createdAt: this.deps.now(),
        })
        await setAccess(tx, profile.id, user.id, invitation.role, claimed[0].access)
      }
    })
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'member.accept',
      entityType: 'profile_invitation',
      entityId: invitation.id,
      profileId: profile.id,
      metadata: { role: invitation.role, status: next, invitedEmail: invitation.email },
    })

    const who = signedInName(user)
    const members = { href: `${env.TEACH_URL}/p/${profile.id}/members`, label: 'Open members' }
    if (joins) {
      // The inviter hears about it, and so does the owner when someone else sent the invitation.
      const recipients = new Set<string>()
      if (invitation.inviter) recipients.add(invitation.inviter.email)
      if (invitation.invitedBy !== profile.ownerUserId) recipients.add(profile.owner.email)
      for (const to of recipients) {
        await mailer.send(
          simpleEmail({
            to,
            title: `${who} joined ${profile.displayName} as ${ARTICLE[invitation.role]}`,
            paragraphs: [
              `${who} (${user.email}) accepted the invitation sent to ${invitation.email}.`,
              'If this is not who you meant to invite, remove them on the members page.',
            ],
            cta: members,
          }),
        )
      }
    } else {
      await mailer.send(
        simpleEmail({
          to: profile.owner.email,
          title: `Confirm ${who} as ${ARTICLE[invitation.role]} of ${profile.displayName}`,
          paragraphs: [
            `The invitation as ${ARTICLE[invitation.role]} sent to ${invitation.email} was accepted from a different address: ${user.email}.`,
            'They cannot open anything yet. Confirm them on the members page if this is the right person, or revoke the invitation.',
          ],
          cta: members,
        }),
      )
    }
    return {
      profileId: profile.id,
      profileName: profile.displayName,
      role: invitation.role,
      status: next,
    }
  }

  /** Confirms someone who accepted from an address other than the invited one. */
  async confirm(
    user: SessionUser,
    actor: ProfileActor,
    invitationId: string,
  ): Promise<MembersView> {
    const { db, env, mailer } = this.deps
    const profile = await this.profile(actor.profileId)
    const invitation = await this.invitation(profile.id, invitationId)
    this.assertCanManage(actor, invitation.role)
    if (invitation.status !== 'awaiting_confirmation' || !invitation.accepter) {
      throw errors.conflict(
        'invitation_not_awaiting',
        'This invitation is not waiting for confirmation',
      )
    }
    const accepter = invitation.accepter
    if (accepter.id === profile.ownerUserId) {
      throw errors.conflict('already_owner', 'That person is the owner of this organisation')
    }
    if (await this.membership(profile.id, accepter.id)) {
      throw errors.conflict(
        'already_member',
        'That person is already a member of this organisation',
      )
    }
    await db.transaction(async (tx) => {
      const claimed = await tx
        .update(s.profileInvitations)
        .set({ status: 'accepted' })
        .where(
          and(
            eq(s.profileInvitations.id, invitation.id),
            eq(s.profileInvitations.status, 'awaiting_confirmation'),
          ),
        )
        .returning()
      if (!claimed[0]) {
        throw errors.conflict(
          'invitation_not_awaiting',
          'This invitation is not waiting for confirmation',
        )
      }
      await tx.insert(s.profileMemberships).values({
        profileId: profile.id,
        userId: accepter.id,
        role: invitation.role,
        addedBy: user.id,
        createdAt: this.deps.now(),
      })
      await setAccess(tx, profile.id, accepter.id, invitation.role, claimed[0].access)
    })
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'member.confirm',
      entityType: 'profile_invitation',
      entityId: invitation.id,
      profileId: profile.id,
      metadata: { userId: accepter.id, role: invitation.role, invitedEmail: invitation.email },
    })
    await mailer.send(
      simpleEmail({
        to: accepter.email,
        title: `You are now ${ARTICLE[invitation.role]} of ${profile.displayName}`,
        paragraphs: [
          `${signedInName(user)} confirmed you as ${ARTICLE[invitation.role]} of "${profile.displayName}" on Elevate Teach.`,
          WHAT_A_ROLE_DOES[invitation.role],
        ],
        cta: { href: `${env.TEACH_URL}/p/${profile.id}`, label: 'Open the organisation' },
      }),
    )
    return this.list(actor.profileId)
  }

  /** Only the owner removes a superadmin. */
  async remove(user: SessionUser, actor: ProfileActor, userId: string): Promise<MembersView> {
    const membership = await this.membership(actor.profileId, userId)
    if (!membership) throw errors.notFound('Member')
    this.assertCanManage(actor, membership.role)
    await this.deleteMembership(actor.profileId, userId)
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'member.remove',
      entityType: 'profile_membership',
      entityId: userId,
      profileId: actor.profileId,
      metadata: { email: membership.user.email, role: membership.role },
    })
    return this.list(actor.profileId)
  }

  /** A member removes their own membership. The owner cannot leave. */
  async leave(actor: ProfileActor): Promise<void> {
    if (actor.role === 'owner') {
      throw errors.conflict(
        'owner_cannot_leave',
        'The owner cannot leave an organisation. Contact Elevate Support to change the owner.',
      )
    }
    // Staff act inside a profile without belonging to it, so there is nothing to leave.
    if (actor.role === 'staff') throw errors.notFound('Member')
    await this.deleteMembership(actor.profileId, actor.userId)
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'member.leave',
      entityType: 'profile_membership',
      entityId: actor.userId,
      profileId: actor.profileId,
      metadata: { role: actor.role },
    })
  }

  private async deleteMembership(profileId: string, userId: string): Promise<void> {
    await this.deps.db.transaction(async (tx) => {
      await tx
        .delete(s.profileMemberships)
        .where(
          and(
            eq(s.profileMemberships.profileId, profileId),
            eq(s.profileMemberships.userId, userId),
          ),
        )
      await dropDraftLocks(tx, profileId, userId)
    })
  }

  /**
   * Someone's role, and the courses and classes they can open, as they should be from now on
   * (ADR 029). They are told once, whichever of the two changed. Only the owner makes a superadmin
   * or takes that away.
   */
  async change(
    user: SessionUser,
    actor: ProfileActor,
    userId: string,
    input: ChangeMember,
  ): Promise<MembersView> {
    const { db } = this.deps
    const { role } = input
    const profile = await this.profile(actor.profileId)
    const found = await this.membership(profile.id, userId)
    if (!found) throw errors.notFound('Member')
    this.assertCanManage(actor, found.role)
    this.assertCanManage(actor, role)
    const { access, view } = await this.chosen(profile.id, role, input.access)
    const before = await db.transaction(async (tx) => {
      const [membership] = await tx
        .select()
        .from(s.profileMemberships)
        .where(
          and(
            eq(s.profileMemberships.profileId, profile.id),
            eq(s.profileMemberships.userId, userId),
          ),
        )
        .for('update')
      if (!membership) throw errors.notFound('Member')
      this.assertCanManage(actor, membership.role)
      const had = await this.accessOfMember(tx, membership)
      if (membership.role !== role)
        await tx
          .update(s.profileMemberships)
          .set({ role })
          .where(
            and(
              eq(s.profileMemberships.profileId, profile.id),
              eq(s.profileMemberships.userId, userId),
            ),
          )
      await setAccess(tx, profile.id, userId, role, access)
      return { role: membership.role, access: had }
    })
    const roleChanged = before.role !== role
    const accessChanged = !sameAccess(before.access, access)
    if (roleChanged) {
      await recordAudit(this.deps, {
        actorId: user.id,
        action: 'member.role',
        entityType: 'profile_membership',
        entityId: userId,
        profileId: profile.id,
        metadata: { email: found.user.email, from: before.role, to: role },
      })
    }
    if (accessChanged) {
      await recordAudit(this.deps, {
        actorId: user.id,
        action: 'member.access',
        entityType: 'profile_membership',
        entityId: userId,
        profileId: profile.id,
        metadata: { email: found.user.email, from: before.access, to: access },
      })
    }
    if (roleChanged || accessChanged)
      await this.tell(user, profile, found.user.email, role, view, roleChanged ? before.role : null)
    return this.list(actor.profileId)
  }

  private async accessOfMember(
    tx: Pick<Deps['db'], 'query'>,
    m: typeof s.profileMemberships.$inferSelect,
  ): Promise<InvitedAccess> {
    const where = { profileId: m.profileId, userId: m.userId }
    const courses = await tx.query.memberCourses.findMany({ where })
    const classes = await tx.query.memberClasses.findMany({ where })
    return accessFor(m.role, {
      allCourses: m.allCourses,
      allClasses: m.allClasses,
      courseGroupIds: courses.map((c) => c.versionGroupId),
      classIds: classes.map((c) => c.classId),
    })
  }

  /** The one email about a change of role or of what someone can open. */
  private async tell(
    user: SessionUser,
    profile: { id: string; displayName: string },
    to: string,
    role: MembershipRole,
    access: MemberAccessView,
    formerRole: MembershipRole | null,
  ): Promise<void> {
    await this.deps.mailer.send(
      simpleEmail({
        to,
        title: formerRole
          ? `You are now ${ARTICLE[role]} of ${profile.displayName}`
          : `What you can open in ${profile.displayName} has changed`,
        paragraphs: [
          formerRole
            ? `${signedInName(user)} changed your role in "${profile.displayName}". You were ${ARTICLE[formerRole]}.`
            : `${signedInName(user)} changed the courses and classes you can open in "${profile.displayName}".`,
          ...(formerRole ? [WHAT_A_ROLE_DOES[role]] : []),
          whatOpens(role, access),
        ],
        cta: {
          href: `${this.deps.env.TEACH_URL}/p/${profile.id}`,
          label: 'Open the organisation',
        },
      }),
    )
  }

  // ── who can open a course, on the course's page ──────────────────────────

  /**
   * Who has the course. Someone who can change it is given everybody, to choose from; an admin is
   * told only who has it.
   */
  async coursePeople(actor: ProfileActor, courseId: string): Promise<CoursePeopleView> {
    const { db } = this.deps
    const course = await this.givenCourse(actor, courseId)
    const profile = await this.profile(actor.profileId)
    const members = await db.query.profileMemberships.findMany({
      where: { profileId: profile.id },
      with: { user: true, courses: { where: { versionGroupId: course.versionGroupId } } },
      orderBy: { createdAt: 'asc' },
    })
    const all = can(actor, 'members.manage')
    return {
      everything: [
        { userId: profile.owner.id, name: teachingName(profile.owner), role: 'owner' as const },
        ...members
          .filter((m) => m.role === 'superadmin')
          .map((m) => ({
            userId: m.userId,
            name: teachingName(m.user),
            role: 'superadmin' as const,
          })),
      ],
      people: members
        .flatMap((m) =>
          m.role === 'superadmin'
            ? []
            : [
                {
                  userId: m.userId,
                  name: teachingName(m.user),
                  role: m.role,
                  has: m.allCourses || m.courses.length > 0,
                  every: m.allCourses,
                },
              ],
        )
        .filter((person) => all || person.has),
    }
  }

  /** Gives the course to these people and to nobody else, but for those who have every course. */
  async setCoursePeople(
    user: SessionUser,
    actor: ProfileActor,
    courseId: string,
    userIds: readonly string[],
  ): Promise<CoursePeopleView> {
    const course = await this.givenCourse(actor, courseId)
    const before = await this.coursePeople(actor, courseId)
    const wanted = new Set(userIds)
    if ([...wanted].some((id) => !before.people.some((person) => person.userId === id)))
      throw errors.notFound('Member')
    const changed = before.people.filter((p) => !p.every && p.has !== wanted.has(p.userId))
    await this.deps.db.transaction(async (tx) => {
      for (const given of [true, false])
        await setCourseFor(
          tx,
          actor.profileId,
          course.versionGroupId,
          changed.filter((p) => wanted.has(p.userId) === given).map((p) => p.userId),
          given,
        )
    })
    if (changed.length) {
      const profile = await this.profile(actor.profileId)
      const now = await this.list(actor.profileId)
      for (const person of changed) {
        const member = now.members.find((m) => m.userId === person.userId)
        if (!member) continue
        await recordAudit(this.deps, {
          actorId: user.id,
          action: 'member.access',
          entityType: 'profile_membership',
          entityId: person.userId,
          profileId: actor.profileId,
          metadata: {
            email: member.email,
            [person.has ? 'removed' : 'added']: course.versionGroupId,
          },
        })
        await this.tell(user, profile, member.email, member.role, member.access, null)
      }
    }
    return this.coursePeople(actor, courseId)
  }

  private async givenCourse(actor: ProfileActor, courseId: string) {
    const course = await this.deps.db.query.courses.findFirst({
      where: { AND: [{ id: courseId }, givenCourses(actor)] },
      columns: { versionGroupId: true },
    })
    if (!course) throw errors.notFound('Course')
    return course
  }
}

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))
const sameAccess = (a: InvitedAccess, b: InvitedAccess): boolean =>
  a.allCourses === b.allCourses &&
  a.allClasses === b.allClasses &&
  sameIds(a.courseGroupIds, b.courseGroupIds) &&
  sameIds(a.classIds, b.classIds)
