import { type ChangedItem, type CourseChanges, formatSgd } from '@elevate/core'
import type { ReactNode } from 'react'

const DETAIL_LABEL: Record<CourseChanges['details'][number], string> = {
  title: 'Title',
  summary: 'Summary',
  description: 'Description',
  category: 'Category',
  thumbnail: 'Cover image',
  preview: 'Hover preview',
}
const KIND_LABEL: Record<ChangedItem['kind'], string> = {
  lesson: 'Lesson',
  video: 'Video',
  audio: 'Audio',
  text: 'Reading',
  quiz: 'Quiz',
}

const names = (items: ChangedItem[]) =>
  items.map(({ kind, title }) => `${KIND_LABEL[kind]}: ${title}`).join(', ')

/** A draft's or a version's changes, each with what it is about. Empty when nothing changed. */
function linesOf(changes: CourseChanges): Array<{ label: string; what: string }> {
  const { added, changed, details, price, order, prerequisites } = changes
  const lines: Array<{ label: string; what: string } | null> = [
    added.length ? { label: 'New', what: names(added) } : null,
    changed.length ? { label: 'Changed', what: names(changed) } : null,
    details.length
      ? { label: 'Details', what: details.map((d) => DETAIL_LABEL[d]).join(', ') }
      : null,
    price
      ? {
          label: 'Price',
          what: `${formatSgd(price.from, { showFree: true })} to ${formatSgd(price.to, { showFree: true })}, for new learners`,
        }
      : null,
    order ? { label: 'Order', what: 'Lessons or items are in a new order' } : null,
    prerequisites ? { label: 'Map', what: 'The prerequisites between lessons' } : null,
  ]
  return lines.filter((line) => line !== null)
}

export const changesNothing = (changes: CourseChanges): boolean => linesOf(changes).length === 0

/** What changed, on a line for each kind of change. */
export function ChangeList({ changes }: { changes: CourseChanges }) {
  return <LabelledList lines={linesOf(changes).map(({ label, what }) => ({ label, text: what }))} />
}

/** The same in one line, for the history. */
export function changesInShort(changes: CourseChanges): string {
  const items = (verb: string, list: ChangedItem[]) =>
    list.map(({ kind, title }) => `${verb} ${KIND_LABEL[kind].toLowerCase()}: ${title}`)
  return [
    ...items('New', changes.added),
    ...items('Changed', changes.changed),
    ...linesOf({ ...changes, added: [], changed: [] }).map(
      ({ label, what }) => `${label}: ${what}`,
    ),
  ].join(' · ')
}

export function LabelledList({
  lines,
}: {
  lines: Array<{ key?: string; label: string; text: ReactNode }>
}) {
  return (
    <ul className="space-y-1.5 text-small text-ink">
      {lines.map(({ key, label, text }) => (
        <li key={key ?? label} className="flex flex-col gap-x-4 sm:flex-row">
          <strong className="w-24 shrink-0 font-semibold">{label}</strong>
          <span className="min-w-0 break-words">{text}</span>
        </li>
      ))}
    </ul>
  )
}
