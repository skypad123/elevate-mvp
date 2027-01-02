import type { ArtefactView, ChangedItem, CourseView, LessonView, RichTextDoc } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  cn,
  Dialog,
  EmptyState,
  Input,
  MediaUploader,
  RichTextEditor,
  statusLabel,
  statusTone,
  Textarea,
} from '@elevate/web-ui'
import { FileAudio, FileText, Film, HelpCircle, type LucideIcon, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { type CourseActions, stableId, uploadInlineImage, useCourseActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditorKey, useTextFlush, useUnsaved, useUploadHold } from '../lib/use-edit-session'
import { QuizEditor } from './quiz-editor'
import { SortableList } from './sortable-list'

const ARTEFACT_META: Record<
  ArtefactView['type'],
  { icon: LucideIcon; label: string; defaultTitle: string }
> = {
  video: { icon: Film, label: 'Video', defaultTitle: 'New video' },
  audio: { icon: FileAudio, label: 'Audio', defaultTitle: 'New audio' },
  text: { icon: FileText, label: 'Text', defaultTitle: 'New reading' },
  quiz: { icon: HelpCircle, label: 'Quiz', defaultTitle: 'Quick check' },
}

/** A pane that keeps its place while the editor scrolls, and scrolls by itself when it is long. */
const pane = 'lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto'

/** What the draft adds and changes, on an item and on a lesson, which has the changes `inside` it. */
function Mark({
  id,
  inside = [],
  changes,
}: {
  id: string
  inside?: ArtefactView[]
  changes: CourseView['changes']
}) {
  if (!changes) return null
  const holds = (items: ChangedItem[], it: string) => items.some((item) => item.id === it)
  return holds(changes.added, id) ? (
    <Badge tone="brand">New</Badge>
  ) : holds(changes.changed, id) ||
    inside.some((a) => holds([...changes.added, ...changes.changed], a.id)) ? (
    <Badge tone="brand">Changed</Badge>
  ) : null
}

export function CurriculumEditor({ course, locked }: { course: CourseView; locked: boolean }) {
  const actions = useCourseActions(course.id)
  const { track } = useSaveTracker()
  // What is selected is remembered by `stableId`, not by `id`: opening a draft swaps every item for
  // its copy, and the selection has to survive that.
  const firstLesson = course.lessons[0]
  const [lessonKey, setLessonKey] = useState<string | null>(
    firstLesson ? stableId(firstLesson) : null,
  )
  const [artefactKey, setArtefactKey] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{
    kind: 'lesson' | 'artefact'
    id: string
    key: string
    title: string
  } | null>(null)

  useEffect(() => {
    if (lessonKey && !course.lessons.some((l) => stableId(l) === lessonKey)) {
      const first = course.lessons[0]
      setLessonKey(first ? stableId(first) : null)
    }
  }, [course.lessons, lessonKey])
  const lesson = course.lessons.find((l) => stableId(l) === lessonKey) ?? null
  const artefact = lesson?.artefacts.find((a) => stableId(a) === artefactKey) ?? null
  const lessonFieldsKey = useEditorKey(lesson ? stableId(lesson) : 'none', lesson)
  const artefactEditorKey = useEditorKey(artefact ? stableId(artefact) : 'none', artefact)

  const addLesson = async () => {
    const next = await track(actions.addLesson(`Lesson ${course.lessons.length + 1}`))
    const created = next.lessons.at(-1)
    if (created) {
      setLessonKey(stableId(created))
      setArtefactKey(null)
    }
  }
  const addArtefact = async (type: ArtefactView['type']) => {
    if (!lesson) return
    const next = await track(actions.addArtefact(lesson.id, type, ARTEFACT_META[type].defaultTitle))
    const created = next.lessons.find((l) => stableId(l) === stableId(lesson))?.artefacts.at(-1)
    if (created) setArtefactKey(stableId(created))
  }
  const remove = async () => {
    if (!confirm) return
    if (confirm.kind === 'lesson') {
      await track(actions.deleteLesson(confirm.id))
      if (lessonKey === confirm.key) setLessonKey(null)
    } else {
      await track(actions.deleteArtefact(confirm.id))
      if (artefactKey === confirm.key) setArtefactKey(null)
    }
    setConfirm(null)
  }

  return (
    // Lessons and timeline stay in view beside a long item, and everything a wider window adds goes
    // to the editor.
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)_minmax(0,1.35fr)] 2xl:grid-cols-[300px_minmax(0,25rem)_minmax(0,1fr)] 3xl:grid-cols-[340px_minmax(0,29rem)_minmax(0,1fr)]">
      {/* lessons */}
      <Card padded={false} className={cn('flex flex-col', pane)}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-small-strong text-ink">Lessons</h2>
          {locked ? null : (
            <Button size="sm" variant="ghost" icon={Plus} onClick={addLesson}>
              Add
            </Button>
          )}
        </div>
        <div className="p-2">
          {course.lessons.length === 0 ? (
            <p className="p-3 text-small text-ink-tertiary">
              {locked
                ? 'No lessons.'
                : 'Add your first lesson. Each lesson is an ordered set of videos, readings and quizzes.'}
            </p>
          ) : (
            <SortableList
              items={course.lessons}
              disabled={locked}
              onReorder={(ids) => void track(actions.reorderLessons(ids))}
              renderItem={(l, handle) => (
                <div
                  className={cn(
                    'group flex items-center gap-1 rounded-control border px-1 py-1.5 transition-colors',
                    stableId(l) === lessonKey
                      ? 'border-brand bg-brand-tint/50'
                      : 'border-transparent hover:bg-surface-muted',
                  )}
                >
                  {handle}
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setLessonKey(stableId(l))
                      setArtefactKey(null)
                    }}
                  >
                    <p className="truncate text-small font-semibold text-ink">{l.title}</p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-note text-ink-tertiary">
                      <span>
                        {l.artefacts.length} item{l.artefacts.length === 1 ? '' : 's'}
                        {l.prerequisiteIds.length
                          ? ` · ${l.prerequisiteIds.length} prerequisite${l.prerequisiteIds.length === 1 ? '' : 's'}`
                          : ''}
                      </span>
                      <Mark id={l.id} inside={l.artefacts} changes={course.changes} />
                    </p>
                  </button>
                  {/* What is published stays, until a new major version leaves it out (ADR 023). */}
                  {locked || l.sourceId ? null : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 opacity-0 group-hover:opacity-100 focus:opacity-100"
                      aria-label="Delete lesson"
                      onClick={() =>
                        setConfirm({ kind: 'lesson', id: l.id, key: stableId(l), title: l.title })
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              )}
            />
          )}
        </div>
      </Card>

      {/* artefact timeline */}
      <Card padded={false} className={cn('flex min-w-0 flex-col', pane)}>
        {lesson ? (
          <>
            <div className="space-y-3 border-b border-border p-4">
              <LessonFields
                key={lessonFieldsKey}
                lesson={lesson}
                actions={actions}
                locked={locked}
              />
            </div>
            <div className="flex-1 p-3">
              <p className="mb-2 px-1 text-eyebrow text-ink-secondary">Timeline</p>
              {lesson.artefacts.length === 0 ? (
                <p className="px-1 pb-3 text-small text-ink-tertiary">
                  {locked
                    ? 'No items.'
                    : 'Nothing here yet. Add a video, a reading or a quiz below.'}
                </p>
              ) : (
                <SortableList
                  items={lesson.artefacts}
                  disabled={locked}
                  onReorder={(ids) => void track(actions.reorderArtefacts(lesson.id, ids))}
                  renderItem={(a, handle) => {
                    const Icon = ARTEFACT_META[a.type].icon
                    return (
                      <div
                        className={cn(
                          'group flex items-center gap-1 rounded-control border px-1 py-1.5',
                          stableId(a) === artefactKey
                            ? 'border-brand bg-brand-tint/50'
                            : 'border-transparent hover:bg-surface-muted',
                        )}
                      >
                        {handle}
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          onClick={() => setArtefactKey(stableId(a))}
                        >
                          <Icon className="size-4 shrink-0 text-brand-fg" />
                          <span className="truncate text-small font-semibold text-ink">
                            {a.title}
                          </span>
                          {a.media ? (
                            <Badge tone={statusTone[a.media.status]}>
                              {statusLabel(a.media.status)}
                            </Badge>
                          ) : null}
                          {a.type === 'quiz' ? (
                            <Badge>{a.quiz?.questions.length ?? 0} q</Badge>
                          ) : null}
                          <Mark id={a.id} changes={course.changes} />
                        </button>
                        {locked || a.sourceId ? null : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 opacity-0 group-hover:opacity-100 focus:opacity-100"
                            aria-label="Delete item"
                            onClick={() =>
                              setConfirm({
                                kind: 'artefact',
                                id: a.id,
                                key: stableId(a),
                                title: a.title,
                              })
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    )
                  }}
                />
              )}
            </div>
            {locked ? null : (
              <div className="grid grid-cols-4 gap-1 border-t border-border p-2">
                {(Object.keys(ARTEFACT_META) as ArtefactView['type'][]).map((type) => {
                  const meta = ARTEFACT_META[type]
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => void addArtefact(type)}
                      className="flex flex-col items-center gap-1 rounded-control px-2 py-2 text-caption text-ink-secondary transition-colors hover:bg-brand-tint hover:text-brand-fg disabled:opacity-50"
                    >
                      <meta.icon className="size-4" /> {meta.label}
                    </button>
                  )
                })}
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="Pick a lesson"
            body={
              locked ? 'Select a lesson on the left.' : 'Select a lesson on the left, or add one.'
            }
            className="m-3 py-10"
          />
        )}
      </Card>

      {/* editor */}
      <Card className="min-w-0">
        {artefact ? (
          <ArtefactEditor
            key={artefactEditorKey}
            artefact={artefact}
            actions={actions}
            locked={locked}
          />
        ) : (
          <EmptyState
            title={
              lesson
                ? locked
                  ? 'Pick an item to look at'
                  : 'Pick an item to edit'
                : 'Nothing selected'
            }
            body={
              lesson
                ? locked
                  ? 'Choose something in the timeline.'
                  : 'Choose something in the timeline, or add a new item.'
                : 'Lessons appear on the left.'
            }
            className="py-16"
          />
        )}
      </Card>

      <Dialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${confirm?.kind === 'lesson' ? 'lesson' : 'item'}?`}
        description={`“${confirm?.title ?? ''}” ${confirm?.kind === 'lesson' ? 'and everything in it will be removed.' : 'will be removed.'} This cannot be undone.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void remove()}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  )
}

