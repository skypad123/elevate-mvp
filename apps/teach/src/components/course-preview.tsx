import { type ArtefactView, type CourseView, gradeQuiz, type QuizAnswers } from '@elevate/core'
import { colorScales } from '@elevate/tokens'
import {
  Badge,
  Button,
  Card,
  cn,
  MediaPreview,
  RichTextView,
  SegmentedControl,
} from '@elevate/web-ui'
import { ArrowLeft, Check, Eye, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { type CSSProperties, useState, useSyncExternalStore } from 'react'
import { api } from '../lib/api'
import { KINDS, sizeOf } from '../lib/item-facts'
import { opensWhen } from '../lib/paths'
import { nextVersion, versionLabel } from '../lib/versions'

/** The learner app's own colours, which a portal page otherwise never has (ADR 026). */
const look = (scheme: keyof typeof colorScales) =>
  Object.fromEntries(
    Object.entries(colorScales[scheme]).map(([name, colour]) => [
      `--${name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`,
      colour,
    ]),
  ) as CSSProperties

const DARK = '(prefers-color-scheme: dark)'
function useScheme(): keyof typeof colorScales {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(DARK)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    () => {
      const chosen = document.documentElement.dataset.theme
      if (chosen === 'light' || chosen === 'dark') return chosen
      return window.matchMedia(DARK).matches ? 'dark' : 'light'
    },
  )
}

/**
 * The draft as a learner will have it, over the whole page. It is a likeness made here and not the
 * learner app, which only knows published courses. Nothing that is done in it is saved.
 */
export function CoursePreview({
  course,
  start,
  onClose,
}: {
  course: CourseView
  /** The item or lesson to open on. */
  start: { lessonId: string | null; itemId: string | null }
  onClose: () => void
}) {
  const scheme = useScheme()
  const [on, setOn] = useState<'computer' | 'phone'>('computer')
  const all = course.lessons.flatMap((l) => l.artefacts.map((item) => ({ lesson: l, item })))
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      start.itemId
        ? all.findIndex((x) => x.item.id === start.itemId)
        : all.findIndex((x) => x.lesson.id === start.lessonId),
    ),
  )
  const shown = all[at]
  const next = all[at + 1]
  const before = all[at - 1]
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-canvas focus:outline-none"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-3 md:px-8">
            <div className="flex min-w-0 flex-1 basis-60 items-start gap-2">
              <Eye className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
              <p className="text-small text-ink-secondary">
                <Dialog.Title asChild>
                  <strong className="text-body-strong text-ink">Preview</strong>
                </Dialog.Title>{' '}
                Draft {versionLabel(nextVersion(course))} as a learner will see it. Answers and
                progress here are not saved.
              </p>
            </div>
            <SegmentedControl
              aria-label="Show it on"
              className="max-md:hidden"
              value={on}
              onValueChange={setOn}
              options={[
                { value: 'computer', label: 'Computer' },
                { value: 'phone', label: 'Phone' },
              ]}
            />
            <Button variant="secondary" size="sm" onClick={onClose}>
              Back to the draft
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" style={look(scheme)}>
            <div className="min-h-full bg-canvas p-4 text-ink md:p-8">
              <div
                className={cn(
                  '@container',
                  on === 'phone' &&
                    'mx-auto max-w-[390px] rounded-card border border-border-strong bg-canvas p-4',
                )}
              >
                {shown ? (
                  <div className="grid grid-cols-1 items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_18rem] @6xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <main className="min-w-0 space-y-4">
                      <div>
                        <p className="text-small text-ink-secondary">
                          Lesson {course.lessons.indexOf(shown.lesson) + 1} of{' '}
                          {course.lessons.length} · {course.title}
                        </p>
                        <h2 className="mt-1 break-words text-h2 text-ink">{shown.item.title}</h2>
                      </div>
                      <Content key={shown.item.id} item={shown.item} />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        {before ? (
                          <Button variant="ghost" icon={ArrowLeft} onClick={() => setAt(at - 1)}>
                            Back
                          </Button>
                        ) : (
                          <span />
                        )}
                        {next ? (
                          <Button className="min-w-0" onClick={() => setAt(at + 1)}>
                            <span className="truncate">Next: {next.item.title}</span>
                          </Button>
                        ) : (
                          <p className="text-small text-ink-secondary">This is the last item.</p>
                        )}
                      </div>
                    </main>
                    <nav aria-label="Lessons" className="space-y-3">
                      {course.lessons.map((lesson, i) => (
                        <Card key={lesson.id} className="space-y-2 p-4">
                          <div>
                            <h3 className="break-words text-body-strong text-ink">
                              {i + 1}. {lesson.title}
                            </h3>
                            {lesson.prerequisiteIds.length ? (
                              <p className="text-note text-ink-tertiary">
                                Locked at first. {opensWhen(course.lessons, lesson)}.
                              </p>
                            ) : null}
                          </div>
                          <ul>
                            {lesson.artefacts.map((item) => {
                              const Icon = KINDS[item.type].icon
                              const here = item.id === shown.item.id
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    aria-current={here ? 'true' : undefined}
                                    className={cn(
                                      'flex w-full items-center gap-2 rounded-control px-2 py-2 text-left text-small text-ink',
                                      here
                                        ? 'bg-brand-tint font-semibold'
                                        : 'hover:bg-surface-muted',
                                    )}
                                    onClick={() => setAt(all.findIndex((x) => x.item === item))}
                                  >
                                    <Icon className="size-4 shrink-0 text-brand-fg" aria-hidden />
                                    <span className="min-w-0 break-words">{item.title}</span>
                                  </button>
                                </li>
                              )
                            })}
                            {lesson.artefacts.length === 0 ? (
                              <li className="text-note text-ink-tertiary">Nothing in it yet.</li>
                            ) : null}
                          </ul>
                        </Card>
                      ))}
                    </nav>
                  </div>
                ) : (
                  <p className="text-body text-ink-secondary">
                    There is nothing to see yet. Add something to a lesson first.
                  </p>
                )}
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Content({ item }: { item: ArtefactView }) {
  const nothing = (text: string) => (
    <Card muted className="py-12 text-center text-small text-ink-secondary">
      {text}
    </Card>
  )
  if (item.type === 'text')
    return sizeOf(item) ? (
      <RichTextView doc={item.contentJson} className="max-w-reading" />
    ) : (
      nothing('This reading is still empty.')
    )
  if (item.type === 'quiz')
    return item.quiz?.questions.length ? (
      <TryQuiz quiz={item.quiz} />
    ) : (
      nothing('This quiz has no questions yet.')
    )
  if (!item.media) return nothing(`There is no ${item.type} here yet.`)
  return item.media.status === 'ready' ? (
    <MediaPreview api={api} assetId={item.media.id} />
  ) : (
    nothing('This is still being processed.')
  )
}

