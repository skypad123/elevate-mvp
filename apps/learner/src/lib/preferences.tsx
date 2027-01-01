import {
  type DevicePreferences,
  type Locale,
  type PreferenceKey,
  type Preferences,
  parseDevicePreferences,
  preferenceKeys,
  resolveLocale,
} from '@elevate/core'
import { createTranslator, type Translator } from '@elevate/i18n'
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
import { Platform } from 'react-native'
import { useDeviceLanguages } from './device-languages'
import { preferencesStorage } from './preferences-storage'

export type PreferencesContextValue = {
  /** What is on screen: the account's as a student when signed in, else this device's. */
  preferences: Preferences
  /** False until the stored values have been read (native only; web reads synchronously). */
  ready: boolean
  /** A choice made outside the settings page. Signed in, it changes the setting that is in force. */
  setPreference: <K extends PreferenceKey>(key: K, value: Preferences[K]) => void
  /** The language the UI shows: `resolveLocale` over the choice in force, `?lang` and the device. */
  locale: Locale
  /** For the session: what ties these preferences to an account. */
  account: AccountLink
  t: Translator
}

/** The same as in `@elevate/web-ui/preferences`, for the learner app's own provider. */
export type AccountLink = {
  /** Chosen on this device and not on the account yet, such as on the sign-in page. */
  unsent: PreferenceKey[]
  /** Shows the account's preferences, but for those that are still to be sent. */
  show: (preferences: Preferences) => void
  /** The account has these now. */
  sent: (keys: PreferenceKey[]) => void
  /** Where a choice goes while someone is signed in; null when nobody is. */
  saveWith: (save: ((chosen: Partial<Preferences>) => void) | null) => void
}

const Ctx = createContext<PreferencesContextValue | null>(null)

const isWeb = () => Platform.OS === 'web' && typeof window !== 'undefined'

/** Web only: the `lang` query parameter of the page the tab opened on. It is never stored. */
function readLangParam(): string | null {
  if (!isWeb()) return null
  try {
    return new URLSearchParams(window.location.search).get('lang')
  } catch {
    return null
  }
}

export function PreferencesProvider({ children }: PropsWithChildren) {
  const initial = useMemo(() => preferencesStorage.readSync(), [])
  const [device, setDevice] = useState<DevicePreferences>(initial ?? parseDevicePreferences(null))
  const { preferences, unsent } = device
  const [ready, setReady] = useState(initial !== null)
  const save = useRef<((chosen: Partial<Preferences>) => void) | null>(null)
  // Read once when the app first mounts in this tab, and held in memory until it next loads.
  const [param] = useState(readLangParam)
  const deviceLanguages = useDeviceLanguages()

  useEffect(() => {
    if (initial !== null) return
    let cancelled = false
    preferencesStorage.read().then((stored) => {
      if (cancelled) return
      setDevice(stored)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [initial])

  // Persist after every change once loaded (also normalises whatever was stored before).
  useEffect(() => {
    if (ready) void preferencesStorage.write(device)
  }, [device, ready])

  const locale = resolveLocale({ chosen: preferences.locale, param, deviceLanguages })

  // Web only: keep <html lang> in step with the resolved language (the template ships "en").
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined')
      document.documentElement.lang = locale
  }, [locale])

  const setPreference = useCallback(<K extends PreferenceKey>(key: K, value: Preferences[K]) => {
    const send = save.current
    setDevice((prev) => {
      const others = prev.unsent.filter((k) => k !== key)
      return {
        preferences: { ...prev.preferences, [key]: value },
        unsent: send ? others : [...others, key],
      }
    })
    send?.({ [key]: value })
  }, [])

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
    () => ({ unsent, show, sent, saveWith }),
    [unsent, show, sent, saveWith],
  )

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      ready,
      setPreference,
      locale,
      account,
      t: createTranslator(locale),
    }),
    [preferences, ready, setPreference, locale, account],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider')
  return ctx
}

/** Translator bound to the resolved language. */
export function useT(): Translator {
  return usePreferences().t
}
