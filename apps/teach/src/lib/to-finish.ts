import type { ArtefactView, CourseView, PublishProblem } from '@elevate/core'
import { Flag, type LucideIcon, Settings } from 'lucide-react'
import { stableId } from './courses'
import { type Goal, itemTarget } from './editor'
import { KINDS } from './item-facts'
import { QUIZ_SETTINGS, settingsFit, unfinishedQuestion } from './quiz-problems'
import type { Upload } from './uploads'

/** One thing between a draft and its publication: what it is, where, and what opens it. */
export type ToFinish = {
  key: string
  icon: LucideIcon
  title: string
  where: string | null
  action: string
  /** Null for the one thing that is not in the course: being paid. */
  to: Goal | null
}

/** The problems with the course itself, by code. The others are about one lesson or item. */
const COURSE: Partial<Record<PublishProblem['code'], Omit<ToFinish, 'key' | 'icon' | 'where'>>> = {
  title: { title: 'The title is too short', action: 'Change it', to: at('title') },
  summary: {
    title: 'The summary needs at least 20 characters',
    action: 'Write it',
    to: at('summary'),
  },
  category: { title: 'The course has no category', action: 'Pick one', to: at('category') },
  description: {
    title: 'The course has no description',
    action: 'Write it',
    to: at('description'),
  },
  thumbnail: { title: 'The course has no cover image', action: 'Add one', to: at('cover') },
  price: {
    title: 'The price has to be S$1.00 or more, or free',
    action: 'Change it',
    to: at('price'),
  },
  no_lessons: {
    title: 'The course has no lessons',
    action: 'Add one',
    to: { tab: 'curriculum' },
  },
  stripe: {
    title: 'Learners cannot pay you yet',
    action: 'Set up payments',
    to: null,
  },
}
function at(field: string): Goal {
  return { tab: 'details', at: field }
}

function mediaProblem(item: ArtefactView, upload: Upload | undefined) {
  const name = `“${item.title}”`
  const a = item.type === 'audio' ? 'audio' : 'video'
  if (upload?.state === 'uploading' || upload?.state === 'waiting')
    return { title: `${name} is still uploading, ${upload.percent}%`, action: 'Show' }
  if (upload?.state === 'failed') return { title: `${name} was not uploaded`, action: 'Try again' }
  if (!item.media) return { title: `${name} has no ${a} yet`, action: 'Add it' }
  return item.media.status === 'errored'
    ? { title: `${name} could not be processed`, action: 'Replace it' }
    : { title: `${name} is still being processed`, action: 'Show' }
}

function itemProblem(
  code: PublishProblem['code'],
  item: ArtefactView,
  upload: Upload | undefined,
): { title: string; action: string; at?: string } {
  const name = `“${item.title}”`
  if (code === 'media_not_ready') return mediaProblem(item, upload)
  if (code === 'empty_text') return { title: `${name} is empty`, action: 'Write it' }
  if (code === 'empty_quiz') return { title: `${name} has no questions`, action: 'Write one' }
  const question = unfinishedQuestion(item.quiz)
  if (question)
    return {
      title: `Question ${question.number} of ${name} ${question.problem.lacks}`,
      action: question.problem.action,
      at: question.id,
    }
  if (item.quiz && !settingsFit(item.quiz))
    return {
      title: `The pass mark, attempts or time limit of ${name} cannot be used`,
      action: 'Change it',
      at: QUIZ_SETTINGS,
    }
  return { title: `${name} is not finished`, action: 'Open it' }
}

/** What the checklist found, each with the exact place that settles it. */
export function toFinish(course: CourseView, uploads: readonly Upload[]): ToFinish[] {
  return course.checklist.problems.map((problem): ToFinish => {
    const { code, lessonId, artefactId, message } = problem
    const key = [code, lessonId, artefactId].join()
    const number = course.lessons.findIndex((l) => l.id === lessonId)
    const lesson = course.lessons[number]
    const where = lesson ? `Lesson ${number + 1}, ${lesson.title}` : null
    const item = lesson?.artefacts.find((a) => a.id === artefactId)
    if (item) {
      const upload = uploads.find((u) => u.target === itemTarget(stableId(item)))
      const { at, ...said } = itemProblem(code, item, upload)
      const to: Goal = { tab: 'curriculum', item: stableId(item), at }
      return { key, icon: KINDS[item.type].icon, where, ...said, to }
    }
    if (lesson)
      return {
        key,
        icon: Flag,
        title: `“${lesson.title}” has nothing in it`,
        where: `Lesson ${number + 1}`,
        action: 'Add to it',
        to: { tab: 'curriculum', lesson: stableId(lesson) },
      }
    const own = COURSE[code]
    return own
      ? { key, icon: Settings, where: null, ...own }
      : {
          key,
          icon: Settings,
          title: message,
          where: null,
          action: 'Open the map',
          to: { tab: 'map' },
        }
  })
}

const CHECKS: Array<{ label: string; codes: Array<PublishProblem['code']> }> = [
  { label: 'title', codes: ['title'] },
  { label: 'summary', codes: ['summary'] },
  { label: 'description', codes: ['description'] },
  { label: 'category', codes: ['category'] },
  { label: 'cover', codes: ['thumbnail'] },
  { label: 'price', codes: ['price'] },
  { label: 'payments', codes: ['stripe'] },
  { label: 'order of lessons', codes: ['prerequisites'] },
  {
    label: 'lessons and what is in them',
    codes: [
      'no_lessons',
      'empty_lesson',
      'media_not_ready',
      'empty_text',
      'empty_quiz',
      'incomplete_quiz',
    ],
  },
]

/** The checks that a draft passes, by what they are about. */
export function passedChecks(course: CourseView): string[] {
  const found = new Set(course.checklist.problems.map((p) => p.code))
  return CHECKS.filter(({ codes }) => !codes.some((c) => found.has(c))).map(({ label }) => label)
}
