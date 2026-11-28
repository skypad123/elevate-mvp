import type {
  CourseProgressView,
  EnrollmentDetail,
  ProgressUpdate,
  QuizAnswers,
} from '@elevate/core'
import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo } from 'react'
import { LessonPlayer } from '@/components/LessonPlayer'
import {
  learningKeys,
  saveProgress,
  startQuiz,
  submitQuiz,
  useEnrollment,
  useLesson,
} from '@/lib/learning'
import { usePreferences } from '@/lib/preferences'

/** A lesson of a self-paced enrolment, through `/me/enrollments`. */
export default function LessonScreen() {
  const {
    enrollmentId = '',
    lessonId = '',
    artefact: artefactParam,
  } = useLocalSearchParams<{ enrollmentId: string; lessonId: string; artefact?: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { t } = usePreferences()
  const lesson = useLesson(enrollmentId, lessonId)
  const enrollment = useEnrollment(enrollmentId)

  // Kept as one array between renders, so the player's callbacks that use it keep their identity.
  const lessonKey = useMemo(
    () => learningKeys.lesson(enrollmentId, lessonId),
    [enrollmentId, lessonId],
  )

  const lessonTitleById = useMemo(
    () => new Map((enrollment.data?.lessons ?? []).map((l) => [l.id, l.title])),
    [enrollment.data],
  )
  const lessonTitle = useCallback((id: string) => lessonTitleById.get(id), [lessonTitleById])

  const save = useCallback(
    (artefactId: string, input: ProgressUpdate) => saveProgress(enrollmentId, artefactId, input),
    [enrollmentId],
  )
  const start = useCallback((quizId: string) => startQuiz(enrollmentId, quizId), [enrollmentId])
  const submit = useCallback(
    (quizId: string, attemptId: string, answers: QuizAnswers) =>
      submitQuiz(enrollmentId, quizId, attemptId, answers),
    [enrollmentId],
  )

  const onCourseProgress = useCallback(
    (progress: CourseProgressView) => {
      queryClient.setQueryData(
        learningKeys.enrollment(enrollmentId),
        (old: EnrollmentDetail | undefined) => (old ? { ...old, progress } : old),
      )
      void queryClient.invalidateQueries({ queryKey: learningKeys.enrollment(enrollmentId) })
    },
    [enrollmentId, queryClient],
  )

  const openLesson = useCallback(
    (next: string) =>
      router.push({
        pathname: '/learn/[enrollmentId]/lesson/[lessonId]',
        params: { enrollmentId, lessonId: next },
      }),
    [enrollmentId, router],
  )

  const nextLocked = useCallback(
    (next: { title: string }, allDone: boolean) =>
      allDone ? null : t('learnerLearn.lesson.unlockNext', { title: next.title }),
    [t],
  )

  const back = useMemo(
    () => ({ href: `/learn/${enrollmentId}` as const, label: t('learnerLearn.backToCourse') }),
    [enrollmentId, t],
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
