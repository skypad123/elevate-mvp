import {
  BYTES_PER_GB,
  type CreatePlan,
  overLimit,
  type SupportPlan,
  type SupportPlanDetail,
} from '@elevate/core'
import {
  Button,
  cn,
  EmptyState,
  FieldGrid,
  FormSection,
  focusFirstInvalid,
  fullRow,
  Input,
  PageHeader,
  Skeleton,
  Textarea,
  useToast,
} from '@elevate/web-ui'
import { fieldErrors, unwrap } from '@elevate/web-ui/portal'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { ArrowLeft, CircleAlert } from 'lucide-react'
import { type FormEvent, useDeferredValue, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { usePlan, usePlansChanged, useProfile, useProfiles } from '../lib/queries'

type Chosen = { id: string; displayName: string }

/** `/plans/new`, or `/plans/new?organisation=<id>` for a plan made for that one. */
export function NewPlan() {
  const [params] = useSearchParams()
  const id = params.get('organisation') ?? ''
  const organisation = useProfile(id)
  if (id && organisation.isPending) return <Skeleton className="h-64 w-full" />
  const profile = organisation.data?.profile
  return (
    <PlanForm
      detail={null}
      organisation={profile ? { id: profile.id, displayName: profile.displayName } : null}
    />
  )
}

export function EditPlan() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { id = '' } = useParams()
  const query = usePlan(id)
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.isError)
    return (
      <EmptyState tone="danger" title={t('plans.loadError')} body={errorMessage(query.error)} />
    )
  return <PlanForm key={id} detail={query.data} organisation={query.data.plan.organisation} />
}

/** What is typed for an amount that may be left empty: a number, nothing, or not one. */
function parse(text: string, pattern: RegExp, scale: number): number | null | undefined {
  const typed = text.replace(/[,\s]/g, '')
  if (!typed) return null
  return pattern.test(typed) ? Math.round(Number(typed) * scale) : undefined
}
const AMOUNT = /^\d{1,6}(\.\d{1,2})?$/
const WHOLE = /^[1-9]\d{0,4}$/
const SIZE = /^\d{1,6}(\.\d{1,3})?$/

const asText = (value: number | null, scale: number, digits = 0) =>
  value === null
    ? ''
    : digits && value % scale !== 0
      ? (value / scale).toFixed(digits)
      : String(value / scale)

