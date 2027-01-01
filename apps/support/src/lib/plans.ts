import { CLASS_TIME_ZONE, formatBytes, formatSgd, type SupportPlan } from '@elevate/core'
import { useFormatDate, useT } from '@elevate/web-ui/preferences'
import { useCallback } from 'react'

/** A date and a time in Singapore, where the plans' times are set. */
export function useFormatMoment(): (iso: string | null) => string {
  const formatDate = useFormatDate()
  return useCallback(
    (iso) =>
      formatDate(iso, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: CLASS_TIME_ZONE,
      }),
    [formatDate],
  )
}

/** A plan's figures in words; what is not set, and a limit there is none of, say so. */
export function usePlanFigures() {
  const t = useT()
  return {
    price: (cents: number | null) => (cents === null ? t('plans.notSet') : formatSgd(cents)),
    seats: (seats: number | null) => (seats === null ? t('plan.noLimit') : String(seats)),
    storage: (bytes: number | null) => (bytes === null ? t('plan.noLimit') : formatBytes(bytes)),
  }
}

/** The line under a plan's status: when it publishes itself, since when it is out, when it ends. */
export function useWhen(): (plan: SupportPlan) => string | null {
  const t = useT()
  const moment = useFormatMoment()
  return (plan) => {
    switch (plan.status) {
      case 'draft':
        return null
      case 'scheduled':
      case 'published':
        return t(`plans.when.${plan.status}`, { date: moment(plan.publishAt) })
      case 'ending':
      case 'discontinued':
        return t(`plans.when.${plan.status}`, { date: moment(plan.discontinueAt) })
    }
  }
}
