import { Button, Card, Logo, PageHeader } from '@elevate/web-ui'
import { FullPageSpinner, usePortalAuth } from '@elevate/web-ui/portal'
import { PreferencesButton, useT } from '@elevate/web-ui/preferences'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router'
import { lastProfileId, useCurrentProfile, useOptionalProfile } from '../lib/profile'
import { profilePath } from '../lib/urls'
import { ProfileSwitcher, StaffBanner, TeachLayout } from './layout'
import { PendingPage } from './pending'

/**
 * `/` has no page of its own. It opens the profile last used in this browser if the user is still
 * on it, else their first open profile, else their first profile, else the start page (which
 * offers both kinds of profile and explains invitations).
 */
export function HomeRedirect() {
  const { user, status } = usePortalAuth()
  const { state } = useLocation()
  if (status === 'loading') return <FullPageSpinner />
  const profiles = user?.profiles ?? []
  const last = lastProfileId()
  const target =
    profiles.find((p) => p.id === last) ??
    profiles.find((p) => p.status === 'approved') ??
    profiles[0]
  return <Navigate to={target ? profilePath(target.id) : '/start'} replace state={state} />
}

/**
 * Every page under `/p/:profileId`. A profile opens with its form, so this is the portal. One that
 * is still closed from when Support decided (ADR 017) shows how to open it instead, whichever page
 * was asked for; a company's form is the one other page it has.
 */
export function ProfileGate() {
  const { status, type, profileId } = useCurrentProfile()
  const { pathname } = useLocation()
  const sub = pathname.slice(profilePath(profileId).length)
  const open = status === 'approved'

  // The pages Stripe sends the owner back to only wait and redirect. They sit outside both
  // layouts, so nothing starts them a second time.
  if (open && sub.startsWith('/stripe/')) return <Outlet />
  // A class's code screen goes on a projector: no navigation, no names, nothing but the code.
  if (open && sub.endsWith('/code')) return <Outlet />

  if (open) return <TeachLayout />

  const atForm = type === 'corporate' && sub === '/apply'
  return <OnboardingLayout>{atForm ? <Outlet /> : <PendingPage />}</OnboardingLayout>
}

/** The layout for someone with no open profile: no menu, and the whole window for the page. */
export function OnboardingLayout({ children }: { children?: ReactNode }) {
  const { user, signOut } = usePortalAuth()
  const { profileId } = useParams()
  // Outside `/p/:profileId` (the two forms, the start page) there is no current profile.
  const current = useOptionalProfile()
  const t = useT()
  const staff = current?.actingAsStaff ? current.displayName : undefined
  return (
    <div className="min-h-full bg-canvas">
      <header className="flex w-full flex-wrap items-center gap-x-6 gap-y-3 border-b border-border px-4 py-4 md:px-8 2xl:px-10 3xl:px-12">
        <Logo size="sm" suffix="Teach" />
        {/* Someone with another profile is not stuck on this one while it is being set up. */}
        <ProfileSwitcher
          current={profileId}
          staffLabel={staff}
          className="order-last w-full sm:order-none sm:w-72"
        />
        <div className="ml-auto flex flex-wrap items-center gap-2 text-small text-ink-secondary sm:flex-nowrap">
          <span className="hidden truncate sm:inline">{user?.email}</span>
          {/* Settings is out of reach until a profile is open; language and theme are not. */}
          <PreferencesButton />
          <Button variant="ghost" size="sm" onClick={signOut}>
            {t('nav.signOut')}
          </Button>
        </div>
      </header>
      <main className="w-full px-4 pb-16 pt-8 md:px-8 2xl:px-10 3xl:px-12">
        {staff ? <StaffBanner name={staff} /> : null}
        {children ?? <Outlet />}
      </main>
    </div>
  )
}

/**
 * For someone signed in who is on no teaching profile: both kinds of profile side by side, and what
 * to do with an invitation. A person who has just left their last profile is told so here.
 */
export function StartPage() {
  const t = useT()
  const { state } = useLocation()
  const left = (state as { left?: string } | null)?.left
  const choices = [
    { key: 'person', to: '/apply' },
    { key: 'company', to: '/apply/company' },
  ] as const
  return (
    <>
      <PageHeader
        eyebrow={t('start.eyebrow')}
        title={t('start.title')}
        description={left ? t('start.left', { name: left }) : t('start.description')}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {choices.map((choice) => (
          <Card key={choice.key} as="section" className="flex flex-col gap-3">
            <h2 className="text-h3 text-ink">{t(`start.${choice.key}.title`)}</h2>
            <p className="flex-1 text-small text-ink-secondary">{t(`start.${choice.key}.body`)}</p>
            <Button asChild variant={choice.key === 'person' ? 'primary' : 'secondary'}>
              <Link to={choice.to}>{t(`start.${choice.key}.action`)}</Link>
            </Button>
          </Card>
        ))}
        <Card as="section" muted className="flex flex-col gap-3 md:col-span-2 xl:col-span-1">
          <h2 className="text-h3 text-ink">{t('start.invited.title')}</h2>
          <p className="text-small text-ink-secondary">{t('start.invited.body')}</p>
        </Card>
      </div>
    </>
  )
}
