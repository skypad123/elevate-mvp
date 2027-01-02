import type { InvitationView, MemberAccess } from '@elevate/core'
import { Button, EmptyState, PageHeader, Skeleton } from '@elevate/web-ui'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { MailX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AccessPicker, useAccessChoices } from '../../components/access-picker'
import { accessChange, chosenFrom, forRole } from '../../lib/member-access'
import { useMemberActions, useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { InvitationGives } from './invite'
import { MembersClosed, MembersTrail, SaveBar, useRun } from './shared'

/** What an invitation that is still open will give. Its role stays: a new one takes its place. */
export function MemberInvitationPage() {
  const { invitationId = '' } = useParams()
  const { can } = useCurrentProfile()
  const canManage = can('members.manage')
  const members = useMembers(canManage)
  const t = useT()
  const errorMessage = useErrorMessage()
  if (!canManage) return <MembersClosed />
  const invitation = members.data?.invitations.find((i) => i.id === invitationId)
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
      ) : invitation ? (
        <InvitationAccess key={invitation.id} invitation={invitation} />
      ) : (
        <EmptyState icon={MailX} title={t('members.invitation.notFound')} />
      )}
    </>
  )
}

function InvitationAccess({ invitation }: { invitation: InvitationView }) {
  const { path } = useCurrentProfile()
  const t = useT()
  const navigate = useNavigate()
  const actions = useMemberActions()
  const choices = useAccessChoices()
  const { busy, run } = useRun()
  const { role, email } = invitation
  const before = chosenFrom(invitation.access)
  const [access, setAccess] = useState<MemberAccess>(before)
  const changed =
    accessChange(
      before,
      access,
      choices.courses.map((c) => ({ id: c.versionGroupId, name: c.title })),
      choices.classes.map((c) => ({ id: c.id, name: c.name })),
    ).count > 0
  return (
    <>
      <PageHeader
        title={t('members.invitation.title', { email })}
        description={t('members.invitation.role', { role: t(`profileRole.${role}`) })}
      />
      <div className="space-y-6">
        <AccessPicker
          role={role}
          value={access}
          before={before}
          onChange={setAccess}
          choices={choices}
        />
        <SaveBar
          actions={
            <>
              <Button asChild variant="secondary">
                <Link to={path('/members')}>{t('common.cancel')}</Link>
              </Button>
              <Button
                disabled={!changed}
                loading={busy !== null}
                onClick={() =>
                  void run(
                    invitation.id,
                    () => actions.changeInvitation(invitation.id, forRole(role, access)),
                    t('members.toast.saved', { name: email }),
                  ).then((ok) => ok && navigate(path('/members')))
                }
              >
                {t('common.save')}
              </Button>
            </>
          }
        >
          <InvitationGives role={role} access={access} />
        </SaveBar>
      </div>
    </>
  )
}
