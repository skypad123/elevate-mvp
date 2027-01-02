import type { SupportClassSummary } from '@elevate/core'
import {
  Badge,
  EmptyState,
  formatDate,
  Input,
  PageHeader,
  Skeleton,
  statusLabel,
  Table,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { CalendarDays, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useClassSearch } from '../lib/queries'
import { useUrlSearch } from '../lib/search'

/** A day in the class's own time zone, so Support reads the dates the instructor set. */
export function classDay(iso: string | null, timeZone: string): string {
  return formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric', timeZone })
}

export function dateRange(
  c: Pick<SupportClassSummary, 'firstBlockStartsAt' | 'lastBlockEndsAt' | 'timeZone'>,
) {
  if (!c.firstBlockStartsAt) return 'No dates yet'
  const first = classDay(c.firstBlockStartsAt, c.timeZone)
  const last = classDay(c.lastBlockEndsAt, c.timeZone)
  return first === last ? first : `${first} – ${last}`
}

/** The courses a class is linked to: none for a class that runs on its own (ADR 027). */
export const coursesLine = (courses: readonly { title: string }[]): string =>
  courses.length === 0 ? 'No course' : courses.map((course) => course.title).join(', ')

/** On hold is beside a class's status, not one: it is published and takes no new learners. */
export function ClassBadge({ c }: { c: Pick<SupportClassSummary, 'status' | 'onHold'> }) {
  const held = c.onHold && c.status === 'published'
  return (
    <Badge tone={held ? 'warning' : c.status === 'published' ? 'success' : 'neutral'}>
      {held ? 'On hold' : statusLabel(c.status)}
    </Badge>
  )
}

export const deliveryLabel = { in_person: 'In person', remote: 'Remote' } as const

/** Scheduled classes, found by organisation, class name or a learner's email. Read only. */
export function Classes() {
  const { q, setQ, search } = useUrlSearch()
  const location = useLocation()
  const query = useClassSearch(search)

  return (
    <>
      <PageHeader
        eyebrow="Classes"
        title="Scheduled classes"
        description="Find a class to read its sessions and attendance. Nothing here changes a class or its record."
      />
      <Toolbar>
        <Input
          type="search"
          aria-label="Search classes"
          placeholder="Organisation, class name or learner email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          wrapperClassName="w-full sm:w-96 2xl:w-[32rem]"
        />
      </Toolbar>
      {!search ? (
        <EmptyState
          icon={Search}
          title="Search for a class"
          body="Type an organisation’s name, a class name or a learner's email address."
        />
      ) : query.isPending ? (
        <div className="space-y-2">
          {['a', 'b', 'c'].map((k) => (
            <Skeleton key={k} className="h-12 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <EmptyState tone="danger" title="Could not load classes" body={errorMessage(query.error)} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No classes" body="Nothing matches that search." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Class</TH>
              <TH>Organisation</TH>
              <TH>Delivery</TH>
              <TH>Dates</TH>
              <TH>Instructor</TH>
              <TH className="text-right">Enrolled</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {query.data.map((c) => (
              <TR key={c.id} className="relative">
                <TD>
                  {/* A real link, stretched over the row: keyboard, screen readers and new tabs work. */}
                  <Link
                    to={`/classes/${c.id}`}
                    state={{ from: `${location.pathname}${location.search}` }}
                    className="font-semibold text-ink after:absolute after:inset-0 hover:text-brand-fg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus"
                  >
                    {c.name}
                  </Link>
                  <p className="text-note text-ink-tertiary">{coursesLine(c.courses)}</p>
                </TD>
                <TD className="text-ink-secondary">{c.profile.displayName}</TD>
                <TD className="text-ink-secondary">{deliveryLabel[c.delivery]}</TD>
                <TD className="whitespace-nowrap text-ink-secondary">{dateRange(c)}</TD>
                <TD className="text-ink-secondary">{c.instructor.displayName}</TD>
                <TD className="text-right tabular-nums">
                  {c.enrolledCount} / {c.seats}
                </TD>
                <TD>
                  <ClassBadge c={c} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </>
  )
}
