import type { ClassDetail } from '@elevate/core'
import {
  Button,
  Card,
  CardHeader,
  Dialog,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import {
  classRefusal,
  formatClassInstant,
  useClassActions,
  useJoiningDetails,
} from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'

/** The test the API's schema makes of a joining link's start, in any case of letters. */
const linkIsHttps = (value: string) => value.trim().toLowerCase().startsWith('https://')

/**
 * A remote class's joining link and note (docs/designs/scheduled-classes-materials.md, entry
 * 6.8). Whoever runs the class and the assigned instructor read them; whoever runs it sets
 * them. Once saved they can be replaced but not removed.
 */
export function JoiningDetailsCard({ detail }: { detail: ClassDetail }) {
  const { can } = useCurrentProfile()
  const manages = can('class.manage') && detail.viewerRuns
  const canRead = manages || detail.viewerIsInstructor
  const cancelled = detail.status === 'cancelled'
  // Staff never call the route, which answers them 403.
  const query = useJoiningDetails(detail.id, canRead && detail.joiningDetailsSet)
  const [open, setOpen] = useState(false)

  const label = detail.joiningDetailsSet ? 'Change joining details' : 'Add joining details'

  let body: ReactNode
  if (!detail.joiningDetailsSet) {
    body = <p className="text-small text-ink-secondary">No joining details yet.</p>
  } else if (!canRead) {
    body = (
      <p className="text-small text-ink-secondary">
        Joining details are set. Only the instructor and those who run the class can see them.
      </p>
    )
  } else if (query.isPending) {
    body = <Skeleton className="h-16 w-full" />
  } else if (query.isError) {
    body = (
      <div className="space-y-2">
        <p className="text-small text-danger">
          Could not load the joining details. {errorMessage(query.error)}
        </p>
        <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    )
  } else if (query.data === null) {
    body = <p className="text-small text-ink-secondary">No joining details yet.</p>
  } else {
    const joining = query.data
    body = (
      <div className="space-y-2 text-small">
        <a
          href={joining.url}
          target="_blank"
          rel="noreferrer"
          className="break-all font-semibold text-brand-fg hover:underline"
        >
          {joining.url}
        </a>
        {joining.note ? <p className="whitespace-pre-line text-ink">{joining.note}</p> : null}
        <p className="text-note text-ink-tertiary">
          Last changed {formatClassInstant(joining.updatedAt, detail.timeZone)}
          {joining.updatedByName ? ` by ${joining.updatedByName}` : ''}
        </p>
      </div>
    )
  }

  return (
    <Card as="section">
      <CardHeader title="Joining details" />
      {body}
      {manages && !cancelled ? (
        <div className="mt-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={detail.joiningDetailsSet && !query.data}
            onClick={() => setOpen(true)}
          >
            {label}
          </Button>
        </div>
      ) : null}
      {manages && !cancelled ? (
        <JoiningDetailsDialog
          detail={detail}
          title={label}
          current={query.data ?? null}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
    </Card>
  )
}

function JoiningDetailsDialog({
  detail,
  title,
  current,
  open,
  onOpenChange,
}: {
  detail: ClassDetail
  title: string
  current: { url: string; note: string | null } | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const actions = useClassActions()
  const { toast } = useToast()
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const currentUrl = current?.url ?? ''
  const currentNote = current?.note ?? ''
  useEffect(() => {
    if (open) {
      setUrl(currentUrl)
      setNote(currentNote)
      setTried(false)
    }
  }, [open, currentUrl, currentNote])

  const linkError = tried && !linkIsHttps(url) ? 'The link must start with https://' : undefined

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!linkIsHttps(url)) return
    const trimmedNote = note.trim()
    setBusy(true)
    try {
      await actions.setJoiningDetails(detail.id, {
        url: url.trim(),
        ...(trimmedNote ? { note: trimmedNote } : {}),
      })
      toast({ tone: 'success', title: 'Joining details saved' })
      onOpenChange(false)
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not save the joining details',
        description: classRefusal(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        detail.status === 'published'
          ? 'Once saved, joining details can be replaced but not removed. Learners with a seat are emailed that the joining details changed. The link is never in the email; they open it from their class page.'
          : 'Once saved, joining details can be replaced but not removed.'
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input
          type="url"
          label="Link"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          maxLength={2048}
          placeholder="https://"
          error={linkError}
          required
        />
        <Textarea
          label="Note"
          hint="Shown to learners with a seat, under the link. For example, a meeting passcode."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          rows={3}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
