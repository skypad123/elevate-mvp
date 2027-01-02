import type { ClassSummary } from '@elevate/core'
import { formatSgd } from '@elevate/core'
import {
  ActionMenu,
  Button,
  EmptyState,
  Input,
  NativeSelect,
  PageHeader,
  Skeleton,
  Table,
  Tabs,
  TabsList,
  TabsTrigger,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { BookOpen, CalendarDays, MapPin, Plus, Video } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useClassMoves } from '../../components/class-moves'
import { ClassStatusBadge, DateTile, SeatsSold } from '../../components/class-status'
import { type ClassState, classState, classTab, inOrder } from '../../lib/class-state'
import { placeOf, sessionsLine, useClasses } from '../../lib/classes'
import { useCurrentProfile } from '../../lib/profile'

const TABS = [
  { key: 'upcoming', label: 'Coming up' },
  { key: 'past', label: 'Past' },
  { key: 'cancelled', label: 'Cancelled' },
] as const

const inState =
  (...states: ClassState[]) =>
  (c: ClassSummary) =>
    states.includes(classState(c, Date.now()))

const FILTERS: Record<string, { label: string; holds: (c: ClassSummary) => boolean }> = {
  all: { label: 'All classes', holds: () => true },
  'on-sale': { label: 'On sale', holds: inState('on_sale') },
  full: { label: 'Full', holds: inState('full') },
  'on-hold': { label: 'On hold', holds: (c) => c.onHold },
  'not-published': { label: 'Not published', holds: inState('not_published') },
  course: { label: 'With a course', holds: (c) => c.courses.length > 0 },
  'no-course': { label: 'No course', holds: (c) => c.courses.length === 0 },
}

/**
 * The organisation's classes. A class stands on its own; courses can be linked to it (ADR 027). A
 * writer sees only the classes they instruct. The owner and managers set them up.
 */
