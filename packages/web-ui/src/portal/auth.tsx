import {
  type Audience,
  type AuthUser,
  avatarIn,
  changeInForce,
  nameIn,
  preferencesIn,
  type Role,
  type SettingScope,
  settingScopeOf,
  type UpdateMe,
} from '@elevate/core'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Navigate, useLocation } from 'react-router'
import { Spinner } from '../components/Spinner'
import { usePreferences, useT } from '../preferences/PreferencesProvider'
import { ApiError, type PortalApi, type TokenStore, unwrap } from './api'

export type PortalSession = {
  status: 'loading' | 'signed_out' | 'signed_in'
  user: AuthUser | null
  signIn: (token: string, user: AuthUser) => void
  signOut: () => Promise<void>
  /** Work to finish while the session still holds, when signing out. Answers how to remove it. */
  beforeSignOut: (work: () => Promise<unknown>) => () => void
  refreshUser: () => Promise<void>
  /** Changes the person's own settings; rejects when the API refuses or cannot be reached. */
  updateMe: (change: UpdateMe) => Promise<void>
  /** Whose settings hold in this portal. */
  settingScope: SettingScope
  /** The name the person goes by in this portal, and the picture beside it. */
  name: string | null
  avatarUrl: string | null
  hasRole: (...roles: Role[]) => boolean
  audience: Audience
}

const Ctx = createContext<PortalSession | null>(null)
const SIGN_OUT_WAIT_MS = 5000

/**
 * Keeps the pages in step with the account (ADR 020): they show its preferences for this portal, and
 * what was chosen here before signing in is handed to it.
 */
function useAccountPreferences(
  user: AuthUser | null,
  scope: SettingScope,
  updateMe: (change: UpdateMe) => Promise<void>,
) {
  const { preferences, account } = usePreferences()
  const { unsent, show, sent, saveWith } = account
  useEffect(() => {
    if (!user) return saveWith(null)
    show(preferencesIn(user.settings, scope))
    saveWith((chosen) => {
      // A choice that could not be saved still holds on this page until it is next loaded.
      updateMe(changeInForce(user.settings, scope, chosen)).catch(() => {})
    })
  }, [user, scope, show, saveWith, updateMe])

  const sending = useRef(false)
  useEffect(() => {
    if (!user || unsent.length === 0 || sending.current) return
    sending.current = true
    const chosen = Object.fromEntries(unsent.map((key) => [key, preferences[key]]))
    updateMe(changeInForce(user.settings, scope, chosen))
      .then(() => sent(unsent))
      // Still unsent, so the next load tries again.
      .catch(() => {})
      .finally(() => {
        sending.current = false
      })
  }, [user, scope, unsent, preferences, sent, updateMe])
}

export function PortalAuthProvider({
  api,
  tokenStore,
  audience,
  children,
}: {
  api: PortalApi
  tokenStore: TokenStore
  audience: Audience
  children: ReactNode
}) {
  const [status, setStatus] = useState<PortalSession['status']>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const queryClient = useQueryClient()

  const refreshUser = useCallback(async () => {
    const token = tokenStore.get()
    if (!token) {
      setUser(null)
      setStatus('signed_out')
      return
    }
    // A sign-in can replace the token while this request is in flight (the verify page signs in
    // while the first refresh is still running). Its answer would then be about the previous
    // user, so it is dropped.
    const superseded = () => tokenStore.get() !== token
    try {
      const { user: me } = await unwrap(await api.auth.me.$get())
      if (superseded()) return
      setUser(me)
      setStatus('signed_in')
    } catch (error) {
      if (superseded()) return
      if (error instanceof ApiError && error.status === 401) {
        tokenStore.clear()
        setUser(null)
        setStatus('signed_out')
      } else {
        setStatus('signed_in')
      }
    }
  }, [api, tokenStore])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  const signIn = useCallback(
    (token: string, nextUser: AuthUser) => {
      tokenStore.set(token)
      setUser(nextUser)
      setStatus('signed_in')
    },
    [tokenStore],
  )

  const leaving = useRef(new Set<() => Promise<unknown>>())
  const beforeSignOut = useCallback((work: () => Promise<unknown>) => {
    leaving.current.add(work)
    return () => void leaving.current.delete(work)
  }, [])

  const signOut = useCallback(async () => {
    // Without a connection this must not keep anyone signed in.
    await Promise.race([
      Promise.allSettled([...leaving.current].map((work) => work())),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS)),
    ])
    try {
      await api.auth['sign-out'].$post()
    } catch {
      // best effort
    }
    tokenStore.clear()
    queryClient.clear()
    setUser(null)
    setStatus('signed_out')
  }, [api, tokenStore, queryClient])

  const settingScope = settingScopeOf(audience)
  const updateMe = useCallback(
    async (change: UpdateMe) => {
      const token = tokenStore.get()
      const { user: me } = await unwrap(await api.me.$patch({ json: change }))
      // Signed out, or in as someone else, while the request was in flight.
      if (tokenStore.get() === token) setUser(me)
    },
    [api, tokenStore],
  )
  useAccountPreferences(user, settingScope, updateMe)

  const value = useMemo<PortalSession>(
    () => ({
      status,
      user,
      signIn,
      signOut,
      beforeSignOut,
      refreshUser,
      updateMe,
      settingScope,
      name: user ? nameIn(user, settingScope) : null,
      avatarUrl: user ? avatarIn(user, settingScope) : null,
      audience,
      hasRole: (...roles) =>
        !!user && (user.roles.includes('super_admin') || roles.some((r) => user.roles.includes(r))),
    }),
    [status, user, signIn, signOut, beforeSignOut, refreshUser, updateMe, settingScope, audience],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePortalAuth(): PortalSession {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePortalAuth must be used inside PortalAuthProvider')
  return ctx
}

export function FullPageSpinner({ label }: { label?: string }) {
  const t = useT()
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 text-ink-secondary">
      <Spinner className="size-6 text-brand-fg" />
      <p className="text-small">{label ?? t('common.loading')}</p>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = usePortalAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'signed_out')
    return (
      <Navigate
        to={`/sign-in?redirect=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    )
  return <>{children}</>
}

export function RequireRole({
  roles,
  children,
  fallback,
}: {
  roles: Role[]
  children: ReactNode
  fallback: ReactNode
}) {
  const { hasRole, status } = usePortalAuth()
  if (status === 'loading') return <FullPageSpinner />
  return hasRole(...roles) ? children : fallback
}
