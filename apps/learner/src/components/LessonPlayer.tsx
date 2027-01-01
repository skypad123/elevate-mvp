import type {
  ArtefactContentView,
  CourseProgressView,
  LessonContentView,
  ProgressUpdate,
  ProgressUpdateResult,
  QuizAnswers,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@elevate/core'
import { type QueryKey, type UseQueryResult, useQueryClient } from '@tanstack/react-query'
import { type Href, Link, useRouter } from 'expo-router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileAudio,
  FileText,
  Film,
  HelpCircle,
  Lock,
  type LucideIcon,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AudioArtefact } from '@/components/media/AudioArtefact'
import { VideoArtefact } from '@/components/media/VideoArtefact'
import { QuizRunner } from '@/components/QuizRunner'
import { RichText } from '@/components/RichText'
import { ApiError, useErrorMessage } from '@/lib/api-error'
import { formatMinutes } from '@/lib/format'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Badge, Button, Card, EmptyState, ProgressBar, Screen, Skeleton, Split, Text } from '@/ui'

const ICON: Record<ArtefactContentView['type'], LucideIcon> = {
  video: Film,
  audio: FileAudio,
  text: FileText,
  quiz: HelpCircle,
}

export type LessonPlayerProps = {
  lesson: UseQueryResult<LessonContentView>
  /** The query key of `lesson`, which progress and quiz results update. */
  lessonKey: QueryKey
  /** The artefact to open first, from the address. */
  artefactParam?: string
  /** A lesson's title as the learner's list of lessons names it. */
  lessonTitle: (lessonId: string) => string | undefined
  saveProgress: (artefactId: string, input: ProgressUpdate) => Promise<ProgressUpdateResult>
  startQuiz: (quizId: string) => Promise<QuizAttemptStart>
  submitQuiz: (quizId: string, attemptId: string, answers: QuizAnswers) => Promise<QuizSubmitResult>
  /** The course progress a save or a quiz result answered. */
  onCourseProgress: (progress: CourseProgressView) => void
  /** Where the top link, the error state and the last button go back to. */
  back: { href: Href; label: string; title?: string }
  openLesson: (lessonId: string) => void
  /** The sentence shown in place of the next-lesson button while the next lesson is locked, or null to show the button. */
  nextLocked: (next: { title: string }, allDone: boolean) => string | null
}

/**
 * The lesson player: a lesson's items, one at a time, with their progress. It reads no route
 * params and takes its data functions as inputs, so a self-paced enrolment and a class seat show
 * the same screen through their own routes.
 */
