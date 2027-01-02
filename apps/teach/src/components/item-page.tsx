import type { ArtefactView, LessonView, RichTextDoc } from '@elevate/core'
import { Button, Card, Input, MediaPreview, RichTextEditor } from '@elevate/web-ui'
import {
  ArrowLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleAlert,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { api } from '../lib/api'
import { stableId, uploadInlineImage } from '../lib/courses'
import { type Goal, itemTarget, useCurriculum, useEditor, useUpload } from '../lib/editor'
import { KINDS, lengthOf } from '../lib/item-facts'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditorKey, useTextFlush, useUnsaved } from '../lib/use-edit-session'
import { useFocusWhen } from '../lib/use-focus'
import { versionLabel } from '../lib/versions'
import { DropZone, pickFiles } from './add-item'
import { UploadBar } from './lesson-outline'
import { TYPING_MS } from './lesson-page'
import { MoveDialog } from './move-dialog'
import { QuizEditor } from './quiz-editor'

/** One item, wide enough to work in: a player, a text or a quiz, with the way on to the next. */
export function ItemPage({ lesson, item }: { lesson: LessonView; item: ArtefactView }) {
  const { course, locked, go } = useEditor()
  const { deleteItem } = useCurriculum()
  const [moving, setMoving] = useState(false)
  const editorKey = useEditorKey(stableId(item), item)
  const { icon: Icon, label } = KINDS[item.type]
  const quiz = item.type === 'quiz'
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <p className="flex min-w-0 items-center gap-2 text-small text-ink-secondary">
        <Icon className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">
          {label} in{' '}
          <button
            type="button"
            className="font-semibold hover:text-ink hover:underline"
            onClick={() => go({ lesson: stableId(lesson) })}
          >
            {lesson.title}
          </button>
        </span>
      </p>
      {locked ? null : (
        <div className="flex items-center">
          {course.lessons.length > 1 ? (
            <Button variant="ghost" size="sm" icon={ChevronsUpDown} onClick={() => setMoving(true)}>
              Move
            </Button>
          ) : null}
          {/* What is published stays, until a new edition leaves it out (ADR 023). */}
          {item.sourceId ? null : (
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={() => deleteItem(lesson, item)}
            >
              Delete
            </Button>
          )}
        </div>
      )}
    </div>
  )
  return (
    <div className="space-y-4">
      <Body key={editorKey} item={item} header={header} quiz={quiz} />
      <Around lesson={lesson} item={item} />
      {moving ? <MoveDialog item={item} from={lesson} onClose={() => setMoving(false)} /> : null}
    </div>
  )
}

/** The item before and the one after, through the whole course. */
function Around({ lesson, item }: { lesson: LessonView; item: ArtefactView }) {
  const { course, go } = useEditor()
  const at = lesson.artefacts.indexOf(item)
  const before = lesson.artefacts[at - 1]
  const after = lesson.artefacts[at + 1]
  const nextLesson = course.lessons[course.lessons.indexOf(lesson) + 1]
  const next: { to: Goal; label: string } | null = after
    ? { to: { item: stableId(after) }, label: after.title }
    : nextLesson
      ? { to: { lesson: stableId(nextLesson) }, label: `Next lesson: ${nextLesson.title}` }
      : null
  return (
    <nav aria-label="Items" className="flex items-center justify-between gap-4">
      <Button
        variant="ghost"
        size="sm"
        icon={ArrowLeft}
        className="min-w-0 shrink"
        onClick={() => go(before ? { item: stableId(before) } : { lesson: stableId(lesson) })}
      >
        <span className="truncate">{before ? before.title : `Lesson: ${lesson.title}`}</span>
      </Button>
      {next ? (
        <Button
          variant="ghost"
          size="sm"
          iconRight={ChevronRight}
          className="min-w-0 shrink"
          onClick={() => go(next.to)}
        >
          <span className="truncate">{next.label}</span>
        </Button>
      ) : null}
    </nav>
  )
}

