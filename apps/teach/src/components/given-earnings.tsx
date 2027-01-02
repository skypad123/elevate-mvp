import { type EarningsView, formatSgd, type MoneyBreakdown } from '@elevate/core'
import {
  EmptyState,
  PageHeader,
  StatCard,
  StatGrid,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@elevate/web-ui'
import { Lock, Receipt } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { classState } from '../lib/class-state'
import { useClasses } from '../lib/classes'
import { useCourses } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { ClassStatusBadge, DateTile } from './class-status'
import { CourseStatusBadge } from './course-status'
import { SplitBar } from './earnings-charts'
import { CourseThumb } from './link-courses'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

type Sold = MoneyBreakdown & {
  id: string
  to: string
  name: string
  picture: ReactNode
  note: ReactNode
}

/**
 * The Earnings page of an admin (ADR 029): the sales of the courses and classes they run, added up.
 * What is paid out, and when, belongs to the whole organisation and is not here.
 */
export function GivenEarnings({ e }: { e: EarningsView }) {
  const { path, profile } = useCurrentProfile()
  const hasClasses = profile?.classesEnabled ?? false
  const courses = useCourses()
  const classes = useClasses(hasClasses)
  const runs = (classes.data ?? []).filter((c) => c.viewerRuns)
  const sellers: Sold[] = [
    ...e.courses.map((c) => ({
      ...c,
      id: c.courseId,
      to: `/earnings/${c.courseId}`,
      name: `${c.title}${c.major ? ` · v${c.major}` : ''}`,
      picture: (
        <CourseThumb
          url={courses.data?.find((course) => course.slug === c.slug)?.thumbnailUrl ?? null}
        />
      ),
      note: <CourseStatusBadge status={c.status} />,
    })),
    ...e.classes.map((c) => {
      const own = runs.find((k) => k.id === c.classId)
      return {
        ...c,
        id: c.classId,
        to: `/classes/${c.classId}?tab=people`,
        picture: <DateTile at={c.startsAt} timeZone={c.timeZone} />,
        note: own ? (
          <>
            <ClassStatusBadge of={own} />
            {classState(own, Date.now()) === 'not_published' ? null : (
              <span className="tabular-nums">
                {own.enrolledCount} of {own.seats} seats sold
              </span>
            )}
          </>
        ) : null,
      }
    }),
  ].sort((a, b) => b.grossCents - a.grossCents)
  const largest = Math.max(0, ...sellers.map((c) => c.grossCents))
  const { netCents, grossCents, paymentCount, refundedCents } = e.totals
  const what = [
    plural(courses.data?.length ?? 0, 'course', 'courses'),
    ...(hasClasses ? [plural(runs.length, 'class', 'classes')] : []),
  ].join(' and ')

  return (
    <>
      <PageHeader
        eyebrow="Earnings"
        title="Earnings"
        description={courses.isSuccess ? `From the ${what} you run.` : undefined}
      />
      <StatGrid>
        <StatCard
          label="Net"
          value={formatSgd(netCents)}
          hint="After Elevate’s commission, card fees and refunds"
        />
        <StatCard
          label="Sales"
          value={formatSgd(grossCents)}
          hint={plural(paymentCount, 'payment', 'payments')}
        />
        <StatCard
          label="Refunded"
          value={formatSgd(refundedCents)}
          hint={refundedCents === 0 ? 'Nothing refunded' : 'Given back to learners'}
        />
      </StatGrid>
      <div className="mt-6">
        {sellers.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nothing to sell yet"
            body="The sales of each course and class you run show here."
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH className="w-full">Course or class</TH>
                <TH className="hidden text-right sm:table-cell">Sold</TH>
                <TH className="hidden text-right sm:table-cell">Sales</TH>
                <TH className="text-right">Net</TH>
              </TR>
            </THead>
            <TBody>
              {sellers.map((c) => (
                <TR key={c.id}>
                  <TD className="min-w-52">
                    <div className="flex items-center gap-4">
                      {c.picture}
                      <div className="min-w-0 flex-1">
                        <Link
                          to={path(c.to)}
                          className="break-words text-small-strong text-ink hover:underline"
                        >
                          {c.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-note text-ink-secondary">
                          {c.note}
                        </div>
                        {c.grossCents > 0 ? (
                          <div className="mt-2">
                            <SplitBar b={c} largestCents={largest} />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </TD>
                  <TD className="hidden text-right tabular-nums sm:table-cell">{c.paymentCount}</TD>
                  <TD className="hidden whitespace-nowrap text-right tabular-nums sm:table-cell">
                    {formatSgd(c.grossCents)}
                  </TD>
                  <TD className="whitespace-nowrap text-right font-semibold tabular-nums">
                    {formatSgd(c.netCents)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>
      <p className="mt-4 flex items-start gap-2 text-small text-ink-secondary">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        Payouts, bank details and everyone else’s sales are for the owner and superadmins.
      </p>
    </>
  )
}