/** How long typing may pause before it saves. */
const TYPING_MS = 700

function LessonFields({
  lesson,
  actions,
  locked,
}: {
  lesson: LessonView
  actions: CourseActions
  locked: boolean
}) {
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
  return (
    <>
      <Input
        label="Lesson title"
        value={title}
        disabled={locked}
        onChange={(e) => fields.set((now) => ({ ...now, title: e.target.value }))}
      />
      <Textarea
        label="What learners will be able to do"
        rows={2}
        value={summary}
        disabled={locked}
        placeholder="One or two sentences."
        onChange={(e) => fields.set((now) => ({ ...now, summary: e.target.value }))}
      />
    </>
  )
}

function ArtefactEditor({
  artefact,
  actions,
  locked,
}: {
  artefact: ArtefactView
  actions: CourseActions
  locked: boolean
}) {
  const { track } = useSaveTracker()
  const { profileId } = useCurrentProfile()
  const id = stableId(artefact)
  /** The item as it was last saved, or undefined once it is gone. */
  const saved = () =>
    actions
      .current()
      ?.lessons.flatMap((l) => l.artefacts)
      .find((a) => stableId(a) === id)
  const title = useUnsaved(`title:${id}`, () => artefact.title, {
    label: artefact.title,
    ms: TYPING_MS,
    save: (value) => {
      const now = saved()
      const next = value.trim()
      const changed = now && next && next !== now.title
      return {
        request: changed ? track(actions.updateArtefact(now.id, { title: next })) : null,
        complete: !now || next !== '',
      }
    },
  })
  const text = useUnsaved<RichTextDoc | null>(`text:${id}`, () => artefact.contentJson, {
    label: artefact.title,
    // The editor waits for a pause in typing itself.
    ms: 0,
    save: (contentJson) => {
      const now = saved()
      return {
        request: now ? track(actions.updateArtefact(now.id, { contentJson })) : null,
        complete: true,
      }
    },
  })
  const flushText = useTextFlush(artefact.title)
  const holdUpload = useUploadHold()
  const meta = ARTEFACT_META[artefact.type]

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <meta.icon className="size-5 text-brand-fg" />
        <p className="text-eyebrow text-ink-secondary">{meta.label}</p>
      </div>
      <Input
        label="Title"
        value={title.value}
        disabled={locked}
        onChange={(e) => title.set(e.target.value)}
      />
      {artefact.type === 'video' || artefact.type === 'audio' ? (
        <MediaUploader
          api={api}
          profileId={profileId}
          kind={artefact.type}
          value={artefact.media}
          disabled={locked}
          label={artefact.type === 'video' ? 'Video file' : 'Audio file'}
          hint={
            artefact.type === 'video'
              ? 'MP4, MOV or WebM. Transcoding starts automatically.'
              : 'MP3, M4A or WAV.'
          }
          onBusy={holdUpload}
          onChange={(asset) =>
            void track(actions.updateArtefact(artefact.id, { mediaAssetId: asset?.id ?? null }))
          }
        />
      ) : null}
      {artefact.type === 'text' ? (
        <RichTextEditor
          value={text.value}
          disabled={locked}
          placeholder="Write the lesson text. Headings, lists, links and images are supported."
          onChange={text.set}
          flushRef={flushText}
          onPickImage={() => uploadInlineImage(profileId)}
          minHeight={320}
        />
      ) : null}
      {artefact.type === 'quiz' ? (
        <QuizEditor
          editorKey={`quiz:${id}`}
          label={artefact.title}
          value={artefact.quiz}
          disabled={locked}
          onSave={(quiz) => {
            const now = saved()
            return now ? track(actions.saveQuiz(now.id, quiz)) : null
          }}
        />
      ) : null}
    </div>
  )
}
