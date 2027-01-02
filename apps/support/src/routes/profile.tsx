import { formatSgd, type MembersView, type SupportProfileDetail } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DescriptionList,
  Dialog,
  EmptyState,
  focusPageHeading,
  formatBps,
  Input,
  MediaPreview,
  PageHeader,
  Skeleton,
  StatCard,
  StatGrid,
  statusTone,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { SiteAddressField, siteAddressProblem, unwrap, usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { api } from '../lib/api'
import { profileKeys, useProfile } from '../lib/queries'
import { learnerUrl, teachUrl } from '../lib/urls'
import { OrganisationPlanCard } from './organisation-plan'
import { CompanyCard, NameCheckCard } from './profile-company'
import { OwnerRecovery } from './profile-recovery'

export function Organisation() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { id = '' } = useParams()
  const query = useProfile(id)
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.isError)
    return (
      <EmptyState
        tone="danger"
        title={t('profileDetail.loadError')}
        body={errorMessage(query.error)}
      />
    )
  return <ProfileView detail={query.data} />
}

/**
 * One organisation: its owner and members, plan, courses, payout account and earnings. One
 * that is paid as a company also shows that company and the legal-name check on its Stripe account.
 */
function ProfileView({ detail }: { detail: SupportProfileDetail }) {
  const { profile, courses, payoutAccounts, legalEntity, earnings } = detail
  const t = useT()
  const errorMessage = useErrorMessage()
  const formatDate = useFormatDate()
  const { hasRole } = usePortalAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [dialog, setDialog] = useState<'commission' | 'address' | null>(null)
  const [busy, setBusy] = useState<'commission' | 'address' | null>(null)
  const [commission, setCommission] = useState((profile.commissionBps / 100).toString())
  const startAddress = profile.siteSlug ?? ''
  const [address, setAddress] = useState(startAddress)
  const addressValid = !siteAddressProblem(address)
  const location = useLocation()
  const backTo = (location.state as { from?: string } | null)?.from ?? '/organisations'
  /** Opens a dialog, or closes them; either way the address box starts from the address it has. */
  const openDialog = (next: typeof dialog) => {
    setAddress(startAddress)
    setDialog(next)
  }
  const newBps = Math.round(Number.parseFloat(commission) * 100)
  const commissionValid = Number.isFinite(newBps) && newBps >= 0 && newBps <= 5000
  const commissionChanged = commissionValid && newBps !== profile.commissionBps
  const isSuperAdmin = hasRole('super_admin')
  const liveCourses = courses.filter((c) => c.status === 'live').length

  /** Runs one action on the profile; `done` is the title of the toast when it succeeds. */
  async function act(kind: 'commission' | 'address', done: string, fn: () => Promise<unknown>) {
    setBusy(kind)
    try {
      await fn()
      // The lists show status and commission too, and a person lists their profiles' status.
      await queryClient.invalidateQueries({ queryKey: profileKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['support', 'people'] })
      await queryClient.invalidateQueries({ queryKey: ['support', 'person'] })
      toast({ tone: 'success', title: done })
      openDialog(null)
      // The buttons that opened the dialog may be gone now; keep the keyboard on the page.
      focusPageHeading()
    } catch (error) {
      toast({ tone: 'danger', title: t('common.actionFailed'), description: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  const param = { id: profile.id }
  const saveAddress = () =>
    act('address', t('siteAddress.support.change.done'), async () =>
      unwrap(
        await api.support.profiles[':id']['site-address'].$patch({
          param,
          json: { siteSlug: address },
        }),
      ),
    )
  const saveCommission = () =>
    act('commission', t('profileDetail.commission.updated'), async () =>
      unwrap(
        await api.support.profiles[':id'].commission.$patch({
          param,
          json: { commissionBps: newBps },
        }),
      ),
    )

  // What keeps learners from buying, in one line under the title.
  const account = payoutAccounts[0]
  const open = profile.status === 'approved'
  const next = !open
    ? t('profileDetail.next.rejected')
    : !account
      ? t('profileDetail.next.noStripe')
      : account.nameMismatchAt
        ? t('profileDetail.next.nameCheck')
        : !account.chargesEnabled
          ? t('profileDetail.next.chargesOff')
          : null

  return (
    <>
      <Link
        to={backTo}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {t('profileDetail.back')}
      </Link>
      <PageHeader
        eyebrow={t('profileDetail.eyebrow')}
        title={profile.displayName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{t('profileDetail.ownedBy', { email: profile.owner.email })}</span>
            <Badge tone={statusTone[profile.status]}>{t(`status.profile.${profile.status}`)}</Badge>
          </span>
        }
        actions={
          isSuperAdmin ? (
            // A super admin opening the profile in Teach acts as staff there: Teach says so in
            // a banner, and every change is recorded under their own name.
            <Button asChild variant="secondary" icon={ExternalLink}>
              <a href={teachUrl(`/p/${profile.id}`)} target="_blank" rel="noreferrer">
                {t('profileDetail.openInTeach')}
              </a>
            </Button>
          ) : null
        }
      />

      {next ? (
        <p
          role="status"
          className="mb-6 rounded-card border border-warning bg-warning-tint px-4 py-3 text-small text-ink"
        >
          {next}
        </p>
      ) : null}
      <StatGrid>
        <StatCard
          label={t('profileDetail.stat.courses')}
          value={courses.length}
          hint={t('profileDetail.stat.courses.live', { count: liveCourses })}
        />
        <StatCard
          label={t('profileDetail.stat.sales')}
          value={earnings.paymentCount}
          hint={t('profileDetail.stat.sales.hint')}
        />
        <StatCard
          label={t('profileDetail.stat.netEarnings')}
          value={formatSgd(earnings.netCents)}
          hint={t('profileDetail.stat.netEarnings.hint')}
        />
        <StatCard label={t('profileDetail.stat.applied')} value={formatDate(profile.openedAt)} />
      </StatGrid>

      <WithAside
        className="mt-6"
        aside={
          <>
            <OrganisationPlanCard organisation={profile} view={detail.plan} />
            <Card as="section" className="space-y-3">
              <CardHeader
                title={t('siteAddress.card.title')}
                description={t('siteAddress.card.description')}
              />
              {profile.siteUrl ? (
                <>
                  <a
                    href={profile.siteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 break-all text-small font-semibold text-brand-fg hover:underline"
                  >
                    {profile.siteUrl.replace(/^https?:\/\//, '')}{' '}
                    <ExternalLink className="size-3.5 shrink-0" />
                  </a>
                  <div>
                    <Button variant="secondary" size="sm" onClick={() => openDialog('address')}>
                      {t('siteAddress.support.change')}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-small text-ink-secondary">{t('siteAddress.support.none')}</p>
              )}
            </Card>
            <Card as="section">
              <CardHeader
                title={t('profileDetail.owner.title')}
                description={t('profileDetail.owner.description')}
              />
              <DescriptionList
                items={[
                  { label: t('common.name'), value: profile.owner.name ?? '—' },
                  { label: t('common.email'), value: profile.owner.email },
                ]}
              />
              <Link
                to={`/people/${profile.owner.id}`}
                className="mt-3 block text-small font-semibold text-brand-fg hover:underline"
              >
                {t('profileDetail.owner.open')}
              </Link>
              {isSuperAdmin ? (
                <OwnerRecovery detail={detail} />
              ) : (
                <p className="mt-3 text-note text-ink-tertiary">
                  {t('profileDetail.owner.recoveryNote')}
                </p>
              )}
            </Card>
            <Card as="section">
              <CardHeader
                title={t('profileDetail.payout.title')}
                description={t('profileDetail.payout.description')}
              />
              {payoutAccounts.length === 0 ? (
                <p className="text-small text-ink-tertiary">{t('profileDetail.payout.none')}</p>
              ) : (
                payoutAccounts.map((account) => (
                  <DescriptionList
                    key={account.id}
                    items={[
                      {
                        label: t('common.status'),
                        value: (
                          <Badge tone={account.status === 'active' ? 'success' : 'warning'}>
                            {t(`status.payout.${account.status}`)}
                          </Badge>
                        ),
                      },
                      {
                        label: t('profileDetail.payout.kind'),
                        value: t(`profileDetail.payout.kind.${account.businessType}`),
                      },
                      {
                        label: t('stripe.account'),
                        value: account.stripeAccountId ? (
                          <span className="font-mono text-note">{account.stripeAccountId}</span>
                        ) : (
                          '—'
                        ),
                      },
                      {
                        label: t('profileDetail.payout.charges'),
                        value: account.chargesEnabled
                          ? t('profileDetail.payout.enabled')
                          : t('profileDetail.payout.notEnabled'),
                      },
                      {
                        label: t('profileDetail.payout.payouts'),
                        value: account.payoutsEnabled
                          ? t('profileDetail.payout.enabled')
                          : t('profileDetail.payout.notEnabled'),
                      },
                      // A company account can also have its legal name checked.
                      ...(account.businessType === 'company'
                        ? [
                            {
                              label: t('company.legalName'),
                              value: (
                                <a href="#name-check" className="text-brand-fg hover:underline">
                                  {account.nameVerifiedAt
                                    ? t('profileDetail.payout.legalName.matched', {
                                        date: formatDate(account.nameVerifiedAt),
                                      })
                                    : account.nameMismatchAt
                                      ? t('profileDetail.payout.legalName.mismatch', {
                                          date: formatDate(account.nameMismatchAt),
                                        })
                                      : t('profileDetail.payout.legalName.notChecked')}
                                </a>
                              ),
                            },
                          ]
                        : []),
                      {
                        label:
                          account.status === 'active'
                            ? t('profileDetail.payout.activeSince')
                            : t('profileDetail.payout.firstActive'),
                        value: formatDate(account.activatedAt),
                      },
                    ]}
                  />
                ))
              )}
            </Card>
            <Card as="section">
              <CardHeader
                title={t('profileDetail.commission.title')}
                description={t('profileDetail.commission.description')}
              />
              <DescriptionList
                items={[
                  {
                    label: t('profileDetail.commission.current'),
                    value: formatBps(profile.commissionBps),
                  },
                ]}
              />
              {isSuperAdmin ? (
                <div className="mt-4 flex items-end gap-2">
                  <Input
                    label={t('profileDetail.commission.newRate')}
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commission}
                    onChange={(e) => setCommission(e.target.value)}
                    error={commissionValid ? undefined : t('profileDetail.commission.invalid')}
                    wrapperClassName="w-40"
                  />
                  <Button
                    variant="secondary"
                    disabled={!commissionChanged}
                    onClick={() => setDialog('commission')}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              ) : (
                <p className="mt-3 text-note text-ink-tertiary">
                  {t('profileDetail.commission.superAdminOnly')}
                </p>
              )}
            </Card>
          </>
        }
      >
        <Card as="section">
          <CardHeader
            title={t('profileDetail.courses.title')}
            description={t('profileDetail.courses.description')}
          />
          {courses.length === 0 ? (
            <p className="text-small text-ink-tertiary">{t('profileDetail.courses.empty')}</p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>{t('profileDetail.courses.column.course')}</TH>
                  <TH>{t('common.status')}</TH>
                  <TH className="text-right">{t('profileDetail.courses.column.price')}</TH>
                  <TH className="text-right">{t('profileDetail.courses.column.enrolled')}</TH>
                </TR>
              </THead>
              <TBody>
                {courses.map((c) => (
                  <TR key={c.id} className="relative">
                    <TD className="font-semibold text-ink">
                      <Link
                        to={`/courses/${c.id}`}
                        className="after:absolute after:inset-0 hover:text-brand-fg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus"
                      >
                        {c.title}
                      </Link>
                      <span className="ml-2 font-normal text-ink-tertiary tabular-nums">
                        v{c.version.major}.{c.version.minor}
                      </span>
                    </TD>
                    <TD>
                      <Badge tone={statusTone[c.status]}>{t(`status.course.${c.status}`)}</Badge>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {/* formatSgd's own "Free" is English, so a zero price is worded here. */}
                      {c.priceCents === 0 ? t('common.free') : formatSgd(c.priceCents)}
                    </TD>
                    <TD className="text-right tabular-nums">{c.enrolCount}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <MembersCard members={detail.members} />
        {legalEntity ? (
          <>
            <CompanyCard entity={legalEntity} />
            {open ? <NameCheckCard profileId={profile.id} account={payoutAccounts[0]} /> : null}
          </>
        ) : null}
        <Card as="section">
          <CardHeader title={t('profileDetail.application.title')} />
          <DescriptionList
            items={[
              { label: t('profileField.headline'), value: profile.headline },
              {
                label: t('profileField.bio'),
                value: <p className="max-w-reading whitespace-pre-wrap">{profile.bio}</p>,
              },
              ...(profile.credentials
                ? [
                    {
                      label: t('profileDetail.application.credentials'),
                      value: (
                        <p className="max-w-reading whitespace-pre-wrap">{profile.credentials}</p>
                      ),
                    },
                  ]
                : []),
              ...(profile.reviewNote
                ? [
                    {
                      label: t('profileDetail.application.reviewNote'),
                      value: profile.reviewNote,
                    },
                  ]
                : []),
            ]}
          />
        </Card>
        {profile.teachingSampleMediaId || profile.teachingSampleUrl ? (
          <Card as="section">
            <CardHeader title={t('profileDetail.sample.title')} />
            {profile.teachingSampleMediaId ? (
              <MediaPreview
                api={api}
                assetId={profile.teachingSampleMediaId}
                className="max-w-reading"
              />
            ) : null}
            {profile.teachingSampleUrl ? (
              <a
                href={profile.teachingSampleUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-small font-semibold text-brand-fg hover:underline"
              >
                {profile.teachingSampleUrl} <ExternalLink className="size-3.5" />
              </a>
            ) : null}
          </Card>
        ) : null}
      </WithAside>

      <Dialog
        open={dialog === 'commission'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('profileDetail.commission.confirm.title', { rate: formatBps(newBps) })}
        description={t('profileDetail.commission.confirm.description', {
          current: formatBps(profile.commissionBps),
        })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t('common.cancel')}
            </Button>
            <Button loading={busy === 'commission'} onClick={saveCommission}>
              {t('profileDetail.commission.confirm')}
            </Button>
          </>
        }
      />
      <Dialog
        open={dialog === 'address'}
        onOpenChange={(o) => !o && openDialog(null)}
        title={t('siteAddress.support.change.title')}
        description={t('siteAddress.support.change.warning')}
        footer={
          <>
            <Button variant="ghost" onClick={() => openDialog(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={busy === 'address'}
              disabled={!addressValid || address.trim().toLowerCase() === profile.siteSlug}
              onClick={saveAddress}
            >
              {t('siteAddress.support.change')}
            </Button>
          </>
        }
      >
        <SiteAddressField
          value={address}
          onChange={setAddress}
          learnerUrl={learnerUrl()}
          required
        />
      </Dialog>
    </>
  )
}

/** Everyone in the organisation but its owner, and who was invited. It changes them itself, in Teach. */
function MembersCard({ members: { members, invitations } }: { members: MembersView }) {
  const t = useT()
  const formatDate = useFormatDate()
  const rows = [
    ...members.map((m) => ({
      key: m.userId,
      name: m.name ?? m.email,
      email: m.name ? m.email : null,
      to: `/people/${m.userId}`,
      role: m.role,
      when: formatDate(m.addedAt),
    })),
    ...invitations.map((i) => ({
      key: i.id,
      name: i.email,
      email: null,
      to: null,
      role: i.role,
      when: t('profileDetail.members.invited', { date: formatDate(i.createdAt) }),
    })),
  ]
  return (
    <Card as="section">
      <CardHeader
        title={t('profileDetail.members.title')}
        description={t('profileDetail.members.description')}
      />
      {rows.length === 0 ? (
        <p className="text-small text-ink-tertiary">{t('profileDetail.members.empty')}</p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{t('profileDetail.members.column.person')}</TH>
              <TH>{t('common.role')}</TH>
              <TH>{t('profileDetail.members.column.added')}</TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((row) => (
              <TR key={row.key}>
                <TD>
                  {row.to ? (
                    <Link to={row.to} className="font-semibold text-ink hover:text-brand-fg">
                      {row.name}
                    </Link>
                  ) : (
                    <span className="text-ink">{row.name}</span>
                  )}
                  {row.email ? <p className="text-note text-ink-tertiary">{row.email}</p> : null}
                </TD>
                <TD className="text-ink-secondary">{t(`profileRole.${row.role}`)}</TD>
                <TD className="text-ink-secondary">{row.when}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  )
}
