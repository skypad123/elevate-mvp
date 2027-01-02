import {
  COURSE_CATEGORIES,
  type CourseVersionView,
  type CourseView,
  formatSgd,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  cn,
  DescriptionList,
  formatDate,
  PageHeader,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  WithAside,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  Eye,
  Lock,
  Pause,
  PencilLine,
  Play,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ClassStatusBadge, DateTile } from '../../components/class-status'
import { ChangeList, changesInShort, changesNothing } from '../../components/course-changes'
import { useCourseMoves } from '../../components/course-moves'
import { CoursePeople } from '../../components/course-people'
import { CourseProblem } from '../../components/course-problem'
import { CourseStatusBadge } from '../../components/course-status'
import { CourseTrail } from '../../components/course-trail'
import { NewDraftButton } from '../../components/new-draft'
import { classTab, inOrder } from '../../lib/class-state'
import { useClasses } from '../../lib/classes'
import { useCourse, usePublishedCourse } from '../../lib/courses'
import { useCurrentProfile } from '../../lib/profile'
import {
  currentVersion,
  nextVersion,
  publishedSince,
  unpublishedMajor,
  versionLabel,
} from '../../lib/versions'

const learners = (n: number) => `${n} learner${n === 1 ? '' : 's'}`

/**
 * A course's own page (ADR 025): its drafts, what learners have, and every version there was. What
 * is in a version is on pages of its own: a draft's at `/draft`, a published one's at `/inside`.
 */
export function CoursePage() {
  const { id = '' } = useParams()
  const { path } = useCurrentProfile()
  const course = useCourse(id)
  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError) return <CourseProblem error={course.error} />
  // Each major version is a course record, and they share one page.
  const current = currentVersion(course.data)
  if (current && current.id !== id) return <Navigate to={path(`/courses/${current.id}`)} replace />
  return <CourseHome key={id} course={course.data} />
}

