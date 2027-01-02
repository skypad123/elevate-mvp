import type { ClassSummary, CourseSummary, MemberAccess, MembershipRole } from '@elevate/core'
import { Badge, Card, Columns, cn, EmptyState, Input, Skeleton, Switch } from '@elevate/web-ui'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { type ReactNode, useId, useState } from 'react'
import { classState } from '../lib/class-state'
import { useClasses } from '../lib/classes'
import { useCourses } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { DateTile } from './class-status'
import { CourseThumb } from './link-courses'

const ROLES: readonly MembershipRole[] = ['superadmin', 'admin', 'member']

/** The three roles to choose from, each with what it can do. */
export function RoleCards({
  value,
  onChange,
}: {
  value: MembershipRole
  onChange: (role: MembershipRole) => void
}) {
  const t = useT()
  const { can } = useCurrentProfile()
  const name = useId()
  const forOwner = !can('members.manageSuperadmins')
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-small-strong text-ink-secondary">{t('common.role')}</legend>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {ROLES.map((role) => {
          const closed = role === 'superadmin' && forOwner
          return (
            <label
              key={role}
              className={cn(
                'flex items-start gap-3 rounded-card border p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus',
                role === value
                  ? 'border-brand bg-brand-tint/60'
                  : 'border-border-strong bg-surface',
                closed ? 'cursor-default bg-surface-muted' : 'cursor-pointer',
              )}
            >
              <input
                type="radio"
                name={name}
                checked={role === value}
                disabled={closed}
                onChange={() => onChange(role)}
                className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
              />
              <span className="min-w-0">
                <span className="block text-small-strong text-ink">{t(`profileRole.${role}`)}</span>
                <span className="mt-1 block text-note text-ink-secondary">
                  {closed ? t('members.role.superadmin.ownerOnly') : t(`members.role.${role}`)}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

type Row = { id: string; name: string; note: string; picture: ReactNode; sign?: ReactNode }

/** One list to tick: all of them at once with the switch, or each on its own. */
function PickList({
  title,
  every,
  find,
  none,
  rows,
  all,
  picked,
  before,
  onChange,
}: {
  title: string
  every: string
  find: string
  none: string
  rows: readonly Row[]
  all: boolean
  picked: readonly string[]
  /** What the person has now, to mark what saving changes. Left out for an invitation. */
  before?: { all: boolean; picked: readonly string[] }
  onChange: (all: boolean, picked: string[]) => void
}) {
  const t = useT()
  const [search, setSearch] = useState('')
  const wanted = search.trim().toLowerCase()
  const shown = rows.filter((row) => row.name.toLowerCase().includes(wanted))
  const count = all ? rows.length : rows.filter((row) => picked.includes(row.id)).length
  return (
    <Card as="section" padded={false} className="overflow-hidden" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-card-pad py-4">
        <h2 className="flex items-baseline gap-3 text-h3 text-ink">
          {title}
          <span className="whitespace-nowrap text-small font-normal text-ink-secondary tabular-nums">
            {t('members.pick.count', { picked: count, total: rows.length })}
          </span>
        </h2>
        {rows.length > 4 ? (
          <Input
            type="search"
            aria-label={find}
            placeholder={find}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            wrapperClassName="w-full sm:w-56"
          />
        ) : null}
      </div>
      <Switch
        label={every}
        checked={all}
        onChange={(on) => onChange(on, [...picked])}
        className="border-t border-border bg-surface-muted px-card-pad py-3"
      />
      <ul className="max-h-[36rem] overflow-y-auto">
        {shown.map((row) => {
          const on = all || picked.includes(row.id)
          const had = before ? before.all || before.picked.includes(row.id) : on
          return (
            <li key={row.id} className="border-t border-border">
              <label
                className={cn(
                  'flex items-center gap-4 px-card-pad py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-focus',
                  on ? 'bg-brand-tint/60' : 'bg-surface',
                  all ? 'cursor-default' : 'cursor-pointer',
                )}
              >
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--brand)]"
                  checked={on}
                  disabled={all}
                  onChange={() =>
                    onChange(false, on ? picked.filter((id) => id !== row.id) : [...picked, row.id])
                  }
                />
                {row.picture}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-small-strong text-ink">{row.name}</span>
                  <span className="block text-note text-ink-secondary">{row.note}</span>
                </span>
                {on !== had ? (
                  <Badge tone="brand" className={on ? 'bg-surface' : undefined}>
                    {t(on ? 'members.pick.added' : 'members.pick.takenAway')}
                  </Badge>
                ) : (
                  row.sign
                )}
              </label>
            </li>
          )
        })}
        {shown.length === 0 ? (
          <li className="border-t border-border px-card-pad py-4 text-small text-ink-secondary">
            {rows.length === 0 ? none : t('members.pick.notFound')}
          </li>
        ) : null}
      </ul>
    </Card>
  )
}

