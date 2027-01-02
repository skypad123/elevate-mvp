import type { ArtefactView, LessonView } from '@elevate/core'
import { ActionMenu, Button, cn } from '@elevate/web-ui'
import { Plus } from 'lucide-react'
import { type DragEvent, type ReactNode, useState } from 'react'
import { stableId } from '../lib/courses'
import { useCurriculum } from '../lib/editor'
import { KIND_ORDER, KINDS } from '../lib/item-facts'
import { accepts } from '../lib/uploads'

/** Opens the browser's file picker. Nothing happens when nothing is picked. */
export function pickFiles(
  kind: 'video' | 'audio' | 'image',
  onPick: (files: File[]) => void,
  { many = false } = {},
): void {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accepts(kind)
  input.multiple = many
  // In the page, so that every browser keeps it until it answers.
  input.hidden = true
  const done = () => input.remove()
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])]
    done()
    if (files.length) onPick(files)
  })
  input.addEventListener('cancel', done)
  document.body.append(input)
  input.click()
}

/** A place to drop files on. Without `onFiles` it takes none. What is in it can still be pressed. */
export function DropZone({
  onFiles,
  className,
  children,
}: {
  onFiles?: (files: File[]) => void
  className?: string
  children: ReactNode
}) {
  const [over, setOver] = useState(false)
  const hasFiles = (e: DragEvent) => !!onFiles && [...e.dataTransfer.types].includes('Files')
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping is the other way to do what the button inside does
    <div
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        setOver(false)
        if (!hasFiles(e)) return
        e.preventDefault()
        const files = [...e.dataTransfer.files]
        if (files.length) onFiles?.(files)
      }}
      className={cn(className, over && 'border-brand bg-brand-tint')}
    >
      {children}
    </div>
  )
}

/** Adds an item of a kind: a video or a sound from its files, anything else empty, to write. */
function useAdd(lesson: LessonView) {
  const { addItem, addFiles } = useCurriculum()
  const key = stableId(lesson)
  const files = (kind: 'video' | 'audio', picked: File[]) =>
    void addFiles(key, kind, picked).catch(() => {})
  return {
    files,
    press: (type: ArtefactView['type']) =>
      type === 'video' || type === 'audio'
        ? pickFiles(type, (picked) => files(type, picked), { many: true })
        : void addItem(key, type).catch(() => {}),
  }
}

export function AddItemMenu({ lesson }: { lesson: LessonView }) {
  const { press } = useAdd(lesson)
  return (
    <ActionMenu
      label={`Add an item to ${lesson.title}`}
      trigger={
        <Button size="sm" variant="ghost" icon={Plus} className="px-2">
          Add an item
        </Button>
      }
      entries={KIND_ORDER.map((type) => ({
        key: type,
        label: KINDS[type].label,
        detail: KINDS[type].about,
        icon: KINDS[type].icon,
        onSelect: () => press(type),
      }))}
    />
  )
}

/** The four kinds side by side. Files can be dropped on the two that have them. */
export function AddItemTiles({ lesson }: { lesson: LessonView }) {
  const { press, files } = useAdd(lesson)
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {KIND_ORDER.map((type) => {
        const { icon: Icon, label, about } = KINDS[type]
        return (
          <DropZone
            key={type}
            className="rounded-control border border-border-strong bg-surface"
            onFiles={
              type === 'video' || type === 'audio' ? (dropped) => files(type, dropped) : undefined
            }
          >
            <button
              type="button"
              aria-label={`Add ${type === 'audio' ? 'audio' : `a ${label.toLowerCase()}`}`}
              onClick={() => press(type)}
              className="flex size-full flex-col gap-1 rounded-[inherit] px-4 py-3 text-left transition-colors hover:bg-brand-tint/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span className="flex items-center gap-2 text-body-strong text-ink">
                <Icon className="size-5 text-brand-fg" aria-hidden /> {label}
              </span>
              <span className="text-note text-ink-tertiary">{about}</span>
            </button>
          </DropZone>
        )
      })}
    </div>
  )
}
