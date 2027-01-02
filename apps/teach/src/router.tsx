import { RequireAuth, RouteError, SignInPage, VerifyPage } from '@elevate/web-ui/portal'
import { createBrowserRouter, Navigate } from 'react-router'
import { api } from './lib/api'
import { ProfileProvider } from './lib/profile'
import { ApplyPage, ReopenPage } from './routes/apply'
import { CodeScreen } from './routes/classes/code-screen'
import { ClassDetailPage } from './routes/classes/detail'
import { ClassFormPage } from './routes/classes/form'
import { ClassesPage } from './routes/classes/list'
import { RosterPage } from './routes/classes/roster'
import { TemplatePage } from './routes/classes/template'
import { TemplateFormPage } from './routes/classes/template-form'
import { CourseBuilder } from './routes/courses/builder'
import { CoursePage } from './routes/courses/course'
import { InsideCoursePage } from './routes/courses/inside'
import { CoursesPage } from './routes/courses/list'
import { Dashboard } from './routes/dashboard'
import { CourseEarningsPage, EarningsPage } from './routes/earnings'
import { HomeRedirect, OnboardingLayout, ProfileGate, StartPage } from './routes/gate'
import { InvitationPage } from './routes/invitation'
import { MemberInvitationPage } from './routes/members/invitation'
import { InvitePage } from './routes/members/invite'
import { MembersPage } from './routes/members/list'
import { MemberPage } from './routes/members/person'
import { AccountPage, SettingsPage } from './routes/settings'
import { StripeRefresh, StripeReturn } from './routes/stripe'

/**
 * A few pages sit outside a profile: the home redirect, the start page for someone in no organisation,
 * the form that opens one, and the page an invitation link opens (the invitee is not on the profile
 * yet, and may not be signed in).
 * Everything else is under `/p/:profileId`, so the profile a page acts on is always in its URL.
 */
export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/sign-in',
        element: (
          <SignInPage
            api={api}
            audience="teach"
            portalName="Elevate Teach"
            blurbKey="portalAuth.blurb.teach"
          />
        ),
      },
      { path: '/verify', element: <VerifyPage api={api} portal="Teach" /> },
      { path: '/invitations/:token', element: <InvitationPage /> },
      {
        index: true,
        element: (
          <RequireAuth>
            <HomeRedirect />
          </RequireAuth>
        ),
      },
      {
        element: (
          <RequireAuth>
            <OnboardingLayout />
          </RequireAuth>
        ),
        children: [
          { path: 'start', element: <StartPage /> },
          { path: 'apply', element: <ApplyPage /> },
          // A person's own settings, for someone with no open organisation.
          { path: 'account', element: <AccountPage /> },
          // Links from when a company had a form of its own.
          { path: 'apply/company', element: <Navigate to="/apply" replace /> },
        ],
      },
      {
        path: 'p/:profileId',
        element: (
          <RequireAuth>
            <ProfileProvider>
              <ProfileGate />
            </ProfileProvider>
          </RequireAuth>
        ),
        children: [
          { index: true, element: <Dashboard /> },
          // The form of an organisation that is still closed (ADR 017).
          { path: 'apply', element: <ReopenPage /> },
          { path: 'courses', element: <CoursesPage /> },
          // A course's versions, the draft of one, and a published one to look at (ADR 025).
          { path: 'courses/:id', element: <CoursePage /> },
          { path: 'courses/:id/draft', element: <CourseBuilder /> },
          { path: 'courses/:id/inside', element: <InsideCoursePage /> },
          { path: 'classes', element: <ClassesPage /> },
          { path: 'classes/new', element: <ClassFormPage /> },
          { path: 'classes/templates/new', element: <TemplateFormPage /> },
          { path: 'classes/templates/:id', element: <TemplatePage /> },
          { path: 'classes/templates/:id/edit', element: <TemplateFormPage /> },
          { path: 'classes/:id', element: <ClassDetailPage /> },
          { path: 'classes/:id/edit', element: <ClassFormPage /> },
          // The roster screen, and the code screen it opens in a new window for a projector.
          { path: 'classes/:id/blocks/:blockId', element: <RosterPage /> },
          { path: 'classes/:id/blocks/:blockId/code', element: <CodeScreen /> },
          { path: 'earnings', element: <EarningsPage /> },
          { path: 'earnings/:courseId', element: <CourseEarningsPage /> },
          { path: 'members', element: <MembersPage /> },
          { path: 'members/invite', element: <InvitePage /> },
          { path: 'members/invitations/:invitationId', element: <MemberInvitationPage /> },
          { path: 'members/:userId', element: <MemberPage /> },
          // Links from when the plan had a page of its own, in emails too.
          { path: 'plan', element: <Navigate to="../settings?section=plan" replace /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'stripe/return', element: <StripeReturn /> },
          { path: 'stripe/refresh', element: <StripeRefresh /> },
        ],
      },
    ],
  },
])
