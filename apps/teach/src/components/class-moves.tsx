import type { ClassDetail, ClassSummary } from '@elevate/core'
import { type ActionEntry, Button, Dialog, Skeleton, useToast } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { Ban, ExternalLink, LayoutTemplate, Link2, Pause, Play, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { classState } from '../lib/class-state'
import { classRefusal, useClass, useClassActions, useSeats } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { SaveAsTemplateDialog } from './class-templates'
import { LinkCoursesDialog } from './link-courses'
import { CancelClassDialog } from './seat-dialogs'

type Asked = { move: 'hold' | 'courses' | 'template' | 'cancel' | 'delete'; of: ClassSummary }

/** Where the class is on the organisation's course site, while it is there. */
export function useClassPage(): (c: ClassSummary) => string | null {
  const { profile } = useCurrentProfile()
  return (c) => {
    const state = classState(c, Date.now())
    const shown = state === 'on_sale' || state === 'full'
    return shown && profile?.siteUrl ? `${profile.siteUrl}/classes/${c.id}` : null
  }
}

/** Saves the courses a class is linked to, and says why when it cannot. */
export function useSaveCourses(classId: string) {
  const actions = useClassActions()
  const { toast } = useToast()
  return async (courseIds: string[]): Promise<boolean> => {
    try {
      await actions.setCourses(classId, courseIds)
      toast({ tone: 'success', title: 'Courses saved' })
      return true
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the courses',
        description: classRefusal(error),
      })
      return false
    }
  }
}

/**
 * What can be done with a class from where it is, for the list's rows and for the class's page.
 * Render `dialog` once on the page.
 */
