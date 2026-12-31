import {
  type CorporateApplicationInput,
  ENTITY_TYPES,
  type EntityType,
  isValidUen,
  type MediaAssetView,
  normaliseUen,
  type ProfileView,
  suggestSiteSlug,
  UEN_EXAMPLE,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Eyebrow,
  focusFirstInvalid,
  Input,
  MediaUploader,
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

/** `/apply/company`: a registered company applies for a corporate profile. */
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
      <CompanyApplicationForm existing={null} />
    </>
  )
}

/**
 * `/p/:profileId/apply`: the owner of a company profile that is not approved edits its application
 * and sends it again. It goes back to the review queue.
 */
export function CorporateReapplyPage() {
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
  return <CompanyApplicationForm key={profileId} existing={profile} />
}

type Fields = {
  uen: string
  legalName: string
  entityType: EntityType
  displayName: string
  headline: string
  bio: string
  credentials: string
  teachingSampleUrl: string
}

function CompanyApplicationForm({ existing }: { existing: ProfileView | null }) {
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
    credentials: existing?.credentials ?? '',
    teachingSampleUrl: existing?.teachingSampleUrl ?? '',
  })
  /** A newly uploaded registry document; until there is one, a resubmission keeps the old one. */
  const [document, setDocument] = useState<MediaAssetView | null>(null)
  const [sample, setSample] = useState<MediaAssetView | null>(null)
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
  const documentId =
    document?.status === 'ready' ? document.id : (entity?.registryDocumentMediaId ?? null)
  const isResubmission = existing !== null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setUenChecked(true)
    if (uenLooksWrong || !documentId) {
      setErrors(documentId ? {} : { registryDocumentMediaId: t('companyApply.document.required') })
      focusFirstInvalid(formRef.current)
      return
    }
    if (siteSlug.trim() && siteAddressProblem(siteSlug)) {
      focusFirstInvalid(formRef.current)
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const body: CorporateApplicationInput = {
        uen: form.uen,
        legalName: form.legalName,
        entityType: form.entityType,
        registryDocumentMediaId: documentId,
        displayName: form.displayName,
        siteSlug: siteSlug.trim() || undefined,
        headline: form.headline,
        bio: form.bio,
        credentials: form.credentials,
        teachingSampleUrl: form.teachingSampleUrl.trim() || undefined,
        teachingSampleMediaId: sample?.id ?? existing?.teachingSampleMediaId ?? undefined,
      }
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
        <Eyebrow>
          {t(isResubmission ? 'companyApply.eyebrow.reapply' : 'companyApply.eyebrow.apply')}
        </Eyebrow>
        <h1 className="text-display text-ink">{t('companyApply.title')}</h1>
        <p className="max-w-2xl text-body-lg text-ink-secondary">{t('companyApply.intro')}</p>
        {!isResubmission ? (
          <p className="text-small text-ink-secondary">
            {fillSlots(t('companyApply.personalInstead'), {
              link: (
                <Link to="/apply" className="font-semibold text-brand-fg hover:underline">
                  {t('companyApply.personalInstead.link')}
                </Link>
              ),
            })}
          </p>
        ) : null}
        {existing?.status === 'rejected' && existing.reviewNote ? (
          <div className="rounded-card border border-warning bg-warning-tint p-4 text-small text-ink">
            <p className="mb-1 flex items-center gap-2 font-semibold">
              <Badge tone="warning">{t('companyApply.reviewerNote')}</Badge>
            </p>
            {existing.reviewNote}
          </div>
        ) : null}
      </div>

      <form ref={formRef} onSubmit={submit} className="space-y-6">
        <Card as="section" className="space-y-5">
          <h2 className="text-h2 text-ink">{t('companyApply.company.title')}</h2>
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
          <div className="space-y-2">
            <MediaUploader
              api={api}
              kind="document"
              value={document}
              onChange={setDocument}
              label={t(
                entity?.registryDocumentMediaId
                  ? 'companyApply.document.replace'
                  : 'companyApply.document.upload',
              )}
              hint={t('companyApply.document.hint')}
            />
            {entity?.registryDocumentMediaId && !document ? (
              <p className="text-small text-ink-tertiary">{t('companyApply.document.kept')}</p>
            ) : null}
            {errors.registryDocumentMediaId ? (
              <p role="alert" className="text-small text-danger">
                {errors.registryDocumentMediaId}
              </p>
            ) : null}
          </div>
        </Card>

        <Card as="section" className="space-y-5">
          <h2 className="text-h2 text-ink">{t('companyApply.public.title')}</h2>
          <Input
            label={t('companyApply.publicName')}
            hint={t('companyApply.publicName.hint')}
            value={form.displayName}
            onChange={set('displayName')}
            error={errors.displayName}
            required
            maxLength={80}
          />
          <Input
            label={t('profileField.headline')}
            hint={t('companyApply.headline.hint')}
            value={form.headline}
            onChange={set('headline')}
            error={errors.headline}
            required
            maxLength={120}
          />
          <Textarea
            label={t('companyApply.about')}
            hint={t('companyApply.about.hint')}
            value={form.bio}
            onChange={set('bio')}
            error={errors.bio}
            required
            rows={6}
          />
          <SiteAddressField
            value={siteSlug}
            onChange={setTypedAddress}
            learnerUrl={learnerUrl()}
            error={errors.siteSlug}
          />
        </Card>

        <Card as="section" className="space-y-5">
          <h2 className="text-h2 text-ink">{t('companyApply.teaching.title')}</h2>
          <Textarea
            label={t('companyApply.credentials')}
            hint={t('companyApply.credentials.hint')}
            value={form.credentials}
            onChange={set('credentials')}
            error={errors.credentials}
            required
            rows={5}
          />
          <MediaUploader
            api={api}
            kind="video"
            value={sample}
            onChange={setSample}
            label={t('companyApply.sample.upload')}
            hint={t('companyApply.sample.upload.hint')}
          />
          {existing?.teachingSampleMediaId && !sample ? (
            <p className="text-small text-ink-tertiary">{t('companyApply.sample.kept')}</p>
          ) : null}
          <Input
            label={t('companyApply.sample.link')}
            placeholder="https://youtube.com/…"
            value={form.teachingSampleUrl}
            onChange={set('teachingSampleUrl')}
            error={errors.teachingSampleUrl}
            type="url"
          />
        </Card>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
            {t(isResubmission ? 'companyApply.submit.reapply' : 'companyApply.submit.apply')}
          </Button>
        </div>
      </form>
    </div>
  )
}
