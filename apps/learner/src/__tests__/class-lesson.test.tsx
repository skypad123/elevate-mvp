import { translate } from '@elevate/i18n'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter, screen as routerScreen } from 'expo-router/testing-library'
import { Text } from 'react-native'
import ClassLessonScreen from '@/app/class/[enrollmentId]/lesson/[lessonId]'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'
import {
  classPage,
  ENROLLMENT_ID,
  errorResponse,
  lessonContent,
  progress,
  user,
} from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

// The players load native modules Jest cannot run, and these lessons have no audio or video.
jest.mock('@/components/media/AudioArtefact', () => ({ AudioArtefact: () => null }))
jest.mock('@/components/media/VideoArtefact', () => ({ VideoArtefact: () => null }))

const getMe = api.auth.me.$get as unknown as jest.Mock
const classRoutes = api.me.classes[':enrollmentId']
const getPage = classRoutes.$get as unknown as jest.Mock
const getLesson = classRoutes.lessons[':lessonId'].$get as unknown as jest.Mock
const postProgress = classRoutes.artefacts[':artefactId'].progress.$post as unknown as jest.Mock
const postAttempt = classRoutes.quizzes[':quizId'].attempts.$post as unknown as jest.Mock
const postSubmit = classRoutes.quizzes[':quizId'].attempts[':attemptId'].submit
  .$post as unknown as jest.Mock

const enrollmentRoutes = api.me.enrollments[':id']
/** Every mock under `/me/enrollments/:id`, which answers 404 for a class seat. */
const enrollmentMocks = [
  enrollmentRoutes.$get,
  enrollmentRoutes.lessons[':lessonId'].$get,
  enrollmentRoutes.artefacts[':artefactId'].progress.$post,
  enrollmentRoutes.quizzes[':quizId'].attempts.$post,
  enrollmentRoutes.quizzes[':quizId'].attempts[':attemptId'].submit.$post,
  enrollmentRoutes.certificate.$get,
] as unknown as jest.Mock[]

const attempt = {
  attempt: { id: 'att-1', startedAt: '2026-12-19T02:00:00.000Z', expiresAt: null },
  quiz: { passMarkPercent: 50, maxAttempts: 3, timeLimitMinutes: null, questions: [] },
}

async function renderLesson(query = '') {
  await tokenStorage.set('token')
  getMe.mockResolvedValue(jsonResponse({ user }))
  await renderRouter(
    {
      'class/[enrollmentId]/lesson/[lessonId]': ClassLessonScreen,
      'class/[enrollmentId]/index': () => <Text>Class screen</Text>,
      index: () => null,
    },
    { initialUrl: `/class/${ENROLLMENT_ID}/lesson/l1${query}`, wrapper: TestProviders },
  )
}

const lockedNext = () =>
  lessonContent({ next: { lessonId: 'l2', title: 'Pulling walls', status: 'locked' } })

beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  await AsyncStorage.clear()
  await tokenStorage.clear()
  getLesson.mockResolvedValue(jsonResponse({ lesson: lessonContent() }))
  getPage.mockResolvedValue(jsonResponse({ class: classPage() }))
})
afterEach(() => {
  for (const mock of enrollmentMocks) expect(mock).not.toHaveBeenCalled()
})

