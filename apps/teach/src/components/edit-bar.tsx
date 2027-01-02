import type { CourseView } from '@elevate/core'
import { Button, Dialog, formatDate } from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { Lock, PencilLine, TriangleAlert } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCurrentProfile } from '../lib/profile'
import { useEditSession, useStartEditing } from '../lib/use-edit-session'
import { isDraft } from '../lib/versions'

const at = (iso: string) => formatDate(iso, { hour: 'numeric', minute: '2-digit' })

/**
 * The top of a draft, in one line: `heading` names it, then who is editing it, and the way to start,
 * take over and finish (ADR 022). What needs more words than that has a line of its own below.
 */
export function EditBar({
  course,
  heading,
  saved,
  actions,
}: {
  course: CourseView
  heading?: ReactNode
  /** When it last saved, for the person who edits. */
  saved?: ReactNode
  /** Buttons that are there whoever edits. */
  actions?: ReactNode
}) {
  const { can } = useCurrentProfile()
  const { user } = usePortalAuth()
  const { session, state } = useEditSession()
  const start = useStartEditing(course.id)
  const [asking, setAsking] = useState(false)
  const { lock } = course
  const starting = state.phase === 'starting'
  const stuck = state.uploading || state.unsaved.length > 0
  const bar = { heading, actions }

  if (state.phase === 'lost')
    return (
      <Bar
        {...bar}
        status={`${state.holder ?? 'Someone else'} took over.`}
        warning="Changes you made since your last save were not saved. They are still on this page, so copy what you need before you go on."
        button={
          <Button size="sm" onClick={() => void session.close()}>
            Show the current draft
          </Button>
        }
      />
    )
  if (!isDraft(course)) return <Bar {...bar} />
  if (state.phase === 'editing' || state.phase === 'stopping')
    return (
      <Bar
        {...bar}
        status={<>You are editing{saved}</>}
        warning={
          stuck ? (
            <>
              {state.uploading
                ? 'A file is still uploading. Wait for it before you finish. '
                : null}
              {state.unsaved.length > 0
                ? `Not saved: ${state.unsaved.join(', ')}. Check for an empty or invalid field, and your connection.`
                : null}
            </>
          ) : null
        }
        button={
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
      />
    )
  if (!lock)
    return (
      <Bar
        {...bar}
        locked
        status={state.idled ? 'You stopped editing.' : 'You are reading this draft.'}
        note={
          state.idled
            ? 'Nothing had changed for 10 minutes, so others can edit it now. Your changes are saved.'
            : null
        }
        button={
          can('course.editDraft') ? (
            <Button size="sm" icon={PencilLine} loading={starting} onClick={() => void start()}>
              Start editing
            </Button>
          ) : null
        }
      />
    )
  const mine = lock.userId === user?.id
  const last = lock.lastSavedAt ? `Last saved at ${at(lock.lastSavedAt)}.` : 'Nothing saved yet.'
  const mayTake = can('course.editDraft') && (mine || can('course.publish'))
  return (
    <>
      <Bar
        {...bar}
        locked
        status={mine ? 'You are editing in another tab.' : `${lock.name} is editing.`}
        note={`${last} This page follows the draft as it is saved.`}
        button={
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
      />
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={mine ? 'Edit in this tab instead?' : `Take over from ${lock.name}?`}
        description={`Changes ${mine ? 'in the other tab' : `${lock.name} made`} since the last save will be lost. ${last}`}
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
  heading,
  actions,
  status,
  locked,
  note,
  warning,
  button,
}: {
  heading?: ReactNode
  actions?: ReactNode
  status?: ReactNode
  /** Someone who reads sees a lock before the status. */
  locked?: boolean
  note?: ReactNode
  warning?: ReactNode
  button?: ReactNode
}) {
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-x-3 gap-y-1">
          {heading}
          {status ? (
            <p
              role="status"
              className="flex items-center gap-1.5 text-small text-ink-secondary max-sm:basis-full"
            >
              {locked ? <Lock className="size-4 shrink-0" aria-hidden /> : null}
              <span>{status}</span>
            </p>
          ) : null}
        </div>
        {actions || button ? (
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {button}
          </div>
        ) : null}
      </div>
      {note ? <p className="max-w-reading text-small text-ink-secondary">{note}</p> : null}
      {warning ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-card border border-warning bg-warning-tint px-4 py-3 text-small text-ink"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>{warning}</span>
        </p>
      ) : null}
    </div>
  )
}
