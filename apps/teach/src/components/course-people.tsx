import type { CoursePeopleView } from '@elevate/core'
import { Avatar, Button, Card, cn, Dialog, Skeleton, useToast } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import { Lock } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useCoursePeople, useMemberActions } from '../lib/members'
import { useCurrentProfile } from '../lib/profile'

const names = (list: readonly string[]) => new Intl.ListFormat('en-SG').format(list)

/** Who can open a course, on the course's own page (ADR 029). An admin sees it and cannot change it. */
export function CoursePeople({ course }: { course: { id: string; title: string } }) {
  const { can } = useCurrentProfile()
  const query = useCoursePeople(course.id)
  const t = useT()
  const [open, setOpen] = useState(false)
  // Beside the course, not what the page is about: without it the page still stands.
  if (query.isError) return null
  if (!query.data) return <Skeleton className="h-40 w-full" />
  const { people, everything } = query.data
  const having = people.filter((p) => p.has)
  return (
    <Card as="section" className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-h3 text-ink">Who can open it</h2>
        {can('members.manage') ? (
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            Change
          </Button>
        ) : null}
      </div>
      {having.length > 0 ? (
        <ul className="space-y-3">
          {having.map((p) => (
            <li key={p.userId} className="flex items-center gap-3">
              <Avatar name={p.name} size="sm" className="shrink-0" />
              <span className="min-w-0">
                <span className="block break-words text-small-strong text-ink">{p.name}</span>
                <span className="block text-note text-ink-secondary">
                  {t(`profileRole.${p.role}`)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <p
        className={cn(
          'text-note text-ink-secondary',
          having.length > 0 && 'border-t border-border pt-3',
        )}
      >
        {having.length > 0
          ? 'And everyone who sees everything: '
          : 'Only those who see everything: '}
        {names(everything.map((p) => p.name))}.
      </p>
      {can('members.manage') ? (
        <PeopleDialog course={course} people={query.data} open={open} onOpenChange={setOpen} />
      ) : null}
    </Card>
  )
}

function PeopleDialog({
  course,
  people: { everything, people },
  open,
  onOpenChange,
}: {
  course: { id: string; title: string }
  people: CoursePeopleView
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { path } = useCurrentProfile()
  const actions = useMemberActions()
  const { toast } = useToast()
  const t = useT()
  const before = people
    .filter((p) => p.has && !p.every)
    .map((p) => p.userId)
    .join()
  const [picked, setPicked] = useState<readonly string[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setPicked(before ? before.split(',') : [])
  }, [open, before])
  const changed = [...picked].sort().join() !== before.split(',').sort().join()

  async function save() {
    setBusy(true)
    try {
      await actions.setCoursePeople(course.id, [...picked])
      toast({ tone: 'success', title: 'Saved who can open it' })
      onOpenChange(false)
    } catch (error) {
      toast({ tone: 'danger', title: 'Could not save', description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Who can open ${course.title}`}
      description="Roles are set on the Members page."
      className="flex max-h-[calc(100dvh-32px)] max-w-2xl flex-col overflow-y-auto"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <Link
            to={path('/members/invite')}
            className="text-small font-semibold text-brand-fg hover:underline"
          >
            Invite someone new
          </Link>
          <span className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={busy} disabled={!changed} onClick={() => void save()}>
              {t('common.save')}
            </Button>
          </span>
        </div>
      }
    >
      <ul className="-mx-6 border-b border-border">
        {everything.map((p) => (
          <li key={p.userId} className="flex items-center gap-4 border-t border-border px-6 py-3">
            <Locked />
            <Person name={p.name} role={t(`profileRole.${p.role}`)} note="Sees everything" />
          </li>
        ))}
        {people.map((p) => {
          const on = p.every || picked.includes(p.userId)
          const role = t(`profileRole.${p.role}`)
          if (p.every)
            return (
              <li
                key={p.userId}
                className="flex items-center gap-4 border-t border-border px-6 py-3"
              >
                <Locked />
                <Person name={p.name} role={role} note="Has every course" />
              </li>
            )
          return (
            <li key={p.userId} className="border-t border-border">
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-4 px-6 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-focus',
                  on && 'bg-brand-tint/60',
                )}
              >
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--brand)]"
                  checked={on}
                  onChange={() =>
                    setPicked(on ? picked.filter((id) => id !== p.userId) : [...picked, p.userId])
                  }
                />
                <Person
                  name={p.name}
                  role={role}
                  note={
                    on
                      ? p.role === 'admin'
                        ? 'Edits, publishes, sees its sales'
                        : 'Edits drafts'
                      : null
                  }
                />
              </label>
            </li>
          )
        })}
      </ul>
      {people.length === 0 ? (
        <p className="mt-4 text-small text-ink-secondary">
          Nobody else is in the organisation yet.
        </p>
      ) : null}
    </Dialog>
  )
}

const Locked = () => <Lock className="size-5 shrink-0 text-ink-secondary" aria-hidden />

function Person({ name, role, note }: { name: string; role: string; note: ReactNode }) {
  return (
    <>
      <Avatar name={name} size="sm" className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-small-strong text-ink">{name}</span>
        <span className="block text-note text-ink-secondary">{role}</span>
      </span>
      {note ? <span className="text-right text-note text-ink-secondary">{note}</span> : null}
    </>
  )
}
