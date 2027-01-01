import {
  type DevicePreferences,
  type Locale,
  type PreferenceKey,
  type Preferences,
  preferenceKeys,
  resolveLocale,
} from '@elevate/core'
import { createTranslator, type Translator } from '@elevate/i18n'
import type { ColorScheme } from '@elevate/tokens'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPreferencesStore, type PreferencesStore } from './store'

export type PreferencesContextValue = {
  /** What is on screen: the account's for this portal when signed in, else this device's. */
  preferences: Preferences
  /** A choice made outside the settings page. Signed in, it changes the setting that is in force. */
  setPreference: <K extends PreferenceKey>(key: K, value: Preferences[K]) => void
  /** For the session (`PortalAuthProvider`): what ties these preferences to an account. */
  account: AccountLink
  /** The scheme actually on screen: the explicit choice, or the OS scheme under `system`. */
  resolvedScheme: ColorScheme
  /** The language actually on screen: the stored choice, or the browser's language under `system`. */
  locale: Locale
  /** Whether this portal has more than one language to choose from. */
  hasLanguages: boolean
  t: Translator
}

export type AccountLink = {
  /** Chosen on this device and not on the account yet, such as on the sign-in page. */
  unsent: PreferenceKey[]
  /** Shows the account's preferences, but for those that are still to be sent. */
  show: (preferences: Preferences) => void
  /** The account has these now. */
  sent: (keys: PreferenceKey[]) => void
  /** Someone just chose about the language, so the link they came by no longer says anything. */
  forgetLink: () => void
  /** Where a choice goes while someone is signed in; null when nobody is. */
  saveWith: (save: ((chosen: Partial<Preferences>) => void) | null) => void
}

const Ctx = createContext<PreferencesContextValue | null>(null)

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')
const subscribeSystemScheme = (onChange: () => void) => {
  const mq = darkQuery()
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
const getSystemScheme = (): ColorScheme => (darkQuery().matches ? 'dark' : 'light')
const getServerScheme = (): ColorScheme => 'light'

const deviceLanguages = (): readonly string[] =>
  typeof navigator === 'undefined' ? [] : navigator.languages

/**
 * Applies `data-theme` and `lang` to <html>. `system` removes the attribute so the
 * `prefers-color-scheme` rules in tokens.css take over. The pre-paint script
 * (`public/preferences-init.js` in each portal) does the same before React loads; this keeps it
 * in sync afterwards.
 */
function applyToDocument(theme: Preferences['theme'], locale: Locale) {
  const root = document.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.dataset.theme = theme
  root.lang = locale
}

const defaultStore = createPreferencesStore()

export function PreferencesProvider({
  store = defaultStore,
  onlyLocale,
  children,
}: {
  store?: PreferencesStore
  /** For a portal in one language: no choice, link or browser changes it, and none is offered. */
  onlyLocale?: Locale
  children: ReactNode
}) {
  const [device, setDevice] = useState<DevicePreferences>(() => store.read())
  const { preferences, unsent } = device
  const [linkLocale, setLinkLocale] = useState(() => store.linkLocale())
  const save = useRef<((chosen: Partial<Preferences>) => void) | null>(null)
  const systemScheme = useSyncExternalStore(subscribeSystemScheme, getSystemScheme, getServerScheme)
  const locale = useMemo(
    () =>
      onlyLocale ??
      resolveLocale({
        chosen: preferences.locale,
        param: linkLocale,
        deviceLanguages: deviceLanguages(),
      }),
    [onlyLocale, preferences.locale, linkLocale],
  )

  // Persist after every change (also normalises whatever was stored before) and apply to <html>.
  useEffect(() => {
    store.write(device)
  }, [device, store])
  useEffect(() => applyToDocument(preferences.theme, locale), [preferences.theme, locale])

  // Another tab changed the stored value: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === store.key) setDevice(store.read())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [store])

  const forgetLink = useCallback(() => {
    store.forgetLinkLocale()
    setLinkLocale(null)
  }, [store])

  const setPreference = useCallback(
    <K extends PreferenceKey>(key: K, value: Preferences[K]) => {
      const send = save.current
      setDevice((prev) => {
        const others = prev.unsent.filter((k) => k !== key)
        return {
          preferences: { ...prev.preferences, [key]: value },
          unsent: send ? others : [...others, key],
        }
      })
      if (key === 'locale') forgetLink()
      send?.({ [key]: value })
    },
    [forgetLink],
  )

  const show = useCallback((next: Preferences) => {
    setDevice((prev) => {
      const changed = preferenceKeys.filter(
        (key) => !prev.unsent.includes(key) && prev.preferences[key] !== next[key],
      )
      if (changed.length === 0) return prev
      const shown = Object.fromEntries(changed.map((key) => [key, next[key]]))
      return { ...prev, preferences: { ...prev.preferences, ...shown } }
    })
  }, [])
  const sent = useCallback((keys: PreferenceKey[]) => {
    setDevice((prev) => ({ ...prev, unsent: prev.unsent.filter((key) => !keys.includes(key)) }))
  }, [])
  const saveWith = useCallback<AccountLink['saveWith']>((next) => {
    save.current = next
  }, [])
  const account = useMemo<AccountLink>(
    () => ({ unsent, show, sent, forgetLink, saveWith }),
    [unsent, show, sent, forgetLink, saveWith],
  )

  // `t` changes only with the language, so an effect or callback that depends on it is not re-run
  // by a theme change.
  const t = useMemo(() => createTranslator(locale), [locale])

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      setPreference,
      account,
      resolvedScheme: preferences.theme === 'system' ? systemScheme : preferences.theme,
      locale,
      hasLanguages: !onlyLocale,
      t,
    }),
    [preferences, setPreference, account, systemScheme, locale, onlyLocale, t],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider')
  return ctx
}

/** Translator bound to the language on screen. */
export function useT(): Translator {
  return usePreferences().t
}

export function useResolvedScheme(): ColorScheme {
  return usePreferences().resolvedScheme
}
