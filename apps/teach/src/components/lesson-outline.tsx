import type { ArtefactView, LessonView } from '@elevate/core'
import { Badge, Button, Card, cn } from '@elevate/web-ui'
import { ChevronDown, ChevronRight, CircleAlert, Plus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { stableId } from '../lib/courses'
import { itemTarget, useCurriculum, useEditor, useUploads } from '../lib/editor'
import { flagOf, KINDS, markOf } from '../lib/item-facts'
import { AddItemMenu } from './add-item'
import { SortableList } from './sortable-list'

/** Every lesson with what is in it. On a phone it is the first screen, and fills it. */
export function LessonOutline() {
  const { course, locked, place, go } = useEditor()
  const { addLesson, reorderLessons } = useCurriculum()
  // The lesson someone is in is open. The others are as they left them.
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  return (
    <Card as="section" padded={false} aria-label="Lessons">
      <div className="flex min-h-14 items-center justify-between gap-2 border-b border-border py-2 pl-4 pr-2">
        <h2 className="text-small-strong text-ink">Lessons</h2>
        {locked ? null : (
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            onClick={() => void addLesson().catch(() => {})}
          >
            Add lesson
          </Button>
        )}
      </div>
      {course.lessons.length === 0 ? (
        <p className="p-4 text-small text-ink-tertiary">
          {locked ? 'No lessons.' : 'Your lessons show here, each with what is in it.'}
        </p>
      ) : (
        <SortableList
          className="gap-0.5 p-2"
          items={course.lessons}
          disabled={locked}
          onReorder={reorderLessons}
          renderItem={(lesson, handle) => {
            const key = stableId(lesson)
            const here = place.lesson?.id === lesson.id
            const open = opened[key] ?? here
            const number = course.lessons.indexOf(lesson) + 1
            const mark = markOf(course.changes, lesson.id, lesson.artefacts)
            return (
              <>
                <Row current={here && !place.item} atStart={place.atStart}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`${open ? 'Hide' : 'Show'} what is in ${lesson.title}`}
                    className="flex size-8 shrink-0 items-center justify-center rounded-sm text-ink-secondary hover:text-ink"
                    onClick={() => setOpened((now) => ({ ...now, [key]: !open }))}
                  >
                    {open ? (
                      <ChevronDown className="size-4" aria-hidden />
                    ) : (
                      <ChevronRight className="size-4" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-current={here && !place.item ? 'true' : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
                    onClick={() => {
                      setOpened((now) => ({ ...now, [key]: true }))
                      go({ lesson: key })
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate text-small font-semibold text-ink">
                      {number}. {lesson.title}
                    </span>
                    {mark ? (
                      <Badge tone="brand">{mark}</Badge>
                    ) : (
                      <span className="text-note text-ink-tertiary tabular-nums">
                        {lesson.artefacts.length}
                        <span className="sr-only">
                          {lesson.artefacts.length === 1 ? ' item' : ' items'}
                        </span>
                      </span>
                    )}
                  </button>
                  <span className="opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                    {handle}
                  </span>
                </Row>
                {open ? <Items lesson={lesson} /> : null}
              </>
            )
          }}
        />
      )}
    </Card>
  )
}

function Row({
  current,
  atStart,
  className,
  children,
}: {
  current: boolean
  /** Nothing was chosen: a phone shows only this list then, so no row of it is the open one. */
  atStart?: boolean
  className?: string
  children: ReactNode
}) {
  const chosen = 'border-brand bg-brand-tint/50'
  return (
    <div
      className={cn(
        'group flex items-center rounded-control border border-transparent pr-1 transition-colors',
        !current
          ? 'hover:bg-surface-muted'
          : atStart
            ? 'lg:border-brand lg:bg-brand-tint/50'
            : chosen,
        className,
      )}
    >
      {children}
    </div>
  )
}

function Items({ lesson }: { lesson: LessonView }) {
  const { locked } = useEditor()
  return (
    <ul className="mb-2 ml-8 space-y-0.5">
      {lesson.artefacts.map((item) => (
        <li key={item.id}>
          <Item item={item} />
        </li>
      ))}
      {locked ? null : (
        <li>
          <AddItemMenu lesson={lesson} />
        </li>
      )}
    </ul>
  )
}

function Item({ item }: { item: ArtefactView }) {
  const { course, place, go } = useEditor()
  const upload = useUploads().find((u) => u.target === itemTarget(stableId(item)))
  const flag = flagOf(item, course.checklist.problems, upload)
  const mark = markOf(course.changes, item.id)
  const Icon = KINDS[item.type].icon
  const current = place.item?.id === item.id
  return (
    <Row current={current}>
      <button
        type="button"
        aria-current={current ? 'true' : undefined}
        className="min-w-0 flex-1 px-2 py-2 text-left"
        onClick={() => go({ item: stableId(item) })}
      >
        <span className="flex items-center gap-2">
          <Icon className="size-4 shrink-0 text-ink-secondary" aria-hidden />
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-small text-ink',
              current && 'font-semibold',
            )}
          >
            {item.title}
          </span>
          {flag?.kind === 'uploading' ? (
            <span className="text-note font-semibold text-ink tabular-nums">{flag.percent}%</span>
          ) : flag?.kind === 'processing' ? (
            <span className="text-note text-ink-secondary">{flag.text}</span>
          ) : flag ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-note font-semibold text-warning">
              <CircleAlert className="size-3.5" aria-hidden /> {flag.text}
            </span>
          ) : mark ? (
            <Badge tone="brand">{mark}</Badge>
          ) : null}
        </span>
        {flag?.kind === 'uploading' ? (
          <UploadBar percent={flag.percent} className="ml-6 mt-1" />
        ) : null}
      </button>
    </Row>
  )
}

export function UploadBar({ percent, className }: { percent: number; className?: string }) {
  return (
    <span className={cn('block h-1 overflow-hidden rounded-full bg-surface-sunken', className)}>
      <span
        className="block h-full bg-accent-line transition-[width]"
        style={{ width: `${percent}%` }}
      />
    </span>
  )
}
