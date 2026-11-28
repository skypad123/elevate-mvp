import type { ClassFileView } from '@elevate/core'
import { Button, Dialog, Input, MediaUploader, NativeSelect, useToast } from '@elevate/web-ui'
import { FileText } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api'
import { fileChoices, fileTitleFrom, movedFile, type PlanSet, type SetKey } from '../lib/class-plan'
import { classRefusal, useClassActions } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { SortableList } from './sortable-list'

/**
 * The files of one set of a class's plan, and the uploader that adds a PDF to it
 * (docs/designs/scheduled-classes-materials.md, entry 6.5). Every file action answers the whole
 * plan view, which the cache takes; the plan page's unsaved lesson changes are not touched.
 */
export function ClassFiles({
  classId,
  set,
  sets,
  manages,
  cancelled,
  total,
  max,
}: {
  classId: string
  set: PlanSet
  sets: PlanSet[]
  manages: boolean
  cancelled: boolean
  /** `plan.filesCount`. */
  total: number
  /** `plan.maxFiles`. */
  max: number
}) {
  const actions = useClassActions()
  const { toast } = useToast()
  const { profileId } = useCurrentProfile()
  const [busy, setBusy] = useState(false)
  /** The order shown while a reorder is being saved; null shows `set.files`. */
  const [order, setOrder] = useState<string[] | null>(null)
  const [editing, setEditing] = useState<ClassFileView | null>(null)
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState<SetKey>(set.key)
  const [removing, setRemoving] = useState<ClassFileView | null>(null)

  const byId = new Map(set.files.map((f) => [f.id, f]))
  const files = order
    ? order.map((id) => byId.get(id)).filter((f): f is ClassFileView => f !== undefined)
    : set.files
  const choices = fileChoices(sets, set.key)
  const labelOf = (key: SetKey) => sets.find((s) => s.key === key)?.label ?? key

  async function reorder(ids: string[]) {
    const move = movedFile(
      set.files.map((f) => f.id),
      ids,
    )
    if (!move) return
    setOrder(ids)
    setBusy(true)
    try {
      await actions.updateClassFile(classId, move.id, { position: move.position })
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the file',
        description: classRefusal(error),
      })
    } finally {
      setOrder(null)
      setBusy(false)
    }
  }

  function openEdit(file: ClassFileView) {
    setTitle(file.title)
    setTarget(set.key)
    setEditing(file)
  }

  const trimmed = title.trim()
  const titleChanged = editing !== null && trimmed !== editing.title
  const setChanged = target !== set.key

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing || !trimmed || (!titleChanged && !setChanged)) return
    const blockId = sets.find((s) => s.key === target)?.blockId ?? null
    setBusy(true)
    try {
      await actions.updateClassFile(classId, editing.id, {
        ...(titleChanged ? { title: trimmed } : {}),
        ...(setChanged ? { blockId } : {}),
      })
      toast({ tone: 'success', title: 'File saved' })
      setEditing(null)
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the file',
        description: classRefusal(error),
      })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!removing) return
    setBusy(true)
    try {
      await actions.removeClassFile(classId, removing.id)
      toast({ tone: 'success', title: 'File removed' })
      setRemoving(null)
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not remove the file',
        description: classRefusal(error),
      })
    } finally {
      setBusy(false)
    }
  }

  async function add(assetId: string, filename: string) {
    try {
      await actions.addClassFile(classId, {
        mediaAssetId: assetId,
        blockId: set.blockId,
        title: fileTitleFrom(filename),
      })
      toast({ tone: 'success', title: 'File added' })
    } catch (error) {
      toast({ tone: 'danger', title: 'Could not add the file', description: classRefusal(error) })
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <h4 className="text-small-strong font-semibold text-ink-secondary">Files</h4>
      {files.length === 0 ? (
        <p className="text-small text-ink-tertiary">No files in this set.</p>
      ) : (
        <SortableList
          items={files}
          disabled={!(manages && !cancelled && !busy) || set.files.length < 2}
          onReorder={(ids) => void reorder(ids)}
          renderItem={(file, handle) => (
            <div className="flex items-center gap-2 rounded-control border border-border bg-surface px-2 py-1.5">
              {handle}
              <FileText className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-small text-ink">{file.title}</span>
              {manages ? (
                <>
                  {cancelled ? null : (
                    <Button variant="ghost" size="sm" onClick={() => openEdit(file)}>
                      Edit
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setRemoving(file)}>
                    Remove
                  </Button>
                </>
              ) : null}
            </div>
          )}
        />
      )}

      {manages && !cancelled ? (
        total < max ? (
          <MediaUploader
            api={api}
            profileId={profileId}
            kind="document"
            value={null}
            label="Add a file"
            hint="PDF, up to 25 MB."
            onChange={(asset) => {
              if (!asset) return
              void add(asset.id, asset.filename)
            }}
          />
        ) : (
          <p className="text-small text-ink-secondary">
            This class has {max} files, the most a class can hold.
          </p>
        )
      ) : null}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={`Edit ${editing?.title ?? ''}`}
      >
        <form onSubmit={saveEdit} className="space-y-4">
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
          <NativeSelect
            label="Set"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            disabled={choices.length === 1}
            hint={
              choices.length === 1
                ? 'Learners can already open this set. The file can move only to another set that is already open, and there is none.'
                : undefined
            }
          >
            {choices.map((key) => (
              <option key={key} value={key}>
                {labelOf(key)}
              </option>
            ))}
          </NativeSelect>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={busy}
              disabled={!trimmed || (!titleChanged && !setChanged)}
            >
              Save
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.title ?? ''}?`}
        description="The file is taken off this class, and learners cannot download it after that. The PDF itself stays in your profile’s media, where your profile’s members and Elevate Support can still open it."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Keep the file
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void remove()}>
              Remove
            </Button>
          </>
        }
      />
    </div>
  )
}
