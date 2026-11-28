import type { LessonContentView, ProgressUpdateResult } from '@elevate/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery } from '@tanstack/react-query'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { LessonPlayer, type LessonPlayerProps } from '@/components/LessonPlayer'
import { ApiError } from '@/lib/api-error'
import { queryClient } from '@/lib/query-client'
import { lessonContent, progress } from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

// The players load native modules Jest cannot run, and these lessons have no audio or video.
jest.mock('@/components/media/AudioArtefact', () => ({ AudioArtefact: () => null }))
jest.mock('@/components/media/VideoArtefact', () => ({ VideoArtefact: () => null }))

const LESSON_KEY = ['test', 'lesson'] as const

const fetchLesson = jest.fn<Promise<LessonContentView>, []>()
const saveProgress = jest.fn<
  ReturnType<LessonPlayerProps['saveProgress']>,
  Parameters<LessonPlayerProps['saveProgress']>
>()
const startQuiz = jest.fn<
  ReturnType<LessonPlayerProps['startQuiz']>,
  Parameters<LessonPlayerProps['startQuiz']>
>()
const submitQuiz = jest.fn<
  ReturnType<LessonPlayerProps['submitQuiz']>,
  Parameters<LessonPlayerProps['submitQuiz']>
>()
const onCourseProgress = jest.fn<void, Parameters<LessonPlayerProps['onCourseProgress']>>()
const openLesson = jest.fn<void, [string]>()
const nextLocked = jest.fn<string | null, Parameters<LessonPlayerProps['nextLocked']>>()
const lessonTitle = jest.fn<string | undefined, [string]>()

/** The props a case may change; the data functions above are the rest. */
let extra: Pick<LessonPlayerProps, 'artefactParam' | 'back'> = {
  back: { href: '/', label: 'Back label' },
}

/** The one route: the player over a query the case answers through `fetchLesson`. */
function Harness() {
  const lesson = useQuery({ queryKey: LESSON_KEY, queryFn: fetchLesson, retry: false })
  return (
    <LessonPlayer
      lesson={lesson}
      lessonKey={LESSON_KEY}
      lessonTitle={lessonTitle}
      saveProgress={saveProgress}
      startQuiz={startQuiz}
      submitQuiz={submitQuiz}
      onCourseProgress={onCourseProgress}
      openLesson={openLesson}
      nextLocked={nextLocked}
      {...extra}
    />
  )
}

async function renderPlayer(
  lesson: LessonContentView | ApiError | null = lessonContent(),
  props: Partial<typeof extra> = {},
) {
  extra = { back: { href: '/', label: 'Back label' }, ...props }
  if (lesson instanceof ApiError) fetchLesson.mockRejectedValue(lesson)
  else if (lesson) fetchLesson.mockResolvedValue(lesson)
  else fetchLesson.mockReturnValue(new Promise(() => {}))
  await renderRouter({ index: Harness }, { initialUrl: '/', wrapper: TestProviders })
  if (lesson && !(lesson instanceof ApiError)) await screen.findByText(lesson.lesson.title)
}

beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  await AsyncStorage.clear()
  nextLocked.mockReturnValue(null)
})