function CourseHome({ course }: { course: CourseView }) {
  const { can, path, profile } = useCurrentProfile()
  const navigate = useNavigate()
  const moves = useCourseMoves((move) => {
    if (move === 'delete') navigate(path('/courses'))
  })
  const draftMoves = useCourseMoves()
  const hasDraft = course.showing === 'draft'
  const isPublished = course.publishedAt !== null
  const beside = usePublishedCourse(course.id, isPublished && hasDraft)
  const nextMajor = isPublished ? unpublishedMajor(course) : undefined
  const major = useCourse(nextMajor?.id ?? '', nextMajor !== undefined)
  if (beside.isError) return <CourseProblem error={beside.error} />
  /** What the page calls the course: the published version, or the draft when there is only that. */
  const shown = isPublished && hasDraft ? beside.data : course
  if (!shown) return <Skeleton className="h-96 w-full" />

  const total = course.versions.reduce((n, v) => n + v.enrolCount, 0)
  const own = course.versions.find((v) => v.id === course.id)
  const moving = { ...shown, enrolCount: total }
  const may = moves.movesOf(moving)
  const open = course.status === 'live' || course.status === 'on_hold'
  const from = {
    id: course.id,
    version: course.version,
    enrolCount: own?.enrolCount ?? 0,
    onSale: course.status === 'live',
  }
  const mayStartMajor = open && !nextMajor && can('course.publish')
  const published = course.versions.filter((v) => v.publishedAt)

  return (
    <>
      <CourseTrail />
      <PageHeader
        eyebrow={COURSE_CATEGORIES.find((k) => k.slug === shown.category)?.label ?? shown.category}
        title={shown.title}
      />
      <WithAside
        aside={
          <>
            <Card as="section" aria-label="About this course" className="space-y-5">
              {shown.thumbnail?.url ? (
                <img
                  src={shown.thumbnail.url}
                  alt=""
                  className="aspect-video w-full rounded-control object-cover"
                />
              ) : null}
              <DescriptionList
                items={[
                  { label: 'Learners', value: String(total) },
                  { label: 'Price', value: formatSgd(shown.priceCents, { showFree: true }) },
                  { label: 'Lessons', value: String(shown.lessons.length) },
                ]}
              />
              <div className="grid grid-cols-1 gap-2">
                {course.status === 'live' ? (
                  <Button asChild variant="secondary">
                    <a
                      href={`${profile?.siteUrl ?? ''}/course/${shown.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="size-4" aria-hidden /> View course page
                    </a>
                  </Button>
                ) : null}
                {may.includes('hold') ? (
                  <Button variant="ghost" icon={Pause} onClick={() => moves.ask('hold', moving)}>
                    Put on hold
                  </Button>
                ) : null}
                {may.includes('archive') ? (
                  <Button
                    variant="ghost"
                    icon={Archive}
                    onClick={() => moves.ask('archive', moving)}
                  >
                    Archive
                  </Button>
                ) : null}
                {may.includes('delete') ? (
                  <Button variant="ghost" icon={Trash2} onClick={() => moves.ask('delete', moving)}>
                    Delete
                  </Button>
                ) : null}
              </div>
            </Card>
            {can('course.people') ? (
              <CoursePeople course={{ id: course.id, title: shown.title }} />
            ) : null}
            {profile?.classesEnabled && isPublished ? <CourseClasses course={course} /> : null}
            {mayStartMajor && hasDraft ? (
              <Card as="section" className="space-y-3">
                <h2 className="text-h3 text-ink">A bigger rewrite?</h2>
                <p className="text-small text-ink-secondary">
                  Start v{course.version.major + 1} as a copy of {versionLabel(course.version)}.
                  Learners who have v{course.version.major} keep it.
                </p>
                <NewDraftButton
                  from={from}
                  kinds={['major']}
                  variant="secondary"
                  className="w-full"
                >
                  {`Start v${course.version.major + 1}`}
                </NewDraftButton>
              </Card>
            ) : null}
          </>
        }
      >
        {hasDraft || nextMajor ? (
          <Section title={hasDraft && nextMajor ? 'Drafts' : 'Draft'}>
            {hasDraft ? (
              <DraftCard
                course={course}
                first
                onDiscard={
                  isPublished && open && can('course.publish')
                    ? () => draftMoves.ask('discard', course)
                    : null
                }
              />
            ) : null}
            {nextMajor && major.data ? (
              <DraftCard
                course={major.data}
                first={!hasDraft}
                onDiscard={can('course.delete') ? () => draftMoves.ask('delete', major.data) : null}
              />
            ) : nextMajor && major.isPending ? (
              <Skeleton className="h-40 w-full" />
            ) : null}
          </Section>
        ) : null}

        {isPublished ? (
          <Section title={published.length > 1 ? 'What new learners get' : 'What learners have'}>
            <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
              <div className="min-w-0 flex-1 basis-72 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-h2 text-ink tabular-nums">{versionLabel(course.version)}</h3>
                  <CourseStatusBadge status={course.status} />
                </div>
                <p className="text-small text-ink-secondary">
                  Published {formatDate(own?.releases[0]?.publishedAt ?? course.publishedAt)} ·{' '}
                  {learners(own?.enrolCount ?? 0)}
                </p>
                <p className="max-w-reading text-small text-ink-secondary">
                  {course.status === 'live'
                    ? hasDraft || nextMajor
                      ? 'It stays on sale while you edit a draft.'
                      : 'It is on your course site, and anyone can enrol.'
                    : course.status === 'on_hold'
                      ? 'It is not on your course site, and nobody new can enrol. Learners who have it go on as before.'
                      : 'You no longer offer this course. Learners who have it go on as before.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="secondary">
                  <Link to={path(`/courses/${course.id}/inside`)}>
                    <Eye className="size-4" aria-hidden /> Look inside
                  </Link>
                </Button>
                {open && !hasDraft && can('course.editDraft') ? (
                  <NewDraftButton
                    from={from}
                    kinds={mayStartMajor ? ['minor', 'major'] : ['minor']}
                    variant={nextMajor || course.status === 'on_hold' ? 'secondary' : 'primary'}
                  />
                ) : null}
                {may.includes('resume') ? (
                  <Button
                    icon={Play}
                    variant={hasDraft || nextMajor ? 'secondary' : 'primary'}
                    onClick={() => moves.ask('resume', moving)}
                  >
                    Take new learners
                  </Button>
                ) : null}
                {may.includes('restore') ? <Restore moves={moves} course={moving} /> : null}
              </div>
            </Card>
          </Section>
        ) : course.status === 'archived' ? (
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-small text-ink-secondary">
              <CourseStatusBadge status="archived" />
              It was never published. Restore it to go on with the draft.
            </div>
            {may.includes('restore') ? <Restore moves={moves} course={moving} /> : null}
          </Card>
        ) : null}

        {published.length > 0 ? (
          <Section title="History">
            {published.map((version) => (
              <VersionHistory
                key={version.id}
                version={version}
                titled={published.length > 1}
                isCurrent={version.id === course.id}
              />
            ))}
          </Section>
        ) : null}
      </WithAside>
      {moves.dialog}
      {draftMoves.dialog}
    </>
  )
}

/** The classes that any version of the course is linked to, those still to come (ADR 027). */
function CourseClasses({ course }: { course: CourseView }) {
  const { path, can } = useCurrentProfile()
  const classes = useClasses()
  const versions = new Set(course.versions.map((v) => v.id))
  const now = Date.now()
  const upcoming = inOrder(
    (classes.data ?? []).filter(
      (c) => c.courses.some((k) => versions.has(k.id)) && classTab(c, now) === 'upcoming',
    ),
    'upcoming',
  )
  // Any version that is published can be linked; an archived course has none.
  const mayAdd = can('class.manage') && (course.status === 'live' || course.status === 'on_hold')
  if (!classes.isSuccess || (upcoming.length === 0 && !mayAdd)) return null
  return (
    <Card as="section">
      <h2 className="text-h3 text-ink">Classes</h2>
      <p className="mt-1 text-small text-ink-secondary">
        {upcoming.length === 0 ? 'No class uses this course yet.' : 'Classes that use this course.'}
      </p>
      {upcoming.length > 0 ? (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {upcoming.slice(0, 4).map((c) => (
            <li key={c.id} className="flex items-start gap-4 py-4">
              <DateTile at={c.firstBlockStartsAt} timeZone={c.timeZone} />
              <div className="min-w-0 space-y-1">
                <Link
                  to={path(`/classes/${c.id}`)}
                  className="block break-words text-small-strong text-ink hover:underline"
                >
                  {c.name}
                </Link>
                <p className="text-note text-ink-secondary tabular-nums">
                  {c.enrolledCount} of {c.seats} seats sold
                </p>
                <ClassStatusBadge of={c} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {upcoming.length > 4 ? (
        <Link
          to={path('/classes')}
          className="block pb-3 text-small font-semibold text-brand-fg hover:underline"
        >
          See all {upcoming.length} on the Classes page
        </Link>
      ) : null}
      {mayAdd ? (
        <Button asChild variant="secondary" icon={Plus} className="mt-3 w-full">
          <Link to={path(`/classes/new?course=${course.id}`)}>New class with this course</Link>
        </Button>
      ) : null}
    </Card>
  )
}

function Restore({
  moves,
  course,
}: {
  moves: ReturnType<typeof useCourseMoves>
  course: Parameters<ReturnType<typeof useCourseMoves>['ask']>[1]
}) {
  return (
    <Button
      icon={ArchiveRestore}
      loading={moves.isBusy('restore', course.id)}
      onClick={() => moves.ask('restore', course)}
    >
      Restore
    </Button>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-small-strong text-ink-secondary">{title}</h2>
      {children}
    </section>
  )
}

/** How many problems of a draft are named before the rest is only counted. */
const PROBLEMS = 4

/** A draft: who started it, who is in it, what it changes, and the way in. */
function DraftCard({
  course,
  first,
  onDiscard,
}: {
  course: CourseView
  /** The first draft of the page has the page's main button. */
  first: boolean
  onDiscard: (() => void) | null
}) {
  const { can, path } = useCurrentProfile()
  const { user } = usePortalAuth()
  const { draft, lock, changes, checklist } = course
  const mine = lock?.userId === user?.id
  const closed = course.status === 'archived'
  const edits = !closed && !lock && can('course.editDraft')
  const since = publishedSince(course)
  const from = course.versions.find((v) => v.id === course.id)?.copiedFrom
  const more = checklist.ok ? 0 : checklist.problems.length - PROBLEMS
  return (
    <Card as="article" className={cn('space-y-4', first && !closed && 'border-brand')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-h2 text-ink tabular-nums">{versionLabel(nextVersion(course))}</h3>
            <Badge tone="brand">Draft</Badge>
          </div>
          <p className="text-small text-ink-secondary">
            {draft
              ? `Started ${draft.startedBy ? `by ${draft.startedBy} ` : ''}on ${formatDate(draft.startedAt)}. `
              : null}
            Only your organisation can see it.
          </p>
          {lock ? (
            <p className="flex items-center gap-1.5 text-small font-semibold text-ink">
              <Lock className="size-4 shrink-0" aria-hidden />
              {mine ? 'You are editing it in another tab.' : `${lock.name} is editing it now.`}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Under someone who is editing it, the API refuses. */}
          {onDiscard && (!lock || mine) ? (
            <Button variant="ghost" icon={Trash2} onClick={onDiscard}>
              Discard
            </Button>
          ) : null}
          <Button asChild variant={first && !closed ? 'primary' : 'secondary'}>
            <Link
              to={path(`/courses/${course.id}/draft`)}
              state={edits ? { edit: true } : undefined}
            >
              {edits ? (
                <PencilLine className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
              {edits ? 'Continue editing' : 'Open draft'}
            </Link>
          </Button>
        </div>
      </div>
      <div className="space-y-3 border-t border-border pt-4">
        {since ? (
          <p className="flex items-start gap-2 text-small text-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {versionLabel(since)} was published after this copy was made, so its changes are not in
            here.
          </p>
        ) : null}
        {changes ? (
          <>
            <h4 className="text-small-strong text-ink-secondary">Changes so far</h4>
            {changesNothing(changes) ? (
              <p className="text-small text-ink-secondary">Nothing has changed yet.</p>
            ) : (
              <ChangeList changes={changes} />
            )}
          </>
        ) : (
          <p className="text-small text-ink-secondary">
            {from ? `A full copy of ${versionLabel(from)}, with your changes. ` : null}
            {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'}
            {checklist.ok ? '. It is ready to publish.' : ' so far.'}
          </p>
        )}
        {checklist.ok || closed ? null : (
          <>
            <h4 className="text-small-strong text-ink-secondary">Before it can be published</h4>
            <ul className="list-disc space-y-1 pl-5 text-small text-ink">
              {checklist.problems.slice(0, PROBLEMS).map((p) => (
                <li key={`${p.code}-${p.lessonId ?? ''}-${p.artefactId ?? ''}`}>{p.message}</li>
              ))}
              {more > 0 ? <li>And {more} more, on the Publish tab of the draft</li> : null}
            </ul>
          </>
        )}
      </div>
    </Card>
  )
}

/** Every publication of one major version, newest first. */
function VersionHistory({
  version,
  titled,
  isCurrent,
}: {
  version: CourseVersionView
  /** With more than one major version, each says which one it is. */
  titled: boolean
  isCurrent: boolean
}) {
  const { can, path } = useCurrentProfile()
  const { major, minor } = version.version
  return (
    <div className="space-y-2">
      {titled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-body-strong text-ink">v{major}</h3>
            <CourseStatusBadge status={version.status} />
            <span className="text-small text-ink-secondary">
              {isCurrent
                ? learners(version.enrolCount)
                : `${learners(version.enrolCount)} ${version.enrolCount === 1 ? 'keeps' : 'keep'} it`}
            </span>
          </div>
          {isCurrent ? null : (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm" variant="ghost">
                <Link to={path(`/courses/${version.id}/inside`)}>
                  <Eye className="size-4" aria-hidden /> Look inside
                </Link>
              </Button>
              {version.hasDraft ? (
                <Button asChild size="sm" variant="secondary">
                  <Link to={path(`/courses/${version.id}/draft`)}>
                    Open draft {versionLabel({ major, minor: minor + 1 })}
                  </Link>
                </Button>
              ) : can('course.editDraft') ? (
                <NewDraftButton
                  from={{ ...version, onSale: false }}
                  kinds={['minor']}
                  size="sm"
                  variant="secondary"
                >
                  {`Correct v${major}`}
                </NewDraftButton>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
      <Table>
        <THead>
          <tr>
            <TH>Version</TH>
            <TH className="hidden sm:table-cell">Published</TH>
            <TH className="w-full">What changed</TH>
            <TH className="hidden md:table-cell">By</TH>
          </tr>
        </THead>
        <TBody>
          {version.releases.map((release) => {
            const short = release.changes ? changesInShort(release.changes) : ''
            const said = release.note ?? (release.minor === 0 ? 'First published' : null)
            const on = formatDate(release.publishedAt)
            return (
              <TR key={release.minor}>
                <TD className="whitespace-nowrap align-top font-semibold tabular-nums">
                  v{major}.{release.minor}
                  <span className="block text-note font-normal text-ink-tertiary sm:hidden">
                    {on}
                  </span>
                </TD>
                <TD className="hidden whitespace-nowrap align-top text-ink-secondary tabular-nums sm:table-cell">
                  {on}
                </TD>
                <TD className="align-top">
                  <div className="max-w-reading space-y-0.5 break-words 2xl:max-w-4xl">
                    {said ? <p>{said}</p> : null}
                    {short ? (
                      <p className={said ? 'text-note text-ink-tertiary' : undefined}>{short}</p>
                    ) : null}
                    {said || short ? null : <p className="text-ink-tertiary">No note</p>}
                  </div>
                </TD>
                <TD className="hidden whitespace-nowrap align-top text-ink-secondary md:table-cell">
                  {release.publishedBy ?? ''}
                </TD>
              </TR>
            )
          })}
        </TBody>
      </Table>
    </div>
  )
}