function PlanForm({
  detail,
  organisation,
}: {
  detail: SupportPlanDetail | null
  organisation: Chosen | null
}) {
  const plan: SupportPlan | null = detail?.plan ?? null
  const t = useT()
  const errorMessage = useErrorMessage()
  const navigate = useNavigate()
  const changed = usePlansChanged()
  const { toast } = useToast()
  const formRef = useRef<HTMLFormElement>(null)
  const [name, setName] = useState(plan?.name ?? '')
  const [description, setDescription] = useState(plan?.description ?? '')
  const [monthly, setMonthly] = useState(asText(plan?.monthlyPriceCents ?? null, 100, 2))
  const [yearly, setYearly] = useState(asText(plan?.yearlyPriceCents ?? null, 100, 2))
  const [seats, setSeats] = useState(asText(plan?.seats ?? null, 1))
  const [storage, setStorage] = useState(asText(plan?.storageBytes ?? null, BYTES_PER_GB))
  const [custom, setCustom] = useState(organisation !== null)
  const [chosen, setChosen] = useState<Chosen | null>(organisation)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  // Who a plan is for is settled once organisations can have seen it.
  const locked = plan !== null && plan.status !== 'draft' && plan.status !== 'scheduled'

  const values = {
    monthlyPriceCents: parse(monthly, AMOUNT, 100),
    yearlyPriceCents: parse(yearly, AMOUNT, 100),
    seats: parse(seats, WHOLE, 1),
    storageBytes: parse(storage, SIZE, BYTES_PER_GB),
  }
  const affected = plan?.organisationCount ?? 0
  const over = (detail?.organisations ?? []).filter(
    (o) =>
      overLimit(values.seats ?? null, o.seatsUsed) ||
      overLimit(values.storageBytes ?? null, o.storageUsedBytes),
  ).length

  async function submit(e: FormEvent) {
    e.preventDefault()
    const wrong: Record<string, string> = {}
    if (values.monthlyPriceCents === undefined)
      wrong.monthlyPriceCents = t('planForm.price.invalid')
    if (values.yearlyPriceCents === undefined) wrong.yearlyPriceCents = t('planForm.price.invalid')
    if (values.seats === undefined) wrong.seats = t('planForm.seats.invalid')
    if (values.storageBytes === undefined || values.storageBytes === 0)
      wrong.storageBytes = t('planForm.storage.invalid')
    setErrors(wrong)
    if (Object.keys(wrong).length > 0 || (custom && !chosen)) {
      focusFirstInvalid(formRef.current)
      return
    }
    const json = {
      name: name.trim(),
      description: description.trim() || null,
      ...values,
      ...(locked ? {} : { profileId: custom ? (chosen?.id ?? null) : null }),
    } as CreatePlan
    setBusy(true)
    try {
      const saved = plan
        ? await unwrap(await api.support.plans[':id'].$patch({ param: { id: plan.id }, json }))
        : await unwrap(await api.support.plans.$post({ json }))
      await changed()
      toast({ tone: 'success', title: plan ? t('planForm.saved') : t('planForm.created') })
      navigate(`/plans/${saved.plan.id}`, { replace: true })
    } catch (error) {
      const fields = fieldErrors(error)
      setErrors(fields)
      if (Object.keys(fields).length > 0) focusFirstInvalid(formRef.current)
      else toast({ tone: 'danger', title: t('planForm.failed'), description: errorMessage(error) })
      setBusy(false)
    }
  }

  const back = plan ? `/plans/${plan.id}` : '/plans'
  return (
    <>
      <Link
        to={back}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {plan ? plan.name : t('planDetail.back')}
      </Link>
      <PageHeader
        eyebrow={t('planDetail.eyebrow')}
        title={plan ? t('planForm.edit.title', { name: plan.name }) : t('planForm.new.title')}
        description={plan ? undefined : t('planForm.new.description')}
      />
      {affected > 0 ? (
        <div className="mb-6 flex gap-3 rounded-card border border-warning bg-warning-tint px-4 py-3 text-small text-ink">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <div className="max-w-reading space-y-0.5">
            <p className="font-semibold">{t('planForm.edit.effect', { count: affected })}</p>
            <p>{t('planForm.edit.keepTerms')}</p>
            {over > 0 ? <p>{t('planForm.edit.over', { count: over })}</p> : null}
          </div>
        </div>
      ) : null}
      <form ref={formRef} onSubmit={submit} className="space-y-6">
        <FormSection title={t('planForm.about')} description={t('planForm.about.description')}>
          <FieldGrid>
            <Input
              label={t('planForm.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
              minLength={2}
              maxLength={60}
            />
            <Textarea
              label={t('planForm.description')}
              hint={t('planForm.description.hint')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              error={errors.description}
              rows={2}
              maxLength={300}
              wrapperClassName={fullRow}
            />
          </FieldGrid>
        </FormSection>

        <FormSection
          title={t('planForm.who')}
          description={locked ? t('planForm.who.locked') : undefined}
        >
          {locked ? (
            <p className="text-body text-ink">
              {chosen ? chosen.displayName : t('planForm.who.all')}
            </p>
          ) : (
            <div className="space-y-4">
              <fieldset>
                <legend className="sr-only">{t('planForm.who')}</legend>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {([false, true] as const).map((value) => (
                    <label
                      key={String(value)}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-card border p-3 text-small-strong text-ink',
                        custom === value ? 'border-brand bg-brand-tint/40' : 'border-border-strong',
                      )}
                    >
                      <input
                        type="radio"
                        name="who"
                        checked={custom === value}
                        onChange={() => setCustom(value)}
                        className="size-4 shrink-0 accent-[var(--brand)]"
                      />
                      {value ? t('planForm.who.one') : t('planForm.who.all')}
                    </label>
                  ))}
                </div>
              </fieldset>
              {custom ? <OrganisationPicker value={chosen} onChange={setChosen} /> : null}
            </div>
          )}
        </FormSection>

        <FormSection title={t('planForm.price')} description={t('planForm.price.description')}>
          <FieldGrid>
            <Input
              label={t('planForm.monthly')}
              inputMode="decimal"
              value={monthly}
              onChange={(e) => setMonthly(e.target.value)}
              error={errors.monthlyPriceCents}
            />
            <Input
              label={t('planForm.yearly')}
              inputMode="decimal"
              value={yearly}
              onChange={(e) => setYearly(e.target.value)}
              error={errors.yearlyPriceCents}
            />
          </FieldGrid>
        </FormSection>

        <FormSection title={t('planForm.limits')} description={t('planForm.limits.description')}>
          <FieldGrid>
            <Input
              label={t('planForm.seats')}
              hint={t('planForm.seats.hint')}
              inputMode="numeric"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              error={errors.seats}
            />
            <Input
              label={t('planForm.storage')}
              hint={t('planForm.storage.hint')}
              inputMode="decimal"
              value={storage}
              onChange={(e) => setStorage(e.target.value)}
              error={errors.storageBytes}
            />
          </FieldGrid>
        </FormSection>

        <div className="flex justify-end gap-3">
          <Button asChild variant="ghost">
            <Link to={back}>{t('common.cancel')}</Link>
          </Button>
          <Button type="submit" loading={busy}>
            {plan ? t('planForm.save') : t('planForm.create')}
          </Button>
        </div>
      </form>
    </>
  )
}

/** Finds the one organisation a custom plan is for. */
function OrganisationPicker({
  value,
  onChange,
}: {
  value: Chosen | null
  onChange: (value: Chosen | null) => void
}) {
  const t = useT()
  const [q, setQ] = useState('')
  const search = useDeferredValue(q.trim())
  const query = useProfiles(search ? { q: search } : {})
  const found = (query.data?.pages[0]?.items ?? []).slice(0, 6)

  if (value)
    return (
      <div>
        <p className="mb-1.5 text-small font-semibold text-ink">{t('planForm.organisation')}</p>
        <div className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2">
          <span className="truncate font-semibold text-ink">{value.displayName}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            {t('planForm.organisation.change')}
          </Button>
        </div>
      </div>
    )
  return (
    <div>
      {/* Required, so the form is not sent before one is chosen: typing alone chooses nothing. */}
      <Input
        label={t('planForm.organisation')}
        placeholder={t('planForm.organisation.search')}
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-invalid
        required
      />
      {query.isPending ? null : found.length === 0 ? (
        <p className="mt-2 text-small text-ink-tertiary">
          {t('planForm.organisation.none', { search })}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border rounded-control border border-border">
          {found.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="flex w-full flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-left hover:bg-surface-muted"
                onClick={() => onChange({ id: o.id, displayName: o.displayName })}
              >
                <span className="font-semibold text-ink">{o.displayName}</span>
                <span className="text-note text-ink-tertiary">{o.ownerEmail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