export function LessonPlayer({
  lesson,
  lessonKey,
  artefactParam,
  lessonTitle,
  saveProgress,
  startQuiz,
  submitQuiz,
  onCourseProgress,
  back,
  openLesson,
  nextLocked,
}: LessonPlayerProps) {
  const theme = useTheme()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { isLg } = useBreakpoint()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const [activeId, setActiveId] = useState<string | null>(null)
  const lastSaved = useRef<Record<string, number>>({})

  const artefacts = lesson.data?.artefacts ?? []
  useEffect(() => {
    if (!lesson.data || activeId) return
    const fromParam =
      typeof artefactParam === 'string' ? artefacts.find((a) => a.id === artefactParam) : undefined
    const next =
      fromParam ?? artefacts.find((a) => a.progress.status !== 'completed') ?? artefacts[0]
    if (next) setActiveId(next.id)
  }, [lesson.data, activeId, artefactParam, artefacts])

  const active = artefacts.find((a) => a.id === activeId) ?? null
  const activeIndex = active ? artefacts.indexOf(active) : -1

  const applyProgress = useCallback(
    (
      artefactId: string,
      patch: Partial<ArtefactContentView['progress']>,
      progress?: CourseProgressView,
    ) => {
      queryClient.setQueryData(lessonKey, (old: LessonContentView | undefined) =>
        old
          ? {
              ...old,
              artefacts: old.artefacts.map((a) =>
                a.id === artefactId ? { ...a, progress: { ...a.progress, ...patch } } : a,
              ),
            }
          : old,
      )
      if (progress) onCourseProgress(progress)
    },
    [lessonKey, onCourseProgress, queryClient],
  )

  const persist = useCallback(
    async (
      artefactId: string,
      input: { status?: 'in_progress' | 'completed'; positionSeconds?: number },
    ) => {
      applyProgress(artefactId, {
        ...(input.status ? { status: input.status } : {}),
        ...(input.positionSeconds !== undefined ? { positionSeconds: input.positionSeconds } : {}),
      })
      try {
        const result = await saveProgress(artefactId, input)
        applyProgress(artefactId, result.artefact, result.progress)
      } catch {
        // keep optimistic state; the next update retries
      }
    },
    [applyProgress, saveProgress],
  )

  const onMediaProgress = useCallback(
    (artefactId: string, seconds: number) => {
      const last = lastSaved.current[artefactId] ?? -10
      if (seconds - last >= 10) {
        lastSaved.current[artefactId] = seconds
        void persist(artefactId, { positionSeconds: seconds, status: 'in_progress' })
      }
    },
    [persist],
  )

  if (lesson.isPending) {
    return (
      <Screen>
        <View style={{ gap: theme.space[4] }}>
          <Skeleton width="30%" height={14} />
          <Skeleton width="70%" height={32} />
          <Skeleton height={320} radius={theme.radii.card} />
        </View>
      </Screen>
    )
  }
  if (lesson.isError) {
    const code = lesson.error instanceof ApiError ? lesson.error.code : null
    const locked = code === 'lesson_locked'
    const notOpen = code === 'lesson_not_open'
    return (
      <Screen maxWidth={640}>
        <EmptyState
          icon={Lock}
          tone={locked || notOpen ? 'neutral' : 'danger'}
          eyebrow={
            locked
              ? t('learnerLearn.lesson.locked.eyebrow')
              : notOpen
                ? t('learnerLearn.lesson.notOpen.eyebrow')
                : undefined
          }
          title={
            locked
              ? t('learnerLearn.lesson.locked.title')
              : notOpen
                ? t('learnerLearn.lesson.notOpen.title')
                : t('learnerLearn.lesson.loadError')
          }
          body={errorMessage(lesson.error)}
          action={{
            label: back.label,
            onPress: () => router.replace(back.href),
          }}
        />
      </Screen>
    )
  }
  const l = lesson.data
  const allDone = artefacts.every((a) => a.progress.status === 'completed')
  const lessonPercent = artefacts.length
    ? Math.round(
        (artefacts.filter((a) => a.progress.status === 'completed').length / artefacts.length) *
          100,
      )
    : 0
  const nextLockedText = l.next && l.next.status === 'locked' ? nextLocked(l.next, allDone) : null

  const strip = (
    <View style={{ gap: theme.space[2] }}>
      {artefacts.map((a, i) => {
        const Icon = ICON[a.type]
        const isActive = a.id === activeId
        const done = a.progress.status === 'completed'
        return (
          <Pressable
            key={a.id}
            onPress={() => setActiveId(a.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[3],
              padding: theme.space[3],
              borderRadius: theme.radii.control,
              borderWidth: 1,
              borderColor: isActive ? theme.colors.brandFg : theme.colors.border,
              backgroundColor: isActive ? theme.colors.brandTint : theme.colors.surface,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: theme.radii.sm,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: done ? theme.colors.brand : theme.colors.surfaceMuted,
              }}
            >
              {done ? (
                <Check size={16} color={theme.colors.brandInk} strokeWidth={3} />
              ) : (
                <Icon size={15} color={theme.colors.inkSecondary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="smallStrong" numberOfLines={1} tone={isActive ? 'brand' : 'ink'}>
                {t('learnerLearn.numbered', { number: i + 1, title: a.title })}
              </Text>
              <Text variant="note" tone="tertiary">
                {[
                  t(`learnerLearn.artefactType.${a.type}`),
                  formatMinutes(a.durationSeconds, t),
                  a.progress.status === 'in_progress' ? t('learnerLearn.lesson.inProgress') : '',
                ]
                  .filter(Boolean)
                  .join(t('learnerLearn.meta.separator'))}
              </Text>
            </View>
          </Pressable>
        )
      })}
    </View>
  )

  const content = active ? (
    <View style={{ gap: theme.space[4] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
        <Badge label={t(`learnerLearn.artefactType.${active.type}`)} tone="neutral" />
        {active.progress.status === 'completed' ? (
          <Badge label={t('learnerLearn.completed')} tone="success" />
        ) : null}
        {active.durationSeconds ? <Badge label={formatMinutes(active.durationSeconds, t)} /> : null}
      </View>
      <Text variant="h2">{active.title}</Text>
      {active.type === 'video' ? (
        active.playback && active.playback.kind === 'video' ? (
          // No larger than a laptop's whole width, so that the picture stays in view.
          <View style={{ width: '100%', maxWidth: theme.breakpoints.xl }}>
            <VideoArtefact
              key={active.id}
              playback={active.playback}
              startAt={active.progress.positionSeconds}
              onProgress={(s) => onMediaProgress(active.id, s)}
              onEnded={() => void persist(active.id, { status: 'completed' })}
            />
          </View>
        ) : (
          <Card muted>
            <Text tone="secondary">
              {active.mediaStatus === 'processing' || active.mediaStatus === 'pending'
                ? t('learnerLearn.lesson.video.processing')
                : t('learnerLearn.lesson.video.unavailable')}
            </Text>
          </Card>
        )
      ) : null}
      {active.type === 'audio' ? (
        active.playback && active.playback.kind === 'audio' ? (
          <AudioArtefact
            key={active.id}
            url={active.playback.url}
            title={active.title}
            startAt={active.progress.positionSeconds}
            onProgress={(s) => onMediaProgress(active.id, s)}
            onEnded={() => void persist(active.id, { status: 'completed' })}
          />
        ) : (
          <Card muted>
            <Text tone="secondary">{t('learnerLearn.lesson.audio.unavailable')}</Text>
          </Card>
        )
      ) : null}
      {active.type === 'text' ? (
        <Card>
          {/* A reading keeps a readable line however wide the page is. */}
          <View
            style={{
              width: '100%',
              maxWidth: theme.layout.readingMaxWidth,
              alignSelf: 'center',
              gap: theme.space[4],
              paddingVertical: isLg ? theme.space[6] : 0,
            }}
          >
            <RichText doc={active.content} />
            {active.progress.status !== 'completed' ? (
              <Button
                label={t('learnerLearn.lesson.markRead')}
                variant="primary"
                icon={Check}
                onPress={() => void persist(active.id, { status: 'completed' })}
              />
            ) : null}
          </View>
        </Card>
      ) : null}
      {active.type === 'quiz' ? (
        <QuizRunner
          key={active.id}
          start={startQuiz}
          submit={submitQuiz}
          artefact={active}
          onUpdated={(result) => {
            applyProgress(
              active.id,
              result.passed ? { status: 'completed' } : { status: 'in_progress' },
              result.progress,
            )
            void queryClient.invalidateQueries({ queryKey: lessonKey })
          }}
          onAttemptEnded={() => void queryClient.invalidateQueries({ queryKey: lessonKey })}
        />
      ) : null}
      {(active.type === 'video' || active.type === 'audio') &&
      active.progress.status !== 'completed' ? (
        <Button
          label={t('learnerLearn.lesson.markWatched')}
          variant="ghost"
          size="sm"
          onPress={() => void persist(active.id, { status: 'completed' })}
        />
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: theme.space[3],
          flexWrap: 'wrap',
        }}
      >
        <Button
          label={t('learnerLearn.lesson.previous')}
          variant="secondary"
          icon={ArrowLeft}
          disabled={activeIndex <= 0}
          onPress={() => setActiveId(artefacts[activeIndex - 1]?.id ?? null)}
        />
        {activeIndex < artefacts.length - 1 ? (
          <Button
            label={t('learnerLearn.lesson.next')}
            variant="primary"
            iconRight={ArrowRight}
            onPress={() => setActiveId(artefacts[activeIndex + 1]?.id ?? null)}
          />
        ) : l.next ? (
          nextLockedText !== null ? (
            <Text variant="small" tone="tertiary">
              {nextLockedText}
            </Text>
          ) : (
            <Button
              label={t('learnerLearn.lesson.nextLesson', { title: l.next.title })}
              variant="accent"
              iconRight={ArrowRight}
              onPress={() => openLesson(l.next?.lessonId ?? '')}
            />
          )
        ) : (
          <Button
            label={back.label}
            variant="accent"
            iconRight={ArrowRight}
            onPress={() => router.replace(back.href)}
          />
        )}
      </View>
    </View>
  ) : (
    <EmptyState
      title={t('learnerLearn.lesson.empty.title')}
      body={t('learnerLearn.lesson.empty.body')}
    />
  )

  return (
    <Screen>
      <View style={{ gap: theme.space[5] }}>
        <Link href={back.href} asChild>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={theme.colors.inkSecondary} />
            <Text variant="small" tone="secondary" numberOfLines={1}>
              {back.title ?? l.course.title}
            </Text>
          </Pressable>
        </Link>
        <View style={{ gap: theme.space[2] }}>
          <Text variant="eyebrow" tone="secondary">
            {l.previous
              ? t('learnerLearn.lesson.numberAfter', {
                  number: l.lesson.position + 1,
                  title: lessonTitle(l.previous.lessonId) ?? l.previous.title,
                })
              : t('learnerLearn.lesson.number', { number: l.lesson.position + 1 })}
          </Text>
          <Text variant="h1">{l.lesson.title}</Text>
          {l.lesson.summary ? <Text tone="secondary">{l.lesson.summary}</Text> : null}
          <ProgressBar percent={lessonPercent} />
        </View>
        {isLg ? (
          <Split
            aside={
              <Card style={{ gap: theme.space[3] }}>
                <Text variant="eyebrow" tone="secondary">
                  {t('learnerLearn.lesson.contents')}
                </Text>
                {strip}
              </Card>
            }
          >
            {content}
          </Split>
        ) : (
          <View style={{ gap: theme.space[5] }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: theme.space[2] }}
            >
              {artefacts.map((a, i) => {
                const isActive = a.id === activeId
                const done = a.progress.status === 'completed'
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => setActiveId(a.id)}
                    style={{
                      paddingHorizontal: 14,
                      height: theme.sizes.controlSm,
                      borderRadius: theme.radii.control,
                      borderWidth: 1,
                      borderColor: isActive ? theme.colors.brand : theme.colors.borderStrong,
                      backgroundColor: isActive ? theme.colors.brand : theme.colors.surface,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    {done ? (
                      <Check
                        size={14}
                        color={isActive ? theme.colors.brandInk : theme.colors.brandFg}
                        strokeWidth={3}
                      />
                    ) : null}
                    <Text
                      variant="smallStrong"
                      style={{
                        color: isActive ? theme.colors.brandInk : theme.colors.inkSecondary,
                      }}
                    >
                      {t('learnerLearn.numbered', { number: i + 1, title: a.title })}
                    </Text>
                  </Pressable>
                )
              })}
            </ScrollView>
            {content}
          </View>
        )}
      </View>
    </Screen>
  )
}
