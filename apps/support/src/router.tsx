import { RequireAuth, RouteError, SignInPage, VerifyPage } from '@elevate/web-ui/portal'
import { createBrowserRouter, Navigate } from 'react-router'
import { api } from './lib/api'
import { AuditLogPage } from './routes/audit'
import { ClassView } from './routes/class-view'
import { Classes } from './routes/classes'
import { CourseView } from './routes/course-view'
import { InsightsPage } from './routes/insights'
import { SupportLayout } from './routes/layout'
import { PayoutsPage } from './routes/payouts'
import { People } from './routes/people'
import { Person } from './routes/person'
import { Plan } from './routes/plan'
import { EditPlan, NewPlan } from './routes/plan-form'
import { Plans } from './routes/plans'
import { Organisation } from './routes/profile'
import { Organisations } from './routes/profiles'
import { AccountPage, SettingsPage } from './routes/settings'
import { TransactionDetailPage, TransactionsPage } from './routes/transactions'

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/sign-in',
        element: (
          <SignInPage
            api={api}
            audience="support"
            portalName="Elevate Support"
            blurbKey="portalAuth.blurb.support"
          />
        ),
      },
      { path: '/verify', element: <VerifyPage api={api} portal="Support" /> },
      {
        element: (
          <RequireAuth>
            <SupportLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <Navigate to="/organisations" replace /> },
          { path: 'organisations', element: <Organisations /> },
          { path: 'organisations/:id', element: <Organisation /> },
          { path: 'plans', element: <Plans /> },
          { path: 'plans/new', element: <NewPlan /> },
          { path: 'plans/:id', element: <Plan /> },
          { path: 'plans/:id/edit', element: <EditPlan /> },
          { path: 'courses/:courseId', element: <CourseView /> },
          { path: 'people', element: <People /> },
          { path: 'people/:id', element: <Person /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'transactions/:id', element: <TransactionDetailPage /> },
          { path: 'classes', element: <Classes /> },
          { path: 'classes/:id', element: <ClassView /> },
          { path: 'payouts', element: <PayoutsPage /> },
          { path: 'audit', element: <AuditLogPage /> },
          { path: 'insights', element: <InsightsPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'account', element: <AccountPage /> },
        ],
      },
    ],
  },
])
