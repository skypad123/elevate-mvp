import type { InvitationView, MembershipRole, MemberView } from '@elevate/core'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@elevate/web-ui'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { Check, type LucideIcon, Mail, PencilLine, Plus, ShieldCheck, Users, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { nothingChosen } from '../../lib/member-access'
import { useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { AskFirst } from './ask'
import { MembersClosed, type Move, nameOf, Opens, useInvitationMoves, useRun } from './shared'

/**
 * Who is in the organisation and what each of them can open, and the invitations that have not been
 * taken up yet. The owner and superadmins manage both; only the owner manages superadmins.
 */
export function MembersPage() {
  const { profile, can, path } = useCurrentProfile()
  const canRead = can('members.read')
  const canManage = can('members.manage')
  const members = useMembers(canRead)
  const moves = useInvitationMoves()
  const { busy, run } = useRun()
  const t = useT()
  const errorMessage = useErrorMessage()
  const formatDate = useFormatDate()
  const [asking, setAsking] = useState<Move | null>(null)

  const manages = (role: MembershipRole) =>
    role === 'superadmin' ? can('members.manageSuperadmins') : canManage
  if (!canRead) return <MembersClosed />
  const seats = members.data?.seats

  const memberRow = (m: MemberView): Row => ({
    key: m.userId,
    main: <Person name={m.name} email={m.email} />,
    role: <RoleBadge role={m.role} />,
    opens: <Opens role={m.role} access={m.access} teaches={m.teaches.length} />,
    detail: (
      <span className="text-ink-secondary">
        {formatDate(m.addedAt)}
        {m.addedBy ? (
          <span className="block text-note text-ink-tertiary">
            {t('members.list.addedBy', { name: m.addedBy })}
          </span>
        ) : null}
      </span>
    ),
    actions: manages(m.role) ? (
      <Button asChild variant="secondary" size="sm">
        <Link
          to={path(`/members/${m.userId}`)}
          aria-label={t('members.change.of', { name: nameOf(m) })}
        >
          {nothingChosen(m.role, m.access) ? t('members.choose') : t('members.change')}
        </Link>
      </Button>
    ) : null,
  })

  const invitationRow = (invitation: InvitationView): Row => {
    const awaiting = invitation.status === 'awaiting_confirmation'
    const { resend } = moves
    return {
      key: invitation.id,
      main: (
        <span className="flex items-center gap-3">
          <span className="inline-flex size-avatar-md shrink-0 items-center justify-center rounded-pill bg-brand-tint text-brand-fg">
            <Mail className="size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block break-words font-semibold text-ink">{invitation.email}</span>
            {invitation.invitedBy ? (
              <span className="block text-note text-ink-tertiary">
                {t('members.invitations.invitedBy', { name: invitation.invitedBy })}
              </span>
            ) : null}
          </span>
        </span>
      ),
      role: <RoleBadge role={invitation.role} />,
      opens: <Opens role={invitation.role} access={invitation.access} />,
      detail: awaiting ? (
        <span className="text-ink-secondary">
          <Badge tone="warning">{t('members.invitations.needsConfirmation')}</Badge>
          <span className="mt-1 block text-note text-ink-secondary">
            {invitation.acceptedByEmail
              ? t('members.invitations.acceptedElsewhere', { email: invitation.acceptedByEmail })
              : t('members.invitations.acceptedElsewhere.unknown')}
          </span>
        </span>
      ) : (
        <span className="text-note text-ink-secondary">
          {t('members.invitations.expires', { date: formatDate(invitation.expiresAt) })}
        </span>
      ),
      actions: manages(invitation.role) ? (
        <span className="inline-flex flex-wrap justify-end gap-1">
          {awaiting ? (
            <Button
              size="sm"
              loading={busy === invitation.id}
              onClick={() => setAsking(moves.confirm(invitation))}
            >
              {t('members.invitations.confirm')}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy === invitation.id}
              onClick={() => {
                const { perform, done } = resend(invitation)
                void run(invitation.id, perform, done)
              }}
            >
              {t('members.invitations.resend')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={busy === invitation.id}
            onClick={() => setAsking(moves.revoke(invitation))}
          >
            {t('members.invitations.revoke')}
          </Button>
          {invitation.role === 'superadmin' ? null : (
            <Button asChild variant="secondary" size="sm">
              <Link
                to={path(`/members/invitations/${invitation.id}`)}
                aria-label={t('members.change.of', { name: invitation.email })}
              >
                {nothingChosen(invitation.role, invitation.access)
                  ? t('members.choose')
                  : t('members.change')}
              </Link>
            </Button>
          )}
        </span>
      ) : null,
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('members.eyebrow')}
        title={t('members.title')}
        description={
          seats && seats.limit !== null ? (
            <>
              {t('plan.members.seats', { used: seats.used, limit: seats.limit })}
              {' · '}
              <Link
                to={path('/settings?section=plan')}
                className="font-semibold text-brand-fg hover:underline"
              >
                {t('plan.see')}
              </Link>
            </>
          ) : (
            t('members.description')
          )
        }
        actions={
          canManage ? (
            <Button asChild icon={Plus}>
              <Link to={path('/members/invite')}>{t('members.invite')}</Link>
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-8">
        <section className="space-y-3">
          {members.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : members.isError ? (
            <EmptyState
              tone="danger"
              title={t('members.list.loadFailed')}
              body={errorMessage(members.error)}
            />
          ) : (
            <ResponsiveRows
              headers={{
                main: t('members.list.person'),
                role: t('common.role'),
                opens: t('members.opens'),
                detail: t('members.list.added'),
              }}
              rows={[
                {
                  key: 'owner',
                  main: (
                    <Person name={profile?.owner.name ?? null} email={profile?.owner.email ?? ''} />
                  ),
                  role: <Badge tone="brand">{t('profileRole.owner')}</Badge>,
                  opens: (
                    <span className="text-small-strong text-ink">
                      {t('members.opens.everything')}
                    </span>
                  ),
                  detail: (
                    <span className="text-ink-secondary">{formatDate(profile?.openedAt)}</span>
                  ),
                  actions: null,
                },
                ...members.data.members.map(memberRow),
              ]}
            />
          )}
          {members.data && members.data.members.length === 0 ? (
            <p className="text-small text-ink-secondary">{t('members.list.empty')}</p>
          ) : null}
        </section>

        {members.data && members.data.invitations.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-h3 text-ink">{t('members.invitations.title')}</h2>
            <ResponsiveRows
              headers={{
                main: t('members.invitations.sentTo'),
                role: t('common.role'),
                opens: t('members.opens.later'),
                detail: t('common.status'),
              }}
              rows={members.data.invitations.map(invitationRow)}
            />
          </section>
        ) : null}

        <RoleGuide />
      </div>
      <AskFirst
        move={asking}
        busy={busy}
        onClose={() => setAsking(null)}
        onConfirm={(move) =>
          void run(move.key, move.perform, move.done).then((ok) => {
            if (ok) setAsking(null)
          })
        }
      />
    </>
  )
}

function RoleBadge({ role }: { role: MembershipRole }) {
  const t = useT()
  return <Badge tone={role === 'member' ? 'neutral' : 'brand'}>{t(`profileRole.${role}`)}</Badge>
}

function Person({ name, email }: { name: string | null; email: string }) {
  return (
    <span className="flex items-center gap-3">
      <Avatar name={name ?? email} className="shrink-0" />
      <span className="min-w-0">
        <span className="block break-words font-semibold text-ink">{name ?? email}</span>
        {name ? (
          <span className="block break-words text-note text-ink-tertiary">{email}</span>
        ) : null}
      </span>
    </span>
  )
}

const ROLE_GUIDE = [
  {
    key: 'top',
    title: 'members.roles.top',
    icon: ShieldCheck,
    lines: ['members.roles.top.can1', 'members.roles.top.can2', 'members.roles.top.cannot'],
  },
  {
    key: 'admin',
    title: 'profileRole.admin',
    icon: Users,
    lines: ['members.roles.admin.can1', 'members.roles.admin.can2', 'members.roles.admin.cannot'],
  },
  {
    key: 'member',
    title: 'profileRole.member',
    icon: PencilLine,
    lines: [
      'members.roles.member.can1',
      'members.roles.member.can2',
      'members.roles.member.cannot',
    ],
  },
] as const satisfies readonly { icon: LucideIcon; [key: string]: unknown }[]

/** What the roles are, for whoever chooses them. The last line of each is what it cannot do. */
function RoleGuide() {
  const t = useT()
  return (
    <section className="space-y-3">
      <h2 className="text-h3 text-ink">{t('members.roles.title')}</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {ROLE_GUIDE.map(({ key, title, icon: Icon, lines }) => (
          <Card key={key} as="section">
            <h3 className="flex items-center gap-2 text-h3 text-ink">
              <Icon className="size-5 shrink-0" aria-hidden />
              {t(title)}
            </h3>
            <p className="mt-1 text-small text-ink-secondary">{t(`members.roles.${key}.note`)}</p>
            <ul className="mt-4 space-y-2 text-small text-ink">
              {lines.map((line) => {
                const Sign = line.endsWith('cannot') ? X : Check
                return (
                  <li key={line} className="flex items-start gap-2">
                    <Sign
                      className={
                        line.endsWith('cannot')
                          ? 'mt-0.5 size-4 shrink-0 text-ink-secondary'
                          : 'mt-0.5 size-4 shrink-0 text-brand-fg'
                      }
                      aria-hidden
                    />
                    {t(line)}
                  </li>
                )
              })}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  )
}

/** The columns of both lists: who, their role, what they can open, when or how it stands. */
type Row = { key: string; actions: ReactNode } & Record<(typeof COLUMNS)[number], ReactNode>
const COLUMNS = ['main', 'role', 'opens', 'detail'] as const

/**
 * Rows as a table on wide screens and as stacked cards on a phone, where a table of five columns
 * would scroll sideways and hide the actions.
 */
function ResponsiveRows({
  headers,
  rows,
}: {
  headers: Record<(typeof COLUMNS)[number], string>
  rows: Row[]
}) {
  const t = useT()
  return (
    <>
      <div className="hidden lg:block">
        <Table>
          <THead>
            <TR>
              {COLUMNS.map((column) => (
                <TH key={column}>{headers[column]}</TH>
              ))}
              <TH className="text-right">
                <span className="sr-only">{t('common.actions')}</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((row) => (
              <TR key={row.key}>
                {COLUMNS.map((column) => (
                  <TD key={column}>{row[column]}</TD>
                ))}
                <TD className="text-right">{row.actions}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface lg:hidden">
        {rows.map((row) => (
          <li key={row.key} className="space-y-3 p-4 text-small">
            {row.main}
            <dl className="space-y-2">
              {(['role', 'opens', 'detail'] as const).map((column) => (
                <div key={column} className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <dt className="w-24 shrink-0 text-note text-ink-tertiary">{headers[column]}</dt>
                  <dd className="min-w-0 flex-1 basis-40">{row[column]}</dd>
                </div>
              ))}
            </dl>
            {row.actions ? <div className="flex flex-wrap gap-1">{row.actions}</div> : null}
          </li>
        ))}
      </ul>
    </>
  )
}
