import { siteUrl } from '@elevate/core'
import {
  Badge,
  Button,
  EmptyState,
  formatBps,
  Input,
  NativeSelect,
  PageHeader,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
} from '@elevate/web-ui'

import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { GraduationCap } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { usePlans, useProfiles } from '../lib/queries'
import { useUrlSearch } from '../lib/search'
import { learnerUrl } from '../lib/urls'

/**
 * Support's home: the organisations that teach on Elevate. They are told apart by the plan they are
 * on (ADR 018). Nobody approves one (ADR 017), so this is a list to look things up in.
 */
export function Organisations() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const formatDate = useFormatDate()
  const [params, setParams] = useSearchParams()
  const planId = params.get('plan') ?? ''
  const plans = usePlans()
  const { q, setQ, search } = useUrlSearch()
  const location = useLocation()
  const query = useProfiles({ ...(planId ? { planId } : {}), ...(search ? { q: search } : {}) })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <>
      <PageHeader
        eyebrow={t('profiles.eyebrow')}
        title={t('profiles.title')}
        description={t('profiles.description')}
      />
      <Toolbar>
        <NativeSelect
          aria-label={t('profiles.plan.label')}
          value={planId}
          onChange={(e) => {
            const next = new URLSearchParams(params)
            if (e.target.value) next.set('plan', e.target.value)
            else next.delete('plan')
            setParams(next)
          }}
          wrapperClassName="w-full sm:w-60"
        >
          <option value="">{t('profiles.plan.all')}</option>
          {(plans.data ?? [])
            // Nobody is on a plan that has never been published.
            .filter((plan) => plan.id === planId || plan.organisationCount > 0)
            .map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
        </NativeSelect>
        <Input
          type="search"
          aria-label={t('profiles.search.label')}
          placeholder={t('profiles.search.placeholder')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          wrapperClassName="w-full sm:w-80"
        />
      </Toolbar>
      {query.isPending ? (
        <div className="space-y-2">
          {['a', 'b', 'c'].map((k) => (
            <Skeleton key={k} className="h-12 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <EmptyState
          tone="danger"
          title={t('profiles.loadError')}
          body={errorMessage(query.error)}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={t('profiles.empty.title')}
          body={search ? t('profiles.empty.search') : t('profiles.empty.list')}
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                <TH>{t('profiles.column.profile')}</TH>
                <TH>{t('profileRole.owner')}</TH>
                <TH>{t('profiles.column.plan')}</TH>
                <TH>{t('profiles.column.site')}</TH>
                <TH className="text-right">{t('profiles.column.courses')}</TH>
                <TH className="text-right">{t('profiles.column.enrolled')}</TH>
                <TH className="text-right">{t('profiles.column.members')}</TH>
                <TH>{t('profiles.column.payments')}</TH>
                <TH className="text-right">{t('account.commission')}</TH>
                <TH>{t('profiles.column.opened')}</TH>
              </TR>
            </THead>
            <TBody>
              {items.map((p) => {
                const open = p.status === 'approved'
                const site = open && p.siteSlug ? siteUrl(learnerUrl(), p.siteSlug) : null
                return (
                  <TR key={p.id} className="relative">
                    <TD>
                      <span className="flex items-center gap-2">
                        {/* A real link, stretched over the row: keyboard, screen readers and new tabs work. */}
                        <Link
                          to={`/organisations/${p.id}`}
                          state={{ from: `${location.pathname}${location.search}` }}
                          className="font-semibold text-ink after:absolute after:inset-0 hover:text-brand-fg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus"
                        >
                          {p.displayName}
                        </Link>
                        {open ? null : (
                          <Badge tone="warning">{t(`status.profile.${p.status}`)}</Badge>
                        )}
                      </span>
                      {p.legalName ? (
                        <p className="text-note text-ink-tertiary">
                          {`${p.legalName} · ${t('company.uenValue', { uen: p.uen ?? '' })}`}
                        </p>
                      ) : null}
                    </TD>
                    <TD>
                      {p.ownerName ? <p className="text-ink">{p.ownerName}</p> : null}
                      <p className={p.ownerName ? 'text-note text-ink-tertiary' : 'text-ink'}>
                        {p.ownerEmail}
                      </p>
                    </TD>
                    <TD>
                      <Link
                        to={`/plans/${p.plan.id}`}
                        className="relative z-10 text-ink hover:text-brand-fg hover:underline"
                      >
                        {p.plan.name}
                      </Link>
                    </TD>
                    <TD>
                      {site ? (
                        // Above the row's link, so the address opens the site itself.
                        <a
                          href={site}
                          target="_blank"
                          rel="noreferrer"
                          className="relative z-10 text-brand-fg hover:underline"
                        >
                          {p.siteSlug}
                        </a>
                      ) : (
                        <span className="text-ink-tertiary">—</span>
                      )}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {t('profiles.courses', { live: p.liveCourseCount, total: p.courseCount })}
                    </TD>
                    <TD className="text-right tabular-nums">{p.enrolCount}</TD>
                    <TD className="text-right tabular-nums">{p.memberCount}</TD>
                    <TD>
                      <Badge tone={p.payable ? 'success' : 'neutral'}>
                        {p.payable ? t('profiles.payable.yes') : t('profiles.payable.no')}
                      </Badge>
                    </TD>
                    <TD className="text-right tabular-nums">{formatBps(p.commissionBps)}</TD>
                    <TD className="whitespace-nowrap text-ink-secondary">
                      {formatDate(p.openedAt)}
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
          {query.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                loading={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                {t('profiles.loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </>
  )
}
