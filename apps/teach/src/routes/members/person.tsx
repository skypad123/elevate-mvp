import type { MemberAccess, MembershipRole, MemberView } from '@elevate/core'
import { Avatar, Badge, Button, Card, EmptyState, Skeleton } from '@elevate/web-ui'
import { useErrorMessage, useFormatDate, useFormatList, useT } from '@elevate/web-ui/preferences'
import { CircleAlert, Trash2, UserX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  type AccessChoices,
  AccessPicker,
  RoleCards,
  useAccessChoices,
} from '../../components/access-picker'
import { DateTile } from '../../components/class-status'
import { type AccessChange, accessChange, chosenFrom, forRole } from '../../lib/member-access'
import { useMemberActions, useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { AskFirst } from './ask'
import { MembersClosed, MembersTrail, type Move, nameOf, SaveBar, useRun } from './shared'

/** One person: their role, and the courses and classes they can open. */
export function MemberPage() {
  const { userId = '' } = useParams()
  const { can } = useCurrentProfile()
  const canRead = can('members.read')
  const members = useMembers(canRead)
  const t = useT()
  const errorMessage = useErrorMessage()
  if (!canRead) return <MembersClosed />
  const member = members.data?.members.find((m) => m.userId === userId)
  return (
    <>
      <MembersTrail />
      {members.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : members.isError ? (
        <EmptyState
          tone="danger"
          title={t('members.list.loadFailed')}
          body={errorMessage(members.error)}
        />
      ) : member ? (
        <MemberForm key={member.userId} member={member} />
      ) : (
        <EmptyState icon={UserX} title={t('members.person.notFound')} />
      )}
    </>
  )
}

const itemsOf = (choices: AccessChoices) =>
  [
    choices.courses.map((c) => ({ id: c.versionGroupId, name: c.title })),
    choices.classes.map((c) => ({ id: c.id, name: c.name })),
  ] as const

function MemberForm({ member }: { member: MemberView }) {
  const { can, path } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  const navigate = useNavigate()
  const actions = useMemberActions()
  const choices = useAccessChoices()
  const { busy, run } = useRun()
  const before = chosenFrom(member.access)
  const [role, setRole] = useState<MembershipRole>(member.role)
  const [access, setAccess] = useState<MemberAccess>(before)
  const [asking, setAsking] = useState<Move | null>(null)
  const name = nameOf(member)
  const manages = can(member.role === 'superadmin' ? 'members.manageSuperadmins' : 'members.manage')
  const after = forRole(role, access)
  // A new role takes the whole choice with it, so only its name is said.
  const change = accessChange(before, after, ...itemsOf(choices))
  const roleChanged = role !== member.role
  const { editing } = member
  // A course that is being edited now and would be taken away.
  const closes =
    editing &&
    role !== 'superadmin' &&
    !after.allCourses &&
    !after.courseGroupIds.includes(editing.versionGroupId)
  const added = formatDate(member.addedAt)

  return (
    <>
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-5">
          <Avatar name={name} size="lg" className="shrink-0" />
          <div className="min-w-0">
            <h1 tabIndex={-1} className="break-words text-h1 text-ink focus:outline-none">
              {name}
            </h1>
            <p className="break-words text-body text-ink-secondary">
              {member.name ? `${member.email} · ` : ''}
              {member.addedBy
                ? t('members.person.addedBy', { date: added, name: member.addedBy })
                : t('members.person.added', { date: added })}
            </p>
          </div>
        </div>
        {manages ? (
          <Button
            variant="secondary"
            icon={Trash2}
            onClick={() =>
              setAsking({
                key: 'remove',
                title: t('members.remove.title', { name }),
                description: t('members.remove.description'),
                confirm: t('common.remove'),
                danger: true,
                perform: () => actions.remove(member.userId),
                done: t('members.toast.removed', { name }),
              })
            }
          >
            {t('members.remove')}
          </Button>
        ) : null}
      </header>
      {!manages ? (
        <EmptyState
          title={t(`profileRole.${member.role}`)}
          body={t(
            member.role === 'superadmin' ? 'members.person.readOnly' : 'members.noAccess.title',
          )}
        />
      ) : (
        <div className="space-y-6">
          <RoleCards value={role} onChange={setRole} />
          {closes ? (
            <p className="flex items-start gap-3 rounded-card border border-warning bg-warning-tint px-card-pad py-4 text-small text-ink">
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              <span>
                <strong className="font-semibold">
                  {t('members.editing', { name, course: editing.title })}
                </strong>{' '}
                {t('members.editing.note')}
              </span>
            </p>
          ) : null}
          <AccessPicker
            role={role}
            value={access}
            before={before}
            onChange={setAccess}
            choices={choices}
            beside={choices.hasClasses ? <Teaches teaches={member.teaches} /> : null}
          />
          <SaveBar
            actions={
              <>
                <Button asChild variant="secondary">
                  <Link to={path('/members')}>{t('common.cancel')}</Link>
                </Button>
                <Button
                  disabled={!roleChanged && change.count === 0}
                  loading={busy === 'save'}
                  onClick={() =>
                    void run(
                      'save',
                      () => actions.change(member.userId, { role, access: after }),
                      t('members.toast.saved', { name }),
                    ).then((ok) => ok && navigate(path('/members')))
                  }
                >
                  {t('common.save')}
                </Button>
              </>
            }
          >
            <Changes role={roleChanged ? role : null} change={change} />
          </SaveBar>
        </div>
      )}
      <AskFirst
        move={asking}
        busy={busy}
        onClose={() => setAsking(null)}
        onConfirm={(move) =>
          void run(move.key, move.perform, move.done).then((ok) => ok && navigate(path('/members')))
        }
      />
    </>
  )
}

/** "2 changes. Adds Glazing and Colour. Takes away Handbuilding at Home. They get an email." */
function Changes({ role, change }: { role: MembershipRole | null; change: AccessChange }) {
  const t = useT()
  const list = useFormatList()
  // What a superadmin was given before is not "taken away": they have everything now.
  const shown = role === 'superadmin' ? { ...change, added: [], removed: [], count: 0 } : change
  const count = shown.count + (role ? 1 : 0)
  if (count === 0) return <>{t('members.changes.none')}</>
  const every = (kind: 'added' | 'removed') =>
    role === 'superadmin'
      ? []
      : [
          ...(change.everyCourse === kind ? [t('members.opens.everyCourse')] : []),
          ...(change.everyClass === kind ? [t('members.opens.everyClass')] : []),
        ]
  const added = [...every('added'), ...shown.added]
  const removed = [...every('removed'), ...shown.removed]
  return (
    <>
      <strong className="font-semibold">
        {t(count === 1 ? 'members.changes.one' : 'members.changes.other', { count })}
      </strong>{' '}
      {[
        role ? t('members.changes.role', { role: t(`profileRole.${role}`) }) : null,
        added.length ? t('members.changes.adds', { names: list(added) }) : null,
        removed.length ? t('members.changes.removes', { names: list(removed) }) : null,
        t('members.changes.email'),
      ]
        .filter(Boolean)
        .join(' ')}
    </>
  )
}

/** The classes a standard member opens, which are the ones they teach. */
function Teaches({ teaches }: { teaches: MemberView['teaches'] }) {
  const t = useT()
  const { path } = useCurrentProfile()
  const now = Date.now()
  return (
    <Card as="section" padded={false} className="overflow-hidden">
      <div className="px-card-pad py-4">
        <h2 className="text-h3 text-ink">{t('members.teaches.title')}</h2>
        <p className="mt-1 text-small text-ink-secondary">{t('members.teaches.note')}</p>
      </div>
      <ul>
        {teaches.map((c) => (
          <li
            key={c.classId}
            className="flex items-center gap-4 border-t border-border px-card-pad py-3"
          >
            <DateTile at={c.startsAt} timeZone={c.timeZone} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-small-strong text-ink">{c.name}</span>
              <span className="block text-note text-ink-secondary">
                {t(
                  c.sessions === 1
                    ? 'members.teaches.sessions.one'
                    : 'members.teaches.sessions.other',
                  { count: c.sessions },
                )}
              </span>
            </span>
            {c.status === 'cancelled' ? (
              <Badge>{t('members.pick.cancelled')}</Badge>
            ) : c.status === 'published' && c.endsAt && Date.parse(c.endsAt) <= now ? (
              <Badge>{t('members.pick.ended')}</Badge>
            ) : null}
            <Link
              to={path(`/classes/${c.classId}`)}
              className="shrink-0 text-small font-semibold text-brand-fg hover:underline"
            >
              {t('members.teaches.open')}
            </Link>
          </li>
        ))}
        {teaches.length === 0 ? (
          <li className="border-t border-border px-card-pad py-4 text-small text-ink-secondary">
            {t('members.teaches.none')}
          </li>
        ) : null}
      </ul>
    </Card>
  )
}
