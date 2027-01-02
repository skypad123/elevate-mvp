import { Card } from '@elevate/web-ui'
import { Check, CircleAlert, Undo2, X } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useEditor, useUploads } from '../lib/editor'
import { useEditSession } from '../lib/use-edit-session'
import { UploadBar } from './lesson-outline'

/** Every file on its way, wherever in the course someone is. */
export function UploadsPanel() {
  const { uploads } = useEditor()
  const all = useUploads()
  if (all.length === 0) return null
  const done = all.filter((u) => u.state === 'done').length
  const failed = all.filter((u) => u.state === 'failed').length
  const over = done + failed === all.length
  return (
    <Card
      as="section"
      elevated
      aria-label="Uploads"
      className="fixed bottom-4 right-4 z-30 w-[calc(100vw-32px)] max-w-md space-y-3 border-border-strong p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-small-strong text-ink" aria-live="polite">
          {over
            ? failed
              ? `${failed} not uploaded`
              : `${done} uploaded`
            : `Uploading, ${done} of ${all.length} done`}
        </h2>
        {over ? (
          <button
            type="button"
            aria-label="Close the list of uploads"
            className="rounded-sm p-1 text-ink-tertiary hover:bg-surface-muted hover:text-ink"
            onClick={() => uploads.clearDone()}
          >
            <X className="size-4" />
          </button>
        ) : (
          <p className="text-note text-ink-tertiary">Keep this tab open</p>
        )}
      </div>
      <ul className="max-h-56 space-y-2 overflow-y-auto">
        {all.map((u) => (
          <li key={u.id} className="text-small text-ink">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">{u.filename}</span>
              {u.state === 'done' ? (
                <span className="flex shrink-0 items-center gap-1 text-ink-secondary">
                  <Check className="size-4 text-brand-fg" aria-hidden /> Uploaded
                </span>
              ) : u.state === 'failed' ? (
                <span className="flex shrink-0 items-center gap-1 text-danger">
                  <CircleAlert className="size-4" aria-hidden /> Not uploaded
                </span>
              ) : u.state === 'waiting' ? (
                <span className="shrink-0 text-ink-secondary">Waiting</span>
              ) : (
                <span className="shrink-0 font-semibold tabular-nums">{u.percent}%</span>
              )}
            </div>
            {u.state === 'uploading' ? <UploadBar percent={u.percent} className="mt-1" /> : null}
            {u.message ? <p className="text-note text-ink-secondary">{u.message}</p> : null}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** What was just deleted or replaced, for as long as it can be taken back. */
export function UndoBar() {
  const { undo, undoNow } = useEditor()
  const { session } = useEditSession()
  const still = useSyncExternalStore(session.subscribe, () => undo?.still() ?? false)
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex justify-center lg:left-[17rem]"
    >
      {undo && still ? (
        <div className="pointer-events-auto flex max-w-lg items-center gap-4 rounded-card bg-field py-2 pl-4 pr-2 text-small text-field-ink shadow-float">
          <span className="min-w-0 truncate">{undo.message}</span>
          <button
            type="button"
            className="inline-flex h-control-sm shrink-0 items-center gap-2 rounded-control px-3 font-semibold hover:bg-field-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-field-ink"
            onClick={undoNow}
          >
            <Undo2 className="size-4" aria-hidden /> Undo
          </button>
        </div>
      ) : null}
    </div>
  )
}
