import type { ProgressUpdate, QuizAnswers } from '@elevate/core'
import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo } from 'react'
import { LessonPlayer } from '@/components/LessonPlayer'
import {
  saveClassProgress,
  startClassQuiz,
  submitClassQuiz,
  useClassLesson,
} from '@/lib/class-learning'
import { classKeys, useClassPage } from '@/lib/classes'
import { usePreferences } from '@/lib/preferences'

/**
 * A planned lesson of a class seat, through `/me/classes/:enrollmentId`
 * (docs/designs/scheduled-classes-materials.md, "Learning through a seat"). A write can complete
 * the seat and issue its certificate, so it refreshes the class page and the certificate. A
 * locked next lesson is one whose session has not started; finishing this one does not open it.
 */
export default function ClassLessonScreen() {
  const {
    enrollmentId = '',
    lessonId = '',
    artefact: artefactParam,
  } = useLocalSearchParams<{ enrollmentId: string; lessonId: string; artefact?: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { t } = usePreferences()
  const lesson = useClassLesson(enrollmentId, lessonId)
  const page = useClassPage(enrollmentId)

  // Kept as one array between renders, so the player's callbacks that use it keep their identity.
  const lessonKey = useMemo(
    () => classKeys.lesson(enrollmentId, lessonId),
    [enrollmentId, lessonId],
  )

  // Every planned lesson, from every set of the page.
  const lessonTitleById = useMemo(
    () =>
      new Map(
        (page.data?.materials.sets ?? []).flatMap((set) =>
          set.lessons.map((l) => [l.id, l.title] as const),
        ),
      ),
    [page.data],
  )
  const lessonTitle = useCallback((id: string) => lessonTitleById.get(id), [lessonTitleById])

  const save = useCallback(
    (artefactId: string, input: ProgressUpdate) =>
      saveClassProgress(enrollmentId, artefactId, input),
    [enrollmentId],
  )
  const start = useCallback(
    (quizId: string) => startClassQuiz(enrollmentId, quizId),
    [enrollmentId],
  )
  const submit = useCallback(
    (quizId: string, attemptId: string, answers: QuizAnswers) =>
      submitClassQuiz(enrollmentId, quizId, attemptId, answers),
    [enrollmentId],
  )

  const onCourseProgress = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: classKeys.page(enrollmentId) })
    void queryClient.invalidateQueries({ queryKey: classKeys.certificate(enrollmentId) })
  }, [enrollmentId, queryClient])

  const openLesson = useCallback(
    (next: string) =>
      router.push({
        pathname: '/class/[enrollmentId]/lesson/[lessonId]',
        params: { enrollmentId, lessonId: next },
      }),
    [enrollmentId, router],
  )

  // Whatever `allDone` is: a seat's next lesson opens with its session, not with this one.
  const nextLocked = useCallback(
    (next: { title: string }) => t('learnerLearn.lesson.nextNotOpen', { title: next.title }),
    [t],
  )

  const className = page.data?.class.name
  const back = useMemo(
    () => ({
      href: `/class/${enrollmentId}` as const,
      label: t('learnerLearn.backToClass'),
      title: className,
    }),
    [enrollmentId, t, className],
  )

  return (
    <LessonPlayer
      lesson={lesson}
      lessonKey={lessonKey}
      artefactParam={artefactParam}
      lessonTitle={lessonTitle}
      saveProgress={save}
      startQuiz={start}
      submitQuiz={submit}
      onCourseProgress={onCourseProgress}
      back={back}
      openLesson={openLesson}
      nextLocked={nextLocked}
    />
  )
}
