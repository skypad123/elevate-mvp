import {
  type ClassDelivery,
  type ClassDetail,
  COURSE_CATEGORIES,
  type CreateClass,
  formatSgd,
  MAX_CLASS_DESCRIPTION,
  parseSgdToCents,
  quote,
} from '@elevate/core'
import { Card, FieldGrid, fullRow, Input, NativeSelect, Textarea } from '@elevate/web-ui'
import { ImageIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMembers } from '../lib/members'
import { useCurrentProfile } from '../lib/profile'
import { isDated, type SessionRow } from '../lib/session-rows'
import { type Picture, PictureButtons } from './class-picture'

/** What a class and a class template are both given, as it is typed. */
export type ClassFields = {
  name: string
  description: string
  category: CreateClass['category']
  picture: Picture | null
  price: string
  seats: string
  delivery: ClassDelivery
  venueAddress: string
  /** Empty for a template with no usual instructor. */
  instructorUserId: string
}

export const DELIVERY_LABEL: Record<ClassDelivery, string> = {
  in_person: 'In person',
  remote: 'Online',
}

const priceText = (cents: number) => (cents > 0 ? (cents / 100).toFixed(2) : '')

type Stored = Pick<
  ClassDetail,
  | 'name'
  | 'description'
  | 'category'
  | 'thumbnailMediaId'
  | 'thumbnailUrl'
  | 'priceCents'
  | 'seats'
  | 'delivery'
  | 'venueAddress'
> & { instructor: { userId: string } | null }

export function fieldsOf(stored: Stored | null, instructorUserId: string): ClassFields {
  return {
    name: stored?.name ?? '',
    description: stored?.description ?? '',
    category: (stored?.category ?? 'craft-making') as CreateClass['category'],
    picture: stored?.thumbnailMediaId
      ? { id: stored.thumbnailMediaId, url: stored.thumbnailUrl }
      : null,
    price: stored ? priceText(stored.priceCents) : '',
    seats: stored ? String(stored.seats) : '12',
    delivery: stored?.delivery ?? 'in_person',
    venueAddress: stored?.venueAddress ?? '',
    instructorUserId: stored?.instructor?.userId ?? instructorUserId,
  }
}

/** What the API takes of them; the fields that cannot be read are in `errors`. */
export function bodyOf(fields: ClassFields) {
  const priceCents = fields.price.trim() === '' ? 0 : parseSgdToCents(fields.price)
  const seats = Number(fields.seats)
  const errors: Record<string, string> = {}
  if (!fields.name.trim()) errors.name = 'Give it a name.'
  if (priceCents === null) errors.priceCents = 'Enter an amount in dollars, such as 120 or 49.50.'
  if (!Number.isInteger(seats) || seats < 1 || seats > 500)
    errors.seats = 'Enter a number from 1 to 500.'
  return {
    errors,
    body: {
      name: fields.name.trim(),
      description: fields.description.trim(),
      category: fields.category,
      thumbnailMediaId: fields.picture?.id ?? null,
      priceCents: priceCents ?? 0,
      seats,
      delivery: fields.delivery,
      venueAddress: fields.delivery === 'in_person' ? fields.venueAddress.trim() : '',
      instructorUserId: fields.instructorUserId,
    },
  }
}

type PartProps = {
  fields: ClassFields
  change: (patch: Partial<ClassFields>) => void
  errors: Record<string, string>
}