export function useClassMoves(after?: (move: 'delete') => void) {
  const { can } = useCurrentProfile()
  const actions = useClassActions()
  const pageOf = useClassPage()
  const { toast } = useToast()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [busy, setBusy] = useState(false)
  const close = () => setAsked(null)

  async function run(action: () => Promise<unknown>, done: string, failed: string) {
    setBusy(true)
    try {
      await action()
      toast({ tone: 'success', title: done })
      close()
      return true
    } catch (error) {
      toast({ tone: 'danger', title: failed, description: errorMessage(error) })
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    /** In the order a menu shows them. `own`: the class's page has this one as a button already. */
    entriesOf(of: ClassSummary, { own = false } = {}): ActionEntry[] {
      const state = classState(of, Date.now())
      const ask = (move: Asked['move']) => () => setAsked({ move, of })
      const page = own ? null : pageOf(of)
      const manages = can('class.manage') && of.viewerRuns
      const over = state === 'ended' || state === 'cancelled'
      const entries: ActionEntry[] = []
      if (manages && !over) {
        if (of.onHold)
          entries.push({
            key: 'resume',
            label: 'Take bookings again',
            icon: Play,
            detail: 'Puts it back on your course site.',
            onSelect: () =>
              void run(
                () => actions.setOnHold(of.id, false),
                'Taking bookings again',
                'Could not reopen the class',
              ),
          })
        else if (of.status === 'published' && state !== 'under_way')
          entries.push({
            key: 'hold',
            label: 'Put on hold',
            icon: Pause,
            detail: 'No new bookings. People with a seat keep it.',
            onSelect: ask('hold'),
          })
        entries.push({
          key: 'courses',
          label: 'Link courses',
          icon: Link2,
          detail: 'Use their lessons in this class.',
          onSelect: ask('courses'),
        })
      }
      // One that is over too: the next one is often planned from it.
      if (manages)
        entries.push({
          key: 'template',
          label: 'Save as a template',
          icon: LayoutTemplate,
          detail: 'Start the next one from it.',
          onSelect: ask('template'),
        })
      if (page)
        entries.push({
          key: 'view',
          label: 'View class page',
          icon: ExternalLink,
          detail: 'Opens your course site.',
          href: page,
        })
      if (manages && of.status === 'published' && !over)
        entries.push({
          key: 'cancel',
          label: 'Cancel class',
          icon: Ban,
          danger: true,
          detail: 'Refunds the people with a seat.',
          onSelect: ask('cancel'),
        })
      if (manages && of.status === 'draft')
        entries.push({
          key: 'delete',
          label: 'Delete draft',
          icon: Trash2,
          danger: true,
          detail: 'This cannot be undone.',
          onSelect: ask('delete'),
        })
      return entries
    },
    dialog: (
      <>
        <Dialog
          open={asked?.move === 'hold'}
          onOpenChange={(open) => !open && close()}
          title="Put this class on hold?"
          description={
            <>
              <strong className="block font-semibold text-ink">{asked?.of.name}</strong>
              Use this when you are not taking bookings for now.
            </>
          }
          footer={
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                loading={busy}
                onClick={() =>
                  asked &&
                  void run(
                    () => actions.setOnHold(asked.of.id, true),
                    'Class put on hold',
                    'Could not put the class on hold',
                  )
                }
              >
                Put on hold
              </Button>
            </>
          }
        >
          <ul className="list-disc space-y-2 pl-5 text-small text-ink-secondary">
            <li>It leaves your course site, and nobody new can book until you reopen it.</li>
            <li>Everyone with a seat keeps it, and the class goes ahead on its dates.</li>
          </ul>
        </Dialog>
        <Dialog
          open={asked?.move === 'delete'}
          onOpenChange={(open) => !open && close()}
          title={`Delete ${asked?.of.name ?? ''}?`}
          description="The draft and its sessions are deleted. This cannot be undone."
          footer={
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={busy}
                onClick={async () => {
                  if (!asked) return
                  const { id } = asked.of
                  if (
                    await run(
                      () => actions.remove(id),
                      'Draft class deleted',
                      'Could not delete the class',
                    )
                  )
                    after?.('delete')
                }}
              >
                Delete
              </Button>
            </>
          }
        />
        {asked?.move === 'courses' || asked?.move === 'template' || asked?.move === 'cancel' ? (
          <WithDetail of={asked.of} onClose={close}>
            {(detail) =>
              asked.move === 'courses' ? (
                <LinkOne detail={detail} onClose={close} />
              ) : asked.move === 'template' ? (
                <SaveAsTemplateDialog detail={detail} onClose={close} />
              ) : (
                <CancelOne detail={detail} onClose={close} />
              )
            }
          </WithDetail>
        ) : null}
      </>
    ),
  }
}

/** A row of the list does not have all that these dialogs need, so the class is read first. */
function WithDetail({
  of,
  onClose,
  children,
}: {
  of: ClassSummary
  onClose: () => void
  children: (detail: ClassDetail) => ReactNode
}) {
  const query = useClass(of.id)
  if (query.data) return children(query.data)
  return <Waiting title={of.name} error={query.error} onClose={onClose} />
}

function Waiting({
  title,
  error,
  onClose,
}: {
  title: string
  error: unknown
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title}>
      {error ? (
        <p className="text-small text-danger">{errorMessage(error)}</p>
      ) : (
        <Skeleton className="h-40 w-full" />
      )}
    </Dialog>
  )
}

function LinkOne({ detail, onClose }: { detail: ClassDetail; onClose: () => void }) {
  const save = useSaveCourses(detail.id)
  return (
    <LinkCoursesDialog
      open
      onOpenChange={(open) => !open && onClose()}
      linked={detail.courses}
      onSave={save}
    />
  )
}

function CancelOne({ detail, onClose }: { detail: ClassDetail; onClose: () => void }) {
  const seats = useSeats(detail.id)
  // Who is refunded is worked out from the seats, so nothing is asked before they are here.
  if (!seats.data)
    return <Waiting title={`Cancel ${detail.name}?`} error={seats.error} onClose={onClose} />
  return (
    <CancelClassDialog
      detail={detail}
      seats={seats.data}
      open
      onOpenChange={(open) => !open && onClose()}
    />
  )
}
