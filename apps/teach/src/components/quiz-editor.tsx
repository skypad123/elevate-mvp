import {
  draftQuizSchema,
  type QuizDefinition,
  type QuizDefinitionInput,
  quizDefinitionSchema,
} from '@elevate/core'
import { Button, Card, cn, Input, Textarea } from '@elevate/web-ui'
import { ChevronDown, CircleAlert, Copy, Plus, Trash2, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useEditor } from '../lib/editor'
import {
  QUIZ_LIMITS,
  QUIZ_SETTINGS,
  type QuestionInput,
  questionProblem,
  settingFits,
  settingsFit,
} from '../lib/quiz-problems'
import { useUnsaved } from '../lib/use-edit-session'
import { useFocusWhen } from '../lib/use-focus'
import { TYPING_MS } from './lesson-page'
import { SortableList } from './sortable-list'

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2)

/** Without answers, which are added by typing them, and with none of them right until one is picked. */
const blankQuestion = (): QuestionInput => ({ id: newId(), prompt: '', options: [] })

const MOST = { questions: 50, options: 8 }
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** A quiz: its settings in a line, and its questions, one of them open at a time. */
export function QuizEditor({
  editorKey,
  label,
  value,
  top,
  onSave,
  disabled,
}: {
  /** Names this quiz among what is not saved yet. */
  editorKey: string
  label: string
  value: QuizDefinition | null
  /** What comes before the settings, in the same card: the item's own title. */
  top: ReactNode
  /** Sends the quiz, or answers null when its item is gone. */
  onSave: (quiz: QuizDefinition) => Promise<unknown> | null
  disabled?: boolean
}) {
  const { place, offerUndo } = useEditor()
  const draft = useUnsaved<QuizDefinitionInput>(
    editorKey,
    () => ({
      passMarkPercent: value?.passMarkPercent ?? 70,
      maxAttempts: value?.maxAttempts ?? 1,
      timeLimitMinutes: value?.timeLimitMinutes ?? null,
      // Someone who edits starts with one to write, and someone who reads sees that there is none.
      questions: value?.questions.length ? value.questions : disabled ? [] : [blankQuestion()],
    }),
    {
      label,
      ms: TYPING_MS,
      save: (now) => {
        const parsed = storable(now)
        return parsed.success
          ? { request: onSave(parsed.data), complete: true }
          : { request: null, complete: false }
      },
    },
  )
  const quiz = draft.value
  const { questions } = quiz
  const [openId, setOpenId] = useState<string | null>(
    () => (questions.find((q) => q.id === place.at) ?? questions[0])?.id ?? null,
  )
  const [focusId, setFocusId] = useState<string | null>(
    () => questions.find((q) => q.id === place.at)?.id ?? null,
  )
  const open = (id: string | null, focus = false) => {
    setOpenId(id)
    setFocusId(focus ? id : null)
  }
  const update = (patch: Partial<QuizDefinitionInput>) => draft.set((now) => ({ ...now, ...patch }))
  const updateQuestion = (id: string, patch: Partial<QuestionInput>) =>
    draft.set((now) => ({
      ...now,
      questions: now.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    }))
  const insert = (question: QuestionInput, after?: string) => {
    draft.set((now) => {
      const at = after ? now.questions.findIndex((q) => q.id === after) + 1 : now.questions.length
      return { ...now, questions: now.questions.toSpliced(at, 0, question) }
    })
    open(question.id, true)
  }
  const remove = (question: QuestionInput, index: number) => {
    update({ questions: questions.filter((q) => q.id !== question.id) })
    open(null)
    offerUndo(`Question ${index + 1} was deleted`, () => {
      draft.set((now) =>
        now.questions.some((q) => q.id === question.id)
          ? now
          : { ...now, questions: now.questions.toSpliced(index, 0, question) },
      )
      open(question.id)
    })
  }
  const full = questions.length >= MOST.questions

  return (
    <div className="space-y-4">
      <Card as="section" className="space-y-4">
        {top}
        <Settings
          quiz={quiz}
          disabled={disabled}
          startOpen={place.at === QUIZ_SETTINGS}
          onChange={update}
        />
      </Card>
      {questions.length === 0 && disabled ? (
        <p className="text-small text-ink-tertiary">No questions.</p>
      ) : null}
      <SortableList
        className="gap-3"
        items={questions}
        disabled={disabled}
        onReorder={(ids) =>
          draft.set((now) => ({
            ...now,
            questions: ids.flatMap((id) => now.questions.find((q) => q.id === id) ?? []),
          }))
        }
        renderItem={(question, handle) => {
          const index = questions.indexOf(question)
          return question.id === openId ? (
            <OpenQuestion
              key={question.id}
              question={question}
              number={index + 1}
              handle={handle}
              focus={question.id === focusId}
              disabled={disabled}
              onChange={(patch) => updateQuestion(question.id, patch)}
              onClose={() => open(null)}
              onCopy={
                full
                  ? undefined
                  : () =>
                      insert(
                        {
                          ...question,
                          id: newId(),
                          options: question.options.map((o) => ({ ...o, id: newId() })),
                        },
                        question.id,
                      )
              }
              onDelete={questions.length > 1 ? () => remove(question, index) : undefined}
            />
          ) : (
            <ClosedQuestion
              question={question}
              number={index + 1}
              handle={handle}
              disabled={disabled}
              onOpen={() => open(question.id)}
            />
          )
        }}
      />
      {disabled ? null : (
        <Button
          variant="secondary"
          icon={Plus}
          disabled={full}
          onClick={() => insert(blankQuestion())}
        >
          Add a question
        </Button>
      )}
    </div>
  )
}

