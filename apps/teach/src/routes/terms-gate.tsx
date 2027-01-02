import { ORGANISATION_TERMS_VERSION, type ProfileView } from '@elevate/core'
import { Button, Card, Dialog, useToast } from '@elevate/web-ui'
import { ApiError, unwrap } from '@elevate/web-ui/portal'
import { useErrorMessage, usePreferences } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { TermsAgreement, TermsText } from '../components/terms'
import { api } from '../lib/api'
import { useClassActions, useClassSales } from '../lib/classes'
import { teachKeys } from '../lib/keys'
import { useCurrentProfile } from '../lib/profile'
import { useSignInAgain } from '../lib/queries'

/**
 * What an organisation shows in place of the portal until its owner accepts the current terms
 * (ADR 024). The owner reads and accepts them here; everyone else is told who has to.
 */
export function TermsGate({ profile }: { profile: ProfileView }) {
  const { role } = useCurrentProfile()
  const { t, locale } = usePreferences()
  const { toast } = useToast()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const [agreed, setAgreed] = useState(false)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = profile.displayName

  if (role !== 'owner')
    return (
      <Card as="section" className="max-w-reading space-y-3">
        <h1 className="text-h1 text-ink">{t('terms.waiting.title')}</h1>
        <p className="text-body text-ink-secondary">
          {t('terms.waiting.body', { email: profile.owner.email, name })}
        </p>
      </Card>
    )

  async function accept() {
    if (!agreed) {
      setMissing(true)
      return
    }
    setBusy(true)
    try {
      await unwrap(
        await api.teach.profiles[':profileId'].terms.accept.$post({
          param: { profileId: profile.id },
          json: { termsVersion: ORGANISATION_TERMS_VERSION, locale },
        }),
      )
      toast({ tone: 'success', title: t('terms.accept.done') })
      await queryClient.invalidateQueries({ queryKey: teachKeys.profile(profile.id) })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('terms.accept.failed'),
        description:
          error instanceof ApiError && error.code === 'terms_version'
            ? t('terms.changed')
            : errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-h1 text-ink">{t('terms.gate.title')}</h1>
        <p className="max-w-reading text-body text-ink-secondary">
          {t('terms.gate.body', { name })}
        </p>
      </div>
      <Card as="section">
        <TermsText />
      </Card>
      <TermsAgreement
        readable={false}
        checked={agreed}
        onChange={(next) => {
          setAgreed(next)
          setMissing(false)
        }}
        error={missing ? t('terms.agree.required') : undefined}
      />
      <div className="flex flex-wrap gap-3">
        <Button variant="accent" loading={busy} onClick={() => void accept()}>
          {t('terms.accept')}
        </Button>
        {profile.classesEnabled ? <StopSelling /> : null}
      </div>
    </div>
  )
}

/** The one thing an owner can still do without accepting: stop selling classes. */
function StopSelling() {
  const { t } = usePreferences()
  const { toast } = useToast()
  const errorMessage = useErrorMessage()
  const signInAgain = useSignInAgain()
  const sales = useClassSales()
  const actions = useClassActions()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  if (sales.data?.payoutMode !== 'manual' || sales.data.leaveRequestedAt) return null

  async function leave() {
    setBusy(true)
    try {
      await actions.leaveClassSales()
      toast({ tone: 'success', title: t('classSales.leave.done') })
      setConfirm(false)
    } catch (error) {
      if (!signInAgain(error))
        toast({
          tone: 'danger',
          title: t('classSales.leave.failed'),
          description: errorMessage(error),
        })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setConfirm(true)}>
        {t('classSales.leave')}
      </Button>
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('classSales.leave.title')}
        description={t('classSales.leave.description')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              {t('classSales.leave.keep')}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void leave()}>
              {t('classSales.leave.confirm')}
            </Button>
          </>
        }
      />
    </>
  )
}
