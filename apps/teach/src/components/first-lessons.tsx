import type { PublishProblem } from '@elevate/core'
import { Button, Card, Textarea } from '@elevate/web-ui'
import { Check, CircleAlert, Film } from 'lucide-react'
import { type Goal, useCurriculum, useEditor } from '../lib/editor'
import { useUnsaved } from '../lib/use-edit-session'
import { DropZone, pickFiles } from './add-item'

/** A pasted outline as titles: one for each line, without its number or bullet. */
export const titlesIn = (text: string): string[] =>
  text
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•–]|\d+[.):])\s+/, '')
        .trim()
        .slice(0, 120)
        .trim(),
    )
    .filter(Boolean)

const lessons = (n: number) => `${n} lesson${n === 1 ? '' : 's'}`

/** A course without lessons asks for them, as a list or as videos. */
export function FirstLessons() {
  const { addLessons, addLessonsFrom } = useCurriculum()
  // Kept like anything typed here: leaving the tab adds the lessons rather than lose the list.
  const list = useUnsaved('outline', () => '', {
    label: 'your list of lessons',
    patient: true,
    save: (text) => {
      const titles = titlesIn(text)
      return { request: titles.length ? addLessons(titles) : null, complete: true }
    },
  })
  const count = titlesIn(list.value).length
  const files = (picked: File[]) => void addLessonsFrom(picked).catch(() => {})
  return (
    <Card as="section" className="space-y-5 md:p-8">
      <div>
        <h2 className="text-h2 text-ink">What will you teach first?</h2>
        <p className="mt-1 max-w-reading text-body text-ink-secondary">
          Write a lesson on each line, or paste your outline. You can change everything later.
        </p>
      </div>
      <Textarea
        aria-label="Lessons, one on each line"
        rows={6}
        value={list.value}
        onChange={(e) => list.set(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-ink-secondary" aria-live="polite">
          {count ? lessons(count) : ''}
        </p>
        <Button disabled={count === 0} loading={list.status === 'saving'} onClick={list.flush}>
          {count ? `Add ${lessons(count)}` : 'Add lessons'}
        </Button>
      </div>
      <div className="flex items-center gap-4 text-small text-ink-secondary">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <DropZone
        className="rounded-card border border-dashed border-border-strong bg-surface-muted"
        onFiles={files}
      >
        <div className="flex flex-col items-center gap-1 px-4 py-8 text-center">
          <Film className="mb-1 size-7 text-brand-fg" aria-hidden />
          <p className="text-body-strong text-ink">Drop your videos here</p>
          <p className="text-small text-ink-secondary">
            Each one becomes a lesson, named after its file.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => pickFiles('video', files, { many: true })}
          >
            Choose files
          </Button>
        </div>
      </DropZone>
    </Card>
  )
}

const PARTS: Array<{ label: string; codes: Array<PublishProblem['code']>; to: Goal }> = [
  {
    label: 'Title and category',
    codes: ['title', 'category'],
    to: { tab: 'details', at: 'title' },
  },
  {
    label: 'One lesson with something in it',
    codes: ['no_lessons', 'empty_lesson'],
    to: { tab: 'curriculum' },
  },
  {
    label: 'Summary and description',
    codes: ['summary', 'description'],
    to: { tab: 'details', at: 'summary' },
  },
  { label: 'Cover image', codes: ['thumbnail'], to: { tab: 'details', at: 'cover' } },
]

/** What a new course needs, said before there is anything in it. */
export function BeforePublishing() {
  const { course, go } = useEditor()
  const missing = new Set(course.checklist.problems.map((p) => p.code))
  return (
    <Card as="section" className="space-y-2">
      <h2 className="text-small-strong text-ink">Before you can publish</h2>
      <ul>
        {PARTS.map(({ label, codes, to }) => {
          const done = !codes.some((code) => missing.has(code))
          return (
            <li key={label} className="flex items-center gap-2 py-1 text-small">
              {done ? (
                <>
                  <Check className="size-4 shrink-0 text-brand-fg" aria-hidden />
                  <span className="text-ink-tertiary">
                    {label}
                    <span className="sr-only"> (done)</span>
                  </span>
                </>
              ) : (
                <>
                  <CircleAlert className="size-4 shrink-0 text-warning" aria-hidden />
                  <button
                    type="button"
                    className="text-left text-ink hover:underline"
                    onClick={() => go(to)}
                  >
                    {label}
                  </button>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