function Settings({
  quiz,
  disabled,
  startOpen,
  onChange,
}: {
  quiz: QuizDefinitionInput
  disabled?: boolean
  startOpen: boolean
  onChange: (patch: Partial<QuizDefinitionInput>) => void
}) {
  const [open, setOpen] = useState(startOpen)
  const { passMarkPercent, timeLimitMinutes } = quiz
  const maxAttempts = quiz.maxAttempts ?? 1
  const fits = settingsFit(quiz)
  // What is wrong is not folded away.
  if (!open && fits)
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-small text-ink">
        <p>
          Pass mark <strong className="font-semibold">{passMarkPercent}%</strong> ·{' '}
          <strong className="font-semibold">{maxAttempts}</strong>{' '}
          {maxAttempts === 1 ? 'attempt' : 'attempts'} ·{' '}
          {timeLimitMinutes ? (
            <>
              <strong className="font-semibold">{timeLimitMinutes}</strong> min to answer
            </>
          ) : (
            'No time limit'
          )}
        </p>
        {disabled ? null : (
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            Change
          </Button>
        )}
      </div>
    )
  const field = (setting: keyof typeof QUIZ_LIMITS, now: number | null) => {
    const [min, max] = QUIZ_LIMITS[setting]
    return {
      type: 'number',
      min,
      max,
      value: now || '',
      disabled,
      error: settingFits(setting, now) ? undefined : `From ${min} to ${max}`,
    }
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
        <Input
          label="Pass mark (%)"
          {...field('passMarkPercent', passMarkPercent)}
          onChange={(e) => onChange({ passMarkPercent: Number(e.target.value) })}
        />
        <Input
          label="Attempts allowed"
          {...field('maxAttempts', maxAttempts)}
          onChange={(e) => onChange({ maxAttempts: Number(e.target.value) })}
        />
        <Input
          label="Time limit (minutes)"
          {...field('timeLimitMinutes', timeLimitMinutes ?? null)}
          placeholder="None"
          onChange={(e) =>
            onChange({ timeLimitMinutes: e.target.value ? Number(e.target.value) : null })
          }
        />
      </div>
      {storable(quiz).success ? null : (
        <p role="alert" className="flex items-center gap-2 text-small text-danger">
          <CircleAlert className="size-4 shrink-0" aria-hidden /> This quiz is not saved until these
          fit.
        </p>
      )}
      <Button variant="ghost" size="sm" disabled={!fits} onClick={() => setOpen(false)}>
        Done
      </Button>
    </div>
  )
}

function ClosedQuestion({
  question,
  number,
  handle,
  disabled,
  onOpen,
}: {
  question: QuestionInput
  number: number
  handle: ReactNode
  disabled?: boolean
  onOpen: () => void
}) {
  const problem = questionProblem(question)
  const right = question.options.find((o) => o.correct)
  return (
    <Card padded={false} className="flex items-center gap-1 pl-2 hover:bg-surface-muted">
      {disabled ? null : handle}
      <button
        type="button"
        aria-expanded={false}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-2 pr-4 text-left"
        onClick={onOpen}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-strong text-ink">
            {number}. {question.prompt.trim() || 'New question'}
          </span>
          <span className="block truncate text-note text-ink-tertiary">
            {plural(question.options.length, 'answer')}
            {right?.text.trim() ? ` · right: ${right.text}` : ''}
          </span>
        </span>
        {problem ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-note font-semibold text-warning">
            <CircleAlert className="size-4" aria-hidden />
            <span className="max-sm:sr-only">{problem.todo}</span>
          </span>
        ) : null}
        <ChevronDown className="size-4 shrink-0 text-ink-secondary" aria-hidden />
      </button>
    </Card>
  )
}

