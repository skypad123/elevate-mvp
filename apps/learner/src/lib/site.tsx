import type { SiteView } from '@elevate/core'
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Platform } from 'react-native'
import { api } from './api'
import { ApiError, unwrap } from './api-error'
import { currentSiteSlug } from './site-address'

type SiteState =
  | { status: 'loading' }
  | { status: 'ready'; site: SiteView }
  /** No course site here: an unknown address, or the learner domain itself. */
  | { status: 'none' }
  | { status: 'error'; error: unknown }

export type SiteContextValue = SiteState & { retry: () => void }

const SiteContext = createContext<SiteContextValue | null>(null)

/**
 * The teacher whose course site this is. It is held here and not in the query client, which
 * signing out empties: whose site it is does not change with who is signed in.
 */
export function SiteProvider({ children }: PropsWithChildren) {
  const [slug] = useState(currentSiteSlug)
  const [state, setState] = useState<SiteState>(slug ? { status: 'loading' } : { status: 'none' })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads it again
  useEffect(() => {
    if (!slug) return
    let cancelled = false
    void (async () => {
      try {
        const { site } = await unwrap(await api.catalog.site.$get())
        if (!cancelled) setState({ status: 'ready', site: site as SiteView })
      } catch (error) {
        if (cancelled) return
        const unknown = error instanceof ApiError && error.code === 'site_not_found'
        setState(unknown ? { status: 'none' } : { status: 'error', error })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [slug, attempt])

  // The browser tab carries the teacher's name.
  const title = state.status === 'ready' ? state.site.displayName : null
  useEffect(() => {
    if (title && Platform.OS === 'web' && typeof document !== 'undefined') document.title = title
  }, [title])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo(() => ({ ...state, retry }), [state, retry])
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>
}

export function useSiteState(): SiteContextValue {
  const value = useContext(SiteContext)
  if (!value) throw new Error('useSiteState must be used inside SiteProvider')
  return value
}

/** The site's teacher, or null where there is no site (the page that verifies a certificate). */
export function useSite(): SiteView | null {
  const state = useSiteState()
  return state.status === 'ready' ? state.site : null
}
