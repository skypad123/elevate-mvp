import type { BestClass, DashboardView } from '@elevate/core'
import { formatSgd } from '@elevate/core'
import { Button, cn } from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { fillSlots, useFormatDate, useIntlLocale, useT } from '@elevate/web-ui/preferences'
import { FileText, MapPin, Users, Video } from 'lucide-react'
import { Link } from 'react-router'
import { formatClassTime } from '../lib/classes'
import { isToday, nextSession } from '../lib/dashboard'
import { useCurrentProfile } from '../lib/profile'
import { Bar, ClassStatusBadge, DateTile } from './class-status'
import { NoRows, Panel, Rows, TextLink } from './dashboard-panel'

export type Upcoming = NonNullable<DashboardView['classes']>['upcoming'][number]
/** How many classes a list shows. The Classes page has the rest. */
const SHOWN = 4

/** Times in the class's own zone, and its place, in the language on screen. */
function useClassWords() {
  const t = useT()
  return {
    when(c: Upcoming, now: number): string {
      const next = nextSession(c, now)
      if (!next) return ''
      const start = formatClassTime(next.startsAt, c.timeZone)
      const end = formatClassTime(next.endsAt, c.timeZone)
      if (isToday(next.startsAt, c.timeZone, now)) return t('dashboard.when.today', { start, end })
      const count = c.sessions.length
      if (count === 1) return t('dashboard.when.one', { start, end })
      return next.number === 1
        ? t('dashboard.when.several', { count, start })
        : t('dashboard.when.next', { number: next.number, count, start, end })
    },
    place: (c: Upcoming): string =>
      c.delivery === 'remote'
        ? t('dashboard.place.online')
        : // The name that the address starts with.
          c.venueAddress?.split(',')[0]?.trim() || t('dashboard.place.none'),
  }
}

function Sold({ of, className }: { of: Upcoming; className?: string }) {
  const t = useT()
  return (
    <div className={className}>
      <p className="whitespace-nowrap text-small tabular-nums text-ink-secondary">
        {fillSlots(t('dashboard.sold', { seats: of.seats }), {
          sold: <strong className="font-semibold text-ink">{of.enrolledCount}</strong>,
        })}
      </p>
      <Bar share={of.enrolledCount / of.seats} className="mt-1.5" />
    </div>
  )
}

/** Today's way into a session: its instructor takes attendance, and others look at the roster. */
function RosterButton({ of, blockId }: { of: Upcoming; blockId: string }) {
  const t = useT()
  const { user } = usePortalAuth()
  const { path, can, role } = useCurrentProfile()
  const teaches = role !== 'staff' && of.instructor.userId === user?.id
  if (of.status !== 'published' || !(teaches || can('attendance.read'))) return null
  return (
    <Button asChild size="sm" variant="secondary" icon={Users}>
      <Link to={path(`/classes/${of.id}/blocks/${blockId}`)}>
        {t(teaches ? 'dashboard.takeAttendance' : 'dashboard.openRoster')}
      </Link>
    </Button>
  )
}

const nameLink =
  'block break-words rounded-sm text-body-strong text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'

/** The next classes, for whoever runs classes. */
export function UpcomingPanel({
  classes,
  given,
}: {
  classes: readonly Upcoming[]
  given: boolean
}) {
  const t = useT()
  const locale = useIntlLocale()
  const { path, can } = useCurrentProfile()
  const words = useClassWords()
  const now = Date.now()
  return (
    <Panel
      title={t('dashboard.upcoming.title')}
      action={
        <TextLink to={path('/classes')}>
          {t(given ? 'dashboard.classes.allYours' : 'dashboard.classes.all')}
        </TextLink>
      }
    >
      {classes.length === 0 ? (
        <NoRows>
          {t(can('class.manage') ? 'dashboard.upcoming.empty.create' : 'dashboard.upcoming.empty')}
        </NoRows>
      ) : (
        <Rows>
          {classes.slice(0, SHOWN).map((c) => {
            const next = nextSession(c, now)
            const today = !!next && isToday(next.startsAt, c.timeZone, now)
            return (
              <li
                key={c.id}
                className={cn(
                  'flex flex-wrap items-center gap-x-5 gap-y-3 px-card-pad py-3',
                  today && 'bg-brand-tint/50',
                )}
              >
                <DateTile at={next?.startsAt ?? null} timeZone={c.timeZone} locale={locale} />
                <div className="min-w-0 flex-1 basis-40">
                  <Link to={path(`/classes/${c.id}`)} className={nameLink}>
                    {c.name}
                  </Link>
                  <p
                    className={cn(
                      'mt-0.5 break-words text-small',
                      today ? 'font-semibold text-ink' : 'text-ink-secondary',
                    )}
                  >
                    {t('dashboard.when.withDetail', {
                      when:
                        c.delivery === 'remote'
                          ? t('dashboard.when.withDetail', {
                              when: words.when(c, now),
                              detail: words.place(c),
                            })
                          : words.when(c, now),
                      detail: c.instructor.displayName,
                    })}
                  </p>
                </div>
                {today && next && c.status === 'published' ? (
                  <RosterButton of={c} blockId={next.id} />
                ) : c.status === 'draft' ? (
                  <ClassStatusBadge of={c} word={(s) => t(`dashboard.class.state.${s}`)} />
                ) : (
                  <Sold of={c} className="w-32" />
                )}
              </li>
            )
          })}
        </Rows>
      )}
    </Panel>
  )
}

