import type { EnrollmentDetail } from '@elevate/core'
import { translate } from '@elevate/i18n'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter, screen as routerScreen } from 'expo-router/testing-library'
import { Text } from 'react-native'
import LessonScreen from '@/app/learn/[enrollmentId]/lesson/[lessonId]'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'
import { errorResponse, lessonContent, progress, user } from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

// The players load native modules Jest cannot run, and these lessons have no audio or video.
jest.mock('@/components/media/AudioArtefact', () => ({ AudioArtefact: () => null }))
jest.mock('@/components/media/VideoArtefact', () => ({ VideoArtefact: () => null }))

const getMe = api.auth.me.$get as unknown as jest.Mock
const enrollmentRoutes = api.me.enrollments[':id']
const getEnrollment = enrollmentRoutes.$get as unknown as jest.Mock
const getLesson = enrollmentRoutes.lessons[':lessonId'].$get as unknown as jest.Mock
const postProgress = enrollmentRoutes.artefacts[':artefactId'].progress
  .$post as unknown as jest.Mock
const postAttempt = enrollmentRoutes.quizzes[':quizId'].attempts.$post as unknown as jest.Mock

const classRoutes = api.me.classes[':enrollmentId']
/** Every mock under `/me/classes/:enrollmentId`, none of which a self-paced lesson may call. */
const classMocks = [
  classRoutes.$get,
  classRoutes.withdraw.$post,
  classRoutes.lessons[':lessonId'].$get,
  classRoutes.artefacts[':artefactId'].progress.$post,
  classRoutes.quizzes[':quizId'].attempts.$post,
  classRoutes.quizzes[':quizId'].attempts[':attemptId'].submit.$post,
  classRoutes.files[':fileId'].$get,
  classRoutes.certificate.$get,
] as unknown as jest.Mock[]

/** The screen reads only the ids and titles of the enrolment's lessons. */
const enrollment = {
  enrollment: {
    lessons: [
      { id: 'l1', title: 'Centering' },
      { id: 'l2', title: 'Pulling walls' },
    ],
  } as unknown as EnrollmentDetail,
}

async function renderLesson(query = '') {
  await tokenStorage.set('token')
  getMe.mockResolvedValue(jsonResponse({ user }))
  getEnrollment.mockResolvedValue(jsonResponse(enrollment))
  await renderRouter(
    {
      'learn/[enrollmentId]/lesson/[lessonId]': LessonScreen,
      'learn/[enrollmentId]/index': () => <Text>Course screen</Text>,
      index: () => null,
    },
    { initialUrl: `/learn/e1/lesson/l1${query}`, wrapper: TestProviders },
  )
}

beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  await AsyncStorage.clear()
  await tokenStorage.clear()
  getLesson.mockResolvedValue(jsonResponse({ lesson: lessonContent() }))
})
afterEach(() => {
  for (const mock of classMocks) expect(mock).not.toHaveBeenCalled()
})

describe('a lesson of a self-paced enrolment', () => {
  it('loads the lesson and the enrolment through the enrolment routes', async () => {
    await renderLesson()
    expect(await screen.findByText('Centering')).toBeTruthy()
    expect(getLesson).toHaveBeenCalledWith({ param: { id: 'e1', lessonId: 'l1' } })
    await waitFor(() => expect(getEnrollment).toHaveBeenCalledWith({ param: { id: 'e1' } }))
  })

  it('saves a read item through the enrolment’s progress route', async () => {
    postProgress.mockResolvedValue(
      jsonResponse({
        artefact: {
          status: 'completed',
          positionSeconds: 0,
          completedAt: '2026-12-19T02:00:00.000Z',
        },
        progress: progress(1, 2),
      }),
    )
    await renderLesson()
    await fireEvent.press(await screen.findByText('Mark as read'))
    await waitFor(() => expect(postProgress).toHaveBeenCalledTimes(1))
    expect(postProgress).toHaveBeenCalledWith({
      param: { id: 'e1', artefactId: 'a1' },
      json: { status: 'completed' },
    })
  })

  it('starts a quiz through the enrolment’s attempts route', async () => {
    postAttempt.mockResolvedValue(
      jsonResponse({
        attempt: { id: 'att-1', startedAt: '2026-12-19T02:00:00.000Z', expiresAt: null },
        quiz: { passMarkPercent: 50, maxAttempts: 3, timeLimitMinutes: null, questions: [] },
      }),
    )
    await renderLesson('?artefact=a2')
    await fireEvent.press(await screen.findByText('Start quiz'))
    await waitFor(() => expect(postAttempt).toHaveBeenCalledTimes(1))
    expect(postAttempt).toHaveBeenCalledWith({ param: { id: 'e1', quizId: 'quiz-1' } })
  })

  it('names the lessons to finish first when the lesson is locked, and goes back to the course', async () => {
    getLesson.mockResolvedValue(
      errorResponse(403, 'lesson_locked', {
        blockedBy: ['m', 's'],
        blockedByTitles: ['Mixing', 'Shaping'],
      }),
    )
    await renderLesson()
    expect(await screen.findByText('Locked')).toBeTruthy()
    expect(
      screen.getByText(
        translate('en', 'apiError.lesson_locked.after', {
          lessons: ['Mixing', 'Shaping'].join(translate('en', 'learnerCommon.list.separator')),
        }),
      ),
    ).toBeTruthy()
    expect(screen.queryByText('English from the API')).toBeNull()
    await fireEvent.press(screen.getByText('Back to course'))
    expect(await screen.findByText('Course screen')).toBeTruthy()
    expect(routerScreen).toHavePathname('/learn/e1')
  })

  it('says finishing this lesson unlocks a locked next one', async () => {
    getLesson.mockResolvedValue(
      jsonResponse({
        lesson: lessonContent({
          next: { lessonId: 'l2', title: 'Pulling walls', status: 'locked' },
        }),
      }),
    )
    await renderLesson('?artefact=a2')
    expect(await screen.findByText('Complete this lesson to unlock “Pulling walls”')).toBeTruthy()
    expect(screen.queryByText('Next lesson: Pulling walls')).toBeNull()
  })
})
