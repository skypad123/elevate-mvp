import type {
  InvitationView,
  MemberAccess,
  MemberAccessView,
  MembershipRole,
  MemberView,
} from '@elevate/core'
import { Badge, Card, EmptyState, PageHeader, useToast } from '@elevate/web-ui'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { ArrowLeft, Users } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { nothingChosen } from '../../lib/member-access'
import { useMemberActions } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'

export const nameOf = (member: Pick<MemberView, 'name' | 'email'>) => member.name ?? member.email

/** The way back from a page about one person. */
export function MembersTrail() {
  const t = useT()
  const { path } = useCurrentProfile()
  return (
    <nav aria-label={t('members.title')} className="mb-4 text-small text-ink-secondary">
      <Link to={path('/members')} className="inline-flex items-center gap-1 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {t('members.title')}
      </Link>
    </nav>
  )
}

/** In place of a page that is for the owner and superadmins. */
export function MembersClosed() {
  const t = useT()
  return (
    <>
      <PageHeader eyebrow={t('members.eyebrow')} title={t('members.title')} />
      <EmptyState
        icon={Users}
        title={t('members.noAccess.title')}
        body={t('members.noAccess.body')}
      />
    </>
  )
}

/** Runs one action and says how it went. Resolves to whether it worked. */
export function useRun() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  async function run(key: string, action: () => Promise<unknown>, done: string) {
    setBusy(key)
    try {
      await action()
      toast({ tone: 'success', title: done })
      return true
    } catch (error) {
      toast({ tone: 'danger', title: t('common.actionFailed'), description: errorMessage(error) })
      return false
    } finally {
      setBusy(null)
    }
  }
  return { busy, run }
}

/** "3 courses, 5 classes": how much a choice holds, or null when it holds nothing. */
export function useOpensLine() {
  const t = useT()
  return (
    access: Pick<MemberAccessView, 'allCourses' | 'allClasses'> & {
      courses: number
      classes: number
    },
  ): string | null => {
    const parts = [
      access.allCourses
        ? t('members.opens.everyCourse')
        : access.courses > 0
          ? t(access.courses === 1 ? 'members.opens.courses.one' : 'members.opens.courses.other', {
              count: access.courses,
            })
          : null,
      access.allClasses
        ? t('members.opens.everyClass')
        : access.classes > 0
          ? t(access.classes === 1 ? 'members.opens.classes.one' : 'members.opens.classes.other', {
              count: access.classes,
            })
          : null,
    ].filter((part) => part !== null)
    return parts.length ? joined(parts) : null
  }
  function joined(parts: string[]) {
    const [first = '', second] = parts
    return second ? t('members.opens.both', { courses: first, classes: second }) : first
  }
}

export const countsOf = (access: MemberAccess) => ({
  allCourses: access.allCourses,
  allClasses: access.allClasses,
  courses: access.courseGroupIds.length,
  classes: access.classIds.length,
})

/** How many courses and classes are named before "and 4 more". */
const NAMED = 2

/** What a member, or whoever takes up an invitation, can open. */
export function Opens({
  role,
  access,
  teaches = 0,
}: {
  role: MembershipRole
  access: MemberAccessView
  teaches?: number
}) {
  const t = useT()
  const opensLine = useOpensLine()
  if (role === 'superadmin')
    return <span className="text-small-strong text-ink">{t('members.opens.everything')}</span>
  const teachesLine =
    role === 'member' && teaches > 0
      ? t(teaches === 1 ? 'members.opens.teaches.one' : 'members.opens.teaches.other', {
          count: teaches,
        })
      : null
  if (nothingChosen(role, access))
    return (
      <span className="block space-y-1">
        <Badge tone="warning">{t('members.opens.nothing')}</Badge>
        <span className="block text-note text-ink-secondary">
          {teachesLine ?? t('members.opens.nothing.note')}
        </span>
      </span>
    )
  const names = [...access.courses.map((c) => c.title), ...access.classes.map((c) => c.name)]
  const named = names.slice(0, NAMED).join(t('members.opens.comma'))
  return (
    <span className="block">
      <span className="block text-small-strong text-ink">
        {opensLine({ ...access, courses: access.courses.length, classes: access.classes.length })}
      </span>
      {names.length > 0 ? (
        <span className="block text-note text-ink-secondary">
          {names.length > NAMED
            ? t('members.opens.more', { names: named, count: names.length - NAMED })
            : named}
        </span>
      ) : null}
      {teachesLine ? (
        <span className="block text-note text-ink-secondary">{teachesLine}</span>
      ) : null}
    </span>
  )
}

/** The bar at the end of a form: what saving does on the left, the buttons on the right. */
export function SaveBar({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <p aria-live="polite" className="min-w-0 flex-1 basis-72 text-small text-ink">
        {children}
      </p>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </Card>
  )
}

/** What can be done with an invitation, each with the question that is asked first. */
export function useInvitationMoves() {
  const t = useT()
  const actions = useMemberActions()
  return {
    resend: (invitation: InvitationView) => ({
      perform: () => actions.resend(invitation.id),
      done: t('members.toast.resent', { email: invitation.email }),
    }),
    revoke: (invitation: InvitationView) => ({
      key: invitation.id,
      title: t('members.revoke.title', { email: invitation.email }),
      description: t('members.revoke.description'),
      confirm: t('members.invitations.revoke'),
      danger: true,
      perform: () => actions.revoke(invitation.id),
      done: t('members.toast.revoked'),
    }),
    confirm: (invitation: InvitationView) => {
      const accepted = invitation.acceptedByEmail
      return {
        key: invitation.id,
        title: t('members.confirmInvite.title', { email: accepted ?? invitation.email }),
        description: accepted
          ? t('members.confirmInvite.description', { invited: invitation.email, accepted })
          : t('members.confirmInvite.description.unknown', { invited: invitation.email }),
        confirm: t('members.invitations.confirm'),
        danger: false,
        perform: () => actions.confirm(invitation.id),
        // The address that used the link, or the one the invitation went to.
        done: t('members.toast.confirmed', { name: accepted ?? invitation.email }),
      }
    },
  }
}
export type Move = ReturnType<ReturnType<typeof useInvitationMoves>['confirm']>
