import { type PersonalApplication, type ProfileView, suggestSiteSlug } from '@elevate/core'
import {
  Button,
  EmptyState,
  Eyebrow,
  FieldGrid,
  FormSection,
  focusFirstInvalid,
  fullRow,
  Input,
  Skeleton,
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
import { ArrowRight } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { api } from '../lib/api'
import { teachKeys } from '../lib/keys'
import { useProfileView } from '../lib/profile'
import { learnerUrl, profilePath } from '../lib/urls'

/**
 * The form that opens a personal profile: one person teaching under their own name. A person has
 * one, so this page creates it, or opens the one that is still closed (ADR 017).
 */
export function ApplyPage() {
  const { user } = usePortalAuth()
  const personal = user?.profiles.find((p) => p.type === 'personal' && p.role === 'owner')
  const existing = useProfileView(personal?.id)
  const t = useT()
  const errorMessage = useErrorMessage()
  if (personal?.status === 'approved') return <Navigate to={profilePath(personal.id)} replace />
  // Wait for a closed profile's answers before showing the form, so it opens filled in. If they cannot be
  // read, say so rather than opening an empty form that would replace them.
  if (personal && existing.isPending) return <Skeleton className="h-96 w-full" />
  if (personal && existing.isError)
    return (
      <EmptyState
        tone="danger"
        title={t('personalApply.loadFailed.title')}
        body={errorMessage(existing.error)}
        action={
          <Button variant="secondary" onClick={() => void existing.refetch()}>
            {t('common.tryAgain')}
          </Button>
        }
      />
    )
  return <ProfileForm key={existing.data?.id ?? 'new'} existing={existing.data ?? null} />
}

function ProfileForm({ existing }: { existing: ProfileView | null }) {
  const { user, refreshUser } = usePortalAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const t = useT()
  const errorMessage = useErrorMessage()
  const [form, setForm] = useState<PersonalApplication>({
    displayName: existing?.displayName ?? user?.name ?? '',
    headline: existing?.headline ?? '',
    bio: existing?.bio ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The address follows the name until the person types one of their own.
  const [typedAddress, setTypedAddress] = useState<string | null>(existing?.siteSlug ?? null)
  const siteSlug = typedAddress ?? suggestSiteSlug(form.displayName) ?? ''
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const set = (key: keyof PersonalApplication) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (siteAddressProblem(siteSlug)) {
      focusFirstInvalid(formRef.current)
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const body: PersonalApplication = { ...form, siteSlug }
      const { profile } = await unwrap(await api.teach.apply.$post({ json: body }))
      queryClient.setQueryData(teachKeys.profile(profile.id), profile)
      await refreshUser()
      toast({
        tone: 'success',
        title: t('personalApply.sent.title'),
        description: t('personalApply.sent.description'),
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
          title: t('personalApply.submit.failed'),
          description: errorMessage(error),
        })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8 animate-rise">
      <div className="space-y-3">
        <Eyebrow>{t('personalApply.eyebrow')}</Eyebrow>
        <h1 className="text-display text-ink">{t('personalApply.title')}</h1>
        <p className="max-w-reading text-body-lg text-ink-secondary">{t('personalApply.intro')}</p>
        {existing ? null : (
          <p className="text-small text-ink-secondary">
            {fillSlots(t('personalApply.companyInstead'), {
              link: (
                <Link to="/apply/company" className="font-semibold text-brand-fg hover:underline">
                  {t('personalApply.companyInstead.link')}
                </Link>
              ),
            })}
          </p>
        )}
      </div>

      <form ref={formRef} onSubmit={submit} className="space-y-6">
        <FormSection title={t('personalApply.about.title')}>
          <FieldGrid>
            <Input
              label={t('profileField.displayName')}
              hint={t('personalApply.displayName.hint')}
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
              hint={t('personalApply.headline.hint')}
              value={form.headline}
              onChange={set('headline')}
              error={errors.headline}
              required
              maxLength={120}
              wrapperClassName="md:col-span-2 3xl:col-span-1"
            />
            <Textarea
              label={t('profileField.bio')}
              hint={t('personalApply.bio.hint')}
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
            <p className="text-small text-ink-tertiary">{t('personalApply.agreement')}</p>
            <p className="text-small text-ink-tertiary">{t('personalApply.agreementPreviews')}</p>
          </div>
          <Button
            type="submit"
            variant="accent"
            size="lg"
            loading={busy}
            iconRight={ArrowRight}
            className="shrink-0"
          >
            {t('personalApply.submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
