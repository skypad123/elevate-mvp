import {
  type OpenOrganisation,
  ORGANISATION_TERMS_VERSION,
  type ProfileView,
  suggestSiteSlug,
} from '@elevate/core'
import {
  Button,
  EmptyState,
  Eyebrow,
  FieldGrid,
  FormSection,
  focusFirstInvalid,
  fullRow,
  Input,
  Textarea,
  useToast,
} from '@elevate/web-ui'
import {
  ApiError,
  fieldErrors,
  SiteAddressField,
  siteAddressProblem,
  unwrap,
  usePortalAuth,
} from '@elevate/web-ui/portal'
import { useErrorMessage, usePreferences } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { TermsAgreement } from '../components/terms'
import { api } from '../lib/api'
import { teachKeys } from '../lib/keys'
import { lastProfileId, useCurrentProfile } from '../lib/profile'
import { learnerUrl, profilePath } from '../lib/urls'

/** `/apply`: the form that opens a new organisation. A person may own several. */
export function ApplyPage() {
  const { user } = usePortalAuth()
  const { t } = usePreferences()
  // Someone who already has an organisation came here from its menu: give them a way back.
  const mine = user?.profiles ?? []
  const last = lastProfileId()
  const back = mine.find((p) => p.id === last) ?? mine.find((p) => p.status === 'approved')
  return (
    <>
      {back ? (
        <Link
          to={profilePath(back.id)}
          className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="size-4" />{' '}
          {t('organisationForm.backTo', { name: back.displayName })}
        </Link>
      ) : null}
      <OrganisationForm existing={null} firstOne={mine.length === 0} />
    </>
  )
}

/** `/p/:profileId/apply`: the owner of an organisation that is still closed (ADR 017) opens it. */
export function ReopenPage() {
  const { profile, profileId, role, status, path } = useCurrentProfile()
  const { t } = usePreferences()
  if (status === 'approved') return <Navigate to={path()} replace />
  if (!profile) return null
  if (role !== 'owner')
    return (
      <EmptyState
        title={t('organisationForm.ownerOnly.title')}
        body={t('organisationForm.ownerOnly.body')}
        action={
          <Button asChild variant="secondary">
            <Link to={path()}>{t('common.back')}</Link>
          </Button>
        }
      />
    )
  return <OrganisationForm key={profileId} existing={profile} firstOne={false} />
}

function OrganisationForm({
  existing,
  firstOne,
}: {
  existing: ProfileView | null
  /** The first one starts with the person's own name, which is often what they teach under. */
  firstOne: boolean
}) {
  const { name, refreshUser } = usePortalAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { t, locale } = usePreferences()
  const errorMessage = useErrorMessage()
  const [agreed, setAgreed] = useState(false)
  const [form, setForm] = useState<Omit<OpenOrganisation, 'termsVersion' | 'locale'>>({
    displayName: existing?.displayName ?? (firstOne ? (name ?? '') : ''),
    headline: existing?.headline ?? '',
    bio: existing?.bio ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The address follows the name until the person types one of their own.
  const [typedAddress, setTypedAddress] = useState<string | null>(existing?.siteSlug ?? null)
  const siteSlug = typedAddress ?? suggestSiteSlug(form.displayName) ?? ''
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (siteAddressProblem(siteSlug)) {
      focusFirstInvalid(formRef.current)
      return
    }
    if (!agreed) {
      setErrors({ terms: t('terms.agree.required') })
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const json: OpenOrganisation = {
        ...form,
        siteSlug,
        termsVersion: ORGANISATION_TERMS_VERSION,
        locale,
      }
      const { profile } = existing
        ? await unwrap(
            await api.teach.profiles[':profileId'].apply.$put({
              param: { profileId: existing.id },
              json,
            }),
          )
        : await unwrap(await api.teach.apply.$post({ json }))
      queryClient.setQueryData(teachKeys.profile(profile.id), profile)
      await refreshUser()
      toast({
        tone: 'success',
        title: t('organisationForm.sent.title'),
        description: t('organisationForm.sent.description'),
      })
      navigate(profilePath(profile.id), { replace: true })
    } catch (error) {
      const fields = fieldErrors(error)
      if (error instanceof ApiError && error.code === 'site_address_taken')
        fields.siteSlug = t('siteAddress.taken')
      if (error instanceof ApiError && error.code === 'terms_version')
        fields.terms = t('terms.changed')
      if (error instanceof ApiError && error.code === 'site_address_needed')
        fields.siteSlug = t('siteAddress.needed')
      setErrors(fields)
      focusFirstInvalid(formRef.current)
      if (Object.keys(fields).length === 0)
        toast({
          tone: 'danger',
          title: t('organisationForm.submit.failed'),
          description: errorMessage(error),
        })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8 animate-rise">
      <div className="space-y-3">
        <Eyebrow>{t('organisationForm.eyebrow')}</Eyebrow>
        <h1 className="text-display text-ink">
          {existing ? t('organisationForm.reopen.title') : t('organisationForm.title')}
        </h1>
        <p className="max-w-reading text-body-lg text-ink-secondary">
          {t('organisationForm.intro')}
        </p>
      </div>

      <form ref={formRef} onSubmit={submit} className="space-y-6">
        <FormSection
          title={t('organisationForm.public.title')}
          description={t('organisationForm.public.description')}
        >
          <FieldGrid>
            <Input
              label={t('profileField.displayName')}
              hint={t('organisationForm.name.hint')}
              value={form.displayName}
              onChange={set('displayName')}
              error={errors.displayName}
              required
              maxLength={80}
            />
            <SiteAddressField
              value={siteSlug}
              onChange={setTypedAddress}
              learnerUrl={learnerUrl()}
              error={errors.siteSlug}
              required
            />
            <Input
              label={t('profileField.headline')}
              hint={t('organisationForm.headline.hint')}
              value={form.headline}
              onChange={set('headline')}
              error={errors.headline}
              required
              maxLength={120}
              wrapperClassName="md:col-span-2 3xl:col-span-1"
            />
            <Textarea
              label={t('profileField.bio')}
              hint={t('organisationForm.about.hint')}
              value={form.bio}
              onChange={set('bio')}
              error={errors.bio}
              required
              rows={6}
              wrapperClassName={fullRow}
            />
          </FieldGrid>
          {existing ? null : (
            <p className="text-small text-ink-secondary">{t('organisationForm.plan')}</p>
          )}
        </FormSection>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-end sm:gap-8">
          <TermsAgreement
            checked={agreed}
            onChange={(next) => {
              setAgreed(next)
              setErrors(({ terms: _, ...rest }) => rest)
            }}
            error={errors.terms}
          />
          <Button
            type="submit"
            variant="accent"
            size="lg"
            loading={busy}
            iconRight={ArrowRight}
            className="shrink-0"
          >
            {t('organisationForm.submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
