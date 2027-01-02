import type { ArtefactView, LessonView } from '@elevate/core'
import { ActionMenu, Badge, Button, Card, Input, NativeSelect, Textarea } from '@elevate/web-ui'
import { ArrowDown, ArrowUp, ChevronRight, CircleAlert, FolderInput, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { stableId } from '../lib/courses'
import { itemTarget, useCurriculum, useEditor, useUploads } from '../lib/editor'
import { flagOf, KINDS, markOf, minutesOf, sizeOf } from '../lib/item-facts'
import { canFollow, opensWhen } from '../lib/paths'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditorKey, useUnsaved } from '../lib/use-edit-session'
import { useFocusWhen } from '../lib/use-focus'
import { AddItemTiles } from './add-item'
import { MoveDialog } from './move-dialog'
import { SortableList } from './sortable-list'

/** How long typing may pause before it saves. */
export const TYPING_MS = 700

const swap = (ids: string[], i: number, j: number) => {
  const next = [...ids]
  ;[next[i], next[j]] = [next[j] as string, next[i] as string]
  return next
}

/** One lesson: what it is, when it opens, and what is in it. */
export function LessonPage({ lesson }: { lesson: LessonView }) {
  const { course, locked, go } = useEditor()
  const fieldsKey = useEditorKey(stableId(lesson), lesson)
  const at = course.lessons.indexOf(lesson)
  const next = course.lessons[at + 1]
  const minutes = minutesOf(lesson)
  return (
    <div className="space-y-6">
      <Card as="section" className="space-y-4">
        <LessonFields key={fieldsKey} lesson={lesson} number={at + 1} />
      </Card>
      <section className="space-y-4">
        <h3 className="text-small-strong text-ink-secondary">
          In this lesson{minutes ? ` · about ${minutes} min` : ''}
        </h3>
        {lesson.artefacts.length ? (
          <ItemList lesson={lesson} />
        ) : (
          <p className="text-small text-ink-tertiary">
            {locked ? 'No items.' : 'Nothing is in it yet. Add the first thing your learners do.'}
          </p>
        )}
        {locked ? null : <AddItemTiles lesson={lesson} />}
      </section>
      {next ? (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            iconRight={ChevronRight}
            onClick={() => go({ lesson: stableId(next) })}
          >
            <span className="truncate">Next lesson: {next.title}</span>
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function LessonFields({ lesson, number }: { lesson: LessonView; number: number }) {
  const { course, locked, actions, place } = useEditor()
  const { reorderLessons, deleteLesson } = useCurriculum()
  const { track } = useSaveTracker()
  const id = stableId(lesson)
  // One value, so that a change to the title and one to the summary cannot overtake each other.
  const fields = useUnsaved(
    `lesson:${id}`,
    () => ({ title: lesson.title, summary: lesson.summary ?? '' }),
    {
      label: lesson.title,
      ms: TYPING_MS,
      save: (now) => {
        const saved = actions.current()?.lessons.find((l) => stableId(l) === id)
        if (!saved) return { request: null, complete: true }
        const title = now.title.trim()
        const summary = now.summary.trim() || null
        const patch = {
          ...(title && title !== saved.title ? { title } : {}),
          ...(summary !== saved.summary ? { summary } : {}),
        }
        return {
          request:
            Object.keys(patch).length > 0 ? track(actions.updateLesson(saved.id, patch)) : null,
          complete: title !== '',
        }
      },
    },
  )
  const { title, summary } = fields.value
  const titleRef = useFocusWhen(place.at === 'new' && !locked)
  const ids = course.lessons.map((l) => l.id)
  const held = lesson.artefacts.find((a) => a.sourceId)
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-small text-ink-secondary">Lesson {number}</p>
        {locked ? null : (
          <ActionMenu
            label={`Actions for ${lesson.title}`}
            entries={[
              {
                key: 'up',
                label: 'Move up',
                icon: ArrowUp,
                disabled: number === 1,
                onSelect: () => reorderLessons(swap(ids, number - 1, number - 2)),
              },
              {
                key: 'down',
                label: 'Move down',
                icon: ArrowDown,
                disabled: number === ids.length,
                onSelect: () => reorderLessons(swap(ids, number - 1, number)),
              },
              {
                key: 'delete',
                label: 'Delete lesson',
                icon: Trash2,
                danger: true,
                // What is published stays, until a new edition leaves it out (ADR 023).
                disabled: !!lesson.sourceId || !!held,
                detail: lesson.sourceId
                  ? 'It is published, so it stays. A new edition can leave it out.'
                  : held
                    ? `Move “${held.title}” to another lesson first: it is published.`
                    : undefined,
                onSelect: () => deleteLesson(lesson),
              },
            ]}
          />
        )}
      </div>
      <div ref={titleRef}>
        <Input
          label="Lesson title"
          value={title}
          maxLength={120}
          disabled={locked}
          error={title.trim() ? undefined : 'Give the lesson a title'}
          onChange={(e) => fields.set((now) => ({ ...now, title: e.target.value }))}
        />
      </div>
      <Textarea
        label="What learners will be able to do"
        rows={2}
        maxLength={400}
        value={summary}
        disabled={locked}
        placeholder="One or two sentences."
        onChange={(e) => fields.set((now) => ({ ...now, summary: e.target.value }))}
      />
      {course.lessons.length > 1 ? <Opens lesson={lesson} /> : null}
    </>
  )
}

const MAP = 'map'
const SEVERAL = 'several'

/** When the lesson opens, for the two answers that most need: at once, or after one other. */
function Opens({ lesson }: { lesson: LessonView }) {
  const { course, locked, go } = useEditor()
  const { setPrerequisites } = useCurriculum()
  const { prerequisiteIds } = lesson
  const value = prerequisiteIds.length > 1 ? SEVERAL : (prerequisiteIds[0] ?? '')
  // What it waits for now does not stand in the way of another choice.
  const without = course.lessons.map((l) =>
    l.id === lesson.id ? { ...l, prerequisiteIds: [] } : l,
  )
  return (
    <NativeSelect
      label="Opens"
      value={value}
      disabled={locked}
      onChange={(e) => {
        const to = e.target.value
        if (to === MAP) go({ tab: 'map', at: stableId(lesson) })
        else if (to !== SEVERAL) setPrerequisites(lesson, to ? [to] : [])
      }}
    >
      <option value="">Straight away</option>
      {value === SEVERAL ? (
        <option value={SEVERAL}>{opensWhen(course.lessons, lesson)}</option>
      ) : null}
      {course.lessons.map((other, i) =>
        other.id === lesson.id || !canFollow(without, lesson.id, other.id) ? null : (
          <option key={other.id} value={other.id}>
            After lesson {i + 1}, {other.title}
          </option>
        ),
      )}
      <option value={MAP}>After several lessons: choose on the map</option>
    </NativeSelect>
  )
}

function ItemList({ lesson }: { lesson: LessonView }) {
  const { course, locked, go } = useEditor()
  const { reorderItems } = useCurriculum()
  const uploads = useUploads()
  const [moving, setMoving] = useState<ArtefactView | null>(null)
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <SortableList
        className="gap-0 divide-y divide-border"
        items={lesson.artefacts}
        disabled={locked}
        onReorder={(ids) => reorderItems(lesson, ids)}
        renderItem={(item, handle) => {
          const { icon: Icon } = KINDS[item.type]
          const upload = uploads.find((u) => u.target === itemTarget(stableId(item)))
          const flag = flagOf(item, course.checklist.problems, upload)
          const mark = markOf(course.changes, item.id)
          const size = sizeOf(item)
          return (
            <div className="flex items-center gap-1 bg-surface py-1.5 pl-2 pr-3 hover:bg-surface-muted">
              {locked ? null : handle}
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left"
                onClick={() => go({ item: stableId(item) })}
              >
                <Icon className="size-5 shrink-0 text-ink-secondary" aria-hidden />
                <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                  <span className="block min-w-0 truncate text-body-strong text-ink">
                    {item.title}
                  </span>
                  <span className="flex flex-1 items-center gap-3 text-small text-ink-secondary">
                    {mark ? <Badge tone="brand">{mark}</Badge> : null}
                    <span className="sm:ml-auto">
                      {flag?.kind === 'uploading' ? (
                        `Uploading, ${flag.percent}%`
                      ) : flag?.kind === 'todo' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-warning">
                          <CircleAlert className="size-4" aria-hidden /> {flag.text}
                        </span>
                      ) : (
                        (flag?.text ?? size)
                      )}
                    </span>
                  </span>
                </span>
              </button>
              {locked ? null : (
                <ItemMenu lesson={lesson} item={item} onMove={() => setMoving(item)} />
              )}
            </div>
          )
        }}
      />
      {moving ? <MoveDialog item={moving} from={lesson} onClose={() => setMoving(null)} /> : null}
    </div>
  )
}

function ItemMenu({
  lesson,
  item,
  onMove,
}: {
  lesson: LessonView
  item: ArtefactView
  onMove: () => void
}) {
  const { course } = useEditor()
  const { reorderItems, deleteItem } = useCurriculum()
  const ids = lesson.artefacts.map((a) => a.id)
  const at = ids.indexOf(item.id)
  return (
    <ActionMenu
      label={`Actions for ${item.title}`}
      entries={[
        {
          key: 'up',
          label: 'Move up',
          icon: ArrowUp,
          disabled: at === 0,
          onSelect: () => reorderItems(lesson, swap(ids, at, at - 1)),
        },
        {
          key: 'down',
          label: 'Move down',
          icon: ArrowDown,
          disabled: at === ids.length - 1,
          onSelect: () => reorderItems(lesson, swap(ids, at, at + 1)),
        },
        {
          key: 'move',
          label: 'Move to another lesson',
          icon: FolderInput,
          disabled: course.lessons.length < 2,
          onSelect: onMove,
        },
        {
          key: 'delete',
          label: 'Delete',
          icon: Trash2,
          danger: true,
          disabled: !!item.sourceId,
          detail: item.sourceId
            ? 'It is published, so it stays. A new edition can leave it out.'
            : undefined,
          onSelect: () => deleteItem(lesson, item),
        },
      ]}
    />
  )
}