describe('LessonPlayer', () => {
  it('opens the first item that is not completed', async () => {
    const firstRead = lessonContent({
      artefacts: lessonContent().artefacts.map((a) =>
        a.id === 'a1'
          ? {
              ...a,
              progress: {
                status: 'completed',
                positionSeconds: 0,
                completedAt: '2026-12-19T02:00:00.000Z',
              },
            }
          : a,
      ),
    })
    await renderPlayer(firstRead)
    expect(await screen.findByText('Start quiz')).toBeTruthy()
    expect(screen.queryByText('Mark as read')).toBeNull()
  })

  it('opens the item the address names', async () => {
    await renderPlayer(lessonContent(), { artefactParam: 'a2' })
    expect(await screen.findByText('Start quiz')).toBeTruthy()
    expect(screen.queryByText('Mark as read')).toBeNull()
  })

  it('saves a read item, puts the answered progress in the cache and passes the course progress on', async () => {
    const answered: ProgressUpdateResult = {
      artefact: {
        status: 'completed',
        positionSeconds: 0,
        completedAt: '2026-12-19T02:00:00.000Z',
      },
      progress: progress(1, 2),
    }
    saveProgress.mockResolvedValue(answered)
    await renderPlayer()
    await fireEvent.press(await screen.findByText('Mark as read'))
    await waitFor(() => expect(onCourseProgress).toHaveBeenCalledWith(answered.progress))
    expect(saveProgress).toHaveBeenCalledWith('a1', { status: 'completed' })
    const cached = queryClient.getQueryData<LessonContentView>(LESSON_KEY)
    expect(cached?.artefacts[0]?.progress).toEqual(answered.artefact)
  })

  it('starts the quiz through the function it is given', async () => {
    startQuiz.mockResolvedValue({
      attempt: { id: 'att-1', startedAt: '2026-12-19T02:00:00.000Z', expiresAt: null },
      quiz: { passMarkPercent: 50, maxAttempts: 3, timeLimitMinutes: null, questions: [] },
    })
    await renderPlayer(lessonContent(), { artefactParam: 'a2' })
    await fireEvent.press(await screen.findByText('Start quiz'))
    expect(startQuiz).toHaveBeenCalledWith('quiz-1')
  })

  it('shows the sentence for a locked next lesson in place of its button', async () => {
    nextLocked.mockReturnValue('Not yet, sorry')
    const locked = lessonContent({
      next: { lessonId: 'l2', title: 'Pulling walls', status: 'locked' },
    })
    await renderPlayer(locked, { artefactParam: 'a2' })
    expect(await screen.findByText('Not yet, sorry')).toBeTruthy()
    expect(screen.queryByText('Next lesson: Pulling walls')).toBeNull()
  })

  it('shows the next-lesson button when the locked next lesson has no sentence, and opens it', async () => {
    const locked = lessonContent({
      next: { lessonId: 'l2', title: 'Pulling walls', status: 'locked' },
    })
    await renderPlayer(locked, { artefactParam: 'a2' })
    await fireEvent.press(await screen.findByText('Next lesson: Pulling walls'))
    expect(openLesson).toHaveBeenCalledWith('l2')
  })

  it('offers the way back on the last item of the last lesson', async () => {
    await renderPlayer(lessonContent({ next: null }), { artefactParam: 'a2' })
    expect(await screen.findByText('Back label')).toBeTruthy()
  })

  it('names the course in the top link', async () => {
    await renderPlayer()
    expect(screen.getByText('Wheel throwing')).toBeTruthy()
  })

  it('names the title it is given in the top link', async () => {
    await renderPlayer(lessonContent(), {
      back: { href: '/', label: 'Back label', title: 'Saturday mornings' },
    })
    expect(await screen.findByText('Saturday mornings')).toBeTruthy()
    expect(screen.queryByText('Wheel throwing')).toBeNull()
  })

  it('shows no lesson while the query has not answered', async () => {
    await renderPlayer(null)
    expect(screen.queryByText('Centering')).toBeNull()
  })

  it('says why a lesson cannot be opened', async () => {
    await renderPlayer(new ApiError(403, 'lesson_locked', ''))
    expect(await screen.findByText('Locked')).toBeTruthy()
  })

  it('says a lesson of a class seat is not open', async () => {
    await renderPlayer(
      new ApiError(403, 'lesson_not_open', '', { reason: 'not_started', blockId: 'b1' }),
    )
    expect(await screen.findByText('Not open')).toBeTruthy()
    expect(screen.getByText('This lesson is not open to you')).toBeTruthy()
  })

  it('says a lesson that is not there could not be loaded', async () => {
    await renderPlayer(new ApiError(404, 'not_found', ''))
    expect(await screen.findByText('Could not load this lesson')).toBeTruthy()
  })
})