export function FormCard({
  title,
  about,
  action,
  children,
}: {
  title: string
  about?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Card as="section" className="space-y-5 2xl:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-h3 text-ink">{title}</h2>
          {about ? <p className="mt-1 text-small text-ink-secondary">{about}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

/** Name, description and category. */
export function AboutFields({ fields, change, errors }: PartProps) {
  return (
    <FieldGrid>
      <Input
        label="Name"
        value={fields.name}
        onChange={(e) => change({ name: e.target.value })}
        maxLength={120}
        error={errors.name}
        required
        wrapperClassName={fullRow}
      />
      <Textarea
        label="What it is"
        hint="What people do, who it is for and what to bring. It shows on the class’s page."
        value={fields.description}
        onChange={(e) => change({ description: e.target.value })}
        maxLength={MAX_CLASS_DESCRIPTION}
        rows={4}
        error={errors.description}
        wrapperClassName={fullRow}
      />
      <CategoryField fields={fields} change={change} errors={errors} />
    </FieldGrid>
  )
}

export function CategoryField({ fields, change, errors }: PartProps) {
  return (
    <NativeSelect
      label="Category"
      value={fields.category}
      onChange={(e) => change({ category: e.target.value as ClassFields['category'] })}
      error={errors.category}
    >
      {COURSE_CATEGORIES.map((c) => (
        <option key={c.slug} value={c.slug}>
          {c.label}
        </option>
      ))}
    </NativeSelect>
  )
}

/** The owner and the members; the person named already is kept though they may have left. */
export function InstructorField({
  fields,
  change,
  errors,
  current,
  optional,
}: PartProps & {
  current: { userId: string; displayName: string } | null
  /** A template may leave it open. */
  optional?: boolean
}) {
  const { profile, can } = useCurrentProfile()
  const members = useMembers(can('members.read'))
  const owner = profile?.owner
  const options = [
    ...(owner ? [{ userId: owner.id, label: `${owner.name ?? owner.email} (owner)` }] : []),
    ...(members.data?.members ?? []).map((m) => ({
      userId: m.userId,
      label: `${m.name ?? m.email} (${m.role})`,
    })),
  ]
  if (current && !options.some((o) => o.userId === current.userId))
    options.push({
      userId: current.userId,
      label: `${current.displayName}${members.isSuccess ? ' (no longer a member)' : ''}`,
    })
  return (
    <NativeSelect
      label={optional ? 'Usual instructor' : 'Instructor'}
      value={fields.instructorUserId}
      onChange={(e) => change({ instructorUserId: e.target.value })}
      hint={optional ? undefined : 'They run the roster and correct attendance.'}
      error={errors.instructorUserId}
      required={!optional}
    >
      {optional ? <option value="">Choose for each class</option> : null}
      {options.map((o) => (
        <option key={o.userId} value={o.userId}>
          {o.label}
        </option>
      ))}
    </NativeSelect>
  )
}

/** In person or online, and where. */
export function PlaceFields({
  fields,
  change,
  errors,
  published,
  usual,
}: PartProps & { published?: boolean; usual?: boolean }) {
  return (
    <>
      <NativeSelect
        label="How it meets"
        value={fields.delivery}
        onChange={(e) => change({ delivery: e.target.value as ClassDelivery })}
        disabled={published}
        hint={published ? 'This cannot change once the class is published.' : undefined}
        error={errors.delivery}
      >
        {(['in_person', 'remote'] as const).map((d) => (
          <option key={d} value={d}>
            {DELIVERY_LABEL[d]}
          </option>
        ))}
      </NativeSelect>
      {fields.delivery === 'in_person' ? (
        <Input
          label={usual ? 'Usual venue address' : 'Venue address'}
          hint={
            published
              ? 'A change emails everyone with a seat the old address and the new one.'
              : 'Everyone can see it on the class’s page.'
          }
          value={fields.venueAddress}
          onChange={(e) => change({ venueAddress: e.target.value })}
          maxLength={300}
          error={errors.venueAddress}
        />
      ) : (
        <p className="text-small text-ink-secondary md:pt-8">
          {usual
            ? 'The joining link is added to each class.'
            : 'Add the joining link on the class’s page, under Details. Only people with a seat see it.'}
        </p>
      )}
    </>
  )
}

/** Seats, the price of one and what is left of it. */
export function MoneyFields({ fields, change, errors }: PartProps) {
  const { profile } = useCurrentProfile()
  const cents = parseSgdToCents(fields.price)
  const split =
    cents !== null && cents > 0
      ? quote({
          listPriceCents: cents,
          commissionBps: profile?.commissionBps ?? 1500,
          stripeFeeBps: 340,
          stripeFixedCents: 50,
        })
      : null
  return (
    <FieldGrid>
      <Input
        type="number"
        label="Seats"
        min={1}
        max={500}
        step={1}
        value={fields.seats}
        onChange={(e) => change({ seats: e.target.value })}
        error={errors.seats}
        required
      />
      <Input
        label="Price for one seat (S$)"
        inputMode="decimal"
        value={fields.price}
        onChange={(e) => change({ price: e.target.value })}
        hint={
          split
            ? `You receive about ${formatSgd(split.teacherNetCents)} of it, after Elevate’s and Stripe’s fees.`
            : 'You receive the price less Elevate’s and Stripe’s fees.'
        }
        error={errors.priceCents}
      />
    </FieldGrid>
  )
}

/** The class as a card of the course site, as far as it is filled in, and its picture. */
export function SitePreview({
  fields,
  change,
  rows,
  instructorName,
  onBusy,
  foot,
}: Omit<PartProps, 'errors'> & {
  rows: readonly SessionRow[]
  instructorName: string
  onBusy: (busy: boolean) => void
  foot: string
}) {
  const first = rows.filter(isDated).sort((a, b) => (startOf(a) < startOf(b) ? -1 : 1))[0]
  const cents = parseSgdToCents(fields.price)
  const meets = `${rows.length} session${rows.length === 1 ? '' : 's'}`
  const where =
    fields.delivery === 'remote' ? 'online' : fields.venueAddress.trim().split(',')[0] || ''
  return (
    <section className="space-y-3">
      <h2 className="text-small-strong text-ink-secondary">On your course site</h2>
      <Card padded={false} className="overflow-hidden">
        {fields.picture?.url ? (
          <img src={fields.picture.url} alt="" className="aspect-video w-full object-cover" />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-1 bg-surface-muted text-small text-ink-tertiary">
            <ImageIcon className="size-6" aria-hidden /> No picture yet
          </div>
        )}
        <div className="space-y-1.5 p-4">
          <p className="text-note font-semibold text-brand-fg">
            {first ? `${dayOf(first)}, ${first.startTime} · ${meets}` : meets}
          </p>
          <p className="break-words text-h3 text-ink">{fields.name.trim() || 'Name'}</p>
          <p className="break-words text-small text-ink-secondary">
            {[
              instructorName ? `With ${instructorName}` : '',
              where ? (fields.delivery === 'remote' ? where : `at ${where}`) : '',
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <span className="text-body-strong text-ink">
              {cents ? formatSgd(cents) : 'No price yet'}
            </span>
            <span className="text-note text-ink-secondary">{fields.seats || 0} seats</span>
          </div>
        </div>
      </Card>
      <p className="text-note text-ink-secondary">{foot}</p>
      <PictureButtons
        picture={fields.picture}
        onChange={(picture) => change({ picture })}
        onBusy={onBusy}
      />
    </section>
  )
}

const startOf = (row: SessionRow) => `${row.date} ${row.startTime}`

/** "Fri, 15 Jan" of a wall-clock date. */
const dayOf = (row: SessionRow) =>
  new Intl.DateTimeFormat('en-SG', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${row.date}T00:00:00Z`))
