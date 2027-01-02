import {
  CLASS_TIME_ZONE,
  type ClassPlanView,
  type ClassSummary,
  type ClassTemplateDetail,
  formatSgd,
  MAX_BLOCKS,
  type TemplateSession,
} from '@elevate/core'
import {
  ActionMenu,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  DescriptionList,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { ApiError, errorMessage } from '@elevate/web-ui/portal'
import { ArrowLeft, CalendarDays, Pencil, PencilLine, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Material, type MaterialParts } from '../../components/class-material'
import { ClassStatusBadge } from '../../components/class-status'
import { LengthField, useTemplateMoves } from '../../components/class-templates'
import { CoursesCard } from '../../components/link-courses'
import { SortableList } from '../../components/sortable-list'
import { BEFORE, sessionLabel } from '../../lib/class-plan'
import { useTemplate, useTemplateActions, useTemplatePlan } from '../../lib/class-templates'
import { formatClassTime, formatShortDate, placeOf, sessionsLine } from '../../lib/classes'
import { useCurrentProfile } from '../../lib/profile'
import { lengthLabel } from '../../lib/session-rows'
import { totalLine } from '../../lib/template-plan'

/** `classes/templates/:id`: a class planned once, with no dates (ADR 028). Saved as it is changed. */
export function TemplatePage() {
  const { id = '' } = useParams()
  const { can, path } = useCurrentProfile()
  const template = useTemplate(id)
  const plan = useTemplatePlan(id)
  const failed = (!template.data && template.error) || (!plan.data && plan.error)
  return (
    <>
      <Link
        to={path('/classes?show=templates')}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> Templates
      </Link>
      {!can('class.manage') ? (
        <EmptyState
          icon={CalendarDays}
          title="Only the owner or a manager can see templates"
          body="You can still run the sessions of a class you are assigned to instruct."
        />
      ) : failed ? (
        <EmptyState
          tone="danger"
          title={
            failed instanceof ApiError && failed.status === 404
              ? 'Template not found'
              : 'Could not load the template'
          }
          body={errorMessage(failed)}
        />
      ) : template.data && plan.data ? (
        <TemplateHome key={id} template={template.data} plan={plan.data} />
      ) : (
        <Skeleton className="h-96 w-full rounded-card" />
      )}
    </>
  )
}

/** "last at 14:05" today, "last on 7 Mar" before that. */
function lastSaved(at: string): string {
  const today = formatShortDate(new Date().toISOString(), CLASS_TIME_ZONE)
  const day = formatShortDate(at, CLASS_TIME_ZONE)
  return day === today ? `last at ${formatClassTime(at, CLASS_TIME_ZONE)}` : `last on ${day}`
}

function TemplateHome({ template, plan }: { template: ClassTemplateDetail; plan: ClassPlanView }) {
  const { path } = useCurrentProfile()
  const navigate = useNavigate()
  const actions = useTemplateActions()
  const { toast } = useToast()
  const moves = useTemplateMoves(() => navigate(path('/classes?show=templates')))
  const { id } = template

  async function saveCourses(courseIds: string[]): Promise<boolean> {
    try {
      await actions.setCourses(id, courseIds)
      toast({ tone: 'success', title: 'Courses saved' })
      return true
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the courses',
        description: errorMessage(error),
      })
      return false
    }
  }

  return (
    <>
      <PageHeader
        title={template.name}
        className="mb-6"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tone="brand">Template</Badge>
            <span>
              {totalLine(template.sessions)}. Saves by itself, {lastSaved(template.updatedAt)}.
            </span>
          </span>
        }
        actions={
          <>
            <Button asChild variant="secondary" icon={Pencil}>
              <Link to={path(`/classes/templates/${id}/edit`)}>Edit details</Link>
            </Button>
            <Button asChild icon={CalendarDays}>
              <Link to={path(`/classes/new?template=${id}`)}>Use template</Link>
            </Button>
            <ActionMenu
              label={`Actions for ${template.name}`}
              entries={moves.entriesOf(template, { own: true })}
            />
          </>
        }
      />
      <MissingLessons template={template} />
      <WithAside
        aside={
          <>
            <AtAGlance template={template} />
            <CoursesCard
              what="template"
              courses={template.courses}
              onSave={saveCourses}
              alone="Classes made from this run on their own. Link one or more courses if learners should have their lessons too."
            />
            <MadeFromThis classes={template.classes} />
          </>
        }
      >
        <Material
          what="template"
          plan={plan}
          timeZone={CLASS_TIME_ZONE}
          manages
          actions={{
            saveLessons: (input) => actions.saveLessons(id, input),
            addFile: (input) => actions.addFile(id, input),
            updateFile: (fileId, input) => actions.updateFile(id, fileId, input),
            removeFile: (fileId) => actions.removeFile(id, fileId),
          }}
          layout={(parts) => <Sessions template={template} parts={parts} />}
        />
      </WithAside>
      {moves.dialog}
    </>
  )
}

