import type { ArtefactView, LessonView } from '@elevate/core'
import { Button, Dialog } from '@elevate/web-ui'
import { useState } from 'react'
import { useCurriculum, useEditor } from '../lib/editor'

/** Which lesson an item goes to. It goes to the end of it. */
export function MoveDialog({
  item,
  from,
  onClose,
}: {
  item: ArtefactView
  from: LessonView
  onClose: () => void
}) {
  const { course } = useEditor()
  const { moveItem } = useCurriculum()
  const [to, setTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const target = course.lessons.find((l) => l.id === to)
  const move = async () => {
    if (!target) return
    setBusy(true)
    try {
      await moveItem(item, target)
      onClose()
    } catch {
      // toasted by actions
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Move “${item.title}”`}
      description="It goes to the end of the lesson you choose."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!target} onClick={() => void move()}>
            Move
          </Button>
        </>
      }
    >
      <fieldset className="-mx-2 max-h-[50vh] overflow-y-auto">
        <legend className="sr-only">Lesson</legend>
        {course.lessons.map((lesson, i) => (
          <label
            key={lesson.id}
            className="flex cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-small text-ink hover:bg-surface-muted has-disabled:cursor-default has-disabled:text-ink-tertiary"
          >
            <input
              type="radio"
              name="move-to"
              className="size-4 accent-[var(--brand)]"
              disabled={lesson.id === from.id}
              checked={lesson.id === to}
              onChange={() => setTo(lesson.id)}
            />
            <span className="min-w-0 break-words">
              {i + 1}. {lesson.title}
              {lesson.id === from.id ? ' (it is here now)' : ''}
            </span>
          </label>
        ))}
      </fieldset>
    </Dialog>
  )
}
