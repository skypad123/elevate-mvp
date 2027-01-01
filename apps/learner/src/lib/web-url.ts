import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { currentSiteUrl } from './site-address'

/** The development host's name, from the Metro address the app was loaded from. */
const devHost = () => Constants.expoConfig?.hostUri?.split(':')[0]

/**
 * The web address of this course site: on the web the page's own, and in the native app the web
 * site to hand off to (checkout happens on the web).
 */
export function webBaseUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin
  const fromEnv = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, '')
  if (fromEnv) return currentSiteUrl(fromEnv)
  const host = devHost()
  return host ? `http://${host}:8081` : 'http://localhost:8081'
}
