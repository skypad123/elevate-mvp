import {
  ANALYTICS_EVENTS,
  type Audience,
  type AuthUser,
  changeInForce,
  type MagicLinkRequest,
  type MembershipRole,
  type ProfileSummary,
  settingScopeOf,
  siteUrl,
  type VerifyRequest,
  type VerifyResponse,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { magicLinkEmail } from '../emails/templates'
import { type Access, EVERYTHING } from '../lib/access'
import { settingsOf } from '../lib/account-settings'
import { hmacHex, randomCode, randomToken } from '../lib/crypto'
import { errors } from '../lib/errors'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { AccountService } from './account.service'
import { trackEvent } from './audit.service'
import type { Site } from './sites.service'

const MAGIC_LINK_TTL_MS = 15 * 60 * 1000
const MAGIC_LINK_MAX_PER_WINDOW = 5
const MAGIC_LINK_MAX_ATTEMPTS = 5
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_TOUCH_MS = 60 * 60 * 1000

export const PORTAL_NAMES: Record<Exclude<Audience, 'learner'>, string> = {
  teach: 'Elevate Teach',
  support: 'Elevate Support',
}

export class AuthService {
  constructor(private readonly deps: Deps) {}

  private hash(value: string) {
    return hmacHex(this.deps.env.SESSION_SECRET, value)
  }

  /**
   * Where a link signs in, and the name its email uses. A learner signs in on one profile's
   * course site, which is named after the profile; there is no Elevate-wide learner sign-in.
   */
  private async signInTarget(
    audience: Audience,
    site: Site | null,
  ): Promise<{ url: string; name: string; profileId: string | null }> {
    const { db, env } = this.deps
    if (audience !== 'learner')
      return {
        url: audience === 'teach' ? env.TEACH_URL : env.SUPPORT_URL,
        name: PORTAL_NAMES[audience],
        profileId: null,
      }
    if (!site) throw errors.siteNotFound()
    const profile = await db.query.profiles.findFirst({
      where: { id: site.profileId },
      columns: { displayName: true },
    })
    if (!profile) throw errors.siteNotFound()
    return {
      url: siteUrl(env.LEARNER_URL, site.slug),
      name: profile.displayName,
      profileId: site.profileId,
    }
  }

  async requestMagicLink(
    input: MagicLinkRequest,
    site: Site | null,
  ): Promise<{ ok: true; dev?: { code: string; link: string } }> {
    const { db, env, mailer, now } = this.deps
    const target = await this.signInTarget(input.audience, site)
    const since = new Date(now().getTime() - MAGIC_LINK_TTL_MS)
    const [recent] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.magicLinks)
      .where(and(eq(s.magicLinks.email, input.email), gt(s.magicLinks.createdAt, since)))
    if ((recent?.count ?? 0) >= MAGIC_LINK_MAX_PER_WINDOW) throw errors.tooMany()

    const token = randomToken(32)
    const code = randomCode()
    await db.insert(s.magicLinks).values({
      email: input.email,
      audience: input.audience,
      profileId: target.profileId,
      tokenHash: this.hash(token),
      codeHash: this.hash(code),
      redirectPath: input.redirectPath ?? null,
      expiresAt: new Date(now().getTime() + MAGIC_LINK_TTL_MS),
    })

    const url = new URL('/verify', target.url)
    url.searchParams.set('token', token)
    if (input.redirectPath) url.searchParams.set('redirect', input.redirectPath)
    // Opens /verify in the language of the page that asked; nothing is added when none was sent.
    if (input.locale) url.searchParams.set('lang', input.locale)
    const link = url.toString()

    await mailer.send(
      magicLinkEmail({
        to: input.email,
        link,
        code,
        portalName: target.name,
        expiresMinutes: MAGIC_LINK_TTL_MS / 60000,
        // In the language of the page that asked, which has no account language to go by yet.
        locale: input.locale ?? 'en',
      }),
    )

    const exposeDev = env.DEV_ENDPOINTS_ENABLED && !env.isProd
    return exposeDev ? { ok: true, dev: { code, link } } : { ok: true }
  }

  async verify(
    input: VerifyRequest,
    site: Site | null,
    userAgent?: string,
  ): Promise<VerifyResponse & { redirectPath: string | null }> {
    const { db, now } = this.deps
    const current = now()

    // A link or code works only where it was asked for: on that profile's site, or in the portals.
    // Anywhere else it is as unknown as a made-up one, and it is not used up.
    const here = { profileId: site ? site.profileId : { isNull: true as const } }
    const link =
      'token' in input
        ? await db.query.magicLinks.findFirst({
            where: { tokenHash: this.hash(input.token), consumedAt: { isNull: true }, ...here },
          })
        : await db.query.magicLinks.findFirst({
            where: { email: input.email, consumedAt: { isNull: true }, ...here },
            orderBy: { createdAt: 'desc' },
          })

    if (!link)
      throw errors.badRequest(
        'link_invalid',
        'That sign-in link or code is not valid. Request a new one.',
      )
    if (link.expiresAt.getTime() < current.getTime())
      throw errors.badRequest('link_expired', 'That sign-in link has expired. Request a new one.')

    if ('code' in input) {
      if (link.attempts >= MAGIC_LINK_MAX_ATTEMPTS)
        throw errors.badRequest('code_locked', 'Too many incorrect codes. Request a new one.')
      if (this.hash(input.code) !== link.codeHash) {
        const attempts = link.attempts + 1
        await db
          .update(s.magicLinks)
          .set({
            attempts,
            ...(attempts >= MAGIC_LINK_MAX_ATTEMPTS ? { consumedAt: current } : {}),
          })
          .where(eq(s.magicLinks.id, link.id))
        throw errors.badRequest(
          'code_invalid',
          'That code is not right. Check the email and try again.',
        )
      }
    }

    const consumed = await db
      .update(s.magicLinks)
      .set({ consumedAt: current })
      .where(and(eq(s.magicLinks.id, link.id), isNull(s.magicLinks.consumedAt)))
      .returning()
    if (consumed.length === 0)
      throw errors.badRequest('link_used', 'That sign-in link was already used.')

    const user = await this.findOrCreateUser(link.email)
    // A chosen language replaces the one in force; a guess only fills one that is empty or guessed.
    if (input.locale) {
      if (input.localeChosen) {
        await new AccountService(this.deps).update(
          user.id,
          changeInForce(settingsOf(user), settingScopeOf(link.audience), { locale: input.locale }),
        )
      } else {
        await db
          .update(s.users)
          .set({ locale: input.locale, localeChosen: false })
          .where(
            and(
              eq(s.users.id, user.id),
              or(isNull(s.users.locale), eq(s.users.localeChosen, false)),
            ),
          )
      }
    }
    const authUser = await this.buildAuthUser(user.id)

    if (
      link.audience === 'support' &&
      !authUser.roles.some((r) => r === 'support_agent' || r === 'super_admin')
    ) {
      throw errors.forbidden('This account does not have access to Elevate Support.')
    }
    await trackEvent(this.deps, {
      userId: user.id,
      name: ANALYTICS_EVENTS.signIn,
      properties: { audience: link.audience, locale: input.locale ?? null },
    })

    const session = await this.createSession(user.id, link.audience, {
      profileId: link.profileId,
      userAgent,
    })
    return { ...session, user: authUser, redirectPath: link.redirectPath }
  }

  private async findOrCreateUser(email: string) {
    const { db } = this.deps
    const existing = await db.query.users.findFirst({ where: { email } })
    if (existing) return existing
    const [created] = await db.insert(s.users).values({ email }).onConflictDoNothing().returning()
    const user = created ?? (await db.query.users.findFirst({ where: { email } }))
    if (!user) throw new Error('failed to create user')
    await db
      .insert(s.identities)
      .values({ userId: user.id, provider: 'email', providerSubject: email.toLowerCase() })
      .onConflictDoNothing()
    return user
  }

  async createSession(
    userId: string,
    audience: Audience,
    options: { profileId?: string | null; userAgent?: string } = {},
  ): Promise<{ token: string; expiresAt: string }> {
    const token = randomToken(32)
    const expiresAt = new Date(this.deps.now().getTime() + SESSION_TTL_MS)
    const now = this.deps.now()
    await this.deps.db.insert(s.sessions).values({
      userId,
      audience,
      profileId: options.profileId ?? null,
      tokenHash: this.hash(token),
      userAgent: options.userAgent?.slice(0, 512) ?? null,
      expiresAt,
      lastSeenAt: now,
      // The sign-in time. Written from the app clock, like every check that reads it.
      createdAt: now,
    })
    return { token, expiresAt: expiresAt.toISOString() }
  }

  async getSessionUser(token: string): Promise<SessionUser | null> {
    const { db, now } = this.deps
    const current = now()
    const session = await db.query.sessions.findFirst({
      where: { tokenHash: this.hash(token), expiresAt: { gt: current } },
    })
    if (!session) return null
    if (current.getTime() - session.lastSeenAt.getTime() > SESSION_TOUCH_MS) {
      await db
        .update(s.sessions)
        .set({ lastSeenAt: current, expiresAt: new Date(current.getTime() + SESSION_TTL_MS) })
        .where(eq(s.sessions.id, session.id))
    }
    const user = await this.buildAuthUser(session.userId)
    return {
      ...user,
      sessionId: session.id,
      audience: session.audience,
      signedInAt: session.createdAt,
      siteProfileId: session.profileId,
    }
  }

  async signOut(sessionId: string): Promise<void> {
    await this.deps.db.delete(s.sessions).where(eq(s.sessions.id, sessionId))
  }

  async buildAuthUser(userId: string): Promise<AuthUser> {
    const user = await this.deps.db.query.users.findFirst({
      where: { id: userId },
      with: {
        roles: true,
        ownedProfiles: {
          columns: { id: true, displayName: true, status: true },
          orderBy: { appliedAt: 'asc' },
        },
        memberships: {
          columns: { role: true },
          orderBy: { createdAt: 'asc' },
          with: {
            profile: { columns: { id: true, displayName: true, status: true } },
          },
        },
      },
    })
    if (!user) throw errors.notFound('User')
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      roles: user.roles.map((r) => r.role),
      // Owned profiles first, then the ones the user is a member of.
      profiles: [
        ...user.ownedProfiles.map((p) => profileSummary(p, 'owner')),
        ...user.memberships.map((m) => profileSummary(m.profile, m.role)),
      ],
      locale: user.locale,
      localeChosen: user.localeChosen,
      settings: settingsOf(user),
      createdAt: user.createdAt.toISOString(),
    }
  }
}

