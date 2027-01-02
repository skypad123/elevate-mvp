import { ToastProvider } from '@elevate/web-ui'
import { ApiError, PortalAuthProvider } from '@elevate/web-ui/portal'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { api, tokenStore } from './lib/api'
import { router } from './router'

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      // New terms came while this tab was open (ADR 024): read the profile again, and its gate
      // shows them.
      if (error instanceof ApiError && error.code === 'terms_required')
        void queryClient.invalidateQueries({
          predicate: ({ queryKey }) => queryKey[0] === 'teach' && queryKey[2] === 'profile',
        })
    },
  }),
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
})

export function App() {
  return (
    // Preferences sit outside auth so the sign-in page is themed and translated too.
    <PreferencesProvider>
      <QueryClientProvider client={queryClient}>
        <PortalAuthProvider api={api} tokenStore={tokenStore} audience="teach">
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </PortalAuthProvider>
      </QueryClientProvider>
    </PreferencesProvider>
  )
}
