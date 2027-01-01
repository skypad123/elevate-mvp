import {
  type DevicePreferences,
  PREFERENCES_STORAGE_KEY,
  parseDevicePreferences,
  serializeDevicePreferences,
} from '@elevate/core'

/** Web: localStorage is synchronous, so the very first render already has the stored theme. */
function readSync(): DevicePreferences {
  try {
    return parseDevicePreferences(window.localStorage.getItem(PREFERENCES_STORAGE_KEY))
  } catch {
    return parseDevicePreferences(null)
  }
}

export const preferencesStorage = {
  readSync,
  async read(): Promise<DevicePreferences> {
    return readSync()
  },
  async write(device: DevicePreferences): Promise<void> {
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, serializeDevicePreferences(device))
    } catch {
      // private mode
    }
  },
}
