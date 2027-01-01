import {
  type DevicePreferences,
  PREFERENCES_STORAGE_KEY,
  parseDevicePreferences,
  serializeDevicePreferences,
} from '@elevate/core'
import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * Native: preferences live in AsyncStorage, which is async-only, so the provider shows nothing
 * until `read()` resolves (the splash screen covers that). See the `.web.ts` sibling for web.
 */
export const preferencesStorage = {
  /** No synchronous source on native. */
  readSync(): DevicePreferences | null {
    return null
  },
  async read(): Promise<DevicePreferences> {
    try {
      return parseDevicePreferences(await AsyncStorage.getItem(PREFERENCES_STORAGE_KEY))
    } catch {
      return parseDevicePreferences(null)
    }
  },
  async write(device: DevicePreferences): Promise<void> {
    try {
      await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, serializeDevicePreferences(device))
    } catch {
      // storage full or unavailable: the in-memory value still applies this session
    }
  },
}
