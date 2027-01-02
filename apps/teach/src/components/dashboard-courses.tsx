import type { BestCourse, DashboardCourse, DashboardDraft, DraftProblem } from '@elevate/core'
import { CLASS_TIME_ZONE, formatSgd, instantToZoned } from '@elevate/core'
import { Button } from '@elevate/web-ui'
import { useFormatDate, useFormatList, useT } from '@elevate/web-ui/preferences'
import {
  BookOpen,
  Check,
  FileText,
  Flag,
  Headphones,
  HelpCircle,
  Lock,
  type LucideIcon,
  PencilLine,
  Settings,
  Video,
} from 'lucide-react'
import { Link } from 'react-router'
import { problemPath, sumOfProblems } from '../lib/dashboard'
import { useCurrentProfile } from '../lib/profile'
import { versionLabel } from '../lib/versions'
import { BestRow } from './dashboard-classes'
import { Cover, NoRows, Panel, Rows, Sign, TextLink } from './dashboard-panel'
import { NewDraftButton } from './new-draft'

/** How many drafts a list shows. The Courses page has the rest. */
const SHOWN = 4
/** How many of its problems the draft to carry on with lists. */
const LISTED = 4
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }

const nameLink =
  'block break-words rounded-sm text-body-strong text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'

const capital = (line: string) => line.slice(0, 1).toUpperCase() + line.slice(1)

function useDraftWords() {
  const t = useT()
  const formatDate = useFormatDate()
  const formatList = useFormatList()
  const day = (at: number) => instantToZoned(at, CLASS_TIME_ZONE).date
  return {
    edited(iso: string): string {
      const on = day(Date.parse(iso))
      if (on === day(Date.now())) return t('dashboard.draft.editedToday')
      if (on === day(Date.now() - 24 * 60 * 60_000)) return t('dashboard.draft.editedYesterday')
      return t('dashboard.draft.edited', {
        date: formatDate(iso, { ...DAY, timeZone: CLASS_TIME_ZONE }),
      })
    },
    /** "1 quiz is not finished, no cover image", with a capital to start the line. */
    needs: (problems: readonly DraftProblem[]): string =>
      capital(
        formatList(
          sumOfProblems(problems).map((p) =>
            p.count === null
              ? t(`dashboard.problem.${p.code}`)
              : t(`dashboard.problem.${p.code}.${p.count === 1 ? 'one' : 'other'}`, {
                  count: p.count,
                }),
          ),
        ),
      ),
  }
}

/** "Draft v1.4 · Edited today", or who is in it. */
function DraftLine({ of }: { of: DashboardDraft }) {
  const t = useT()
  const words = useDraftWords()
  const { editor } = of
  return (
    <p className="mt-0.5 flex items-center gap-1.5 text-note text-ink-tertiary">
      {editor ? <Lock className="size-3.5 shrink-0" aria-hidden /> : null}
      <span className="min-w-0 break-words">
        {t('dashboard.draft.line', {
          draft: t('dashboard.draft.version', { version: versionLabel(of.version) }),
          when: editor
            ? editor.isViewer
              ? t('dashboard.draft.editingYou')
              : t('dashboard.draft.editing', { name: editor.name })
            : words.edited(of.editedAt),
        })}
      </span>
    </p>
  )
}

/** What stands between a draft and its publication, in a line. */
function DraftState({ of }: { of: DashboardDraft }) {
  const t = useT()
  const words = useDraftWords()
  const { can } = useCurrentProfile()
  if (of.state === 'ready')
    return (
      <p className="mt-0.5 flex items-center gap-1.5 text-small font-semibold text-ink">
        <Check className="size-4 shrink-0 text-brand-fg" strokeWidth={2.4} aria-hidden />
        {t(can('course.publish') ? 'dashboard.draft.ready' : 'dashboard.draft.readyMember')}
      </p>
    )
  return (
    <p className="mt-0.5 line-clamp-2 break-words text-small text-ink-secondary">
      {of.state === 'unchanged' ? t('dashboard.draft.unchanged') : words.needs(of.problems)}
    </p>
  )
}

