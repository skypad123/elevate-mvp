import type {
  AddClassFile,
  ClassFileView,
  ClassPlanView,
  SetPlanLessons,
  UpdateClassFile,
} from '@elevate/core'
import { ActionMenu, Button, Card, Dialog, Input, NativeSelect, useToast } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import {
  ArrowRightLeft,
  BookOpen,
  CircleMinus,
  FileText,
  Loader2,
  PencilLine,
  Plus,
  Trash2,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import {
  BEFORE,
  fileTitleFrom,
  moveChoices,
  movedFile,
  movedLessons,
  NONE,
  type PlanLesson,
  type PlanSet,
  planSets,
  type SetKey,
  unusedLessons,
} from '../lib/class-plan'
import { classRefusal, formatClassDate, formatTimes } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { fileProblem, sendMedia, uploadError } from '../lib/uploads'
import { pickFiles } from './add-item'
import { SortableList } from './sortable-list'

/** Every write answers with the plan as it is then, which the cache takes. */
export type MaterialActions = {
  saveLessons: (input: SetPlanLessons) => Promise<unknown>
  addFile: (input: AddClassFile) => Promise<unknown>
  updateFile: (fileId: string, input: UpdateClassFile) => Promise<unknown>
  removeFile: (fileId: string) => Promise<unknown>
}

export type MaterialParts = {
  sets: PlanSet[]
  /** The button that adds to a set; nothing for someone who may only look. */
  add: (set: PlanSet) => ReactNode
  /** What the set holds, or null when that is nothing. */
  items: (set: PlanSet) => ReactNode
  /** A change is being saved. */
  busy: boolean
}

/** What is being asked about one item; at most one at a time. */
type Asked =
  | { what: 'lessons'; set: PlanSet }
  | { what: 'move'; set: PlanSet; lesson: PlanLesson }
  | { what: 'file'; set: PlanSet; file: ClassFileView }
  | { what: 'remove'; file: ClassFileView }

/**
 * What goes with each session of a class, or of a class template: lessons of the linked courses
 * and files. Each change is saved as it is made.
 */
export function Material({
  plan,
  timeZone,
  manages,
  actions,
  what = 'class',
  layout,
}: {
  plan: ClassPlanView
  timeZone: string
  manages: boolean
  actions: MaterialActions
  what?: 'class' | 'template'
  /** Places the sets in a page of its own; without it they stand on a board. */
  layout?: (parts: MaterialParts) => ReactNode
}) {
  const { toast } = useToast()
  const { profileId } = useCurrentProfile()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState<{ key: SetKey; name: string; percent: number } | null>(
    null,
  )
  /** The order of a set's files while it is being saved. */
  const [order, setOrder] = useState<{ key: SetKey; ids: string[] } | null>(null)
  const sets = planSets(plan)
  const unused = unusedLessons(plan)
  const edits = manages && plan.editable
  const full = plan.filesCount >= plan.maxFiles

  async function run(action: () => Promise<unknown>, title: string): Promise<boolean> {
    setBusy(true)
    try {
      await action()
      return true
    } catch (error) {
      toast({
        tone: 'danger',
        title,
        // The sentences kept here are about a class; the API's own are about what was asked.
        description: what === 'class' ? classRefusal(error) : errorMessage(error),
      })
      return false
    } finally {
      setBusy(false)
    }
  }
  const put = (lessonIds: string[], to: SetKey) =>
    run(
      () => actions.saveLessons(movedLessons(plan, lessonIds, to)),
      'Could not change the lessons',
    )

  async function addFiles(set: PlanSet, files: File[]) {
    for (const file of files) {
      const refused = fileProblem('document', file)
      if (refused) {
        toast({ tone: 'danger', title: `Could not add ${file.name}`, description: refused })
        continue
      }
      const progress = (percent: number) => setSending({ key: set.key, name: file.name, percent })
      progress(0)
      try {
        const asset = await sendMedia(profileId)(
          file,
          'document',
          progress,
          new AbortController().signal,
        )
        await run(
          () =>
            actions.addFile({
              mediaAssetId: asset.id,
              blockId: set.blockId,
              title: fileTitleFrom(asset.filename),
            }),
          `Could not add ${file.name}`,
        )
      } catch (error) {
        toast({
          tone: 'danger',
          title: `Could not add ${file.name}`,
          description: uploadError(error),
        })
      }
    }
    setSending(null)
  }

  async function reorder(set: PlanSet, ids: string[]) {
    const move = movedFile(
      set.files.map((f) => f.id),
      ids,
    )
    if (!move) return
    setOrder({ key: set.key, ids })
    await run(
      () => actions.updateFile(move.id, { position: move.position }),
      'Could not change the file',
    )
    setOrder(null)
  }

  const add = (set: PlanSet) => (
    <ActionMenu
      label={`Add to ${set.label}`}
      trigger={
        <Button variant="ghost" size="sm" icon={Plus} disabled={busy || sending !== null}>
          Add
        </Button>
      }
      entries={[
        {
          key: 'lessons',
          label: 'Lessons',
          icon: BookOpen,
          disabled: unused.length === 0,
          detail:
            plan.courses.length === 0
              ? 'Link a course first.'
              : unused.length === 0
                ? `Every lesson is in this ${what} already.`
                : 'From the linked courses.',
          onSelect: () => setAsked({ what: 'lessons', set }),
        },
        {
          key: 'files',
          label: 'Files',
          icon: FileText,
          disabled: full,
          detail: full
            ? `This ${what} has ${plan.maxFiles} files, the most it can hold.`
            : 'PDF, up to 25 MB each.',
          onSelect: () =>
            pickFiles('document', (files) => void addFiles(set, files), { many: true }),
        },
      ]}
    />
  )

  const lessonRow = (set: PlanSet, lesson: PlanLesson) => {
    const { to, canRemove } = moveChoices(sets, set.key)
    return (
      <li key={lesson.id}>
        <Item
          icon={<BookOpen className="size-[18px] shrink-0 text-brand-fg" aria-hidden />}
          title={lesson.title}
          tag={plan.courses.length > 1 ? lesson.courseTitle : ''}
          menu={
            edits ? (
              <ActionMenu
                label={`Actions for ${lesson.title}`}
                entries={[
                  {
                    key: 'move',
                    label: 'Move',
                    icon: ArrowRightLeft,
                    disabled: busy || to.length === 0,
                    onSelect: () => setAsked({ what: 'move', set, lesson }),
                  },
                  {
                    key: 'out',
                    label: `Take out of this ${what}`,
                    icon: CircleMinus,
                    disabled: busy || !canRemove,
                    detail: canRemove ? undefined : 'Learners can open it already, so it stays.',
                    onSelect: () => void put([lesson.id], NONE),
                  },
                ]}
              />
            ) : null
          }
        />
      </li>
    )
  }

  const fileRow = (set: PlanSet, file: ClassFileView, handle: ReactNode) => (
    <Item
      handle={handle}
      icon={<FileText className="size-[18px] shrink-0 text-ink-secondary" aria-hidden />}
      title={file.title}
      tag="PDF"
      menu={
        manages ? (
          <ActionMenu
            label={`Actions for ${file.title}`}
            entries={[
              ...(edits
                ? [
                    {
                      key: 'edit',
                      label: 'Rename or move',
                      icon: PencilLine,
                      disabled: busy,
                      onSelect: () => setAsked({ what: 'file' as const, set, file }),
                    },
                  ]
                : []),
              {
                key: 'remove',
                label: 'Remove',
                icon: Trash2,
                danger: true,
                disabled: busy,
                onSelect: () => setAsked({ what: 'remove', file }),
              },
            ]}
          />
        ) : null
      }
    />
  )

  /** What a set holds, or null when that is nothing. */
  const items = (set: PlanSet): ReactNode => {
    const files =
      order?.key === set.key
        ? order.ids.flatMap((id) => set.files.find((f) => f.id === id) ?? [])
        : set.files
    if (set.lessons.length === 0 && files.length === 0 && sending?.key !== set.key) return null
    return (
      <div className="space-y-2">
        {set.lessons.length > 0 ? (
          <ul className="space-y-2">{set.lessons.map((l) => lessonRow(set, l))}</ul>
        ) : null}
        {files.length > 0 ? (
          <SortableList
            items={files}
            disabled={!edits || busy || files.length < 2}
            onReorder={(ids) => void reorder(set, ids)}
            renderItem={(file, handle) =>
              fileRow(set, file, edits && files.length > 1 ? handle : null)
            }
          />
        ) : null}
        {sending?.key === set.key ? (
          <p role="status" className="flex items-center gap-2 text-small text-ink-secondary">
            <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
            <span className="min-w-0 truncate">{sending.name}</span> {sending.percent}%
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <>
      {layout ? (
        layout({ sets, add: edits ? add : () => null, items, busy })
      ) : (
        // A board: the sets stand beside each other, so that the whole class can be seen at once.
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2 3xl:grid-cols-3 [&>*]:min-w-0">
          {sets.map((set) => (
            <Card as="section" key={set.key} aria-label={set.label}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-h3 text-ink">{set.label}</h2>
                  <p className="text-note text-ink-secondary">{caption(set, timeZone)}</p>
                </div>
                {edits ? add(set) : null}
              </div>
              {set.started && set.key !== BEFORE ? (
                <p className="mt-2 text-note text-ink-secondary">
                  Learners can open this now. What is in it can move only to another open set.
                </p>
              ) : null}
              <div className="mt-3">
                {items(set) ?? <p className="text-small text-ink-tertiary">Nothing yet.</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <AddLessonsDialog
        set={asked?.what === 'lessons' ? asked.set : null}
        unused={unused}
        busy={busy}
        onClose={() => setAsked(null)}
        onAdd={async (ids, set) => {
          if (await put(ids, set.key)) setAsked(null)
        }}
      />
      <MoveLessonDialog
        asked={asked?.what === 'move' ? asked : null}
        sets={sets}
        busy={busy}
        onClose={() => setAsked(null)}
        onMove={async (lesson, to) => {
          if (await put([lesson.id], to)) setAsked(null)
        }}
      />
      <FileDialog
        asked={asked?.what === 'file' ? asked : null}
        sets={sets}
        busy={busy}
        onClose={() => setAsked(null)}
        onSave={async (file, patch) => {
          if (await run(() => actions.updateFile(file.id, patch), 'Could not change the file'))
            setAsked(null)
        }}
      />
      <Dialog
        open={asked?.what === 'remove'}
        onOpenChange={(open) => !open && setAsked(null)}
        title={`Remove ${asked?.what === 'remove' ? asked.file.title : ''}?`}
        description={
          what === 'class'
            ? 'Learners cannot download it after that. The PDF stays among your organisation’s files.'
            : 'New classes no longer get it. The PDF stays among your organisation’s files.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Keep the file
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                if (asked?.what !== 'remove') return
                const { file } = asked
                if (await run(() => actions.removeFile(file.id), 'Could not remove the file'))
                  setAsked(null)
              }}
            >
              Remove
            </Button>
          </>
        }
      />
    </>
  )
}

/** When a set opens, under its name. */
function caption(set: PlanSet, timeZone: string): string {
  if (set.key === BEFORE)
    return 'Opens as soon as someone books, so they can read it and still withdraw.'
  if (!set.startsAt) return 'No date yet'
  return `${formatClassDate(set.startsAt, timeZone)}, ${formatTimes(set, timeZone)}`
}

function Item({
  handle,
  icon,
  title,
  tag,
  menu,
}: {
  handle?: ReactNode
  icon: ReactNode
  title: string
  tag: string
  menu: ReactNode
}) {
  return (
    <div className="flex min-h-control-md items-center gap-2.5 rounded-control border border-border bg-surface py-1.5 pl-3 pr-1.5">
      {handle}
      {icon}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 break-words text-small-strong text-ink">{title}</span>
        {tag ? (
          <span className="min-w-0 break-words text-note text-ink-secondary">{tag}</span>
        ) : null}
      </div>
      {menu}
    </div>
  )
}

function AddLessonsDialog({
  set,
  unused,
  busy,
  onClose,
  onAdd,
}: {
  set: PlanSet | null
  unused: ReturnType<typeof unusedLessons>
  busy: boolean
  onClose: () => void
  onAdd: (lessonIds: string[], set: PlanSet) => Promise<void>
}) {
  const [picked, setPicked] = useState<readonly string[]>([])
  const key = set?.key
  // biome-ignore lint/correctness/useExhaustiveDependencies: it starts afresh for each set
  useEffect(() => setPicked([]), [key])
  return (
    <Dialog
      open={set !== null}
      onOpenChange={(open) => !open && onClose()}
      title={`Add lessons to ${set?.label ?? ''}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            disabled={picked.length === 0}
            onClick={() => set && void onAdd([...picked], set)}
          >
            {picked.length <= 1 ? 'Add lesson' : `Add ${picked.length} lessons`}
          </Button>
        </>
      }
    >
      <div className="max-h-[50vh] space-y-5 overflow-y-auto">
        {unused.map((course) => (
          <fieldset key={course.courseId}>
            <legend className="mb-1 text-small-strong text-ink-secondary">{course.title}</legend>
            {course.lessons.map((lesson) => (
              <label
                key={lesson.id}
                className="flex cursor-pointer items-center gap-3 rounded-sm px-1 py-2 text-body text-ink hover:bg-surface-muted"
              >
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--brand)]"
                  checked={picked.includes(lesson.id)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked
                        ? [...picked, lesson.id]
                        : picked.filter((id) => id !== lesson.id),
                    )
                  }
                />
                <span className="min-w-0 break-words">{lesson.title}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </Dialog>
  )
}

function MoveLessonDialog({
  asked,
  sets,
  busy,
  onClose,
  onMove,
}: {
  asked: { set: PlanSet; lesson: PlanLesson } | null
  sets: PlanSet[]
  busy: boolean
  onClose: () => void
  onMove: (lesson: PlanLesson, to: SetKey) => Promise<void>
}) {
  const choices = asked ? moveChoices(sets, asked.set.key).to : []
  const [to, setTo] = useState<SetKey>('')
  const target = choices.some((c) => c.key === to) ? to : (choices[0]?.key ?? '')
  return (
    <Dialog
      open={asked !== null}
      onOpenChange={(open) => !open && onClose()}
      title={`Move ${asked?.lesson.title ?? ''}`}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (asked && target) void onMove(asked.lesson, target)
        }}
      >
        <SetSelect label="Move to" sets={choices} value={target} onChange={setTo} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!target}>
            Move
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function SetSelect({
  label,
  sets,
  value,
  onChange,
}: {
  label: string
  sets: PlanSet[]
  value: SetKey
  onChange: (key: SetKey) => void
}) {
  return (
    <NativeSelect
      label={label}
      value={value}
      disabled={sets.length < 2}
      onChange={(e) => onChange(e.target.value)}
    >
      {sets.map((set) => (
        <option key={set.key} value={set.key}>
          {set.label}
        </option>
      ))}
    </NativeSelect>
  )
}

function FileDialog({
  asked,
  sets,
  busy,
  onClose,
  onSave,
}: {
  asked: { set: PlanSet; file: ClassFileView } | null
  sets: PlanSet[]
  busy: boolean
  onClose: () => void
  onSave: (file: ClassFileView, patch: UpdateClassFile) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState<SetKey>(BEFORE)
  const fileTitle = asked?.file.title ?? ''
  const from = asked?.set.key ?? BEFORE
  useEffect(() => {
    setTitle(fileTitle)
    setTarget(from)
  }, [fileTitle, from])
  const choices = asked ? [asked.set, ...moveChoices(sets, from).to] : []
  const ordered = sets.filter((s) => choices.some((c) => c.key === s.key))
  const patch: UpdateClassFile = {
    ...(title.trim() !== fileTitle ? { title: title.trim() } : {}),
    ...(target !== from ? { blockId: target === BEFORE ? null : target } : {}),
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (asked) void onSave(asked.file, patch)
  }
  return (
    <Dialog
      open={asked !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Rename or move the file"
    >
      <form onSubmit={submit} className="space-y-4">
        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
        />
        <SetSelect label="Goes with" sets={ordered} value={target} onChange={setTarget} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            loading={busy}
            disabled={!title.trim() || Object.keys(patch).length === 0}
          >
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
