import { type DashboardView, type Figure, formatSgd, type SalesFigures } from '@elevate/core'
import { cn } from '@elevate/web-ui'
import { fillSlots, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { DashboardTab } from '../lib/dashboard'
import { useCurrentProfile } from '../lib/profile'
import { TextLink } from './dashboard-panel'

type Sales = NonNullable<DashboardView['sales']>
const DAY: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Singapore',
}

/** More than this says little as a percentage: twice as much is "S$90.00 more". */
const MOST_PERCENT = 100

/** How a figure stands against the 30 days before: in numbers, or for money in percent. */
function useChange() {
  const t = useT()
  return ({ now, before }: Figure, money: boolean): { up: boolean | null; text: string } => {
    if (before <= 0)
      return {
        up: null,
        text: t(now === 0 ? 'dashboard.change.nothing' : 'dashboard.change.nothingBefore'),
      }
    const by = now - before
    const percent = Math.round((Math.abs(by) / before) * 100)
    const change = !money
      ? String(Math.abs(by))
      : percent > MOST_PERCENT
        ? formatSgd(Math.abs(by))
        : `${percent}%`
    if (by === 0 || change === '0%') return { up: null, text: t('dashboard.change.same') }
    return {
      up: by > 0,
      text: t(
        by > 0
          ? 'dashboard.change.more'
          : money
            ? 'dashboard.change.less'
            : 'dashboard.change.fewer',
        { change },
      ),
    }
  }
}

/** The number and what it means are in words, so the bars are for the eye only. */
function FigureTile({ label, of, money = false }: { label: string; of: Figure; money?: boolean }) {
  const { up, text } = useChange()(of, money)
  const most = Math.max(...of.bars, 0)
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  return (
    <div className="flex items-end justify-between gap-4 bg-surface p-card-pad">
      <div className="min-w-0">
        <dt className="text-small text-ink-secondary">{label}</dt>
        <dd>
          <span className="mt-1 block text-h2 tabular-nums text-ink">
            {money ? formatSgd(of.now) : of.now}
          </span>
          <span className="mt-1 flex items-start gap-1.5 text-note text-ink-secondary">
            {up === null ? null : <Arrow className="mt-px size-4 shrink-0" aria-hidden />}
            {text}
          </span>
        </dd>
      </div>
      <span aria-hidden className="flex h-16 w-24 shrink-0 items-end gap-0.5 sm:max-xl:hidden">
        {of.bars.map((value, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the 30 days
            key={i}
            className={cn('flex-1 rounded-t-sm', value > 0 ? 'bg-brand' : 'bg-border-strong')}
            style={{ height: value > 0 && most > 0 ? `${Math.max(8, (value / most) * 100)}%` : 2 }}
          />
        ))}
      </span>
    </div>
  )
}

/**
 * What one tab's classes or courses sold in 30 days. Who sees all of the organisation also gets the
 * net of both tabs together; an admin is told that the figures are of what they run.
 */
export function SalesSection({
  sales,
  tab,
  given,
  both,
}: {
  sales: Sales
  tab: DashboardTab
  given: boolean
  /** The organisation has classes as well, so that the two tabs add up to something. */
  both: boolean
}) {
  const t = useT()
  const formatDate = useFormatDate()
  const { path } = useCurrentProfile()
  const of: SalesFigures = sales[tab]
  const classes = tab === 'classes'
  const together = sales.classes.netCents.now + sales.courses.netCents.now
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="flex flex-wrap items-baseline gap-x-3 text-h3 text-ink">
          {t('dashboard.figures.title')}
          <span className="text-small font-normal text-ink-secondary">
            {t('dashboard.figures.period', {
              from: formatDate(sales.from, DAY),
              to: formatDate(sales.to, DAY),
            })}
          </span>
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-small text-ink-secondary">
          {given ? (
            <span>
              {t(classes ? 'dashboard.figures.onlyClasses' : 'dashboard.figures.onlyCourses')}
            </span>
          ) : both ? (
            <span>
              {fillSlots(t('dashboard.figures.together'), {
                amount: (
                  <strong className="font-semibold tabular-nums text-ink">
                    {formatSgd(together)}
                  </strong>
                ),
              })}
            </span>
          ) : null}
          <TextLink to={path('/earnings')}>{t('dashboard.figures.earnings')}</TextLink>
        </p>
      </div>
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-3">
        <FigureTile
          label={t(classes ? 'dashboard.figures.seatsSold' : 'dashboard.figures.coursesSold')}
          of={of.sold}
        />
        <FigureTile
          money
          label={t(
            classes
              ? given
                ? 'dashboard.figures.netYourClasses'
                : 'dashboard.figures.netClasses'
              : given
                ? 'dashboard.figures.netYourCourses'
                : 'dashboard.figures.netCourses',
          )}
          of={of.netCents}
        />
        <FigureTile label={t('dashboard.figures.learners')} of={of.learners} />
      </dl>
    </section>
  )
}
