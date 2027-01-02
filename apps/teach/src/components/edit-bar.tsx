import type { CourseView } from '@elevate/core'
import { Button, cn, Dialog, formatDate } from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { Lock, PencilLine, TriangleAlert } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCurrentProfile } from '../lib/profile'
import { useEditSession, useStartEditing } from '../lib/use-edit-session'
import { isDraft } from '../lib/versions'

const at = (iso: string) => formatDate(iso, { hour: 'numeric', minute: '2-digit' })

/** Above a draft's tabs: who is editing it, and the way to start, take over and finish (ADR 022). */
export function EditBar({ course }: { course: CourseView }) {
  const { can } = useCurrentProfile()
  const { user } = usePortalAuth()
  const { session, state } = useEditSession()
  const start = useStartEditing(course.id)
  const [asking, setAsking] = useState(false)
  const { lock } = course
  const starting = state.phase === 'starting'
  const stuck = state.uploading || state.unsaved.length > 0

  if (state.phase === 'lost')
    return (
      <Bar
        warning
        icon={<TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />}
        title={`${state.holder ?? 'Someone else'} took over.`}
        actions={
          <Button size="sm" onClick={() => void session.close()}>
            Show the current draft
          </Button>
        }
      >
        Changes you made since your last save were not saved. They are still on this page, so copy
        what you need before you go on.
      </Bar>
    )
  if (!isDraft(course)) return null
  if (state.phase === 'editing' || state.phase === 'stopping')
    return (
      <Bar
        warning={stuck}
        icon={<PencilLine className="size-4 shrink-0" aria-hidden />}
        title="You are editing."
        actions={
          <>
            {stuck ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void session.stop({ dropUnsaved: true })}
              >
                Finish without saving
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              loading={state.phase === 'stopping'}
              onClick={() => void session.stop()}
            >
              Done editing
            </Button>
          </>
        }
      >
        {state.uploading ? 'A file is still uploading. Wait for it before you finish. ' : null}
        {state.unsaved.length > 0
          ? `Not saved: ${state.unsaved.join(', ')}. Check for an empty or invalid field, and your connection.`
          : null}
        {stuck
          ? null
          : 'Your changes save by themselves. Others can read the draft, and edit it when you are done.'}
      </Bar>
    )
  if (!lock)
    return (
      <Bar
        icon={<Lock className="size-4 shrink-0" aria-hidden />}
        title={state.idled ? 'You stopped editing.' : 'You are reading this draft.'}
        actions={
          can('course.editDraft') ? (
            <Button size="sm" icon={PencilLine} loading={starting} onClick={() => void start()}>
              Start editing
            </Button>
          ) : null
        }
      >
        {state.idled
          ? 'Nothing had changed for 10 minutes, so others can edit it now. Your changes are saved.'
          : 'One person edits at a time.'}
      </Bar>
    )
  const mine = lock.userId === user?.id
  const saved = lock.lastSavedAt ? `Last saved at ${at(lock.lastSavedAt)}.` : 'Nothing saved yet.'
  const mayTake = can('course.editDraft') && (mine || can('course.publish'))
  return (
    <>
      <Bar
        icon={<Lock className="size-4 shrink-0" aria-hidden />}
        title={mine ? 'You are editing in another tab.' : `${lock.name} is editing.`}
        actions={
          mayTake ? (
            <Button
              size="sm"
              variant="secondary"
              loading={starting}
              onClick={() => setAsking(true)}
            >
              {mine ? 'Edit here instead' : 'Take over'}
            </Button>
          ) : null
        }
      >
        {saved} This page follows the draft as it is saved.
      </Bar>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={mine ? 'Edit in this tab instead?' : `Take over from ${lock.name}?`}
        description={`Changes ${mine ? 'in the other tab' : `${lock.name} made`} since the last save will be lost. ${saved}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setAsking(false)
                void start(lock.userId)
              }}
            >
              {mine ? 'Edit here' : 'Take over'}
            </Button>
          </>
        }
      />
    </>
  )
}

function Bar({
  icon,
  title,
  children,
  actions,
  warning,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  actions: ReactNode
  warning?: boolean
}) {
  return (
    <div
      className={cn(
        'mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-small text-ink',
        warning ? 'border-warning bg-warning-tint' : 'border-border-strong bg-surface-muted',
      )}
    >
      <p role="status" className="flex min-w-0 flex-1 basis-64 items-start gap-2">
        <span className="mt-0.5">{icon}</span>
        <span>
          <strong className="font-semibold">{title}</strong> {children}
        </span>
      </p>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