function DraftRow({ of }: { of: DashboardDraft }) {
  const t = useT()
  const { path, can } = useCurrentProfile()
  const review = of.state === 'ready' && can('course.publish')
  const taken = of.editor !== null && !of.editor.isViewer
  const to = path(`/courses/${of.courseId}/draft${review ? '?tab=publish' : ''}`)
  return (
    <li className="flex items-center gap-4 px-card-pad py-3.5">
      <Cover url={of.thumbnailUrl} icon={BookOpen} />
      <div className="min-w-0 flex-1">
        <Link to={to} className={nameLink}>
          {of.title}
        </Link>
        <DraftState of={of} />
        <DraftLine of={of} />
      </div>
      <Button asChild size="sm" variant="secondary">
        <Link to={to}>
          {t(
            taken || !can('course.editDraft')
              ? 'dashboard.draft.view'
              : review
                ? 'dashboard.draft.review'
                : 'dashboard.draft.edit',
          )}
        </Link>
      </Button>
    </li>
  )
}

/** The open drafts, for whoever runs courses. */
export function DraftsPanel({
  drafts,
  given,
}: {
  drafts: readonly DashboardDraft[]
  given: boolean
}) {
  const t = useT()
  const { path, can } = useCurrentProfile()
  return (
    <Panel
      title={t('dashboard.drafts.title')}
      action={
        <TextLink to={path('/courses')}>
          {t(given ? 'dashboard.courses.allYours' : 'dashboard.courses.all')}
        </TextLink>
      }
    >
      {drafts.length === 0 ? (
        <NoRows>
          {t(can('course.create') ? 'dashboard.drafts.empty.create' : 'dashboard.drafts.empty')}
        </NoRows>
      ) : (
        <Rows>
          {drafts.slice(0, SHOWN).map((d) => (
            <DraftRow key={d.courseId} of={d} />
          ))}
        </Rows>
      )}
    </Panel>
  )
}

export function BestCoursesPanel({ best }: { best: readonly BestCourse[] }) {
  const t = useT()
  const { path } = useCurrentProfile()
  const most = best[0]?.sold ?? 0
  return (
    <Panel title={t('dashboard.best.title')} note={t('dashboard.best.courses.note')}>
      {best.length === 0 ? (
        <NoRows>{t('dashboard.best.empty.courses')}</NoRows>
      ) : (
        <Rows>
          {best.map((c) => (
            <BestRow
              key={c.courseId}
              to={path(`/courses/${c.courseId}`)}
              name={c.title}
              sold={t('dashboard.best.sold', { count: c.sold })}
              grossCents={c.grossCents}
              share={c.sold / most}
              detail={t(
                c.learners === 1 ? 'dashboard.best.learners.one' : 'dashboard.best.learners.other',
                { count: c.learners, price: formatSgd(c.priceCents, { showFree: true }) },
              )}
            />
          ))}
        </Rows>
      )}
    </Panel>
  )
}

// ── A standard member's ─────────────────────────────────────────────────────

const ITEM: Record<NonNullable<DraftProblem['item']>['type'], LucideIcon> = {
  video: Video,
  audio: Headphones,
  text: FileText,
  quiz: HelpCircle,
}

function Todo({ courseId, problem }: { courseId: string; problem: DraftProblem }) {
  const t = useT()
  const { path } = useCurrentProfile()
  const { code, lesson, item } = problem
  // Only the owner can settle the payments, so for a member there is nothing to open.
  const mine = code !== 'stripe'
  const kind = item?.type === 'audio' ? 'audio' : 'video'
  return (
    <li className="flex items-center gap-4 border-t border-border py-3">
      <Sign icon={item ? ITEM[item.type] : lesson ? Flag : Settings} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-body-strong text-ink">
          {code === 'media_not_ready'
            ? t(`dashboard.todo.media_not_ready.${item?.file ?? 'missing'}.${kind}`)
            : t(`dashboard.todo.${code}`)}
        </p>
        {mine ? (
          <p className="mt-0.5 break-words text-small text-ink-secondary">
            {item && lesson
              ? t('dashboard.todo.where.item', { item: item.title, number: lesson.number })
              : lesson
                ? t('dashboard.todo.where.lesson', { lesson: lesson.title, number: lesson.number })
                : t('dashboard.todo.where.course')}
          </p>
        ) : null}
      </div>
      {mine ? (
        <TextLink to={path(problemPath(courseId, problem))}>{t('dashboard.todo.open')}</TextLink>
      ) : null}
    </li>
  )
}