/** Lessons that a course's newer version no longer has, until someone has seen to them. */
function MissingLessons({ template }: { template: ClassTemplateDetail }) {
  const actions = useTemplateActions()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const missing = template.missingLessons
  if (missing.length === 0) return null

  const where = (sessionId: string | null) => {
    const index = template.sessions.findIndex((s) => s.id === sessionId)
    return index < 0
      ? 'Before the class'
      : sessionLabel(index, template.sessions[index]?.name ?? null)
  }
  async function seen() {
    setBusy(true)
    try {
      await actions.update(template.id, { missingSeen: true })
    } catch (error) {
      toast({ tone: 'danger', title: 'Could not save that', description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-card border border-warning bg-warning-tint px-4 py-3 text-small text-ink"
    >
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">
          {missing.length === 1
            ? 'A lesson is no longer available'
            : `${missing.length} lessons are no longer available`}
        </p>
        <ul className="list-disc pl-5">
          {missing.map((lesson, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two lessons can have the same title
            <li key={at}>
              {lesson.title}, from {lesson.courseTitle}, was in “{where(lesson.sessionId)}”.
            </li>
          ))}
        </ul>
        <p className="text-ink-secondary">Add another lesson in its place if it needs one.</p>
      </div>
      <Button variant="secondary" size="sm" loading={busy} onClick={() => void seen()}>
        Got it
      </Button>
    </div>
  )
}

type Asked =
  | { what: 'edit'; session: TemplateSession }
  | { what: 'remove'; session: TemplateSession }
  | { what: 'add' }

/** "Before the class", then a row for each session, which can be dragged into another order. */
function Sessions({ template, parts }: { template: ClassTemplateDetail; parts: MaterialParts }) {
  const actions = useTemplateActions()
  const { toast } = useToast()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [busy, setBusy] = useState(false)
  /** The order while it is being saved. */
  const [order, setOrder] = useState<string[] | null>(null)
  const held = parts.busy || busy
  const setOf = (key: string) => parts.sets.find((set) => set.key === key)
  const before = setOf(BEFORE)
  const stored = template.sessions
  const sessions = order ? order.flatMap((id) => stored.find((s) => s.id === id) ?? []) : stored

  async function save(
    next: { id?: string; name?: string | null; durationMinutes?: number | null }[],
  ): Promise<boolean> {
    setBusy(true)
    try {
      await actions.update(template.id, { sessions: next })
      return true
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the sessions',
        description: errorMessage(error),
      })
      return false
    } finally {
      setBusy(false)
    }
  }
  const ids = stored.map(({ id }) => ({ id }))

  const holds = (session: TemplateSession) => {
    const set = setOf(session.id)
    return set ? set.lessons.length + set.files.length : 0
  }

  return (
    <div className="space-y-8">
      {before ? (
        <section className="space-y-3">
          <h2 className="text-small-strong text-ink-secondary">Before the class</h2>
          <SessionCard
            title={null}
            add={parts.add(before)}
            items={parts.items(before)}
            empty="Nothing here yet. Learners can open what you add as soon as they book."
          />
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="text-small-strong text-ink-secondary">Sessions</h2>
        <SortableList
          className="gap-3"
          items={sessions}
          disabled={held || sessions.length < 2}
          onReorder={async (next) => {
            setOrder(next)
            await save(next.map((id) => ({ id })))
            setOrder(null)
          }}
          renderItem={(session, handle) => {
            const set = setOf(session.id)
            const index = sessions.indexOf(session)
            const label = sessionLabel(index, session.name)
            return (
              <SessionCard
                label={label}
                title={
                  <div className="flex min-w-0 items-start gap-2">
                    {sessions.length > 1 ? <span className="w-6 shrink-0">{handle}</span> : null}
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-body-strong text-ink">{label}</h3>
                      <p className="text-note text-ink-secondary">
                        {lengthLabel(session.durationMinutes) || 'No set length'}
                      </p>
                    </div>
                  </div>
                }
                items={set ? parts.items(set) : null}
                empty="Nothing here yet. Add a file or a lesson."
                add={
                  <>
                    {set ? parts.add(set) : null}
                    <ActionMenu
                      label={`Actions for ${label}`}
                      entries={[
                        {
                          key: 'edit',
                          label: 'Name and length',
                          icon: PencilLine,
                          disabled: held,
                          onSelect: () => setAsked({ what: 'edit', session }),
                        },
                        {
                          key: 'remove',
                          label: 'Remove session',
                          icon: Trash2,
                          danger: true,
                          disabled: held || stored.length < 2,
                          detail:
                            stored.length < 2 ? 'A template has at least one session.' : undefined,
                          onSelect: () => setAsked({ what: 'remove', session }),
                        },
                      ]}
                    />
                  </>
                }
              />
            )
          }}
        />
        <Button
          variant="ghost"
          icon={Plus}
          disabled={held || stored.length >= MAX_BLOCKS}
          onClick={() => setAsked({ what: 'add' })}
        >
          Add a session
        </Button>
      </section>

      <SessionDialog
        asked={asked?.what === 'edit' || asked?.what === 'add' ? asked : null}
        usual={stored.at(-1)?.durationMinutes ?? null}
        busy={busy}
        onClose={() => setAsked(null)}
        onSave={async (values) => {
          const next =
            asked?.what === 'edit'
              ? ids.map((kept) => (kept.id === asked.session.id ? { ...kept, ...values } : kept))
              : [...ids, values]
          if (await save(next)) setAsked(null)
        }}
      />
      <Dialog
        open={asked?.what === 'remove'}
        onOpenChange={(open) => !open && setAsked(null)}
        title="Remove this session?"
        description={
          asked?.what !== 'remove'
            ? undefined
            : holds(asked.session) > 0
              ? 'Its lessons and files move to “Before the class”. Classes made from this template stay as they are.'
              : 'Classes made from this template stay as they are.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                if (asked?.what !== 'remove') return
                const { id } = asked.session
                if (await save(ids.filter((kept) => kept.id !== id))) setAsked(null)
              }}
            >
              Remove
            </Button>
          </>
        }
      />
    </div>
  )
}

/** A set in one row: what it is, what it holds and what can be done with it. */
function SessionCard({
  label,
  title,
  items,
  empty,
  add,
}: {
  label?: string
  title: ReactNode
  items: ReactNode
  empty: string
  add: ReactNode
}) {
  return (
    <Card as="section" aria-label={label} className="p-4">
      <div
        className={cn(
          'grid items-start gap-x-5 gap-y-3',
          title
            ? 'grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[13rem_minmax(0,1fr)_auto]'
            : 'grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto]',
        )}
      >
        {title}
        {/* Beside the name on a narrow page, and last in the row on a wide one. */}
        <div
          className={cn(
            'flex items-center gap-1',
            title ? 'xl:col-start-3 xl:row-start-1' : 'sm:col-start-2 sm:row-start-1',
          )}
        >
          {add}
        </div>
        <div
          className={cn(
            'min-w-0',
            title
              ? 'col-span-2 xl:col-span-1 xl:col-start-2 xl:row-start-1'
              : 'sm:col-start-1 sm:row-start-1',
          )}
        >
          {items ?? (
            <p className="rounded-control border border-dashed border-border-strong px-4 py-3 text-center text-small text-ink-secondary">
              {empty}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}

/** The name and the length of a session, new or there already. */
function SessionDialog({
  asked,
  usual,
  busy,
  onClose,
  onSave,
}: {
  asked: { what: 'edit'; session: TemplateSession } | { what: 'add' } | null
  /** The length that a new one starts with. */
  usual: number | null
  busy: boolean
  onClose: () => void
  onSave: (values: { name: string; durationMinutes: number | null }) => Promise<void>
}) {
  const session = asked?.what === 'edit' ? asked.session : null
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState<number | null>(null)
  useEffect(() => {
    if (!asked) return
    setName(session?.name ?? '')
    setMinutes(session ? session.durationMinutes : usual)
  }, [asked, session, usual])
  function submit(e: FormEvent) {
    e.preventDefault()
    void onSave({ name: name.trim(), durationMinutes: minutes })
  }
  return (
    <Dialog
      open={asked !== null}
      onOpenChange={(open) => !open && onClose()}
      title={session ? 'Name and length' : 'Add a session'}
      description="Each class made from the template gives it a date and time."
    >
      <form onSubmit={submit} className="space-y-4">
        <Input
          label="Name"
          hint="Leave it empty to call it by its number."
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
        />
        <LengthField label="Length" value={minutes} onChange={setMinutes} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {session ? 'Save' : 'Add session'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function AtAGlance({ template }: { template: ClassTemplateDetail }) {
  return (
    <Card as="section" aria-label="About this template" className="space-y-5">
      {template.thumbnailUrl ? (
        <img
          src={template.thumbnailUrl}
          alt=""
          className="aspect-video w-full rounded-control object-cover"
        />
      ) : null}
      <DescriptionList
        items={[
          {
            label: 'Price',
            value: template.priceCents > 0 ? formatSgd(template.priceCents) : 'No price yet',
          },
          { label: 'Seats', value: String(template.seats) },
          {
            label: 'Usual instructor',
            value: template.instructor?.displayName ?? 'Chosen for each class',
          },
          { label: 'Usual venue', value: placeOf(template) },
        ]}
      />
    </Card>
  )
}

const SHOWN = 3

/** The classes that were started from it, the latest made first. */
function MadeFromThis({ classes }: { classes: readonly ClassSummary[] }) {
  const { path } = useCurrentProfile()
  const [all, setAll] = useState(false)
  return (
    <Card as="section">
      <CardHeader
        title="Made from this"
        description={
          classes.length === 0
            ? 'No class yet. Use the template to start one.'
            : 'Changing the template does not change these.'
        }
      />
      {classes.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {(all ? classes : classes.slice(0, SHOWN)).map((c) => (
            <li key={c.id}>
              <Link
                to={path(`/classes/${c.id}`)}
                className="group flex items-center justify-between gap-3 rounded-sm py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span className="min-w-0">
                  <span className="block break-words text-small text-ink group-hover:underline">
                    {datesOf(c)}
                  </span>
                  <span className="block text-note text-ink-secondary tabular-nums">
                    {c.enrolledCount} of {c.seats} sold
                  </span>
                </span>
                <ClassStatusBadge of={c} />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {classes.length > SHOWN && !all ? (
        <Button variant="ghost" size="sm" className="-ml-3 mt-1" onClick={() => setAll(true)}>
          See all {classes.length}
        </Button>
      ) : null}
    </Card>
  )
}

/** "13 Feb to 13 Mar", or how far its dates have come. */
function datesOf(c: ClassSummary): string {
  const dated = c.sessions.flatMap((s) => (s.startsAt ? [s.startsAt] : []))
  const [first, last] = [dated[0], dated.at(-1)]
  if (!first || !last || dated.length < c.sessions.length) return sessionsLine(c)
  const [from, to] = [first, last].map((at) => formatShortDate(at, c.timeZone))
  return from === to ? (from as string) : `${from} to ${to}`
}
