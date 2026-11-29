import type {
  CertificateView,
  LessonContentView,
  ProgressUpdate,
  ProgressUpdateResult,
  QuizAnswers,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@elevate/core'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { unwrap } from './api-error'
import { classKeys } from './classes'

/**
 * Learning through a class seat (docs/designs/scheduled-classes-materials.md, "Learning through a
 * seat"): one function per seat route under `/me/classes/:enrollmentId`, each answering what its
 * sibling in `learning.ts` answers. A class enrollment is never sent to `/me/enrollments`, which
 * answers 404 for it.
 */

/** A planned lesson of the seat. 403 `lesson_not_open` while its set is closed. */
export function useClassLesson(enrollmentId: string, lessonId: string) {
  return useQuery({
    queryKey: classKeys.lesson(enrollmentId, lessonId),
    enabled: !!enrollmentId && !!lessonId,
    retry: false,
    queryFn: async () =>
      (
        await unwrap(
          await api.me.classes[':enrollmentId'].lessons[':lessonId'].$get({
            param: { enrollmentId, lessonId },
          }),
        )
      ).lesson as LessonContentView,
  })
}

export async function saveClassProgress(
  enrollmentId: string,
  artefactId: string,
  input: ProgressUpdate,
): Promise<ProgressUpdateResult> {
  return (await unwrap(
    await api.me.classes[':enrollmentId'].artefacts[':artefactId'].progress.$post({
      param: { enrollmentId, artefactId },
      json: input,
    }),
  )) as ProgressUpdateResult
}

export async function startClassQuiz(
  enrollmentId: string,
  quizId: string,
): Promise<QuizAttemptStart> {
  return (await unwrap(
    await api.me.classes[':enrollmentId'].quizzes[':quizId'].attempts.$post({
      param: { enrollmentId, quizId },
    }),
  )) as QuizAttemptStart
}

export async function submitClassQuiz(
  enrollmentId: string,
  quizId: string,
  attemptId: string,
  answers: QuizAnswers,
): Promise<QuizSubmitResult> {
  return (await unwrap(
    await api.me.classes[':enrollmentId'].quizzes[':quizId'].attempts[':attemptId'].submit.$post({
      param: { enrollmentId, quizId, attemptId },
      json: { answers },
    }),
  )) as QuizSubmitResult
}

/** The seat's class certificate, issued if now earned. */
export function useClassCertificate(enrollmentId: string) {
  return useQuery({
    queryKey: classKeys.certificate(enrollmentId),
    enabled: !!enrollmentId,
    retry: false,
    queryFn: async () =>
      (
        await unwrap(
          await api.me.classes[':enrollmentId'].certificate.$get({ param: { enrollmentId } }),
        )
      ).certificate as CertificateView,
  })
}
