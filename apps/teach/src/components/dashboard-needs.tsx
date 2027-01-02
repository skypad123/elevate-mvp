import { type DashboardNeed, formatBytes, formatSgd } from '@elevate/core'
import { useFormatDate, useT } from '@elevate/web-ui/preferences'
import {
  BookOpen,
  CalendarDays,
  CreditCard,
  Flag,
  HardDrive,
  type LucideIcon,
  MapPin,
} from 'lucide-react'
import { useState } from 'react'
import { needKey } from '../lib/dashboard'
import { useCurrentProfile } from '../lib/profile'
import { versionLabel } from '../lib/versions'
import { Count, Panel, Sign, TextLink } from './dashboard-panel'

/** How many are shown before "See all". */
const SHOWN = 3
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }

type Said = { icon: LucideIcon; title: string; body: string; action: string; to: string }

/** Each need in words, and the page where it is settled. */
function useNeedText() {
  const t = useT()
  const formatDate = useFormatDate()
  const { role } = useCurrentProfile()
  return (need: DashboardNeed): Said => {
    switch (need.kind) {
      case 'payments':
        return {
          icon: CreditCard,
          title: t(`dashboard.need.payments.${need.state}`),
          body: t(`dashboard.need.payments.${need.state}.body`),
          action: t('dashboard.need.payments.action'),
          to: '/settings?section=payments',
        }
      case 'payout_failed':
        return {
          icon: CreditCard,
          title: t('dashboard.need.payout'),
          body: t(
            role === 'owner'
              ? 'dashboard.need.payout.body'
              : 'dashboard.need.payout.body.superadmin',
            { amount: formatSgd(need.amountCents), date: formatDate(need.payDate, DAY) },
          ),
          action: t('dashboard.need.payout.action'),
          to: '/settings?section=payments',
        }
      case 'storage':
        return {
          icon: HardDrive,
          title: t(
            need.usedBytes >= need.limitBytes
              ? 'dashboard.need.storage.full'
              : 'dashboard.need.storage',
          ),
          body: t('dashboard.need.storage.body', {
            used: formatBytes(need.usedBytes),
            limit: formatBytes(need.limitBytes),
            plan: need.planName,
          }),
          action: t('dashboard.need.storage.action'),
          to: '/settings?section=plan',
        }
      case 'dispute':
        return {
          icon: Flag,
          title: t('dashboard.need.dispute', { name: need.learnerName }),
          body: t('dashboard.need.dispute.body', {
            class: need.className,
            date: formatDate(need.sessionStartsAt, { ...DAY, timeZone: need.timeZone }),
          }),
          action: t('dashboard.need.dispute.action'),
          to: `/classes/${need.classId}?tab=people`,
        }
      case 'class_draft': {
        const problem = need.problem ?? 'none'
        const date = formatDate(need.startsAt, { ...DAY, timeZone: need.timeZone })
        const past = Date.parse(need.startsAt) <= Date.now()
        return {
          icon: problem === 'venue_address_missing' ? MapPin : CalendarDays,
          title: t(`dashboard.need.class.${problem}`, { class: need.className }),
          body: t(
            past
              ? 'dashboard.need.class.body.past'
              : need.problem
                ? 'dashboard.need.class.body'
                : 'dashboard.need.class.body.ready',
            { date },
          ),
          action: t(`dashboard.need.class.action.${problem}`),
          to: `/classes/${need.classId}${need.problem ? '/edit' : ''}`,
        }
      }
      case 'course_ready':
        return {
          icon: BookOpen,
          title: t('dashboard.need.course', { course: need.title }),
          body: t('dashboard.need.course.body', { version: versionLabel(need.version) }),
          action: t('dashboard.need.course.action'),
          to: `/courses/${need.courseId}/draft?tab=publish`,
        }
    }
  }
}

/** "3 things need you", for the numbers that only the eye can place. */
export function useCountLabel() {
  const t = useT()
  return (n: number) =>
    t(n === 1 ? 'dashboard.needs.count.one' : 'dashboard.needs.count.other', { count: n })
}

/** What waits for the person, whichever tab is open. Nothing waiting, nothing shown. */
export function NeedsYou({ needs }: { needs: readonly DashboardNeed[] }) {
  const t = useT()
  const { path } = useCurrentProfile()
  const say = useNeedText()
  const countLabel = useCountLabel()
  const [all, setAll] = useState(false)
  if (needs.length === 0) return null
  return (
    <Panel
      className="mb-8"
      title={
        <span className="flex items-center gap-3">
          {t('dashboard.needs.title')}
          <Count n={needs.length} label={countLabel(needs.length)} />
        </span>
      }
      action={
        needs.length > SHOWN ? (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="rounded-sm text-small font-semibold text-brand-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {all ? t('dashboard.needs.fewer') : t('dashboard.needs.all', { count: needs.length })}
          </button>
        ) : undefined
      }
    >
      {/* The last tile of a row and the last row hide their own line under the card's edge. */}
      <ul className="grid grid-cols-1 overflow-hidden border-t border-border lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
        {(all ? needs : needs.slice(0, SHOWN)).map((need) => {
          const { icon, title, body, action, to } = say(need)
          return (
            <li
              key={needKey(need)}
              className="-mb-px -mr-px flex min-w-0 gap-4 border-b border-r border-border p-card-pad"
            >
              <Sign icon={icon} />
              <div className="min-w-0">
                <p className="break-words text-body-strong text-ink">{title}</p>
                <p className="mt-0.5 break-words text-small text-ink-secondary">{body}</p>
                <p className="mt-2">
                  <TextLink to={path(to)}>{action}</TextLink>
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
