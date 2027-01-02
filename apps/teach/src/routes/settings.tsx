import type { MediaAssetView } from '@elevate/core'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  DescriptionList,
  Dialog,
  formatBps,
  Input,
  Logo,
  MediaUploader,
  Skeleton,
  Textarea,
  useToast,
} from '@elevate/web-ui'
import {
  AccountSettings,
  ApiError,
  fieldErrors,
  type SettingsSection,
  SettingsSections,
  unwrap,
  usePortalAuth,
} from '@elevate/web-ui/portal'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import {
  BadgeCheck,
  Building2,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  ImageIcon,
  Layers,
  ScrollText,
} from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { StripeCard } from '../components/stripe-card'
import { TermsText } from '../components/terms'
import { api } from '../lib/api'
import { useClassActions, useClassSales } from '../lib/classes'
import { teachKeys } from '../lib/keys'
import { useMemberActions } from '../lib/members'
import { useCurrentProfile } from '../lib/profile'
import { useSignInAgain } from '../lib/queries'
import { PlanSettings } from './plan'

/** For anyone but the owner: what their role is, and the way out. The owner cannot leave. */
function MembershipCard() {
  const { role, displayName } = useCurrentProfile()
  const { refreshUser } = usePortalAuth()
  const actions = useMemberActions()
  const navigate = useNavigate()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  if (role === 'owner' || role === 'staff') return null

  async function leave() {
    setBusy(true)
    try {
      await actions.leave()
      // The profile is gone from the user's list once the session is read again.
      await refreshUser()
      toast({ tone: 'success', title: t('membership.leave.done', { name: displayName }) })
      // The home page opens another profile, or the start page, which says they left this one.
      navigate('/', { replace: true, state: { left: displayName } })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('membership.leave.failed'),
        description: errorMessage(error),
      })
      setBusy(false)
    }
  }

  return (
    <Card as="section" className="space-y-3">
      <CardHeader
        title={t('membership.yourRole', { role: t(`profileRole.${role}`) })}
        description={t(`profileRole.${role}.summary`)}
      />
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        {t('membership.leave')}
      </Button>
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('membership.leave.title', { name: displayName })}
        description={t('membership.leave.description')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t('membership.leave.stay')}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void leave()}>
              {t('membership.leave.confirm')}
            </Button>
          </>
        }
      />
    </Card>
  )
}

/**
 * Class sales, for the owner of a profile that has classes on: the action that starts them, which
 * asks once more because it moves every payout; while Stripe is being switched, "Finishing
 * set-up"; once started, the date and the way to give notice; after notice, the leave date.
 * Starting and leaving need a sign-in
 * from the last 24 hours, handled as the Stripe link buttons handle it.
 */
