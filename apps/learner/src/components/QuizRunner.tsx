import type {
  ArtefactContentView,
  LearnerQuiz,
  QuizAnswers,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@elevate/core'
import type { Translator } from '@elevate/i18n'
import { CheckCircle2, CircleAlert, Clock, HelpCircle, Trophy, XCircle } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { ApiError, useErrorMessage } from '@/lib/api-error'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Badge, Button, Card, Grid, Text } from '@/ui'

type QuizArtefact = Extract<ArtefactContentView, { type: 'quiz' }>
type Phase =
  | { kind: 'intro' }
  | { kind: 'taking'; attemptId: string; quiz: LearnerQuiz; expiresAt: string | null }
  | { kind: 'result'; result: QuizSubmitResult }

function useCountdown(expiresAt: string | null): number | null {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    if (!expiresAt) {
      setLeft(null)
      return
    }
    const tick = () =>
      setLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  return left
}

/** The instructions before an attempt: one whole message for each case. */
function introText(
  t: Translator,
  attempts: Pick<QuizArtefact['attempts'], 'max' | 'used' | 'bestScore'>,
): string {
  const best = attempts.bestScore
  if (attempts.max === 1) {
    return best !== null
      ? t('learnerLearn.quiz.intro.single.best', { score: best })
      : t('learnerLearn.quiz.intro.single')
  }
  const count = attempts.max - attempts.used
  if (best !== null) {
    return t(
      count === 1
        ? 'learnerLearn.quiz.intro.more.one.best'
        : 'learnerLearn.quiz.intro.more.other.best',
      { count, score: best },
    )
  }
  return t(
    count === 1 ? 'learnerLearn.quiz.intro.more.one' : 'learnerLearn.quiz.intro.more.other',
    {
      count,
    },
  )
}

/** The attempt is over on the server: time ran out, or another submit got there first. */
const attemptOver = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'attempt_expired' || error.code === 'already_submitted')

/**
 * A quiz artefact: the instructions, an attempt and its result. The data functions are inputs, so
 * a class seat's quiz goes through the class routes, where the open check runs.
 */
