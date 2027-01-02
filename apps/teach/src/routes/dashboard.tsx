import { CLASS_TIME_ZONE, type DashboardView, needTab } from '@elevate/core'
import {
  Button,
  Columns,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { BookOpen, CalendarDays, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import {
  BestClassesPanel,
  TaughtPanel,
  TeachToday,
  UpcomingPanel,
} from '../components/dashboard-classes'
import {
  BestCoursesPanel,
  CarryOn,
  DraftsPanel,
  OtherCourses,
} from '../components/dashboard-courses'
import { SalesSection } from '../components/dashboard-figures'
import { NeedsYou, useCountLabel } from '../components/dashboard-needs'
import { PaymentsAndPlan } from '../components/dashboard-organisation'
import { Count } from '../components/dashboard-panel'
import { GetReady } from '../components/dashboard-setup'
import { NothingAssigned } from '../components/nothing-assigned'
import {
  carryOnWith,
  type DashboardTab,
  isToday,
  nextSession,
  useDashboard,
  useDashboardTab,
} from '../lib/dashboard'
import { useCurrentProfile } from '../lib/profile'
import { useOpensLine } from './members/shared'

/**
 * The first page of an organisation in Teach (ADR 030). The API leaves out what the person does not
 * see, so what is there is what is shown: a role is asked about only for how a part looks.
 */
export function Dashboard() {
  const { name } = usePortalAuth()
  const { path, can, profile } = useCurrentProfile()
  const t = useT()
  const errorMessage = useErrorMessage()
  const dashboard = useDashboard()
  const view = dashboard.data
  // A new organisation makes its first one from its list of steps.
  const buttons = !!view && !(view.setup && !view.setup.made)
  return (
    <>
      <PageHeader
        eyebrow={t('nav.dashboard')}
        title={name ? t('dashboard.welcome', { name }) : t('dashboard.welcome.noName')}
        description={<About view={view} />}
        actions={
          buttons && can('course.create') ? (
            <>
              {profile?.classesEnabled && can('class.manage') ? (
                <Button asChild variant="secondary" icon={Plus}>
                  <Link to={path('/classes/new')}>{t('dashboard.newClass')}</Link>
                </Button>
              ) : null}
              <Button asChild icon={Plus}>
                <Link to={path('/courses?new')}>{t('dashboard.newCourse')}</Link>
              </Button>
            </>
          ) : undefined
        }
      />
      {view ? (
        <Body view={view} />
      ) : dashboard.isError ? (
        <EmptyState
          tone="danger"
          title={t('dashboard.loadFailed')}
          body={errorMessage(dashboard.error)}
          action={
            <Button variant="secondary" onClick={() => void dashboard.refetch()}>
              {t('dashboard.tryAgain')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-96 w-full rounded-card" />
        </div>
      )}
    </>
  )
}

/** The organisation and the day, or how much of it is the person's. */
function About({ view }: { view: DashboardView | undefined }) {
  const t = useT()
  const formatDate = useFormatDate()
  const opensLine = useOpensLine()
  const { displayName, role } = useCurrentProfile()
  if (view?.given && role !== 'staff') {
    const { courses, classes, everyCourse, everyClass } = view.given
    const what = opensLine({
      courses,
      classes,
      allCourses: everyCourse,
      allClasses: everyClass,
    })
    const words = { organisation: displayName, role: t(`profileRole.${role}`) }
    return what
      ? t('dashboard.about.given', { ...words, what })
      : t('dashboard.about.nothing', words)
  }
  return t('dashboard.about.today', {
    organisation: displayName,
    date: formatDate(new Date().toISOString(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: CLASS_TIME_ZONE,
    }),
  })
}

function Body({ view }: { view: DashboardView }) {
  const { user } = usePortalAuth()
  const { role, can } = useCurrentProfile()
  const { setup, needs, classes, courses, sales, given } = view
  const member = role === 'member'
  const nothing =
    given !== null &&
    courses.drafts.length + courses.published.length === 0 &&
    !classes?.upcoming.length &&
    given.courses + given.classes === 0 &&
    !given.everyCourse &&
    !given.everyClass
  if (nothing) return <NothingAssigned icon={BookOpen} />
  // Nothing to list yet, and every figure would be zero.
  if (setup && !setup.made) return <GetReady setup={setup} />

  const now = Date.now()
  const upcoming = classes?.upcoming ?? []
  const today = upcoming.filter((c) => {
    const next = nextSession(c, now)
    return (
      member &&
      c.status === 'published' &&
      c.instructor.userId === user?.id &&
      next !== null &&
      isToday(next.startsAt, c.timeZone, now)
    )
  })
  const carryOn = member ? carryOnWith(courses.drafts) : null

  const classesPart = classes ? (
    <div className="space-y-6">
      {member ? (
        <TaughtPanel
          classes={upcoming.filter((c) => !today.includes(c))}
          someToday={today.length > 0}
        />
      ) : (
        <WithSales view={view} tab="classes">
          <UpcomingPanel classes={upcoming} given={given !== null} />
          {sales ? <BestClassesPanel best={sales.classes.best} /> : null}
        </WithSales>
      )}
    </div>
  ) : null
  const coursesPart = (
    <div className="space-y-6">
      {member ? (
        carryOn ? (
          <Columns className="3xl:grid-cols-2">
            <CarryOn with={carryOn} />
            <OtherCourses
              alone={false}
              drafts={courses.drafts.filter((d) => d !== carryOn)}
              published={courses.published}
            />
          </Columns>
        ) : (
          <OtherCourses alone drafts={[]} published={courses.published} />
        )
      ) : (
        <WithSales view={view} tab="courses">
          <DraftsPanel drafts={courses.drafts} given={given !== null} />
          {sales ? <BestCoursesPanel best={sales.courses.best} /> : null}
        </WithSales>
      )}
    </div>
  )
  return (
    <>
      {setup ? <GetReady setup={setup} /> : null}
      <NeedsYou needs={needs} />
      <TeachToday classes={today} />
      {classesPart ? (
        <TwoTabs
          view={view}
          first={can('class.manage') ? 'classes' : 'courses'}
          classes={classesPart}
          courses={coursesPart}
        />
      ) : (
        coursesPart
      )}
      <div className="mt-8 empty:hidden">
        <PaymentsAndPlan payments={view.payments} plan={view.plan} />
      </div>
    </>
  )
}

/** The figures of a tab with its two lists: above them for the whole organisation, below for an admin. */
function WithSales({
  view: { sales, given, classes, setup },
  tab,
  children,
}: {
  view: DashboardView
  tab: DashboardTab
  children: ReactNode
}) {
  // Before the first learner there is nothing to add up.
  const figures =
    sales && !setup ? (
      <SalesSection sales={sales} tab={tab} given={given !== null} both={classes !== null} />
    ) : null
  return (
    <>
      {given ? null : figures}
      <Columns className="items-stretch 3xl:grid-cols-2">{children}</Columns>
      {given ? figures : null}
    </>
  )
}

function TwoTabs({
  view,
  first,
  classes,
  courses,
}: {
  view: DashboardView
  first: DashboardTab
  classes: ReactNode
  courses: ReactNode
}) {
  const t = useT()
  const countLabel = useCountLabel()
  const [tab, open] = useDashboardTab(first)
  const second: DashboardTab = first === 'classes' ? 'courses' : 'classes'
  const icon = { classes: CalendarDays, courses: BookOpen }
  return (
    <Tabs value={tab} onValueChange={(next) => open(next as DashboardTab)}>
      <TabsList aria-label={t('dashboard.tabs')}>
        {[first, second].map((key) => {
          const Icon = icon[key]
          const count = view.needs.filter((need) => needTab(need) === key).length
          return (
            <TabsTrigger key={key} value={key}>
              <span className="flex items-center gap-2">
                <Icon className="size-[18px]" aria-hidden />
                {t(`dashboard.tab.${key}`)}
                {count > 0 ? <Count n={count} label={countLabel(count)} /> : null}
              </span>
            </TabsTrigger>
          )
        })}
      </TabsList>
      <TabsContent value="classes">{classes}</TabsContent>
      <TabsContent value="courses">{courses}</TabsContent>
    </Tabs>
  )
}
