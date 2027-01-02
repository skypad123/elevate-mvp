/**
 * The figures of Teach's dashboard: the last 30 days beside the 30 before them (ADR 030). Days are
 * Singapore's, and today is the last of them.
 */
import { CLASS_TIME_ZONE, instantToZoned, zonedToInstant } from './class-time'

export const DASHBOARD_DAYS = 30
/** How many days one bar of a figure stands for. */
const BAR_DAYS = 3
const DAY_MS = 24 * 60 * 60_000

export type Figure = {
  now: number
  /** The same for the 30 days before these. */
  before: number
  /** The 30 days in ten parts, the oldest first. */
  bars: number[]
}

/** When the 30 days and the 30 before them start, and the last moment of today. */
export function dashboardPeriod(now: Date): { before: Date; from: Date; to: Date } {
  const today = zonedToInstant(instantToZoned(now, CLASS_TIME_ZONE).date, '00:00', CLASS_TIME_ZONE)
  const from = new Date(today.getTime() - (DASHBOARD_DAYS - 1) * DAY_MS)
  return {
    before: new Date(from.getTime() - DASHBOARD_DAYS * DAY_MS),
    from,
    to: new Date(today.getTime() + DAY_MS - 1),
  }
}

/** Adds up what happened in the period. What is outside both halves of it counts nowhere. */
export function figure(points: readonly { at: Date; value: number }[], now: Date): Figure {
  const { before, from, to } = dashboardPeriod(now)
  const sum: Figure = { now: 0, before: 0, bars: Array(DASHBOARD_DAYS / BAR_DAYS).fill(0) }
  for (const { at, value } of points) {
    if (at < before || at > to) continue
    if (at < from) {
      sum.before += value
      continue
    }
    sum.now += value
    const bar = Math.floor((at.getTime() - from.getTime()) / (BAR_DAYS * DAY_MS))
    sum.bars[bar] = (sum.bars[bar] ?? 0) + value
  }
  return sum
}
