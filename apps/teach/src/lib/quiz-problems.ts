import type { ArtefactView, QuizDefinitionInput } from '@elevate/core'

export type QuestionInput = QuizDefinitionInput['questions'][number]

/** What one question still needs, as the quiz says it and as the Publish tab does. */
export type QuestionProblem = {
  /** "Pick the right answer", on the question itself. */
  todo: string
  /** "has no right answer", after the question's number and quiz. */
  lacks: string
  /** "Pick one", on the button that leads there. */
  action: string
}

/** The first thing a question needs before it can be published, or null when it is finished. */
export function questionProblem({ prompt, options }: QuestionInput): QuestionProblem | null {
  if (!prompt.trim())
    return { todo: 'Write the question', lacks: 'is not written yet', action: 'Write it' }
  if (options.filter((o) => o.text.trim()).length < 2)
    return { todo: 'Add another answer', lacks: 'needs at least two answers', action: 'Add one' }
  if (options.some((o) => !o.text.trim()))
    return {
      todo: 'Fill in the empty answer',
      lacks: 'has an empty answer',
      action: 'Fill it in',
    }
  if (options.filter((o) => o.correct).length !== 1)
    return { todo: 'Pick the right answer', lacks: 'has no right answer', action: 'Pick one' }
  return null
}

/** The first unfinished question of a quiz, with its number. */
export function unfinishedQuestion(
  quiz: ArtefactView['quiz'],
): { id: string; number: number; problem: QuestionProblem } | null {
  for (const [i, question] of (quiz?.questions ?? []).entries()) {
    const problem = questionProblem(question)
    if (problem) return { id: question.id, number: i + 1, problem }
  }
  return null
}

const inRange = (n: number | null, from: number, to: number) =>
  n !== null && Number.isInteger(n) && n >= from && n <= to

/** What each setting of a quiz may be, as `quizDefinitionSchema` has it. */
export const QUIZ_LIMITS = {
  passMarkPercent: [1, 100],
  maxAttempts: [1, 10],
  timeLimitMinutes: [1, 180],
} as const

export function settingFits(setting: keyof typeof QUIZ_LIMITS, value: number | null): boolean {
  const [from, to] = QUIZ_LIMITS[setting]
  return (setting === 'timeLimitMinutes' && value === null) || inRange(value, from, to)
}

export const settingsFit = (quiz: QuizDefinitionInput): boolean =>
  settingFits('passMarkPercent', quiz.passMarkPercent) &&
  settingFits('maxAttempts', quiz.maxAttempts ?? 1) &&
  settingFits('timeLimitMinutes', quiz.timeLimitMinutes ?? null)

/** The `at` of a quiz whose settings cannot be published as they are. */
export const QUIZ_SETTINGS = 'settings'
