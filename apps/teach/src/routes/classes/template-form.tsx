import { type ClassTemplateDetail, MAX_BLOCKS } from '@elevate/core'
import {
  Button,
  EmptyState,
  FieldGrid,
  focusFirstInvalid,
  Input,
  PageHeader,
  Skeleton,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { errorMessage, fieldErrors } from '@elevate/web-ui/portal'
import { ArrowLeft, CalendarDays, Link2, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  AboutFields,
  bodyOf,
  type ClassFields,
  FormCard,
  fieldsOf,
  InstructorField,
  MoneyFields,
  PlaceFields,
  SitePreview,
} from '../../components/class-fields'
import { LengthField } from '../../components/class-templates'
import { LinkCoursesDialog } from '../../components/link-courses'
import { useTemplate, useTemplateActions } from '../../lib/class-templates'
import { useCourses } from '../../lib/courses'
import { useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { newRow, type SessionRow } from '../../lib/session-rows'
import { rowsFrom } from '../../lib/template-plan'

/**
 * `classes/templates/new` and `classes/templates/:id/edit`. A new template is given its sessions
 * here; afterwards they, their material and the courses are changed on its own page.
 */
export function TemplateFormPage() {
  const { id = '' } = useParams()
  const { can, path, profile } = useCurrentProfile()
  const existing = useTemplate(id)
  if (!can('class.manage'))
    return (
      <>
        <PageHeader eyebrow="Classes" title="Set up a template" />
        <EmptyState
          icon={CalendarDays}
          title="Only the owner or a manager can set up a template"
          body="You can still run the sessions of a class you are assigned to instruct."
          action={
            <Button asChild variant="secondary">
              <Link to={path('/classes')}>Back to classes</Link>
            </Button>
          }
        />
      </>
    )
  if (id && existing.error)
    return (
      <EmptyState
        tone="danger"
        title="Could not load the template"
        body={errorMessage(existing.error)}
      />
    )
  if (!profile || (id && !existing.data)) return <Skeleton className="h-96 w-full rounded-card" />
  return <TemplateForm key={id} initial={existing.data ?? null} />
}

function TemplateForm({ initial }: { initial: ClassTemplateDetail | null }) {
  const { path, profile, can } = useCurrentProfile()
  const navigate = useNavigate()
  const { toast } = useToast()
  const actions = useTemplateActions()
  const members = useMembers(can('members.read'))
  const allCourses = useCourses()
  const formRef = useRef<HTMLFormElement>(null)

  // A template has no usual instructor until one is chosen.
  const before = useMemo(() => fieldsOf(initial, ''), [initial])
  const [fields, setFields] = useState<ClassFields>(before)
  const [rows, setRows] = useState<SessionRow[]>(() =>
    initial ? rowsFrom(initial.sessions) : [newRow({ minutes: 120 })],
  )
  const [courseIds, setCourseIds] = useState<string[]>([])
  const [linking, setLinking] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const change = (patch: Partial<ClassFields>) => setFields((now) => ({ ...now, ...patch }))
  const part = { fields, change, errors }

  const owner = profile?.owner
  const instructorName =
    (fields.instructorUserId === initial?.instructor?.userId
      ? initial.instructor.displayName
      : fields.instructorUserId === owner?.id
        ? owner.name
        : members.data?.members.find((m) => m.userId === fields.instructorUserId)?.name) ?? ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { body: typed, errors: found } = bodyOf(fields)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(formRef.current)
      return
    }
    const body = { ...typed, instructorUserId: typed.instructorUserId || null }
    setBusy(true)
    try {
      const saved = initial
        ? await actions.update(initial.id, body)
        : await actions.create({
            ...body,
            courseIds,
            sessions: rows.map((r) => ({ name: r.name.trim(), durationMinutes: r.minutes })),
          })
      toast({ tone: 'success', title: 'Template saved' })
      navigate(path(`/classes/templates/${saved.id}`))
    } catch (error) {
      setErrors(fieldErrors(error))
      toast({
        tone: 'danger',
        title: 'Could not save the template',
        description: errorMessage(error),
      })
      focusFirstInvalid(formRef.current)
    } finally {
      setBusy(false)
    }
  }

  const back = path(initial ? `/classes/templates/${initial.id}` : '/classes?show=templates')
  const buttons = (
    <>
      <Button asChild variant="ghost">
        <Link to={back}>Cancel</Link>
      </Button>
      <Button type="submit" form="template-form" loading={busy} disabled={uploading}>
        {initial ? 'Save changes' : 'Save template'}
      </Button>
    </>
  )
  // In the order they were linked, which is the order they are shown in.
  const linked = courseIds.flatMap((id) => allCourses.data?.find((c) => c.id === id) ?? [])

  return (
    <>
      <Link
        to={back}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> {initial ? initial.name : 'Templates'}
      </Link>
      <PageHeader
        eyebrow="Classes"
        title={initial ? 'Edit template' : 'New template'}
        description={
          initial
            ? 'Classes made from it already stay as they are.'
            : 'Plan a class once, without dates. Each class you make from it starts with all of this.'
        }
        className="mb-6"
        actions={buttons}
      />
      <form id="template-form" ref={formRef} onSubmit={submit} noValidate>
        <WithAside
          aside={
            <SitePreview
              fields={fields}
              change={change}
              rows={rows}
              instructorName={instructorName}
              onBusy={setUploading}
              foot="What a class made from it starts with. Learners never see the template."
            />
          }
        >
          <FormCard title="About the class">
            <AboutFields {...part} />
          </FormCard>
          {initial ? null : (
            <FormCard
              title="Sessions"
              about="Name them and say how long each one is. You add their lessons and files next."
            >
              <PlannedSessions rows={rows} onChange={setRows} disabled={busy} />
            </FormCard>
          )}
          <FormCard title="Usual people and place" about="Each class can have its own.">
            <FieldGrid>
              <InstructorField {...part} optional current={initial?.instructor ?? null} />
              <PlaceFields {...part} usual />
            </FieldGrid>
          </FormCard>
          <FormCard title="Seats and price">
            <MoneyFields {...part} />
          </FormCard>
          {initial ? null : (
            <FormCard
              title="Courses (optional)"
              about="Link one or more courses to use their lessons in the sessions."
              action={
                <Button variant="secondary" icon={Link2} onClick={() => setLinking(true)}>
                  {linked.length === 0 ? 'Link courses' : 'Change courses'}
                </Button>
              }
            >
              {linked.length > 0 ? (
                <ul className="list-disc pl-5 text-small text-ink">
                  {linked.map((c) => (
                    <li key={c.id}>{c.title}</li>
                  ))}
                </ul>
              ) : null}
            </FormCard>
          )}
          <div className="flex justify-end gap-2">{buttons}</div>
        </WithAside>
      </form>
      <LinkCoursesDialog
        what="template"
        open={linking}
        onOpenChange={setLinking}
        linked={linked.map(({ id, title, slug, status }) => ({
          id,
          title,
          slug,
          status,
          major: null,
        }))}
        onSave={async (ids) => {
          setCourseIds(ids)
          return true
        }}
      />
    </>
  )
}

