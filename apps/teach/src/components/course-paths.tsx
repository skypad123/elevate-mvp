import type { LessonView } from '@elevate/core'
import { ActionMenu, Button, Card, cn, EmptyState } from '@elevate/web-ui'
import { Check, LayoutGrid, ListOrdered, type LucideIcon, Plus, Split } from 'lucide-react'
import { useState } from 'react'
import { stableId } from '../lib/courses'
import { useCurriculum, useEditor } from '../lib/editor'
import { canFollow, inSequence, linksOf, type PathMode, pathMode } from '../lib/paths'
import { CourseMap } from './course-map'

const MODES: Array<{ mode: PathMode; icon: LucideIcon; label: string; about: string }> = [
  {
    mode: 'any',
    icon: LayoutGrid,
    label: 'Any order',
    about: 'Every lesson opens as soon as someone enrols.',
  },
  {
    mode: 'sequence',
    icon: ListOrdered,
    label: 'One after another',
    about: 'Each lesson opens when the one before it is done.',
  },
  {
    mode: 'own',
    icon: Split,
    label: 'My own paths',
    about: 'Choose what has to be done before each lesson.',
  },
]

/** In what order learners take the lessons: one of three answers, and the picture it makes. */
export function CoursePaths() {
  const { course, locked, place, go, offerUndo } = useEditor()
  const { setPaths, setPrerequisites } = useCurriculum()
  const { lessons } = course
  const now = pathMode(lessons)
  // Chosen, with nothing in it yet: the prerequisites cannot tell it from the other two.
  const [own, setOwn] = useState(place.at !== null)
  const mode = own ? 'own' : now
  const chosen = lessons.find((l) => stableId(l) === place.at) ?? null

  if (lessons.length < 2)
    return (
      <EmptyState
        title="Add at least two lessons"
        body="Then you can choose whether they open all at once, or one after another."
      />
    )

  const choose = (to: PathMode) => {
    setOwn(to === 'own')
    if (to === 'own') {
      if (!place.at && lessons[1]) go({ at: stableId(lessons[1]) }, { replace: true })
      return
    }
    go({}, { replace: true })
    if (to === now) return
    const before = linksOf(lessons)
    void setPaths(to === 'any' ? [] : inSequence(lessons)).then(
      () => {
        if (now === 'own')
          offerUndo('Your own paths were replaced', () => {
            setOwn(true)
            void setPaths(before).catch(() => {})
          })
      },
      () => {},
    )
  }

  return (
    <div className="space-y-4">
      <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-3" disabled={locked}>
        <legend className="sr-only">In what order learners take the lessons</legend>
        {MODES.map(({ mode: value, icon: Icon, label, about }) => (
          <label
            key={value}
            className={cn(
              'rounded-card border bg-surface px-4 py-3 has-focus-visible:ring-2 has-focus-visible:ring-focus',
              mode === value ? 'border-brand ring-1 ring-brand' : 'border-border',
              !locked && 'cursor-pointer hover:border-brand',
            )}
          >
            <input
              type="radio"
              name="paths"
              className="sr-only"
              checked={mode === value}
              onChange={() => choose(value)}
            />
            <span className="flex items-center gap-2 text-body-strong text-ink">
              <Icon className="size-5 text-brand-fg" aria-hidden /> {label}
            </span>
            <span className="mt-1 block text-small text-ink-secondary">{about}</span>
          </label>
        ))}
      </fieldset>
      <CourseMap
        lessons={lessons}
        chosen={chosen?.id ?? null}
        onChoose={(id) => {
          const lesson = lessons.find((l) => l.id === id)
          if (lesson) go({ at: stableId(lesson) }, { replace: true })
        }}
        onLink={
          locked || mode !== 'own'
            ? undefined
            : (from, to) => {
                const lesson = lessons.find((l) => l.id === to)
                if (!lesson || lesson.prerequisiteIds.includes(from)) return
                if (canFollow(lessons, to, from))
                  setPrerequisites(lesson, [...lesson.prerequisiteIds, from])
                go({ at: stableId(lesson) }, { replace: true })
              }
        }
      />
      {chosen ? (
        <Before lesson={chosen} editable={!locked && mode === 'own'} />
      ) : (
        <p className="text-small text-ink-secondary">
          {mode === 'own' && !locked
            ? 'Press a lesson to choose what comes before it, or drag from its dot to another lesson.'
            : 'Press a lesson to see what comes before it.'}
        </p>
      )}
    </div>
  )
}

function Before({ lesson, editable }: { lesson: LessonView; editable: boolean }) {
  const { course, go } = useEditor()
  const { setPrerequisites } = useCurriculum()
  const { lessons } = course
  const needed = lessons.filter((l) => lesson.prerequisiteIds.includes(l.id))
  const others = lessons.filter((l) => l.id !== lesson.id && !needed.includes(l))
  const chip =
    'inline-flex max-w-full items-center gap-2 rounded-control border border-brand bg-brand-tint/50 px-3 py-1.5 text-small font-semibold text-ink'
  return (
    <Card as="section" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="min-w-0 break-words text-h3 text-ink">
          Before “{lesson.title}”, learners finish
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => go({ tab: 'curriculum', lesson: stableId(lesson) })}
        >
          Open this lesson
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {needed.map((l) =>
          editable ? (
            <button
              key={l.id}
              type="button"
              aria-label={`Remove ${l.title}`}
              title="Press to remove"
              className={cn(chip, 'hover:bg-brand-tint')}
              onClick={() =>
                setPrerequisites(
                  lesson,
                  lesson.prerequisiteIds.filter((id) => id !== l.id),
                )
              }
            >
              <Check className="size-4 shrink-0 text-brand-fg" aria-hidden />
              <span className="truncate">{l.title}</span>
            </button>
          ) : (
            <span key={l.id} className={chip}>
              <span className="truncate">{l.title}</span>
            </span>
          ),
        )}
        {needed.length === 0 ? (
          <span className="text-small text-ink-secondary">Nothing. It opens straight away.</span>
        ) : null}
        {editable && others.length ? (
          <ActionMenu
            label="Add a lesson"
            trigger={
              <Button variant="ghost" size="sm" icon={Plus}>
                Add a lesson
              </Button>
            }
            entries={others.map((l) => {
              const fits = canFollow(lessons, lesson.id, l.id)
              return {
                key: l.id,
                label: `${lessons.indexOf(l) + 1}. ${l.title}`,
                detail: fits ? undefined : 'It comes after this lesson.',
                disabled: !fits,
                onSelect: () => setPrerequisites(lesson, [...lesson.prerequisiteIds, l.id]),
              }
            })}
          />
        ) : null}
      </div>
    </Card>
  )
}
