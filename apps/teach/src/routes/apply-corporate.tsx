import {
  type CorporateApplicationInput,
  ENTITY_TYPES,
  type EntityType,
  isValidUen,
  normaliseUen,
  type ProfileView,
  suggestSiteSlug,
  UEN_EXAMPLE,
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
  NativeSelect,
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
import { fillSlots, useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { api } from '../lib/api'
import { teachKeys } from '../lib/keys'
import { lastProfileId, useCurrentProfile } from '../lib/profile'
import { learnerUrl, profilePath } from '../lib/urls'

/** `/apply/company`: the form that opens a corporate profile, for a registered company. */
export function CorporateApplyPage() {
  const { user } = usePortalAuth()
  const t = useT()
  // Someone who already teaches on a profile came here from the profile menu: give them a way back.
  const profiles = user?.profiles ?? []
  const last = lastProfileId()
  const back = profiles.find((p) => p.id === last) ?? profiles.find((p) => p.status === 'approved')
  return (
    <>
      {back ? (
        <Link
          to={profilePath(back.id)}
          className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="size-4" /> {t('companyApply.backTo', { name: back.displayName })}
        </Link>
      ) : null}
      <CompanyProfileForm existing={null} />
    </>
  )
}

/**
 * `/p/:profileId/apply`: the owner of a company profile that is still closed (ADR 017) opens it.
 */
export function CorporateReopenPage() {
  const { profile, profileId, role, type, status, path } = useCurrentProfile()
  const t = useT()
  if (type !== 'corporate') return <Navigate to="/apply" replace />
  if (status === 'approved') return <Navigate to={path()} replace />
  if (!profile) return null
  if (role !== 'owner')
    return (
      <EmptyState
        title={t('companyApply.ownerOnly.title')}
        body={t('companyApply.ownerOnly.body')}
        action={
          <Button asChild variant="secondary">
            <Link to={path()}>{t('common.back')}</Link>
          </Button>
        }
      />
    )
  return <CompanyProfileForm key={profileId} existing={profile} />
}

type Fields = {
  uen: string
  legalName: string
  entityType: EntityType
  displayName: string
  headline: string
  bio: string
}

function CompanyProfileForm({ existing }: { existing: ProfileView | null }) {
  const { refreshUser } = usePortalAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const entity = existing?.legalEntity ?? null
  const [form, setForm] = useState<Fields>({
    uen: entity?.uen ?? '',
    legalName: entity?.legalName ?? '',
    entityType: entity?.entityType ?? 'private_limited',
    displayName: existing?.displayName ?? '',
    headline: existing?.headline ?? '',
    bio: existing?.bio ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The address follows the name until the person types one of their own.
  const [typedAddress, setTypedAddress] = useState<string | null>(existing?.siteSlug ?? null)
  const siteSlug = typedAddress ?? suggestSiteSlug(form.displayName) ?? ''
  const [busy, setBusy] = useState(false)
  // The UEN is checked once the field is left or the form is sent, not from the first keystroke.
  const [uenChecked, setUenChecked] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const set = (key: keyof Fields) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const uen = normaliseUen(form.uen)
  const uenLooksWrong = uen.length > 0 && !isValidUen(uen, form.entityType)
  const showUenError = uenChecked && uenLooksWrong

  async function submit(e: FormEvent) {
    e.preventDefault()
    setUenChecked(true)
    if (uenLooksWrong || siteAddressProblem(siteSlug)) {
      focusFirstInvalid(formRef.current)
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const body: CorporateApplicationInput = { ...form, siteSlug }
      const { profile } = existing
        ? await unwrap(
            await api.teach.profiles[':profileId'].apply.corporate.$put({
              param: { profileId: existing.id },
              json: body,
            }),
          )
        : await unwrap(await api.teach.apply.corporate.$post({ json: body }))
      queryClient.setQueryData(teachKeys.profile(profile.id), profile)
      await refreshUser()
      toast({
        tone: 'success',
        title: t('companyApply.sent.title'),
        description: t('companyApply.sent.description'),
      })
      navigate(profilePath(profile.id), { replace: true })
    } catch (error) {
      const fields = fieldErrors(error)
      if (error instanceof ApiError && error.code === 'site_address_taken')
        fields.siteSlug = t('siteAddress.taken')
      if (error instanceof ApiError && error.code === 'site_address_needed')
        fields.siteSlug = t('siteAddress.needed')
      setErrors(fields)
      focusFirstInvalid(formRef.current)
      if (Object.keys(fields).length === 0)
        toast({
          tone: 'danger',
          title: t('companyApply.submit.failed'),
          description: errorMessage(error),
        })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8 animate-rise">
      <div className="space-y-3">
        <Eyebrow>{t('companyApply.eyebrow')}</Eyebrow>
        <h1 className="text-display text-ink">{t('companyApply.title')}</h1>
        <p className="max-w-reading text-body-lg text-ink-secondary">{t('companyApply.intro')}</p>
        {existing ? null : (
          <p className="text-small text-ink-secondary">
            {fillSlots(t('companyApply.personalInstead'), {
              link: (
                <Link to="/apply" className="font-semibold text-brand-fg hover:underline">
                  {t('companyApply.personalInstead.link')}
                </Link>
              ),
            })}
          </p>
        )}
      </div>

      <form ref={formRef} onSubmit={submit} className="space-y-6">
        <FormSection title={t('companyApply.company.title')}>
          <FieldGrid>
            <NativeSelect
              label={t('company.legalForm')}
              value={form.entityType}
              onChange={(e) => setForm((f) => ({ ...f, entityType: e.target.value as EntityType }))}
              error={errors.entityType}
            >
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`entityType.${type}`)}
                </option>
              ))}
            </NativeSelect>
            <Input
              label={t('company.uen')}
              hint={t('companyApply.uen.hint', { example: UEN_EXAMPLE[form.entityType] })}
              value={form.uen}
              onChange={set('uen')}
              onBlur={() => setUenChecked(true)}
              error={
                errors.uen ??
                (showUenError
                  ? t('companyApply.uen.invalid', { example: UEN_EXAMPLE[form.entityType] })
                  : undefined)
              }
              required
              maxLength={40}
              autoCapitalize="characters"
            />
            <Input
              label={t('company.legalName')}
              hint={t('companyApply.legalName.hint')}
              value={form.legalName}
              onChange={set('legalName')}
              error={errors.legalName}
              required
              maxLength={200}
            />
          </FieldGrid>
        </FormSection>

        <FormSection title={t('companyApply.public.title')}>
          <FieldGrid>
            <Input
              label={t('companyApply.publicName')}
              hint={t('companyApply.publicName.hint')}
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
              hint={t('companyApply.headline.hint')}
              value={form.headline}
              onChange={set('headline')}
              error={errors.headline}
              required
              maxLength={120}
              wrapperClassName="md:col-span-2 3xl:col-span-1"
            />
            <Textarea
              label={t('companyApply.about')}
              hint={t('companyApply.about.hint')}
              value={form.bio}
              onChange={set('bio')}
              error={errors.bio}
              required
              rows={6}
              wrapperClassName={fullRow}
            />
          </FieldGrid>
        </FormSection>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-end sm:gap-8">
          <div className="space-y-2">
            <p className="text-small text-ink-tertiary">{t('companyApply.agreement')}</p>
            <p className="text-small text-ink-tertiary">{t('companyApply.agreementPreviews')}</p>
          </div>
          <Button
            type="submit"
            variant="accent"
            size="lg"
            loading={busy}
            iconRight={ArrowRight}
            className="shrink-0"
          >
            {t('companyApply.submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