export function profileSummary(
  profile: Pick<typeof s.profiles.$inferSelect, 'id' | 'displayName' | 'status'>,
  role: ProfileSummary['role'],
): ProfileSummary {
  return {
    id: profile.id,
    displayName: profile.displayName,
    status: profile.status,
    role,
  }
}

/**
 * Who `user` is on a profile: its owner, a member with a role, or platform staff (`super_admin`)
 * acting inside it, checked in that order. Returns null when the profile does not exist or the
 * user has no access, and callers answer 404 for both, so a profile's ID is never confirmed to
 * someone outside it.
 */
/** A superadmin has everything, and a standard member runs no class: they have those they teach. */
function accessOf(member: {
  role: MembershipRole
  allCourses: boolean
  allClasses: boolean
  courses: { versionGroupId: string }[]
  classes: { classId: string }[]
}): Access {
  if (member.role === 'superadmin') return EVERYTHING
  return {
    courses: member.allCourses ? 'all' : new Set(member.courses.map((c) => c.versionGroupId)),
    classes:
      member.role === 'member'
        ? new Set()
        : member.allClasses
          ? 'all'
          : new Set(member.classes.map((c) => c.classId)),
  }
}

export async function loadActor(
  deps: Deps,
  user: Pick<AuthUser, 'id' | 'roles'>,
  profileId: string,
): Promise<ProfileActor | null> {
  const profile = await deps.db.query.profiles.findFirst({
    where: { id: profileId },
    columns: { id: true, status: true, ownerUserId: true },
  })
  if (!profile) return null
  const on = {
    profileId: profile.id,
    profileStatus: profile.status,
    userId: user.id,
  }
  if (profile.ownerUserId === user.id) return { ...on, role: 'owner', access: EVERYTHING }
  const membership = await deps.db.query.profileMemberships.findFirst({
    where: { profileId: profile.id, userId: user.id },
    columns: { role: true, allCourses: true, allClasses: true },
    with: {
      courses: { columns: { versionGroupId: true } },
      classes: { columns: { classId: true } },
    },
  })
  if (membership) return { ...on, role: membership.role, access: accessOf(membership) }
  if (user.roles.includes('super_admin')) return { ...on, role: 'staff', access: EVERYTHING }
  return null
}