export function BestClassesPanel({ best }: { best: readonly BestClass[] }) {
  const t = useT()
  const formatDate = useFormatDate()
  const { path } = useCurrentProfile()
  const most = best[0]?.sold ?? 0
  return (
    <Panel title={t('dashboard.best.title')} note={t('dashboard.best.classes.note')}>
      {best.length === 0 ? (
        <NoRows>{t('dashboard.best.empty.classes')}</NoRows>
      ) : (
        <Rows>
          {best.map((c) => (
            <BestRow
              key={c.classId}
              to={path(`/classes/${c.classId}`)}
              name={c.name}
              sold={t(c.sold === 1 ? 'dashboard.best.seats.one' : 'dashboard.best.seats.other', {
                count: c.sold,
              })}
              grossCents={c.grossCents}
              share={c.sold / most}
              detail={t(
                c.ended
                  ? 'dashboard.best.ended'
                  : c.seatsLeft === 0
                    ? 'dashboard.best.full'
                    : c.seatsLeft === 1
                      ? 'dashboard.best.left.one'
                      : 'dashboard.best.left.other',
                {
                  date: formatDate(c.startsAt, {
                    day: 'numeric',
                    month: 'short',
                    timeZone: c.timeZone,
                  }),
                  count: c.seatsLeft,
                },
              )}
            />
          ))}
        </Rows>
      )}
    </Panel>
  )
}

/** One of the things that sold best, against the first of them. */
export function BestRow({
  to,
  name,
  sold,
  detail,
  grossCents,
  share,
}: {
  to: string
  name: string
  sold: string
  detail: string
  grossCents: number
  share: number
}) {
  return (
    <li className="px-card-pad py-3.5">
      <div className="flex items-baseline justify-between gap-4">
        <Link to={to} className={cn(nameLink, 'min-w-0')}>
          {name}
        </Link>
        <span className="shrink-0 text-body-strong tabular-nums text-ink">{sold}</span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-4 text-small text-ink-secondary">
        <span className="min-w-0 break-words">{detail}</span>
        <span className="shrink-0 tabular-nums">{formatSgd(grossCents)}</span>
      </div>
      <Bar share={share} className="mt-2" />
    </li>
  )
}

/** Above a standard member's tabs on a day that they teach. */
export function TeachToday({ classes }: { classes: readonly Upcoming[] }) {
  const t = useT()
  const locale = useIntlLocale()
  const { path } = useCurrentProfile()
  const words = useClassWords()
  const now = Date.now()
  if (classes.length === 0) return null
  return (
    <section className="mb-8 overflow-hidden rounded-card border border-border-strong bg-brand-tint/50">
      <ul className="divide-y divide-border">
        {classes.map((c) => {
          const next = nextSession(c, now)
          return next ? (
            <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-card-pad">
              <DateTile at={next.startsAt} timeZone={c.timeZone} locale={locale} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-small text-ink-secondary">{t('dashboard.teachToday')}</p>
                <Link to={path(`/classes/${c.id}`)} className={nameLink}>
                  {c.name}
                </Link>
                <p className="mt-0.5 break-words text-small text-ink-secondary">
                  {t('dashboard.when.withDetail', {
                    when: words.when(c, now),
                    detail: words.place(c),
                  })}
                </p>
              </div>
              <Sold of={c} className="hidden w-32 md:block" />
              <RosterButton of={c} blockId={next.id} />
            </li>
          ) : null
        })}
      </ul>
    </section>
  )
}

/** The classes that a standard member teaches, over the width of the page. */
export function TaughtPanel({
  classes,
  someToday,
}: {
  classes: readonly Upcoming[]
  someToday: boolean
}) {
  const t = useT()
  const locale = useIntlLocale()
  const { path } = useCurrentProfile()
  const words = useClassWords()
  const now = Date.now()
  return (
    <Panel
      title={t('dashboard.upcoming.title.member')}
      action={<TextLink to={path('/classes')}>{t('dashboard.classes.allYours')}</TextLink>}
    >
      {classes.length === 0 ? (
        <NoRows>
          {t(someToday ? 'dashboard.upcoming.empty.onlyToday' : 'dashboard.upcoming.empty')}
        </NoRows>
      ) : (
        <Rows>
          {classes.map((c) => {
            const Place = c.delivery === 'remote' ? Video : MapPin
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-3 px-card-pad py-3 lg:grid lg:grid-cols-[3.5rem_minmax(0,2fr)_minmax(0,1.4fr)_6rem_9rem_8rem_auto]"
              >
                <DateTile
                  at={nextSession(c, now)?.startsAt ?? null}
                  timeZone={c.timeZone}
                  locale={locale}
                />
                <div className="min-w-0 flex-1 basis-40">
                  <Link to={path(`/classes/${c.id}`)} className={nameLink}>
                    {c.name}
                  </Link>
                  <p className="mt-0.5 text-small text-ink-secondary">{words.when(c, now)}</p>
                </div>
                <p className="flex w-full min-w-0 items-center gap-2 text-small text-ink-secondary lg:w-auto">
                  <Place className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate" title={c.venueAddress ?? undefined}>
                    {words.place(c)}
                  </span>
                </p>
                <p className="flex items-center gap-2 whitespace-nowrap text-small text-ink-secondary">
                  <FileText className="size-4 shrink-0" aria-hidden />
                  {c.files === 0
                    ? t('dashboard.files.none')
                    : t(c.files === 1 ? 'dashboard.files.one' : 'dashboard.files.other', {
                        count: c.files,
                      })}
                </p>
                <div>
                  <ClassStatusBadge of={c} word={(s) => t(`dashboard.class.state.${s}`)} />
                </div>
                <Sold of={c} className="w-32" />
                <Button asChild size="sm" variant="secondary" className="hidden lg:inline-flex">
                  <Link to={path(`/classes/${c.id}`)}>{t('dashboard.open')}</Link>
                </Button>
              </li>
            )
          })}
        </Rows>
      )}
    </Panel>
  )
}