function ClassSalesCard() {
  const { profile, can } = useCurrentProfile()
  const show = can('stripe.links') && !!profile?.classesEnabled
  const sales = useClassSales(show)
  const actions = useClassActions()
  const signInAgain = useSignInAgain()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const formatDate = useFormatDate()
  const [busy, setBusy] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmStart, setConfirmStart] = useState(false)
  if (!show) return null

  const status = sales.data
  const mode = status?.payoutMode ?? null
  const leaving = mode === 'manual' && !!status?.leaveRequestedAt
  const state: 'off' | 'switching' | 'on' | 'leaving' =
    mode === 'switching' ? 'switching' : leaving ? 'leaving' : mode === 'manual' ? 'on' : 'off'
  const badgeTone = {
    off: 'neutral',
    switching: 'warning',
    on: 'success',
    leaving: 'warning',
  } as const

  async function start() {
    setBusy(true)
    try {
      const next = await actions.startClassSales()
      toast({
        tone: 'success',
        title:
          next.payoutMode === 'manual'
            ? t('classSales.start.done')
            : t('classSales.start.switching'),
      })
      setConfirmStart(false)
    } catch (error) {
      if (!signInAgain(error)) {
        toast({
          tone: 'danger',
          title: t('classSales.start.failed'),
          description:
            error instanceof ApiError && error.code === 'not_payable'
              ? t('classSales.notPayable')
              : errorMessage(error),
        })
        // Someone else may have opted in or out meanwhile.
        void sales.refetch()
      }
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    try {
      await actions.leaveClassSales()
      toast({ tone: 'success', title: t('classSales.leave.done') })
      setConfirmLeave(false)
    } catch (error) {
      if (!signInAgain(error)) {
        toast({
          tone: 'danger',
          title: t('classSales.leave.failed'),
          description: errorMessage(error),
        })
        void sales.refetch()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title={t('classSales.title')}
        description={t('classSales.description')}
        action={
          status ? (
            <Badge tone={badgeTone[state]}>{t(`classSales.badge.${state}`)}</Badge>
          ) : undefined
        }
      />
      {sales.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : sales.isError || !status ? (
        <p className="text-small text-danger">{t('classSales.loadFailed')}</p>
      ) : state === 'switching' ? (
        <p className="text-small text-ink-secondary">{t('classSales.switching')}</p>
      ) : state === 'leaving' ? (
        <p className="text-small text-ink-secondary">
          {t('classSales.leaving', {
            requested: formatDate(status.leaveRequestedAt),
            leaveOn: formatDate(status.leaveOn),
          })}
        </p>
      ) : state === 'on' ? (
        <>
          <p className="text-small text-ink-secondary">
            {t('classSales.started', { date: formatDate(status.acceptedAt) })}
          </p>
          <div>
            <Button variant="secondary" size="sm" onClick={() => setConfirmLeave(true)}>
              {t('classSales.leave')}
            </Button>
          </div>
        </>
      ) : (
        <>
          {status.acceptedAt ? (
            <p className="text-small text-ink-secondary">{t('classSales.leftBefore')}</p>
          ) : null}
          {status.payable ? (
            <div className="flex justify-end">
              <Button onClick={() => setConfirmStart(true)}>{t('classSales.start')}</Button>
            </div>
          ) : (
            <p className="rounded-control bg-surface-muted px-3 py-2 text-small text-ink-secondary">
              {t('classSales.notPayable')}
            </p>
          )}
        </>
      )}
      <Dialog
        open={confirmStart}
        onOpenChange={setConfirmStart}
        title={t('classSales.start.title')}
        description={t('classSales.start.description')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmStart(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={busy} onClick={() => void start()}>
              {t('classSales.start')}
            </Button>
          </>
        }
      />
      <Dialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title={t('classSales.leave.title')}
        description={t('classSales.leave.description')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmLeave(false)}>
              {t('classSales.leave.keep')}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void leave()}>
              {t('classSales.leave.confirm')}
            </Button>
          </>
        }
      />
    </Card>
  )
}

/**
 * The branding on the profile's course site: Elevate's logo until the profile has one of its own.
 * The preview is on the light ground of the site's menu.
 */
function CourseSiteBrandingCard({
  onSave,
}: {
  onSave: (logoMediaId: string | null) => Promise<void>
}) {
  const { profile, profileId, can } = useCurrentProfile()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [upload, setUpload] = useState<MediaAssetView | null>(null)
  if (!profile) return null
  const canEdit = can('profile.edit')

  async function setLogo(asset: MediaAssetView | null) {
    setUpload(asset)
    // An upload that is still processing calls back again when it is ready.
    if (asset && asset.status !== 'ready') return
    try {
      await onSave(asset?.id ?? null)
      setUpload(null)
      toast({
        tone: 'success',
        title: asset ? t('siteBranding.saved') : t('siteBranding.removed'),
      })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('siteBranding.saveFailed'),
        description: errorMessage(error),
      })
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader title={t('siteBranding.title')} description={t('siteBranding.description')} />
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-60 items-center rounded-control border border-border bg-surface-muted px-4">
          {profile.logoUrl ? (
            <img
              src={profile.logoUrl}
              alt={t('siteBranding.preview.own')}
              className="max-h-12 max-w-full object-contain"
            />
          ) : (
            <Logo size="sm" />
          )}
        </div>
        {profile.logoMediaId && canEdit ? (
          <Button variant="ghost" size="sm" onClick={() => void setLogo(null)}>
            {t('siteBranding.remove')}
          </Button>
        ) : null}
      </div>
      <MediaUploader
        api={api}
        profileId={profileId}
        kind="image"
        value={upload}
        disabled={!canEdit}
        onChange={setLogo}
        label={profile.logoMediaId ? t('siteBranding.replace') : t('siteBranding.upload')}
      />
      <p className="text-note text-ink-tertiary">{t('siteBranding.hint')}</p>
    </Card>
  )
}

