import { AccountLink, Button, Card, Logo, PageHeader } from '@elevate/web-ui'
import { FullPageSpinner, usePortalAuth } from '@elevate/web-ui/portal'
import { PreferencesButton, useT } from '@elevate/web-ui/preferences'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router'
import { lastProfileId, useCurrentProfile, useOptionalProfile } from '../lib/profile'
import { profilePath } from '../lib/urls'
import { ProfileSwitcher, StaffBanner, TeachLayout } from './layout'
import { PendingPage } from './pending'
import { TermsGate } from './terms-gate'

/**
 * `/` has no page of its own. It opens the profile last used in this browser if the user is still
 * on it, else their first open profile, else their first profile, else the start page (which
 * offers to open one and explains invitations).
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
 * was asked for; its form is the one other page it has.
 */
export function ProfileGate() {
  const { status, profileId, profile, loading } = useCurrentProfile()
  const { pathname } = useLocation()
  const sub = pathname.slice(profilePath(profileId).length)
  const open = status === 'approved'

  // The owner accepts the current terms before anything else (ADR 024). The API refuses the rest.
  if (open && loading) return <FullPageSpinner />
  if (open && profile?.terms && !profile.terms.accepted)
    return (
      <OnboardingLayout>
        <TermsGate profile={profile} />
      </OnboardingLayout>
    )

  // The pages Stripe sends the owner back to only wait and redirect. They sit outside both
  // layouts, so nothing starts them a second time.
  if (open && sub.startsWith('/stripe/')) return <Outlet />
  // A class's code screen goes on a projector: no navigation, no names, nothing but the code.
  if (open && sub.endsWith('/code')) return <Outlet />

  if (open) return <TeachLayout />

  return <OnboardingLayout>{sub === '/apply' ? <Outlet /> : <PendingPage />}</OnboardingLayout>
}

/** The layout for someone with no open profile: no menu, and the whole window for the page. */
export function OnboardingLayout({ children }: { children?: ReactNode }) {
  const { user, name, signOut } = usePortalAuth()
  const { profileId } = useParams()
  // Outside `/p/:profileId` (the form, the start page) there is no current profile.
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
          <AccountLink
            to="/account"
            label={t('userSettings.title')}
            name={name}
            email={user?.email}
            avatarUrl={user?.avatarUrl}
            className="max-w-60"
          />
          {/* Also here, so that changing the language does not leave a half-filled form. */}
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
 * For someone signed in who is in no organisation: the way to open one, and what to do with an
 * invitation. A person who has just left their last organisation is told so here.
 */
export function StartPage() {
  const t = useT()
  const { state } = useLocation()
  const left = (state as { left?: string } | null)?.left
  return (
    <>
      <PageHeader
        eyebrow={t('start.eyebrow')}
        title={t('start.title')}
        description={left ? t('start.left', { name: left }) : t('start.description')}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card as="section" className="flex flex-col gap-3">
          <h2 className="text-h3 text-ink">{t('start.open.title')}</h2>
          <p className="flex-1 text-small text-ink-secondary">{t('start.open.body')}</p>
          <div>
            <Button asChild>
              <Link to="/apply">{t('start.open.action')}</Link>
            </Button>
          </div>
        </Card>
        <Card as="section" muted className="flex flex-col gap-3">
          <h2 className="text-h3 text-ink">{t('start.invited.title')}</h2>
          <p className="text-small text-ink-secondary">{t('start.invited.body')}</p>
        </Card>
      </div>
    </>
  )
}