/** The sessions of a new template: a name and a length each, and no dates. */
function PlannedSessions({
  rows,
  onChange,
  disabled,
}: {
  rows: SessionRow[]
  onChange: (rows: SessionRow[]) => void
  disabled: boolean
}) {
  const set = (key: string, patch: Partial<SessionRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  return (
    <div>
      <ol className="space-y-3">
        {rows.map((row, index) => (
          <li key={row.key} className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-note font-semibold text-ink-secondary tabular-nums"
            >
              {index + 1}
            </span>
            <Input
              aria-label={`Name of session ${index + 1}`}
              placeholder={`Session ${index + 1}`}
              value={row.name}
              maxLength={80}
              disabled={disabled}
              onChange={(e) => set(row.key, { name: e.target.value })}
              wrapperClassName="min-w-0 flex-1"
            />
            <div className="ml-11 min-w-0 flex-1 sm:ml-0 sm:w-44 sm:flex-none">
              <LengthField
                hideLabel
                label={`Length of session ${index + 1}`}
                value={row.minutes}
                onChange={(minutes) => set(row.key, { minutes })}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove session ${index + 1}`}
              disabled={disabled || rows.length < 2}
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
            >
              <Trash2 className="size-5" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <Button
        variant="ghost"
        icon={Plus}
        className="mt-2"
        disabled={disabled || rows.length >= MAX_BLOCKS}
        onClick={() => onChange([...rows, newRow({ minutes: rows.at(-1)?.minutes ?? null })])}
      >
        Add a session
      </Button>
    </div>
  )
}