export function QuizRunner({
  start,
  submit,
  artefact,
  onUpdated,
  onAttemptEnded,
}: {
  start: (quizId: string) => Promise<QuizAttemptStart>
  submit: (quizId: string, attemptId: string, answers: QuizAnswers) => Promise<QuizSubmitResult>
  artefact: QuizArtefact
  onUpdated: (result: QuizSubmitResult) => void
  /** An attempt ended without a result (it ran out of time): reload the attempts left. */
  onAttemptEnded?: () => void
}) {
  const theme = useTheme()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' })
  const [answers, setAnswers] = useState<QuizAnswers>({})
  const [busy, setBusy] = useState(false)
  // The failed request itself, worded at render so a language switch rewords it.
  const [error, setError] = useState<{ error: unknown } | null>(null)
  const secondsLeft = useCountdown(phase.kind === 'taking' ? phase.expiresAt : null)
  const { attempts } = artefact
  const quizId = artefact.quizId

  const begin = async () => {
    if (!quizId) return
    setBusy(true)
    setError(null)
    try {
      const started = await start(quizId)
      setAnswers({})
      setPhase({
        kind: 'taking',
        attemptId: started.attempt.id,
        quiz: started.quiz,
        expiresAt: started.attempt.expiresAt,
      })
    } catch (e) {
      setError({ error: e })
    } finally {
      setBusy(false)
    }
  }

  const send = async () => {
    if (phase.kind !== 'taking' || !quizId) return
    setBusy(true)
    setError(null)
    try {
      const result = await submit(quizId, phase.attemptId, answers)
      setPhase({ kind: 'result', result })
      onUpdated(result)
    } catch (e) {
      setError({ error: e })
      // Submitting again would only answer already_submitted: the attempt is over, so go back to
      // the start, where the error says why and the attempts left are reloaded.
      if (attemptOver(e)) {
        setPhase({ kind: 'intro' })
        onAttemptEnded?.()
      }
    } finally {
      setBusy(false)
    }
  }

  // Auto-submit when the time limit runs out, once per attempt: a failed submit must not run again
  // when `busy` flips back. A ref keeps the latest send without re-running the effect.
  const submitRef = useRef(send)
  submitRef.current = send
  const autoSubmitted = useRef<string | null>(null)
  const takingId = phase.kind === 'taking' ? phase.attemptId : null
  useEffect(() => {
    if (takingId === null || secondsLeft !== 0 || busy || autoSubmitted.current === takingId) return
    autoSubmitted.current = takingId
    void submitRef.current()
  }, [secondsLeft, takingId, busy])

  // Two questions beside each other where each still has the width of a laptop's lesson.
  const columns = useBreakpoint().is2xl ? 2 : 1
  const total = artefact.quiz?.questions.length ?? 0
  const answered = useMemo(
    () => (phase.kind === 'taking' ? phase.quiz.questions.filter((q) => answers[q.id]).length : 0),
    [answers, phase],
  )

  if (!artefact.quiz || !quizId) {
    return (
      <Card muted>
        <Text tone="secondary">{t('learnerLearn.quiz.noQuestions')}</Text>
      </Card>
    )
  }

  if (phase.kind === 'intro') {
    const exhausted = !attempts.passed && attempts.used >= attempts.max
    return (
      <Card style={{ gap: theme.space[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
          {attempts.passed ? (
            <Trophy size={22} color={theme.colors.brandFg} />
          ) : (
            <HelpCircle size={22} color={theme.colors.brandFg} />
          )}
          <Text variant="h2">
            {attempts.passed ? t('learnerLearn.quiz.passed.title') : artefact.title}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] }}>
          <Badge
            label={t(
              total === 1 ? 'learnerLearn.quiz.questions.one' : 'learnerLearn.quiz.questions.other',
              { count: total },
            )}
          />
          <Badge
            label={t('learnerLearn.quiz.passMark', { percent: artefact.quiz.passMarkPercent })}
            tone="brand"
          />
          <Badge
            label={t(
              attempts.max === 1
                ? 'learnerLearn.quiz.attemptsUsed.one'
                : 'learnerLearn.quiz.attemptsUsed.other',
              { used: attempts.used, max: attempts.max },
            )}
            tone={exhausted ? 'danger' : 'neutral'}
          />
          {artefact.quiz.timeLimitMinutes ? (
            <Badge
              label={t('learnerLearn.quiz.timeLimit', {
                minutes: artefact.quiz.timeLimitMinutes,
              })}
              tone="warning"
            />
          ) : null}
        </View>
        {attempts.passed ? (
          <Text tone="secondary">
            {t('learnerLearn.quiz.passedBody', { score: attempts.bestScore ?? 0 })}
          </Text>
        ) : exhausted ? (
          <Text tone="danger">
            {t('learnerLearn.quiz.exhausted', { score: attempts.bestScore ?? 0 })}
          </Text>
        ) : (
          <>
            <Text tone="secondary">{introText(t, attempts)}</Text>
            <Button
              label={
                attempts.open ? t('learnerLearn.quiz.resumeAttempt') : t('learnerLearn.quiz.start')
              }
              variant="accent"
              size="lg"
              loading={busy}
              onPress={begin}
            />
          </>
        )}
        {error ? (
          <Text variant="small" tone="danger">
            {errorMessage(error.error)}
          </Text>
        ) : null}
      </Card>
    )
  }

  if (phase.kind === 'taking') {
    return (
      <View style={{ gap: theme.space[4] }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Text variant="eyebrow" tone="secondary">
            {t('learnerLearn.quiz.answered', { answered, total: phase.quiz.questions.length })}
          </Text>
          {secondsLeft !== null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Clock
                size={14}
                color={secondsLeft < 60 ? theme.colors.danger : theme.colors.inkTertiary}
              />
              <Text variant="smallStrong" tone={secondsLeft < 60 ? 'danger' : 'secondary'}>
                {Math.floor(secondsLeft / 60)}:{(secondsLeft % 60).toString().padStart(2, '0')}
              </Text>
            </View>
          ) : null}
        </View>
        <Grid columns={columns} gap={theme.space[4]}>
          {phase.quiz.questions.map((q, i) => (
            <Card key={q.id} style={{ gap: theme.space[3] }}>
              <Text variant="h3">
                {t('learnerLearn.numbered', { number: i + 1, title: q.prompt })}
              </Text>
              <View style={{ gap: theme.space[2] }}>
                {q.options.map((o) => {
                  const selected = answers[q.id] === o.id
                  return (
                    <Pressable
                      key={o.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: theme.space[3],
                        padding: theme.space[3],
                        borderRadius: theme.radii.control,
                        borderWidth: 1,
                        borderColor: selected ? theme.colors.brandFg : theme.colors.border,
                        backgroundColor: selected ? theme.colors.brandTint : theme.colors.surface,
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <View
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          borderWidth: 2,
                          borderColor: selected ? theme.colors.brandFg : theme.colors.borderStrong,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {selected ? (
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: theme.colors.brandFg,
                            }}
                          />
                        ) : null}
                      </View>
                      <Text style={{ flex: 1 }}>{o.text}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </Card>
          ))}
        </Grid>
        {error ? (
          <Text variant="small" tone="danger">
            {errorMessage(error.error)}
          </Text>
        ) : null}
        <Button
          label={t('learnerLearn.quiz.submit')}
          variant="accent"
          size="lg"
          loading={busy}
          disabled={answered < phase.quiz.questions.length}
          onPress={send}
        />
      </View>
    )
  }

  const { result } = phase
  return (
    <View style={{ gap: theme.space[4] }}>
      <Card style={{ alignItems: 'center', gap: theme.space[2] }}>
        {result.passed ? (
          <CheckCircle2 size={40} color={theme.colors.success} />
        ) : (
          <CircleAlert size={40} color={theme.colors.warning} />
        )}
        <Text variant="eyebrow" tone={result.passed ? 'success' : 'warning'}>
          {result.passed
            ? t('learnerLearn.quiz.result.passed')
            : t('learnerLearn.quiz.result.notYet')}
        </Text>
        <Text variant="display" style={{ fontSize: 48, lineHeight: 52 }}>
          {t('learnerLearn.percent', { percent: result.grade.scorePercent })}
        </Text>
        <Text tone="secondary" align="center">
          {t('learnerLearn.quiz.result.summary', {
            correct: result.grade.correctCount,
            total: result.grade.totalQuestions,
            passMark: artefact.quiz.passMarkPercent,
          })}
        </Text>
        {!result.passed && result.attemptsRemaining > 0 ? (
          <Button
            label={t('learnerLearn.quiz.tryAgain', { count: result.attemptsRemaining })}
            variant="accent"
            centered
            onPress={begin}
            loading={busy}
          />
        ) : null}
        {!result.passed && result.attemptsRemaining === 0 ? (
          <Text tone="danger">{t('learnerLearn.quiz.noAttemptsLeft')}</Text>
        ) : null}
      </Card>
      <Grid columns={columns} gap={theme.space[3]}>
        {result.grade.perQuestion.map((p, i) => {
          const q = artefact.quiz?.questions.find((x) => x.id === p.questionId)
          const chosen = q?.options.find((o) => o.id === p.selectedOptionId)?.text
          const correct = q?.options.find((o) => o.id === p.correctOptionId)?.text
          return (
            <Card
              key={p.questionId}
              style={{
                gap: 6,
                borderColor: p.correct ? theme.colors.success : theme.colors.danger,
              }}
            >
              <View style={{ flexDirection: 'row', gap: theme.space[2], alignItems: 'flex-start' }}>
                {p.correct ? (
                  <CheckCircle2 size={18} color={theme.colors.success} />
                ) : (
                  <XCircle size={18} color={theme.colors.danger} />
                )}
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {t('learnerLearn.numbered', { number: i + 1, title: q?.prompt ?? '' })}
                </Text>
              </View>
              <Text variant="small" tone={p.correct ? 'success' : 'danger'}>
                {chosen === undefined
                  ? t('learnerLearn.quiz.noAnswer')
                  : t('learnerLearn.quiz.yourAnswer', { answer: chosen })}
              </Text>
              {!p.correct ? (
                <Text variant="small" tone="secondary">
                  {t('learnerLearn.quiz.correctAnswer', { answer: correct ?? '' })}
                </Text>
              ) : null}
              {p.explanation ? (
                <Text variant="small" tone="secondary">
                  {p.explanation}
                </Text>
              ) : null}
            </Card>
          )
        })}
      </Grid>
    </View>
  )
}