function Body({ item, header, quiz }: { item: ArtefactView; header: ReactNode; quiz: boolean }) {
  const { locked, actions, place } = useEditor()
  const { track } = useSaveTracker()
  const { profileId } = useCurrentProfile()
  const { itemNow } = useCurriculum()
  const id = stableId(item)
  const title = useUnsaved(`title:${id}`, () => item.title, {
    label: item.title,
    ms: TYPING_MS,
    save: (value) => {
      const now = itemNow(id)
      const next = value.trim()
      const changed = now && next && next !== now.title
      return {
        request: changed ? track(actions.updateArtefact(now.id, { title: next })) : null,
        complete: !now || next !== '',
      }
    },
  })
  const text = useUnsaved<RichTextDoc | null>(`text:${id}`, () => item.contentJson, {
    label: item.title,
    // The editor waits for a pause in typing itself.
    ms: 0,
    save: (contentJson) => {
      const now = itemNow(id)
      return {
        request: now ? track(actions.updateArtefact(now.id, { contentJson })) : null,
        complete: true,
      }
    },
  })
  const flushText = useTextFlush(item.title)
  const titleRef = useFocusWhen(place.at === 'new' && !locked)
  const top = (
    <>
      {header}
      <div ref={titleRef}>
        <Input
          label="Title"
          value={title.value}
          maxLength={120}
          disabled={locked}
          error={title.value.trim() ? undefined : 'Give it a title'}
          onChange={(e) => title.set(e.target.value)}
        />
      </div>
    </>
  )
  if (quiz)
    return (
      <QuizEditor
        editorKey={`quiz:${id}`}
        label={item.title}
        value={item.quiz}
        top={top}
        disabled={locked}
        onSave={(next) => {
          const now = itemNow(id)
          return now ? track(actions.saveQuiz(now.id, next)) : null
        }}
      />
    )
  return (
    <Card as="section" className="space-y-4">
      {top}
      {item.type === 'text' ? (
        <RichTextEditor
          value={text.value}
          disabled={locked}
          placeholder="Write the lesson text. Headings, lists, links and images are supported."
          onChange={text.set}
          flushRef={flushText}
          onPickImage={() => uploadInlineImage(profileId)}
          minHeight={420}
        />
      ) : item.type === 'video' || item.type === 'audio' ? (
        <Media item={item} kind={item.type} />
      ) : null}
    </Card>
  )
}

const ACCEPTED = { video: 'MP4, MOV or WebM.', audio: 'MP3, M4A or WAV.' }

/** The file of a video or a sound: playing it, and putting another in its place. */
function Media({ item, kind }: { item: ArtefactView; kind: 'video' | 'audio' }) {
  const { course, locked } = useEditor()
  const { attach } = useCurriculum()
  const key = stableId(item)
  const upload = useUpload(itemTarget(key))
  const { media } = item
  const choose = () => pickFiles(kind, ([file]) => file && attach(key, file, kind))
  const sending = upload?.state === 'uploading' || upload?.state === 'waiting'
  const was = item.sourceId && course.changes?.changed.some((c) => c.id === item.id)

  const box = (children: ReactNode) => (
    <div className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface-muted px-4 py-8 text-center">
      {children}
    </div>
  )
  if (sending)
    return box(
      <>
        <Upload className="size-6 text-brand-fg" aria-hidden />
        <p className="text-body-strong text-ink">
          {upload.state === 'waiting' ? 'Waiting for its turn' : `Uploading, ${upload.percent}%`}
        </p>
        <UploadBar percent={upload.percent} className="w-full max-w-xs" />
        <p className="text-small text-ink-secondary">
          {upload.filename}. You can work on anything else meanwhile.
        </p>
      </>,
    )
  const failed = upload?.state === 'failed'
  return (
    <div className="space-y-3">
      {failed ? (
        <p role="alert" className="flex items-start gap-2 text-small text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />“{upload.filename}” was not
          uploaded. {upload.message}
        </p>
      ) : null}
      {!media ? (
        locked ? (
          box(<p className="text-small text-ink-secondary">There is no {kind} yet.</p>)
        ) : (
          <DropZone
            className="rounded-card border border-dashed border-border-strong bg-surface-muted"
            onFiles={([file]) => file && attach(key, file, kind)}
          >
            <button
              type="button"
              onClick={choose}
              className="flex min-h-56 w-full flex-col items-center justify-center gap-1 rounded-[inherit] px-4 py-8 text-center hover:bg-brand-tint/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Upload className="mb-1 size-6 text-brand-fg" aria-hidden />
              <span className="text-body-strong text-ink">
                {kind === 'video'
                  ? 'Drop a video here, or choose one'
                  : 'Drop audio here, or choose it'}
              </span>
              <span className="text-small text-ink-secondary">{ACCEPTED[kind]}</span>
            </button>
          </DropZone>
        )
      ) : media.status === 'ready' ? (
        <MediaPreview key={media.id} api={api} assetId={media.id} />
      ) : media.status === 'errored' ? (
        box(
          <>
            <CircleAlert className="size-6 text-danger" aria-hidden />
            <p className="text-body-strong text-ink">This {kind} could not be processed</p>
            <p className="text-small text-ink-secondary">
              {media.errorMessage ?? 'Export it again, or choose another file.'}
            </p>
          </>,
        )
      ) : (
        box(
          <>
            <Loader2 className="size-6 animate-spin text-brand-fg" aria-hidden />
            <p className="text-body-strong text-ink">Processing</p>
            <p className="text-small text-ink-secondary">
              It is on your course. This usually takes a minute or two, and you can leave the page.
            </p>
          </>,
        )
      )}
      {media ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-small-strong text-ink">{media.filename}</p>
            <p className="text-note text-ink-tertiary">
              {was && course.publishedAt
                ? `Learners have ${versionLabel(course.version)} until you publish.`
                : item.durationSeconds
                  ? lengthOf(item.durationSeconds)
                  : null}
            </p>
          </div>
          {locked ? null : (
            <Button variant="secondary" size="sm" icon={Upload} onClick={choose}>
              Replace {kind}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
