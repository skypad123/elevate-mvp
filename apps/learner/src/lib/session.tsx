import {
  type AuthUser,
  changeInForce,
  nameIn,
  type Preferences,
  preferencesIn,
  type UpdateMe,
} from '@elevate/core'
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { api } from './api'
import { ApiError, unwrap } from './api-error'
import { usePreferences } from './preferences'
import { queryClient } from './query-client'
import { tokenStorage } from './token-storage'

export type SessionStatus = 'loading' | 'signed_out' | 'signed_in'

export type Session = {
  status: SessionStatus
  user: AuthUser | null
  isLoading: boolean
  isSignedIn: boolean
  signIn: (token: string, user: AuthUser) => Promise<void>
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
  /** Changes the person's own settings; rejects when the API refuses or cannot be reached. */
  updateMe: (change: UpdateMe) => Promise<void>
  /** The name the person goes by as a student: on this site, and on certificates. */
  name: string | null
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<SessionStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const { ready, locale, preferences, account } = usePreferences()
  const { unsent, show, sent, saveWith } = account
  // The one fill-in: an account with no language gets this device's guess, once per app run.
  const [needsFill, setNeedsFill] = useState(false)
  const filled = useRef(false)
  const localeRef = useRef(locale)
  localeRef.current = locale
  const unsentRef = useRef(unsent)
  unsentRef.current = unsent
  // Bumped on sign-in, sign-out and each write of a setting. A PATCH /me response is applied only if
  // nothing newer happened, so a late one never puts back a signed-out user or an older write.
  const epoch = useRef(0)

  const refreshUser = useCallback(async () => {
    const token = await tokenStorage.get()
    if (!token) {
      setUser(null)
      setStatus('signed_out')
      return
    }
    try {
      const { user: me } = await unwrap(await api.auth.me.$get())
      setUser(me)
      setStatus('signed_in')
      if (me.locale === null) setNeedsFill(true)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await tokenStorage.clear()
        setUser(null)
        setStatus('signed_out')
      } else {
        // Offline or API down: keep the session, show cached-less UI.
        setStatus('signed_in')
      }
    }
  }, [])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  // Runs on `ready` and the refresh result only; it reads the language without watching it.
  useEffect(() => {
    if (!ready || !needsFill || filled.current) return
    filled.current = true
    // A language chosen here is on its way, and it is more than a guess.
    if (unsentRef.current.includes('locale')) return
    const mine = ++epoch.current
    void (async () => {
      try {
        const { user: updated } = await unwrap(
          await api.me.$patch({ json: { locale: localeRef.current, localeChosen: false } }),
        )
        if (epoch.current === mine) setUser(updated)
      } catch {
        // ignored: nothing is retried
      }
    })()
  }, [ready, needsFill])

  const signIn = useCallback(async (token: string, nextUser: AuthUser) => {
    epoch.current++
    await tokenStorage.set(token)
    setUser(nextUser)
    setStatus('signed_in')
  }, [])

  const signOut = useCallback(async () => {
    epoch.current++
    try {
      await api.auth['sign-out'].$post()
    } catch {
      // best effort; the token is removed locally regardless
    }
    await tokenStorage.clear()
    queryClient.clear()
    setUser(null)
    setStatus('signed_out')
  }, [])

  const updateMe = useCallback(async (change: UpdateMe) => {
    const mine = ++epoch.current
    const { user: updated } = await unwrap(await api.me.$patch({ json: change }))
    if (epoch.current === mine) setUser(updated)
  }, [])

  // The pages show the account's settings as a student, and a choice made on them goes there
  // (ADR 020).
  useEffect(() => {
    if (!user) return saveWith(null)
    show(preferencesIn(user.settings, 'student'))
    saveWith((chosen) => {
      // Ignored, offline included, and not retried: the app shows the choice until it next loads.
      updateMe(changeInForce(user.settings, 'student', chosen)).catch(() => {})
    })
  }, [user, show, saveWith, updateMe])

  // What was chosen here before signing in is handed to the account.
  const sending = useRef(false)
  useEffect(() => {
    if (!ready || !user || unsent.length === 0 || sending.current) return
    sending.current = true
    const chosen: Partial<Preferences> = Object.fromEntries(
      unsent.map((key) => [key, preferences[key]]),
    )
    updateMe(changeInForce(user.settings, 'student', chosen))
      .then(() => sent(unsent))
      // Still unsent, so the next load tries again.
      .catch(() => {})
      .finally(() => {
        sending.current = false
      })
  }, [ready, user, unsent, preferences, sent, updateMe])

  const value = useMemo<Session>(
    () => ({
      status,
      user,
      isLoading: status === 'loading',
      isSignedIn: status === 'signed_in',
      signIn,
      signOut,
      refreshUser,
      updateMe,
      name: user ? nameIn(user, 'student') : null,
    }),
    [status, user, signIn, signOut, refreshUser, updateMe],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}
