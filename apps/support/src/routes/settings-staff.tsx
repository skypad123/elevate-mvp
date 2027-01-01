import type { PersonSummary } from '@elevate/core'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  Input,
  NativeSelect,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useToast,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { type Access, accessOf, findAccount, setAccess, usePeople } from '../lib/queries'

const ACCESS: readonly Access[] = ['support_agent', 'super_admin']
const ACCESS_LABEL = { support_agent: 'role.supportAgent', super_admin: 'role.superAdmin' } as const
const CHANGE = {
  support_agent: {
    title: 'staff.change.supportAgent.title',
    effect: 'staff.change.supportAgent.effect',
  },
  super_admin: { title: 'staff.change.superAdmin.title', effect: 'staff.change.superAdmin.effect' },
} as const

const nameOf = (person: PersonSummary) => person.name ?? person.email

/**
 * Who works in Support. Everyone there can read the list; only a super admin changes it, and not
 * their own row. The API holds the same rules (`POST /support/people/:id/roles`).
 */
export function StaffCard() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { user: me, hasRole } = usePortalAuth()
  const queryClient = useQueryClient()
  const query = usePeople({ role: 'staff' })
  const canManage = hasRole('super_admin')
  const [adding, setAdding] = useState(false)
  /** What is waiting for a yes: new access for someone on the list, or none. */
  const [asked, setAsked] = useState<{ person: PersonSummary; to: Access | null } | null>(null)
  const [busy, setBusy] = useState(false)

  async function change(person: PersonSummary, to: Access | null, done: string) {
    setBusy(true)
    try {
      await setAccess(person, to)
      toast({ tone: 'success', title: done })
      setAsked(null)
      setAdding(false)
    } catch (error) {
      toast({ tone: 'danger', title: t('common.actionFailed'), description: errorMessage(error) })
    } finally {
      // Also after a failure: a change is up to two calls, and the first may have gone through.
      await queryClient.invalidateQueries({ queryKey: ['support', 'people'] })
      await queryClient.invalidateQueries({ queryKey: ['support', 'person'] })
      setBusy(false)
    }
  }

  return (
    <Card as="section">
      <CardHeader
        title={t('staff.title')}
        description={t('staff.description')}
        action={
          canManage ? (
            <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
              {t('staff.add')}
            </Button>
          ) : undefined
        }
      />
      {query.isPending ? (
        <Skeleton className="h-28 w-full" />
      ) : query.isError ? (
        <p role="alert" className="text-small text-danger">
          {t('staff.loadError')}: {errorMessage(query.error)}
        </p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{t('staff.column.person')}</TH>
              <TH>{t('staff.column.access')}</TH>
              {canManage ? <TH className="text-right">{t('common.actions')}</TH> : null}
            </TR>
          </THead>
          <TBody>
            {query.data.items.map((person) => {
              const access = accessOf(person)
              const isMe = person.id === me?.id
              return (
                <TR key={person.id}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar name={nameOf(person)} url={person.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold text-ink">
                          {nameOf(person)}
                          {isMe ? <Badge>{t('staff.you')}</Badge> : null}
                        </p>
                        {person.name ? (
                          <p className="text-note text-ink-tertiary">{person.email}</p>
                        ) : null}
                      </div>
                    </div>
                  </TD>
                  <TD>
                    {canManage && !isMe ? (
                      <NativeSelect
                        aria-label={t('staff.accessOf', { name: nameOf(person) })}
                        value={access ?? ''}
                        onChange={(e) => setAsked({ person, to: e.target.value as Access })}
                        wrapperClassName="w-44"
                      >
                        {ACCESS.map((option) => (
                          <option key={option} value={option}>
                            {t(ACCESS_LABEL[option])}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : access ? (
                      <span className="text-ink-secondary">{t(ACCESS_LABEL[access])}</span>
                    ) : null}
                  </TD>
                  {canManage ? (
                    <TD className="text-right">
                      {isMe ? null : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setAsked({ person, to: null })}
                        >
                          {t('common.remove')}
                        </Button>
                      )}
                    </TD>
                  ) : null}
                </TR>
              )
            })}
          </TBody>
        </Table>
      )}
      {canManage ? null : <p className="mt-3 text-note text-ink-tertiary">{t('staff.readOnly')}</p>}
      {adding ? (
        <AddStaffDialog
          busy={busy}
          onClose={() => setAdding(false)}
          onAdd={(person, to) =>
            change(person, to, t('staff.toast.added', { name: nameOf(person) }))
          }
        />
      ) : null}
      <Dialog
        open={!!asked}
        onOpenChange={(open) => !open && setAsked(null)}
        title={
          asked
            ? t(asked.to ? CHANGE[asked.to].title : 'staff.remove.title', {
                name: nameOf(asked.person),
              })
            : ''
        }
        description={asked ? t(asked.to ? CHANGE[asked.to].effect : 'staff.remove.effect') : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={asked?.to ? 'primary' : 'danger'}
              loading={busy}
              onClick={() =>
                asked &&
                change(
                  asked.person,
                  asked.to,
                  asked.to
                    ? t('staff.toast.changed')
                    : t('staff.toast.removed', { name: nameOf(asked.person) }),
                )
              }
            >
              {asked?.to ? t('staff.change.confirm') : t('common.remove')}
            </Button>
          </>
        }
      />
    </Card>
  )
}

/** Gives an existing account access to Support. Nobody is invited: the account has to be there. */
function AddStaffDialog({
  busy,
  onClose,
  onAdd,
}: {
  busy: boolean
  onClose: () => void
  onAdd: (person: PersonSummary, to: Access) => Promise<void>
}) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const [email, setEmail] = useState('')
  const [to, setTo] = useState<Access>('support_agent')
  const [error, setError] = useState<string>()
  const [looking, setLooking] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(undefined)
    setLooking(true)
    try {
      const person = await findAccount(email)
      if (!person) setError(t('staff.add.noAccount'))
      else if (accessOf(person)) setError(t('staff.add.already'))
      else await onAdd(person, to)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLooking(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('staff.add')}
      description={t('staff.add.description')}
    >
      <form onSubmit={submit} className="space-y-4">
        <Input
          label={t('common.email')}
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError(undefined)
          }}
          error={error}
          required
          autoFocus
        />
        <NativeSelect
          label={t('staff.column.access')}
          hint={t(CHANGE[to].effect)}
          value={to}
          onChange={(e) => setTo(e.target.value as Access)}
        >
          {ACCESS.map((option) => (
            <option key={option} value={option}>
              {t(ACCESS_LABEL[option])}
            </option>
          ))}
        </NativeSelect>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={busy || looking}>
            {t('staff.add')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
