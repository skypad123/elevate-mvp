import type { DashboardView } from '@elevate/core'
import { Button, Card, cn } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import {
  BookOpen,
  CalendarDays,
  Check,
  ExternalLink,
  type LucideIcon,
  Plus,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useCurrentProfile } from '../lib/profile'
import { Bar } from './class-status'
import { Sign } from './dashboard-panel'

type Step = {
  key: string
  done: boolean
  title: string
  body?: string
  /** A button beside the step while it is not done. */
  action?: ReactNode
  /** What the step opens under it while it is the next one. */
  choices?: ReactNode
}

/** What an organisation does before its first learner, in place of figures that would all be zero. */
export function GetReady({ setup }: { setup: NonNullable<DashboardView['setup']> }) {
  const t = useT()
  const { path, can, displayName, profile } = useCurrentProfile()
  const classes = profile?.classesEnabled ?? false
  const site = profile?.siteUrl ?? null
  const steps: Step[] = [
    {
      key: 'opened',
      done: true,
      title: t('dashboard.setup.opened'),
      body: t('dashboard.setup.opened.body', { organisation: displayName }),
    },
    {
      key: 'made',
      done: setup.made,
      title: t(classes ? 'dashboard.setup.made' : 'dashboard.setup.made.courseOnly'),
      body: t('dashboard.setup.made.body'),
      choices: (
        <div className={cn('grid grid-cols-1 gap-4', classes && 'md:grid-cols-2')}>
          <Choice
            icon={BookOpen}
            title={t('dashboard.setup.course')}
            body={t('dashboard.setup.course.body')}
            action={
              <Button asChild icon={Plus} className="w-full">
                <Link to={path('/courses?new')}>{t('dashboard.newCourse')}</Link>
              </Button>
            }
          />
          {classes ? (
            <Choice
              icon={CalendarDays}
              title={t('dashboard.setup.class')}
              body={t('dashboard.setup.class.body')}
              action={
                <Button asChild icon={Plus} variant="secondary" className="w-full">
                  <Link to={path('/classes/new')}>{t('dashboard.newClass')}</Link>
                </Button>
              }
            />
          ) : null}
        </div>
      ),
    },
    {
      key: 'look',
      done: setup.look,
      title: t('dashboard.setup.look'),
      body: t('dashboard.setup.look.body'),
      action: (
        <Button asChild size="sm" variant="secondary">
          <Link to={path('/settings?section=branding')}>{t('dashboard.setup.look.action')}</Link>
        </Button>
      ),
    },
    {
      key: 'paid',
      done: setup.paid,
      title: t('dashboard.setup.paid'),
      body: t(
        can('stripe.links') ? 'dashboard.setup.paid.body' : 'dashboard.setup.paid.body.superadmin',
      ),
      action: can('stripe.links') ? (
        <Button asChild size="sm" variant="secondary">
          <Link to={path('/settings?section=payments')}>{t('dashboard.setup.paid.action')}</Link>
        </Button>
      ) : undefined,
    },
    {
      key: 'published',
      done: setup.published,
      title: t('dashboard.setup.published'),
      body: site
        ? t('dashboard.setup.published.body', { site: site.replace(/^https?:\/\//, '') })
        : undefined,
    },
  ]
  const done = steps.filter((s) => s.done).length
  const next = steps.find((s) => !s.done)
  return (
    <div className="mb-8 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_27rem]">
      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 p-card-pad">
          <div>
            <h2 className="text-h3 text-ink">{t('dashboard.setup.title')}</h2>
            <p className="mt-0.5 text-small text-ink-secondary">{t('dashboard.setup.note')}</p>
          </div>
          <div className="w-full sm:w-56">
            <p className="text-small font-semibold text-ink">
              {t('dashboard.setup.progress', { done, all: steps.length })}
            </p>
            <Bar share={done / steps.length} className="mt-1.5" />
          </div>
        </div>
        <ol>
          {steps.map((step, i) => (
            <li
              key={step.key}
              className={cn(
                'border-t border-border p-card-pad',
                step === next && 'bg-brand-tint/50',
              )}
            >
              <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                <span
                  aria-hidden
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-small font-semibold tabular-nums',
                    step.done
                      ? 'border-brand bg-brand text-brand-ink'
                      : step === next
                        ? 'border-brand text-ink'
                        : 'border-border-strong text-ink-secondary',
                  )}
                >
                  {step.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1 basis-48">
                  <p
                    className={cn(
                      'text-body-strong',
                      step.done ? 'text-ink-secondary' : 'text-ink',
                    )}
                  >
                    {step.title}
                    {step.done ? (
                      <span className="sr-only"> ({t('dashboard.setup.done')})</span>
                    ) : null}
                  </p>
                  {step.body ? (
                    <p className="mt-0.5 break-words text-small text-ink-secondary">{step.body}</p>
                  ) : null}
                </div>
                {step.done ? null : step.action}
              </div>
              {step === next && step.choices ? (
                <div className="mt-4 sm:pl-12">{step.choices}</div>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-1">
        {site ? (
          <Card as="section">
            <h2 className="text-h3 text-ink">{t('dashboard.setup.site.title')}</h2>
            <p className="mb-4 mt-1 text-small text-ink-secondary">
              {t('dashboard.setup.site.body')}
            </p>
            <Button asChild variant="secondary" icon={ExternalLink}>
              <a href={site} target="_blank" rel="noreferrer">
                {t('dashboard.setup.site.open')}
              </a>
            </Button>
          </Card>
        ) : null}
        {can('members.manage') ? (
          <Card as="section">
            <h2 className="text-h3 text-ink">{t('dashboard.setup.others.title')}</h2>
            <p className="mb-4 mt-1 text-small text-ink-secondary">
              {t('dashboard.setup.others.body')}
            </p>
            <Button asChild variant="secondary" icon={Users}>
              <Link to={path('/members/invite')}>{t('dashboard.setup.others.action')}</Link>
            </Button>
          </Card>
        ) : null}
      </div>
    </div>
  )
}

function Choice({
  icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon
  title: string
  body: string
  action: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-card-pad">
      <div className="flex items-center gap-4">
        <Sign icon={icon} />
        <p className="text-body-strong text-ink">{title}</p>
      </div>
      <p className="flex-1 text-small text-ink-secondary">{body}</p>
      {action}
    </div>
  )
}