/** The address of the profile's course site. Only Support changes it, so this only shows it. */
function CourseSiteCard() {
  const { profile } = useCurrentProfile()
  const { toast } = useToast()
  const t = useT()
  if (!profile?.siteUrl) return null
  const { siteUrl } = profile

  async function copy() {
    try {
      await navigator.clipboard.writeText(siteUrl)
      toast({ tone: 'success', title: t('siteAddress.copied') })
    } catch {
      toast({ tone: 'danger', title: t('siteAddress.copyFailed') })
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title={t('siteAddress.card.title')}
        description={t('siteAddress.card.description')}
      />
      <p className="break-all font-semibold text-ink">{siteUrl.replace(/^https?:\/\//, '')}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" icon={Copy} onClick={() => void copy()}>
          {t('siteAddress.copy')}
        </Button>
        <Button asChild variant="ghost" size="sm" icon={ExternalLink}>
          <a href={siteUrl} target="_blank" rel="noreferrer">
            {t('siteAddress.open')}
          </a>
        </Button>
      </div>
      <p className="text-note text-ink-tertiary">{t('siteAddress.changeNote')}</p>
    </Card>
  )
}

/** The open organisation's settings. A person's own are behind their name (`AccountPage`). */
/** The terms in force, and who accepted them for the organisation. */
function AcceptedTerms() {
  const { profile } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  const accepted = profile?.terms?.accepted
  return (
    <Card as="section" className="space-y-4">
      {accepted ? (
        <p className="text-small text-ink-secondary">
          {accepted.by
            ? t('terms.accepted', { name: accepted.by, date: formatDate(accepted.at) })
            : t('terms.accepted.unnamed', { date: formatDate(accepted.at) })}
        </p>
      ) : null}
      <TermsText />
    </Card>
  )
}

export function SettingsPage() {
  const { profile, profileId, displayName, can } = useCurrentProfile()
  const t = useT()
  const sections: SettingsSection[] = [
    {
      id: 'details',
      label: t('organisationSettings.section.details'),
      icon: Building2,
      content: <OrganisationDetails key={profileId} />,
    },
    {
      id: 'branding',
      label: t('organisationSettings.section.branding'),
      icon: ImageIcon,
      content: <OrganisationBranding key={profileId} />,
    },
    ...(profile?.siteUrl
      ? [
          {
            id: 'site',
            label: t('organisationSettings.section.site'),
            icon: Globe,
            content: <CourseSiteCard />,
          },
        ]
      : []),
    // Only for the owner and superadmins: the API would refuse anyone else.
    ...(can('plan.read')
      ? [
          {
            id: 'plan',
            label: t('organisationSettings.section.plan'),
            icon: Layers,
            content: <PlanSettings key={profileId} />,
          },
        ]
      : []),
    ...(can('payouts.read')
      ? [
          {
            id: 'payments',
            label: t('organisationSettings.section.payments'),
            icon: CreditCard,
            content: (
              <>
                <StripeCard />
                <ClassSalesCard />
              </>
            ),
          },
        ]
      : []),
    {
      id: 'terms',
      label: t('organisationSettings.section.terms'),
      icon: ScrollText,
      content: <AcceptedTerms />,
    },
    {
      id: 'account',
      label: t('organisationSettings.section.membership'),
      icon: BadgeCheck,
      content: (
        <>
          <MembershipCard />
          <OrganisationAccountCard />
        </>
      ),
    },
  ]
  return (
    <SettingsSections
      title={t('organisationSettings.title')}
      description={t('organisationSettings.description', { name: displayName })}
      sections={sections}
    />
  )
}

/** The settings of whoever is signed in, in an organisation or outside one. */
export function AccountPage() {
  return <AccountSettings api={api} />
}

/** Sends a change to the open organisation and puts the answer in the cache every screen reads. */
function usePatchOrganisation() {
  const { profileId } = useCurrentProfile()
  const { refreshUser } = usePortalAuth()
  const queryClient = useQueryClient()
  return async (json: {
    displayName?: string
    headline?: string
    bio?: string
    avatarMediaId?: string | null
    logoMediaId?: string | null
  }) => {
    const { profile: saved } = await unwrap(
      await api.teach.profiles[':profileId'].profile.$patch({ param: { profileId }, json }),
    )
    queryClient.setQueryData(teachKeys.profile(profileId), saved)
    // The name in the user's own profile list comes from the session.
    await refreshUser()
  }
}

/** What the open organisation shows learners in words. */
function OrganisationDetails() {
  const { profile, can } = useCurrentProfile()
  const patch = usePatchOrganisation()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [form, setForm] = useState({ displayName: '', headline: '', bio: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const canEdit = can('profile.edit')

  // Fill the form once per profile: a later answer would throw away whatever is being typed.
  const filledFor = useRef<string | null>(null)
  useEffect(() => {
    if (profile && filledFor.current !== profile.id) {
      filledFor.current = profile.id
      setForm({
        displayName: profile.displayName,
        headline: profile.headline ?? '',
        bio: profile.bio ?? '',
      })
    }
  }, [profile])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await patch(form)
      toast({ tone: 'success', title: t('settings.teach.saved') })
    } catch (error) {
      setErrors(fieldErrors(error))
      toast({
        tone: 'danger',
        title: t('settings.teach.saveFailed'),
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save}>
      <Card as="section" className="space-y-5">
        <CardHeader
          title={t('settings.teach.details')}
          description={t('settings.teach.description')}
        />
        {canEdit ? null : (
          <p className="rounded-control bg-surface-muted px-3 py-2 text-small text-ink-secondary">
            {t('settings.teach.readOnly')}
          </p>
        )}
        <div className="grid grid-cols-1 gap-5 2xl:grid-cols-2">
          <Input
            label={t('profileField.displayName')}
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            error={errors.displayName}
            disabled={!canEdit}
            required
          />
          <Input
            label={t('profileField.headline')}
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            error={errors.headline}
            disabled={!canEdit}
            required
          />
        </div>
        <Textarea
          label={t('profileField.bio')}
          rows={7}
          value={form.bio}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
          error={errors.bio}
          disabled={!canEdit}
          required
        />
        {canEdit ? (
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>
              {t('settings.teach.save')}
            </Button>
          </div>
        ) : null}
      </Card>
    </form>
  )
}

/** The open organisation's picture, and the logo on its course site. */
function OrganisationBranding() {
  const { profile, profileId, can } = useCurrentProfile()
  const patch = usePatchOrganisation()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [upload, setUpload] = useState<MediaAssetView | null>(null)
  const canEdit = can('profile.edit')

  async function setAvatar(asset: MediaAssetView | null) {
    setUpload(asset)
    // An upload that is still processing calls back again when it is ready.
    if (asset && asset.status !== 'ready') return
    try {
      await patch({ avatarMediaId: asset?.id ?? null })
      setUpload(null)
      toast({
        tone: 'success',
        title: asset ? t('settings.teach.picture.saved') : t('settings.teach.picture.removed'),
      })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('settings.teach.picture.saveFailed'),
        description: errorMessage(error),
      })
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2 [&>*]:min-w-0">
      <Card as="section" className="space-y-4">
        <CardHeader
          title={t('settings.teach.picture')}
          description={t('settings.teach.picture.description')}
        />
        <div className="flex items-center gap-4">
          <Avatar name={profile?.displayName} url={profile?.avatarUrl} size="lg" />
          {profile?.avatarMediaId && canEdit ? (
            <Button variant="ghost" size="sm" onClick={() => setAvatar(null)}>
              {t('settings.teach.picture.remove')}
            </Button>
          ) : null}
        </div>
        <MediaUploader
          api={api}
          profileId={profileId}
          kind="image"
          value={upload}
          disabled={!canEdit}
          onChange={setAvatar}
          label={
            profile?.avatarMediaId
              ? t('settings.teach.picture.replace')
              : t('settings.teach.picture.upload')
          }
        />
      </Card>
      <CourseSiteBrandingCard onSave={(logoMediaId) => patch({ logoMediaId })} />
    </div>
  )
}

/** Who owns the open organisation, since when, and what Elevate takes of a sale. */
function OrganisationAccountCard() {
  const { profile } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  return (
    <Card as="section">
      <CardHeader title={t('account.title')} />
      <DescriptionList
        items={[
          { label: t('account.owner'), value: profile?.owner.email },
          // Only for those who see the organisation's money.
          ...(typeof profile?.commissionBps === 'number'
            ? [{ label: t('account.commission'), value: formatBps(profile.commissionBps) }]
            : []),
          { label: t('account.approved'), value: formatDate(profile?.openedAt) },
        ]}
      />
    </Card>
  )
}
