import {
  type ArtefactView,
  type ChangedItem,
  type CourseView,
  type LessonView,
  readingMinutes,
} from '@elevate/core'
import { FileText, Film, HelpCircle, type LucideIcon, Music } from 'lucide-react'
import type { Upload } from './uploads'

type Kind = ArtefactView['type']

export const KINDS: Record<Kind, { icon: LucideIcon; label: string; about: string }> = {
  video: { icon: Film, label: 'Video', about: 'Drop one or many' },
  audio: { icon: Music, label: 'Audio', about: 'MP3, M4A or WAV' },
  text: { icon: FileText, label: 'Reading', about: 'Text and images' },
  quiz: { icon: HelpCircle, label: 'Quiz', about: 'One right answer' },
}
export const KIND_ORDER = Object.keys(KINDS) as Kind[]

/** "6 min 12 s". */
export function lengthOf(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return [minutes ? `${minutes} min` : '', rest || !minutes ? `${rest} s` : '']
    .filter(Boolean)
    .join(' ')
}

/** What is known of an item's size, in a few words. Null when there is nothing to say. */
export function sizeOf(item: ArtefactView): string | null {
  if (item.type === 'text') {
    const minutes = readingMinutes(item.contentJson)
    return minutes ? `${minutes} min read` : null
  }
  if (item.type === 'quiz') {
    const n = item.quiz?.questions.length ?? 0
    return n ? `${n} question${n === 1 ? '' : 's'}` : null
  }
  return item.media && item.durationSeconds ? lengthOf(item.durationSeconds) : null
}

/** How long a lesson takes, in whole minutes, as far as its items say. */
export const minutesOf = (lesson: LessonView): number =>
  Math.round(
    lesson.artefacts.reduce(
      (n, a) =>
        n + (a.type === 'text' ? readingMinutes(a.contentJson) * 60 : (a.durationSeconds ?? 0)),
      0,
    ) / 60,
  )

/** What an item needs, or is waiting for, as a word or two beside its name. */
export type ItemFlag =
  | { kind: 'uploading'; percent: number }
  | { kind: 'processing'; text: string }
  | { kind: 'todo'; text: string }

export function flagOf(
  item: ArtefactView,
  problems: CourseView['checklist']['problems'],
  upload: Upload | undefined,
): ItemFlag | null {
  if (upload?.state === 'uploading' || upload?.state === 'waiting')
    return { kind: 'uploading', percent: upload.percent }
  if (upload?.state === 'failed') return { kind: 'todo', text: 'Not uploaded' }
  const problem = problems.find((p) => p.artefactId === item.id)
  if (!problem) return null
  if (problem.code === 'incomplete_quiz') return { kind: 'todo', text: 'Unfinished' }
  if (problem.code !== 'media_not_ready' || !item.media) return { kind: 'todo', text: 'Empty' }
  return item.media.status === 'errored'
    ? { kind: 'todo', text: 'Failed' }
    : { kind: 'processing', text: 'Processing' }
}

/** What a draft did to an item, or to a lesson, which has the changes of what is in it. */
export function markOf(
  changes: CourseView['changes'],
  id: string,
  inside: readonly ArtefactView[] = [],
): 'New' | 'Changed' | null {
  if (!changes) return null
  const has = (items: ChangedItem[], it: string) => items.some((item) => item.id === it)
  if (has(changes.added, id)) return 'New'
  return has(changes.changed, id) ||
    inside.some((a) => has([...changes.added, ...changes.changed], a.id))
    ? 'Changed'
    : null
}