describe('a lesson of a class seat', () => {
  it('loads the lesson through the class lesson route', async () => {
    await renderLesson()
    expect(await screen.findByText('Centering')).toBeTruthy()
    expect(getLesson).toHaveBeenCalledWith({
      param: { enrollmentId: ENROLLMENT_ID, lessonId: 'l1' },
    })
  })

  it('saves a read item through the class progress route', async () => {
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
      param: { enrollmentId: ENROLLMENT_ID, artefactId: 'a1' },
      json: { status: 'completed' },
    })
  })

  it('starts a quiz through the class attempts route', async () => {
    postAttempt.mockResolvedValue(jsonResponse(attempt))
    await renderLesson('?artefact=a2')
    await fireEvent.press(await screen.findByText('Start quiz'))
    await waitFor(() => expect(postAttempt).toHaveBeenCalledTimes(1))
    expect(postAttempt).toHaveBeenCalledWith({
      param: { enrollmentId: ENROLLMENT_ID, quizId: 'quiz-1' },
    })
  })

  it('submits a quiz through the class submit route', async () => {
    postAttempt.mockResolvedValue(jsonResponse(attempt))
    postSubmit.mockResolvedValue(errorResponse(409, 'attempt_expired'))
    await renderLesson('?artefact=a2')
    await fireEvent.press(await screen.findByText('Start quiz'))
    await fireEvent.press(await screen.findByText('Submit answers'))
    await waitFor(() => expect(postSubmit).toHaveBeenCalledTimes(1))
    expect(postSubmit).toHaveBeenCalledWith({
      param: { enrollmentId: ENROLLMENT_ID, quizId: 'quiz-1', attemptId: 'att-1' },
      json: { answers: {} },
    })
  })

  it('says why a lesson that is not open is closed, and goes back to the class', async () => {
    getLesson.mockResolvedValue(
      errorResponse(403, 'lesson_not_open', { reason: 'not_started', blockId: 'b1' }),
    )
    await renderLesson()
    expect(await screen.findByText('Not open')).toBeTruthy()
    expect(screen.getByText('This lesson is not open to you')).toBeTruthy()
    expect(screen.getByText(translate('en', 'apiError.lesson_not_open.not_started'))).toBeTruthy()
    expect(screen.queryByText('English from the API')).toBeNull()
    await fireEvent.press(screen.getByText('Back to your class'))
    expect(await screen.findByText('Class screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}`)
  })

  it('gives a lesson that is not open, with no reason, the plain sentence', async () => {
    getLesson.mockResolvedValue(errorResponse(403, 'lesson_not_open'))
    await renderLesson()
    expect(await screen.findByText(translate('en', 'apiError.lesson_not_open'))).toBeTruthy()
  })

  it('says inside the quiz why a quiz could not start', async () => {
    postAttempt.mockResolvedValue(
      errorResponse(403, 'lesson_not_open', { reason: 'class_cancelled', blockId: 'b1' }),
    )
    await renderLesson('?artefact=a2')
    await fireEvent.press(await screen.findByText('Start quiz'))
    expect(
      await screen.findByText(translate('en', 'apiError.lesson_not_open.class_cancelled')),
    ).toBeTruthy()
    expect(screen.getByText('Start quiz')).toBeTruthy()
  })

  it('says a locked next lesson is not open yet', async () => {
    getLesson.mockResolvedValue(jsonResponse({ lesson: lockedNext() }))
    await renderLesson('?artefact=a2')
    expect(await screen.findByText('“Pulling walls” is not open to you yet.')).toBeTruthy()
    expect(screen.queryByText('Next lesson: Pulling walls')).toBeNull()
  })

  it('says a locked next lesson is not open yet, also when every item is completed', async () => {
    const done = { status: 'completed' as const, positionSeconds: 0, completedAt: null }
    const lesson = lockedNext()
    getLesson.mockResolvedValue(
      jsonResponse({
        lesson: { ...lesson, artefacts: lesson.artefacts.map((a) => ({ ...a, progress: done })) },
      }),
    )
    await renderLesson('?artefact=a2')
    expect(await screen.findByText('“Pulling walls” is not open to you yet.')).toBeTruthy()
    expect(screen.queryByText('Next lesson: Pulling walls')).toBeNull()
  })

  it('opens an available next lesson on the class lesson route', async () => {
    await renderLesson('?artefact=a2')
    await fireEvent.press(await screen.findByText('Next lesson: Pulling walls'))
    await waitFor(() => expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}/lesson/l2`))
  })

  it('names the class in the top link once the page has loaded, and goes back to it', async () => {
    await renderLesson()
    expect(await screen.findByText('Saturday mornings')).toBeTruthy()
    expect(getPage).toHaveBeenCalledWith({ param: { enrollmentId: ENROLLMENT_ID } })
    await fireEvent.press(screen.getByText('Saturday mornings'))
    expect(await screen.findByText('Class screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}`)
  })
})
