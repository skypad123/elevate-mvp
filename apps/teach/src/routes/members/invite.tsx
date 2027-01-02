import { fitsLimit, type MemberAccess, type MembershipRole } from '@elevate/core'
import { Button, Input, PageHeader, useToast } from '@elevate/web-ui'
import { ApiError, fieldErrors } from '@elevate/web-ui/portal'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { Send } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AccessPicker, RoleCards, useAccessChoices } from '../../components/access-picker'
import { forRole, NO_ACCESS } from '../../lib/member-access'
import { useMemberActions, useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { countsOf, MembersClosed, MembersTrail, SaveBar, useOpensLine } from './shared'

/** What an invitation gives, in words: the line beside the button that sends it. */
export function InvitationGives({ role, access }: { role: MembershipRole; access: MemberAccess }) {
  const t = useT()
  const opensLine = useOpensLine()
  if (role === 'superadmin') return <>{t('members.summary.superadmin')}</>
  const what = opensLine(countsOf(forRole(role, access)))
  if (!what) return <>{t('members.summary.nothing')}</>
  return (
    <>
      <strong className="font-semibold">{t('members.summary.lead', { what })}</strong>{' '}
      {t(`members.summary.${role}`)}
    </>
  )
}

/** Invites one person: their address, their role, and what they will be able to open. */
export function InvitePage() {
  const { can, path } = useCurrentProfile()
  const canManage = can('members.manage')
  const members = useMembers(canManage)
  const actions = useMemberActions()
  const choices = useAccessChoices()
  const navigate = useNavigate()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<MembershipRole>('member')
  const [access, setAccess] = useState<MemberAccess>(NO_ACCESS)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  if (!canManage) return <MembersClosed />
  const seats = members.data?.seats
  const full = !!seats && !fitsLimit(seats.limit, seats.used, 1)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    const to = email.trim()
    try {
      await actions.invite({ email: to, role, access: forRole(role, access) })
      toast({
        tone: 'success',
        title: t('members.toast.invited', { email: to }),
        description: t('members.toast.invited.description'),
      })
      navigate(path('/members'))
    } catch (error) {
      setErrors(fieldErrors(error))
      toast({
        tone: 'danger',
        title: t('members.toast.inviteFailed'),
        description:
          error instanceof ApiError && error.code === 'seat_limit'
            ? t('plan.members.full')
            : errorMessage(error),
      })
      setBusy(false)
    }
  }

  return (
    <>
      <MembersTrail />
      <PageHeader title={t('members.invite')} />
      <form onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2.35fr)]">
          <Input
            label={t('common.email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            hint={t('members.invite.hint')}
            placeholder="name@example.com"
            required
          />
          <RoleCards value={role} onChange={setRole} />
        </div>
        <AccessPicker role={role} value={access} onChange={setAccess} choices={choices} />
        <SaveBar
          actions={
            <>
              <Button asChild variant="secondary">
                <Link to={path('/members')}>{t('common.cancel')}</Link>
              </Button>
              <Button type="submit" icon={Send} loading={busy} disabled={full}>
                {t('members.invite.submit')}
              </Button>
            </>
          }
        >
          {full ? (
            <>
              {t('plan.members.full')}{' '}
              <Link
                to={path('/settings?section=plan')}
                className="font-semibold text-brand-fg hover:underline"
              >
                {t('plan.see')}
              </Link>
            </>
          ) : (
            <InvitationGives role={role} access={access} />
          )}
        </SaveBar>
      </form>
    </>
  )
}