/** The draft that a standard member goes on with, and what is left to do in it. */
export function CarryOn({ with: draft }: { with: DashboardDraft }) {
  const t = useT()
  const { path } = useCurrentProfile()
  const { problems } = draft
  const taken = draft.editor !== null && !draft.editor.isViewer
  const more = problems.length - LISTED
  return (
    <section className="rounded-card border border-border bg-surface p-card-pad">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Cover url={draft.thumbnailUrl} icon={BookOpen} className="w-full sm:w-36" />
        <div className="min-w-0">
          <p className="text-small text-ink-secondary">
            {t(
              draft.lastEditedByViewer || draft.editor?.isViewer
                ? 'dashboard.carryOn'
                : 'dashboard.carryOn.other',
            )}
          </p>
          <h2 className="break-words text-h2 text-ink">{draft.title}</h2>
          <DraftLine of={draft} />
        </div>
      </div>
      <h3 className="mb-3 mt-5 text-body-strong text-ink">
        {draft.state === 'unfinished'
          ? t(
              problems.length === 1 ? 'dashboard.carryOn.left.one' : 'dashboard.carryOn.left.other',
              { count: problems.length },
            )
          : t(draft.state === 'ready' ? 'dashboard.carryOn.ready' : 'dashboard.carryOn.unchanged')}
      </h3>
      {problems.length ? (
        <ul className="border-b border-border">
          {problems.slice(0, LISTED).map((p) => (
            <Todo
              key={[p.code, p.lesson?.key, p.item?.key].join()}
              courseId={draft.courseId}
              problem={p}
            />
          ))}
        </ul>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button asChild icon={taken ? undefined : PencilLine}>
          <Link to={path(`/courses/${draft.courseId}/draft`)}>
            {t(taken ? 'dashboard.carryOn.view' : 'dashboard.carryOn.continue')}
          </Link>
        </Button>
        {more > 0 ? (
          <span className="text-small text-ink-secondary">
            {t(more === 1 ? 'dashboard.carryOn.more.one' : 'dashboard.carryOn.more.other', {
              count: more,
            })}
          </span>
        ) : null}
      </div>
    </section>
  )
}

/** A standard member's other drafts, and the published courses that they can start one of. */
export function OtherCourses({
  drafts,
  published,
  alone,
}: {
  drafts: readonly DashboardDraft[]
  published: readonly DashboardCourse[]
  /** There is no draft to carry on with, so these are all their courses. */
  alone: boolean
}) {
  const t = useT()
  const formatDate = useFormatDate()
  const { path } = useCurrentProfile()
  const shown = published.slice(0, Math.max(0, SHOWN - drafts.length))
  return (
    <Panel
      title={t(alone ? 'nav.courses' : 'dashboard.otherCourses')}
      action={<TextLink to={path('/courses')}>{t('dashboard.courses.allYours')}</TextLink>}
    >
      {drafts.length + shown.length === 0 ? (
        <NoRows>{t(alone ? 'dashboard.courses.none' : 'dashboard.otherCourses.empty')}</NoRows>
      ) : (
        <Rows>
          {drafts.slice(0, SHOWN).map((d) => (
            <DraftRow key={d.courseId} of={d} />
          ))}
          {shown.map((c) => (
            <li key={c.courseId} className="flex items-center gap-4 px-card-pad py-3.5">
              <Cover url={c.thumbnailUrl} icon={BookOpen} />
              <div className="min-w-0 flex-1">
                <Link to={path(`/courses/${c.courseId}`)} className={nameLink}>
                  {c.title}
                </Link>
                <p className="mt-0.5 text-small text-ink-secondary">
                  {t('dashboard.published.note')}
                </p>
                <p className="mt-0.5 text-note text-ink-tertiary">
                  {t('dashboard.published.line', {
                    version: versionLabel(c.version),
                    date: formatDate(c.publishedAt, { ...DAY, timeZone: CLASS_TIME_ZONE }),
                  })}
                </p>
              </div>
              <NewDraftButton
                from={{
                  id: c.courseId,
                  version: c.version,
                  enrolCount: c.enrolCount,
                  onSale: c.onSale,
                }}
                kinds={['minor']}
                size="sm"
                variant="secondary"
              >
                {t('dashboard.draft.new')}
              </NewDraftButton>
            </li>
          ))}
        </Rows>
      )}
    </Panel>
  )
}