function OpenQuestion({
  question,
  number,
  handle,
  focus,
  disabled,
  onChange,
  onClose,
  onCopy,
  onDelete,
}: {
  question: QuestionInput
  number: number
  handle: ReactNode
  focus: boolean
  disabled?: boolean
  onChange: (patch: Partial<QuestionInput>) => void
  onClose: () => void
  onCopy?: () => void
  onDelete?: () => void
}) {
  const { options, explanation } = question
  const problem = questionProblem(question)
  const promptRef = useFocusWhen(focus && !disabled)
  // The last, empty line becomes an answer as soon as something is typed in it. It has the ID that
  // the answer gets, so the field stays the same one and the cursor stays in it.
  const [spare, setSpare] = useState(newId)
  const [explains, setExplains] = useState(!!explanation)
  const rows =
    disabled || options.length >= MOST.options
      ? options
      : [...options, { id: spare, text: '', correct: false }]
  const write = (id: string, text: string) => {
    if (id !== spare) {
      onChange({ options: options.map((o) => (o.id === id ? { ...o, text } : o)) })
    } else if (text) {
      onChange({ options: [...options, { id, text, correct: false }] })
      setSpare(newId())
    }
  }
  return (
    <Card padded={false} className="space-y-4 border-brand p-4 ring-1 ring-brand md:p-card-pad">
      <div className="flex items-center gap-2">
        {disabled ? null : handle}
        <h3 className="flex-1 text-body-strong text-ink">
          <button type="button" aria-expanded onClick={onClose} className="hover:underline">
            Question {number}
          </button>
        </h3>
        {disabled ? null : (
          <>
            {onCopy ? <IconButton label="Copy this question" icon={Copy} onClick={onCopy} /> : null}
            {onDelete ? (
              <IconButton label="Delete this question" icon={Trash2} onClick={onDelete} />
            ) : null}
          </>
        )}
      </div>
      <div ref={promptRef}>
        <Textarea
          rows={2}
          aria-label="Question"
          placeholder="Question"
          maxLength={2000}
          value={question.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
          disabled={disabled}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-note text-ink-tertiary">Answers. Select the right one.</legend>
        {rows.map((option, i) => {
          const isSpare = i >= options.length
          return (
            <div key={option.id} className="flex items-center gap-3">
              <input
                type="radio"
                name={`correct-${question.id}`}
                aria-label={`Answer ${i + 1} is right`}
                checked={option.correct}
                disabled={disabled || isSpare}
                onChange={() =>
                  onChange({ options: options.map((o) => ({ ...o, correct: o.id === option.id })) })
                }
                className={cn('size-5 shrink-0 accent-[var(--brand)]', isSpare && 'invisible')}
              />
              <Input
                wrapperClassName="min-w-0 flex-1"
                className={cn(
                  isSpare && 'border-dashed bg-transparent',
                  option.correct && 'border-brand',
                )}
                aria-label={isSpare ? 'Another answer' : `Answer ${i + 1}`}
                placeholder={isSpare ? 'Type another answer' : 'Answer'}
                maxLength={500}
                value={option.text}
                onChange={(e) => write(option.id, e.target.value)}
                disabled={disabled}
              />
              {option.correct ? (
                <span className="shrink-0 text-note font-semibold text-brand-fg max-sm:hidden">
                  Right answer
                </span>
              ) : null}
              {disabled ? null : (
                <IconButton
                  label={`Remove answer ${i + 1}`}
                  icon={X}
                  className={cn(isSpare && 'invisible')}
                  onClick={() => onChange({ options: options.filter((o) => o.id !== option.id) })}
                />
              )}
            </div>
          )
        })}
      </fieldset>
      {explains ? (
        <Textarea
          rows={2}
          label="Why it is right"
          hint="Learners see it after they answer. Optional."
          maxLength={2000}
          value={explanation ?? ''}
          onChange={(e) => onChange({ explanation: e.target.value || undefined })}
          disabled={disabled}
        />
      ) : disabled ? null : (
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => setExplains(true)}>
          Explain the answer
        </Button>
      )}
      {problem && !disabled ? (
        <p className="flex items-center gap-1.5 text-small font-semibold text-warning">
          <CircleAlert className="size-4 shrink-0" aria-hidden /> {problem.todo}
        </p>
      ) : null}
    </Card>
  )
}

function IconButton({
  label,
  icon: Icon,
  className,
  onClick,
}: {
  label: string
  icon: typeof X
  className?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-sm text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
        className,
      )}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  )
}

/** A finished quiz is saved as it will be published, without spaces around its texts. */
const storable = (quiz: QuizDefinitionInput) => {
  const finished = quizDefinitionSchema.safeParse(quiz)
  return finished.success ? finished : draftQuizSchema.safeParse(quiz)
}