/** The quiz to try. It is graded here, as the API would, and nobody is told. */
function TryQuiz({ quiz }: { quiz: NonNullable<ArtefactView['quiz']> }) {
  const [answers, setAnswers] = useState<QuizAnswers>({})
  const [done, setDone] = useState(false)
  const grade = done ? gradeQuiz(quiz, answers) : null
  return (
    <div className="space-y-4">
      <p className="text-small text-ink-secondary">
        {quiz.passMarkPercent}% to pass · {quiz.maxAttempts}{' '}
        {quiz.maxAttempts === 1 ? 'attempt' : 'attempts'}
        {quiz.timeLimitMinutes ? ` · ${quiz.timeLimitMinutes} min` : ''}
      </p>
      {grade ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-body-strong text-ink">
            {grade.scorePercent}%{' '}
            <Badge tone={grade.passed ? 'success' : 'warning'}>
              {grade.passed ? 'Passed' : 'Not passed'}
            </Badge>
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setAnswers({})
              setDone(false)
            }}
          >
            Try again
          </Button>
        </Card>
      ) : null}
      {quiz.questions.map((q, i) => {
        const result = grade?.perQuestion.find((p) => p.questionId === q.id)
        return (
          <Card key={q.id} className="space-y-3">
            <fieldset disabled={done} className="space-y-2">
              <legend className="mb-2 break-words text-body-strong text-ink">
                {i + 1}. {q.prompt || 'This question is not written yet'}
              </legend>
              {q.options.map((o) => (
                <label
                  key={o.id}
                  className={cn(
                    'flex items-center gap-3 rounded-control border px-3 py-2 text-body text-ink',
                    answers[q.id] === o.id ? 'border-brand bg-brand-tint/50' : 'border-border',
                    !done && 'cursor-pointer hover:border-brand',
                  )}
                >
                  <input
                    type="radio"
                    name={`try-${q.id}`}
                    className="size-4 shrink-0 accent-[var(--brand)]"
                    checked={answers[q.id] === o.id}
                    onChange={() => setAnswers((now) => ({ ...now, [q.id]: o.id }))}
                  />
                  <span className="min-w-0 flex-1 break-words">{o.text}</span>
                  {result && o.id === result.correctOptionId ? (
                    <Check className="size-5 shrink-0 text-success" aria-label="Right answer" />
                  ) : result && o.id === result.selectedOptionId ? (
                    <X className="size-5 shrink-0 text-danger" aria-label="Wrong answer" />
                  ) : null}
                </label>
              ))}
            </fieldset>
            {result?.explanation ? (
              <p className="text-small text-ink-secondary">{result.explanation}</p>
            ) : null}
          </Card>
        )
      })}
      {done ? null : (
        <Button disabled={quiz.questions.some((q) => !answers[q.id])} onClick={() => setDone(true)}>
          Submit
        </Button>
      )}
    </div>
  )
}
