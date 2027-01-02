import { cn, EmptyState } from '@elevate/web-ui'
import { useEffect, useRef } from 'react'
import { stableId } from '../lib/courses'
import { useEditor } from '../lib/editor'
import { BeforePublishing, FirstLessons } from './first-lessons'
import { ItemPage } from './item-page'
import { LessonOutline } from './lesson-outline'
import { LessonPage } from './lesson-page'

/**
 * The lessons beside one wide page: a lesson, or an item in it. A phone has room for one of them,
 * so it starts with the lessons, and the page's Back arrow leads from an item up to them.
 */
export function CurriculumEditor() {
  const { course, locked, place } = useEditor()
  const { lesson, item, atStart } = place
  const empty = course.lessons.length === 0
  const page = useRef<HTMLDivElement>(null)
  const key = item?.id ?? lesson?.id
  const shown = useRef(key)
  useEffect(() => {
    if (shown.current === key) return
    shown.current = key
    // A long lesson may have been left far down, where the next one would open out of sight.
    const top = page.current?.getBoundingClientRect().top ?? 0
    if (top < 0) page.current?.scrollIntoView?.({ block: 'start' })
  }, [key])
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)] 2xl:grid-cols-[24rem_minmax(0,1fr)]">
      <div
        className={cn(
          'min-w-0 space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto',
          !atStart && 'max-lg:hidden',
          empty && !locked && 'max-lg:order-last',
        )}
      >
        <LessonOutline />
        {empty && !locked ? <BeforePublishing /> : null}
      </div>
      <div ref={page} className={cn('min-w-0 scroll-mt-6', atStart && !empty && 'max-lg:hidden')}>
        {lesson && item ? (
          <ItemPage key={stableId(item)} lesson={lesson} item={item} />
        ) : lesson ? (
          <LessonPage key={stableId(lesson)} lesson={lesson} />
        ) : locked ? (
          <EmptyState title="Nothing in this course yet" body="Its lessons will show here." />
        ) : (
          <FirstLessons />
        )}
      </div>
    </div>
  )
}