/** The organisation's courses and classes, as they can be given. */
export function useAccessChoices() {
  const { profile } = useCurrentProfile()
  const hasClasses = profile?.classesEnabled ?? false
  const courses = useCourses()
  const classes = useClasses(hasClasses)
  return {
    courses: courses.data ?? [],
    classes: classes.data ?? [],
    hasClasses,
    isPending: courses.isPending || (hasClasses && classes.isPending),
    error: courses.error ?? (hasClasses ? classes.error : null),
  }
}
export type AccessChoices = ReturnType<typeof useAccessChoices>

/** When the class starts, next first; what is over comes last. */
const byDate = (a: ClassSummary, b: ClassSummary, now: number) => {
  const over = (c: ClassSummary) =>
    Number(c.status === 'cancelled' || classState(c, now) === 'ended')
  const at = (c: ClassSummary) => c.firstBlockStartsAt ?? '9999'
  return over(a) - over(b) || at(a).localeCompare(at(b))
}

/**
 * Chooses what an admin or a standard member can open. `beside` takes the place of the classes for
 * a standard member, who opens a class only by teaching it.
 */
export function AccessPicker({
  role,
  value,
  before,
  onChange,
  choices,
  beside,
}: {
  role: MembershipRole
  value: MemberAccess
  before?: MemberAccess
  onChange: (access: MemberAccess) => void
  choices: AccessChoices
  beside?: ReactNode
}) {
  const t = useT()
  const errorMessage = useErrorMessage()
  if (role === 'superadmin') return null
  if (choices.isPending) return <Skeleton className="h-64 w-full" />
  if (choices.error)
    return (
      <EmptyState
        tone="danger"
        title={t('common.actionFailed')}
        body={errorMessage(choices.error)}
      />
    )
  const now = Date.now()
  return (
    <Columns className="3xl:grid-cols-2">
      <PickList
        title={t('members.pick.courses')}
        every={t('members.pick.everyCourse')}
        find={t('members.pick.findCourse')}
        none={t('members.pick.noCourses')}
        all={value.allCourses}
        picked={value.courseGroupIds}
        before={before && { all: before.allCourses, picked: before.courseGroupIds }}
        onChange={(allCourses, courseGroupIds) =>
          onChange({ ...value, allCourses, courseGroupIds })
        }
        rows={choices.courses.map((course: CourseSummary) => ({
          id: course.versionGroupId,
          name: course.title,
          note:
            course.status === 'draft'
              ? t('status.course.draft')
              : t(
                  course.enrolCount === 1
                    ? 'members.pick.learners.one'
                    : 'members.pick.learners.other',
                  {
                    status: t(`status.course.${course.status}`),
                    count: course.enrolCount,
                  },
                ),
          picture: <CourseThumb url={course.thumbnailUrl} />,
        }))}
      />
      {role === 'admin' && choices.hasClasses ? (
        <PickList
          title={t('members.pick.classes')}
          every={t('members.pick.everyClass')}
          find={t('members.pick.findClass')}
          none={t('members.pick.noClasses')}
          all={value.allClasses}
          picked={value.classIds}
          before={before && { all: before.allClasses, picked: before.classIds }}
          onChange={(allClasses, classIds) => onChange({ ...value, allClasses, classIds })}
          rows={[...choices.classes]
            .sort((a, b) => byDate(a, b, now))
            .map((c) => {
              const state = classState(c, now)
              return {
                id: c.id,
                name: c.name,
                note: t('members.pick.taughtBy', { name: c.instructor.displayName }),
                picture: <DateTile at={c.firstBlockStartsAt} timeZone={c.timeZone} />,
                sign:
                  state === 'ended' || state === 'cancelled' ? (
                    <Badge>{t(`members.pick.${state}`)}</Badge>
                  ) : null,
              }
            })}
        />
      ) : null}
      {role === 'member' ? beside : null}
    </Columns>
  )
}
