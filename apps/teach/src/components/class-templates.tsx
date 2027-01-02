import type {
  ClassCourseRef,
  ClassDetail,
  ClassTemplateDetail,
  ClassTemplateSummary,
} from '@elevate/core'
import { formatSgd, MAX_CLASS_DESCRIPTION, parseSgdToCents } from '@elevate/core'
import {
  type ActionEntry,
  ActionMenu,
  Badge,
  Button,
  Card,
  Dialog,
  Input,
  NativeSelect,
  Table,
  TBody,
  TD,
  Textarea,
  TH,
  THead,
  TR,
  useToast,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import {
  BookOpen,
  CalendarDays,
  Check,
  ImageIcon,
  LayoutTemplate,
  PencilLine,
  Trash2,
  X,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { materialLine } from '../lib/class-plan'
import { useTemplateActions } from '../lib/class-templates'
import { formatShortDate, placeOf } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { lengthLabel } from '../lib/session-rows'
import { plannedLine } from '../lib/template-plan'
import { CategoryField, type ClassFields } from './class-fields'
import { PictureButtons } from './class-picture'

const ZONE = 'Asia/Singapore'

/** "Wheel-thrown Ceramics +1", or that there is none. */
export function CourseNames({ courses }: { courses: readonly ClassCourseRef[] }) {
  const [first, ...more] = courses
  if (!first) return <span className="block text-note text-ink-tertiary">No course</span>
  return (
    <span className="flex items-start gap-1.5 text-note text-ink-secondary">
      <BookOpen className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">
        {first.title}
        {more.length > 0 ? (
          <strong
            className="ml-1 font-semibold text-brand-fg"
            title={more.map((c) => c.title).join(', ')}
          >
            +{more.length}
            <span className="sr-only"> more</span>
          </strong>
        ) : null}
      </span>
    </span>
  )
}

/** What can be done with a template from where it is. Render `dialog` once on the page. */
export function useTemplateMoves(after?: () => void) {
  const { path } = useCurrentProfile()
  const navigate = useNavigate()
  const actions = useTemplateActions()
  const { toast } = useToast()
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function remove() {
    if (!deleting) return
    setBusy(true)
    try {
      await actions.remove(deleting.id)
      toast({ tone: 'success', title: 'Template deleted' })
      setDeleting(null)
      after?.()
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not delete the template',
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return {
    entriesOf: (of: { id: string; name: string }, { own = false } = {}): ActionEntry[] => [
      ...(own
        ? []
        : [
            {
              key: 'edit',
              label: 'Edit details',
              icon: PencilLine,
              detail: 'Name, price, seats and place.',
              onSelect: () => navigate(path(`/classes/templates/${of.id}/edit`)),
            },
          ]),
      {
        key: 'delete',
        label: 'Delete template',
        icon: Trash2,
        danger: true,
        detail: 'Classes made from it stay.',
        onSelect: () => setDeleting(of),
      },
    ],
    dialog: (
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        description="The classes made from this template stay as they are, and so do its files. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void remove()}>
              Delete
            </Button>
          </>
        }
      />
    ),
  }
}

/** The organisation's templates, each with the button that starts a class from it. */
export function TemplateTable({ templates }: { templates: ClassTemplateSummary[] }) {
  const { path } = useCurrentProfile()
  const moves = useTemplateMoves()
  const use = (t: ClassTemplateSummary) => (
    <Button asChild variant="secondary" size="sm" icon={CalendarDays}>
      <Link to={path(`/classes/new?template=${t.id}`)}>Use template</Link>
    </Button>
  )
  return (
    <>
      <Table>
        <THead>
          <tr>
            <TH className="w-full">Template</TH>
            <TH className="hidden md:table-cell">Sessions and material</TH>
            <TH className="hidden lg:table-cell">Price</TH>
            <TH className="hidden xl:table-cell">Used for</TH>
            <TH className="hidden sm:table-cell">
              <span className="sr-only">Use it</span>
            </TH>
            <TH>
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {templates.map((t) => (
            <TR key={t.id}>
              <TD className="min-w-52">
                <Link
                  to={path(`/classes/templates/${t.id}`)}
                  className="group flex items-center gap-4 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span className="flex aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-sunken text-ink-tertiary">
                    {t.thumbnailUrl ? (
                      <img src={t.thumbnailUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageIcon className="size-5" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words text-body-strong text-ink group-hover:underline">
                      {t.name}
                    </span>
                    <CourseNames courses={t.courses} />
                    {t.missing > 0 ? (
                      <Badge tone="warning" className="mt-1">
                        {t.missing === 1
                          ? '1 lesson to replace'
                          : `${t.missing} lessons to replace`}
                      </Badge>
                    ) : null}
                  </span>
                </Link>
                <p className="mt-2 text-note text-ink-secondary md:hidden">
                  {plannedLine(t.sessions)}
                </p>
                <div className="mt-3 sm:hidden [&>*]:w-full">{use(t)}</div>
              </TD>
              <TD className="hidden whitespace-nowrap md:table-cell">
                <p className="text-ink">{plannedLine(t.sessions)}</p>
                <p className="text-note text-ink-secondary">{materialLine(t.lessons, t.files)}</p>
              </TD>
              <TD className="hidden whitespace-nowrap lg:table-cell">
                <p className="font-semibold text-ink tabular-nums">
                  {t.priceCents > 0 ? formatSgd(t.priceCents) : 'No price yet'}
                </p>
                <p className="text-note text-ink-secondary">
                  {t.seats} seat{t.seats === 1 ? '' : 's'}
                </p>
              </TD>
              <TD className="hidden whitespace-nowrap xl:table-cell">
                <p className="text-ink">
                  {t.classes === 0
                    ? 'No class yet'
                    : `${t.classes} class${t.classes === 1 ? '' : 'es'}`}
                </p>
                {t.nextStartsAt ? (
                  <p className="text-note text-ink-secondary">
                    Next: {formatShortDate(t.nextStartsAt, ZONE)}
                  </p>
                ) : null}
              </TD>
              <TD className="hidden text-right sm:table-cell">{use(t)}</TD>
              <TD className="text-right align-top md:align-middle">
                <ActionMenu label={`Actions for ${t.name}`} entries={moves.entriesOf(t)} />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {moves.dialog}
    </>
  )
}

/** "Glazing and Firing", or nothing when a session has no name. */
function namesOf(sessions: readonly { name: string | null }[]): string {
  const names = sessions.flatMap((s) => (s.name ? [s.name] : []))
  if (names.length < sessions.length || names.length > 3) return ''
  return new Intl.ListFormat('en-SG').format(names)
}

/** Saves a class as a template, and says what it keeps. The class itself is only read. */
export function SaveAsTemplateDialog({
  detail,
  onClose,
}: {
  detail: ClassDetail
  onClose: () => void
}) {
  const { path } = useCurrentProfile()
  const navigate = useNavigate()
  const actions = useTemplateActions()
  const { toast } = useToast()
  const [name, setName] = useState(detail.name)
  const [busy, setBusy] = useState(false)

  const sessions = detail.blocks.length
  const names = namesOf(detail.blocks)
  const { lessons, files } = detail.plan
  const going = detail.courses.filter((c) => c.status === 'archived')
  const keeps = [
    'Description, picture, category, price and seats',
    `${sessions} session${sessions === 1 ? '' : 's'}${names ? `, ${names},` : ''} with ${
      sessions === 1 ? 'its length' : 'their lengths'
    }${lessons + files > 0 ? ` and ${materialLine(lessons, files)}` : ''}`,
    detail.courses.length === 0
      ? 'Linked courses, of which this class has none'
      : `Linked courses: ${detail.courses
          .filter((c) => c.status !== 'archived')
          .map((c) => c.title)
          .join(', ')}`,
    detail.delivery === 'remote'
      ? `${detail.instructor.displayName}, as the usual instructor, and that it is online`
      : `${detail.instructor.displayName}${
          detail.venueAddress
            ? ` and ${placeOf(detail)}, as the usual instructor and venue`
            : ', as the usual instructor'
        }`,
  ]

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const template = await actions.saveClass(detail.id, name.trim())
      toast({ tone: 'success', title: 'Template saved' })
      onClose()
      navigate(path(`/classes/templates/${template.id}`))
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not save the template',
        description: errorMessage(error),
      })
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Save as a template"
      description={`${detail.name} itself does not change.`}
    >
      <form onSubmit={submit} className="space-y-5">
        <Input
          label="Template name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
        />
        <Points title="It keeps" icon={<Check className="text-brand-fg" />} lines={keeps} />
        <Points
          title="It leaves out"
          icon={<X className="text-ink-secondary" />}
          lines={[
            'Dates, joining link, bookings and attendance',
            ...going.map((c) => `${c.title}, which is archived`),
          ]}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" icon={LayoutTemplate} loading={busy} disabled={!name.trim()}>
            Save template
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function Points({ title, icon, lines }: { title: string; icon: ReactNode; lines: string[] }) {
  return (
    <div>
      <p className="text-small-strong text-ink">{title}</p>
      <ul className="mt-2 space-y-2 text-small text-ink">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-3">
            <span aria-hidden className="mt-0.5 shrink-0 [&>svg]:size-4">
              {icon}
            </span>
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** How long a session is: half an hour to eight hours, or not said. */
export function LengthField({
  value,
  onChange,
  label,
  hideLabel,
}: {
  value: number | null
  onChange: (minutes: number | null) => void
  label: string
  hideLabel?: boolean
}) {
  const choices = Array.from({ length: 16 }, (_, i) => (i + 1) * 30)
  // A class that was saved as a template can have any length.
  if (value !== null && !choices.includes(value)) choices.push(value)
  choices.sort((a, b) => a - b)
  return (
    <NativeSelect
      {...(hideLabel ? { 'aria-label': label } : { label })}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">No set length</option>
      {choices.map((minutes) => (
        <option key={minutes} value={minutes}>
          {lengthLabel(minutes)}
        </option>
      ))}
    </NativeSelect>
  )
}

type KeptKey = 'name' | 'about' | 'price' | 'seats'

/**
 * Beside the form of a class that starts from a template: what it takes from there. Each can be
 * changed for this class alone.
 */
export function FromTemplate({
  template,
  fields,
  before,
  change,
  errors,
  material,
  courses,
  onCourses,
  onBusy,
}: {
  template: ClassTemplateDetail
  fields: ClassFields
  /** The fields as the template has them. */
  before: ClassFields
  change: (patch: Partial<ClassFields>) => void
  errors: Record<string, string>
  material: string
  courses: readonly { id: string; title: string }[]
  onCourses: () => void
  onBusy: (busy: boolean) => void
}) {
  const [opened, setOpened] = useState<ReadonlySet<KeptKey>>(new Set())
  const open = (key: KeptKey) => setOpened(new Set([...opened, key]))
  const cents = parseSgdToCents(fields.price)
  const left = template.courses.filter((c) => c.status === 'archived')
  const same =
    fields.description === before.description &&
    fields.picture?.id === before.picture?.id &&
    fields.category === before.category

  return (
    <Card as="section" aria-label="From the template">
      <p className="text-small-strong text-ink-secondary">From the template</p>
      <p className="mt-1 break-words text-h3 text-ink">{template.name}</p>
      <dl className="mt-4 divide-y divide-border border-y border-border">
        {/* What the API refuses is shown open, so that the sentence has its field. */}
        <Kept
          label="Name"
          value={fields.name}
          open={opened.has('name') || !!errors.name}
          onOpen={() => open('name')}
        >
          <Input
            aria-label="Name"
            value={fields.name}
            onChange={(e) => change({ name: e.target.value })}
            maxLength={120}
            error={errors.name}
            autoFocus
          />
        </Kept>
        <Kept
          label="Description and picture"
          value={same ? 'Same as template' : 'Changed for this class'}
          open={opened.has('about') || !!errors.description}
          onOpen={() => open('about')}
        >
          <div className="space-y-4">
            <Textarea
              aria-label="What it is"
              value={fields.description}
              onChange={(e) => change({ description: e.target.value })}
              maxLength={MAX_CLASS_DESCRIPTION}
              rows={6}
              error={errors.description}
              autoFocus
            />
            {fields.picture?.url ? (
              <img
                src={fields.picture.url}
                alt=""
                className="aspect-video w-full rounded-control object-cover"
              />
            ) : null}
            <PictureButtons
              picture={fields.picture}
              onChange={(picture) => change({ picture })}
              onBusy={onBusy}
            />
            <CategoryField fields={fields} change={change} errors={errors} />
          </div>
        </Kept>
        <Kept
          label="Price"
          value={cents ? formatSgd(cents) : 'No price yet'}
          open={opened.has('price') || !!errors.priceCents}
          onOpen={() => open('price')}
        >
          <Input
            aria-label="Price for one seat (S$)"
            inputMode="decimal"
            value={fields.price}
            onChange={(e) => change({ price: e.target.value })}
            error={errors.priceCents}
            autoFocus
          />
        </Kept>
        <Kept
          label="Seats"
          value={fields.seats}
          open={opened.has('seats') || !!errors.seats}
          onOpen={() => open('seats')}
        >
          <Input
            type="number"
            aria-label="Seats"
            min={1}
            max={500}
            step={1}
            value={fields.seats}
            onChange={(e) => change({ seats: e.target.value })}
            error={errors.seats}
            autoFocus
          />
        </Kept>
        <Kept
          label="Courses"
          value={courses.length === 0 ? 'No course' : courses.map((c) => c.title).join(', ')}
          onOpen={onCourses}
        />
        <Kept label="Material" value={material} />
      </dl>
      <p className="mt-4 text-note text-ink-secondary">
        Changes here are for this class only. You can change its lessons and files once the draft is
        saved.
      </p>
      {left.length > 0 ? (
        <p className="mt-2 text-note text-ink-secondary">
          {left.map((c) => c.title).join(', ')} {left.length === 1 ? 'is' : 'are'} archived, so this
          class starts without {left.length === 1 ? 'it' : 'them'}.
        </p>
      ) : null}
    </Card>
  )
}

/** One thing from the template: as it is, or open to be changed. */
function Kept({
  label,
  value,
  open = false,
  onOpen,
  children,
}: {
  label: string
  value: string
  open?: boolean
  onOpen?: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <dt className="text-note text-ink-secondary">{label}</dt>
        <dd className={open ? 'mt-1.5' : 'break-words text-small-strong text-ink'}>
          {open ? children : value}
        </dd>
      </div>
      {onOpen && !open ? (
        <Button
          variant="ghost"
          size="sm"
          className="-mr-3 shrink-0"
          aria-label={`Change ${label.toLowerCase()}`}
          onClick={onOpen}
        >
          Change
        </Button>
      ) : null}
    </div>
  )
}
