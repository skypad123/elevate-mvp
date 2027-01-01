import {
  type DevicePreferences,
  LINK_LOCALE_STORAGE_KEY,
  PREFERENCES_STORAGE_KEY,
  parseDevicePreferences,
  serializeDevicePreferences,
} from '@elevate/core'

export type PreferencesStore = {
  key: string
  /** Synchronous so the first render already has the stored values (no theme flash). */
  read(): DevicePreferences
  write(device: DevicePreferences): void
  /** The language of the link that opened the portal, when there was one (ADR 010). */
  linkLocale(): string | null
  forgetLinkLocale(): void
}

/** localStorage-backed store; tolerant of private mode and corrupt data like `createTokenStore`. */
export function createPreferencesStore(key = PREFERENCES_STORAGE_KEY): PreferencesStore {
  return {
    key,
    read() {
      try {
        return parseDevicePreferences(window.localStorage.getItem(key))
      } catch {
        return parseDevicePreferences(null)
      }
    },
    write(device) {
      try {
        window.localStorage.setItem(key, serializeDevicePreferences(device))
      } catch {
        // private mode: the in-memory state still applies for this tab
      }
    },
    linkLocale() {
      try {
        return window.localStorage.getItem(LINK_LOCALE_STORAGE_KEY)
      } catch {
        return null
      }
    },
    forgetLinkLocale() {
      try {
        window.localStorage.removeItem(LINK_LOCALE_STORAGE_KEY)
      } catch {
        // private mode
      }
    },
  }
}