export function ClassesPage() {
  const classes = useClasses()
  const { path, can } = useCurrentProfile()
  const [params, setParams] = useSearchParams()
  const [find, setFind] = useState('')
  const [filter, setFilter] = useState('all')
  const canCreate = can('class.manage')
  const newClass = canCreate ? (
    <Button asChild icon={Plus}>
      <Link to={path('/classes/new')}>New class</Link>
    </Button>
  ) : undefined

  const now = Date.now()
  const all = classes.data ?? []
  const tabs = TABS.map((t) => ({ ...t, classes: all.filter((c) => classTab(c, now) === t.key) }))
  const tab = tabs.find((t) => t.key === params.get('show')) ?? tabs[0]
  const wanted = find.trim().toLowerCase()
  const shown = inOrder(
    (tab?.classes ?? []).filter(
      (c) =>
        FILTERS[filter]?.holds(c) &&
        (!wanted ||
          [c.name, ...c.courses.map((k) => k.title)].some((text) =>
            text.toLowerCase().includes(wanted),
          )),
    ),
    tab?.key ?? 'upcoming',
  )

  return (
    <>
      <PageHeader eyebrow="Classes" title="Your classes" className="mb-5" actions={newClass} />
      {classes.isPending ? (
        <Skeleton className="h-96 w-full rounded-card" />
      ) : classes.isError ? (
        <EmptyState
          tone="danger"
          title="Could not load classes"
          body={errorMessage(classes.error)}
        />
      ) : all.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No classes yet"
          body={
            canCreate
              ? 'Name it, plan its sessions and give each one a date. You can link courses if you want learners to have their lessons too.'
              : 'A class you are assigned to instruct appears here.'
          }
          action={newClass}
        />
      ) : (
        <>
          <Toolbar className="items-end">
            <Tabs
              className="min-w-0 max-w-full"
              value={tab?.key}
              onValueChange={(next) =>
                setParams(next === 'upcoming' ? {} : { show: next }, { replace: true })
              }
            >
              <TabsList className="border-b-0">
                {tabs.map((t) => (
                  <TabsTrigger key={t.key} value={t.key}>
                    {t.label} ({t.classes.length})
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="flex w-full flex-wrap gap-3 sm:w-auto sm:flex-nowrap">
              <NativeSelect
                aria-label="Show"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                wrapperClassName="w-full sm:w-52"
              >
                {Object.entries(FILTERS).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
              <Input
                type="search"
                aria-label="Find a class by its name or course"
                placeholder="Find a class"
                wrapperClassName="w-full sm:w-72"
                value={find}
                onChange={(e) => setFind(e.target.value)}
              />
            </div>
          </Toolbar>
          {shown.length > 0 ? (
            <ClassTable classes={shown} />
          ) : (
            <EmptyState
              icon={CalendarDays}
              title={wanted || filter !== 'all' ? 'No class like that' : 'No classes here'}
              body={
                wanted || filter !== 'all'
                  ? 'Try other words or another filter, or look under another tab.'
                  : tab?.key === 'upcoming'
                    ? 'Nothing is coming up. Classes that have ended are under Past.'
                    : 'Classes move here by themselves.'
              }
            />
          )}
        </>
      )}
    </>
  )
}

function ClassTable({ classes }: { classes: ClassSummary[] }) {
  const { path } = useCurrentProfile()
  const moves = useClassMoves()
  return (
    <>
      <Table>
        <THead>
          <tr>
            <TH className="w-full">Class</TH>
            <TH className="hidden md:table-cell">Status</TH>
            <TH className="hidden lg:table-cell">When and where</TH>
            <TH className="hidden xl:table-cell">Instructor</TH>
            <TH className="hidden xl:table-cell">Seats</TH>
            <TH className="hidden text-right xl:table-cell">Price</TH>
            <TH>
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {classes.map((c) => (
            <TR key={c.id}>
              <TD className="min-w-52">
                <Link
                  to={path(`/classes/${c.id}`)}
                  className="group flex items-center gap-4 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <DateTile at={c.firstBlockStartsAt} timeZone={c.timeZone} />
                  <span className="min-w-0">
                    <span className="block break-words text-body-strong text-ink group-hover:underline">
                      {c.name}
                    </span>
                    <CourseNames of={c} />
                  </span>
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 md:hidden">
                  <ClassStatusBadge of={c} />
                  <span className="text-note text-ink-secondary tabular-nums">
                    {c.enrolledCount} of {c.seats} sold
                  </span>
                </div>
                <WhenAndWhere of={c} className="mt-2 lg:hidden" />
              </TD>
              <TD className="hidden md:table-cell">
                <ClassStatusBadge of={c} />
              </TD>
              <TD className="hidden lg:table-cell">
                <WhenAndWhere of={c} />
              </TD>
              <TD className="hidden whitespace-nowrap text-ink-secondary xl:table-cell">
                {c.instructor.displayName}
              </TD>
              <TD className="hidden xl:table-cell">
                <SeatsSold of={c} className="w-32" />
              </TD>
              <TD className="hidden whitespace-nowrap text-right font-semibold tabular-nums xl:table-cell">
                {c.priceCents > 0 ? (
                  formatSgd(c.priceCents)
                ) : (
                  <span className="font-normal text-ink-tertiary">No price yet</span>
                )}
              </TD>
              <TD className="text-right align-top md:align-middle">
                <ActionMenu label={`Actions for ${c.name}`} entries={moves.entriesOf(c)} />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {moves.dialog}
    </>
  )
}

/** "Wheel-thrown Ceramics +1", or that there is none. */
function CourseNames({ of }: { of: ClassSummary }) {
  const [first, ...more] = of.courses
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

function WhenAndWhere({ of, className }: { of: ClassSummary; className?: string }) {
  const Icon = of.delivery === 'remote' ? Video : MapPin
  return (
    <div className={className}>
      <p className="whitespace-nowrap text-ink">{sessionsLine(of)}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-note text-ink-secondary">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="max-w-52 truncate" title={of.venueAddress ?? undefined}>
          {placeOf(of)}
        </span>
      </p>
    </div>
  )
}
