import type { ClassForSale } from '@elevate/core'
import type { Locale, Translator } from '@elevate/i18n'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Platform } from 'react-native'
import { formatShortDay, formatTimeOfDay } from './classes'
import { usePreferences } from './preferences'
import { useSession } from './session'
import { webBaseUrl } from './web-url'

/** What the course site says of a class before a seat is booked (ADR 027). */

type Zoned = { timeZone: string; locale: Locale }

/** When a class starts: "Fri, 15 Jan, 6:30 pm". */
export const formatSessionStart = (iso: string, zoned: Zoned, t: Translator): string =>
  t('learnerClass.instant', { day: formatShortDay(iso, zoned), time: formatTimeOfDay(iso, zoned) })

/** A session's own name, or "Session 2" for one without. */
export const sessionName = (
  session: { name: string | null },
  index: number,
  t: Translator,
): string => session.name ?? t('learnerClasses.session', { number: index + 1 })

/** The first part of the venue's address, for a card; null for an online class. */
export function venuePlace(item: Pick<ClassForSale, 'delivery' | 'venueAddress'>): string | null {
  if (item.delivery === 'remote' || !item.venueAddress) return null
  return item.venueAddress.split(',')[0]?.trim() || item.venueAddress
}

export function seatsLeftText(item: Pick<ClassForSale, 'seatsLeft'>, t: Translator): string {
  if (item.seatsLeft <= 0) return t('learnerClasses.full')
  return t(
    item.seatsLeft === 1 ? 'learnerClasses.seatsLeft.one' : 'learnerClasses.seatsLeft.other',
    { count: item.seatsLeft },
  )
}

/** How many lessons the class plans: "3 lessons to go with it". */
export const lessonsText = (item: Pick<ClassForSale, 'plannedLessons'>, t: Translator): string =>
  t(
    item.plannedLessons === 1
      ? 'learnerClasses.book.lessons.one'
      : 'learnerClasses.book.lessons.other',
    { count: item.plannedLessons },
  )

/**
 * Booking a seat. On the web it is the class checkout page, through sign-in for a visitor; the
 * installed app opens the class's page on the web, where seats are paid for.
 */
export function useBookClass(): (classId: string) => Promise<void> {
  const router = useRouter()
  const { isSignedIn } = useSession()
  const { locale } = usePreferences()
  return async (classId) => {
    if (Platform.OS !== 'web') {
      await WebBrowser.openBrowserAsync(classWebUrl(classId, locale))
      return
    }
    if (isSignedIn) router.push(`/checkout/class/${classId}`)
    else router.push({ pathname: '/sign-in', params: { redirect: `/checkout/class/${classId}` } })
  }
}

/** A class's page on the web, for the installed app to open. */
export const classWebUrl = (classId: string, locale: Locale): string =>
  `${webBaseUrl()}/classes/${classId}?lang=${locale}`
