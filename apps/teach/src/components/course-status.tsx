import type { CourseStatus } from '@elevate/core'
import { Badge, type StatusTone } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import { Archive, Check, History, type LucideIcon, Pause, PencilLine } from 'lucide-react'

/** A portal has one hue, so each state has a sign of its own beside the word. */
const LOOK: Record<CourseStatus, { icon: LucideIcon; tone: StatusTone; className?: string }> = {
  draft: { icon: PencilLine, tone: 'neutral' },
  live: { icon: Check, tone: 'success' },
  on_hold: { icon: Pause, tone: 'neutral', className: 'bg-warning-tint text-warning' },
  archived: { icon: Archive, tone: 'neutral' },
  replaced: { icon: History, tone: 'neutral' },
}

/** What state a course is in, the same on every page of Teach. */
export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const t = useT()
  const { icon: Icon, tone, className } = LOOK[status]
  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
      {t(`status.course.${status}`)}
    </Badge>
  )
}
