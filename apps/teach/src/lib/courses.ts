import type {
  CourseSummary,
  CourseView,
  CreateCourse,
  DraftChanges,
  PrerequisiteEdge,
  QuizDefinition,
  RichTextDoc,
  UpdateCourse,
} from '@elevate/core'
import { useToast } from '@elevate/web-ui'
import { errorMessage, unwrap } from '@elevate/web-ui/portal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'
import { api } from './api'
import type { EditSession } from './edit-session'
import { courseKeys } from './keys'
import { useCurrentProfile } from './profile'
import { lockHeader, lostTo, useEditSession } from './use-edit-session'
import { isDraft } from './versions'

export { courseKeys }

/** Every call below is for the profile in the URL. */
const scoped = api.teach.profiles[':profileId']

export function useCourses() {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: courseKeys.list(profileId),
    queryFn: async () =>
      (await unwrap(await scoped.courses.$get({ param: { profileId } }))).items as CourseSummary[],
  })
}

/**
 * The ID an item keeps for as long as the builder is open.
 *
 * A draft of a published course is a copy of it, whose items have IDs of their own until it is
 * published. Each copy names the published item it came from, so this ID is the same
 * before and after both moves. Selections and React keys use it, which keeps the open editor in
 * place. Requests use `id`.
 */
export const stableId = (item: { id: string; sourceId: string | null }): string =>
  item.sourceId ?? item.id

const FOLLOW_MS = 10_000

/** The course as the builder edits it: its draft if there is one, else the published version. */
export function useCourse(id: string, enabled = true) {
  const { phase } = useEditSession().state
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: courseKeys.detail(profileId, id),
    enabled,
    // Someone else may have opened, published or discarded its draft since.
    refetchOnMount: 'always',
    queryFn: async () =>
      (await unwrap(await scoped.courses[':id'].$get({ param: { profileId, id }, query: {} })))
        .course as CourseView,
    // Someone who reads a draft follows the person who edits it.
    refetchInterval: (query) =>
      phase === 'reading' && query.state.data && isDraft(query.state.data) ? FOLLOW_MS : false,
  })
}

const CHECK_MS = 4000

/**
 * Asks after the files of a course that are still being processed, and reads the course again when
 * one is ready or has failed. Nothing is lost when nobody asks: the file is on the course already.
 */
export function useProcessing(course: CourseView | undefined): void {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  const waiting = (course?.lessons ?? [])
    .flatMap((l) => l.artefacts)
    .flatMap(({ media }) =>
      media && media.status !== 'ready' && media.status !== 'errored' ? [media.id] : [],
    )
    .join()
  const courseId = course?.id ?? ''
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(async () => {
      const found = await Promise.allSettled(
        waiting
          .split(',')
          .map(async (id) => unwrap(await api.media.assets[':id'].$get({ param: { id } }))),
      )
      const settled = (r: (typeof found)[number]) =>
        r.status === 'fulfilled' && ['ready', 'errored'].includes(r.value.asset.status)
      if (found.some(settled))
        void queryClient.invalidateQueries({ queryKey: courseKeys.detail(profileId, courseId) })
    }, CHECK_MS)
    return () => clearInterval(timer)
  }, [waiting, courseId, profileId, queryClient])
}

/** A course as its learners have it, whatever draft there is beside it. */
export function usePublishedCourse(id: string, enabled: boolean) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: courseKeys.published(profileId, id),
    enabled,
    queryFn: async () =>
      (
        await unwrap(
          await scoped.courses[':id'].$get({
            param: { profileId, id },
            query: { version: 'published' },
          }),
        )
      ).course as CourseView,
  })
}

/** What publishing would change, as the draft is now: it is read each time the dialog opens. */
export function useDraftChanges(id: string) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: courseKeys.changes(profileId, id),
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async () =>
      (await unwrap(await scoped.courses[':id'].draft.$get({ param: { profileId, id } })))
        .changes as DraftChanges,
  })
}

/** Every cached view of a course, and the list: a move on one version shows on all of them. */
function useRefreshCourses() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return useCallback(
    (course?: CourseView) => {
      void queryClient.invalidateQueries({ queryKey: courseKeys.list(profileId) })
      if (course) queryClient.setQueryData(courseKeys.detail(profileId, course.id), course)
      return queryClient.invalidateQueries({
        queryKey: courseKeys.all(profileId),
        predicate: ({ queryKey }) => !course || queryKey.at(-1) !== course.id,
      })
    },
    [profileId, queryClient],
  )
}

/** Starting a draft: of the next minor version, or of the next major one. Toasts a failure. */
export function useVersionActions() {
  const { profileId } = useCurrentProfile()
  const refresh = useRefreshCourses()
  const { toast } = useToast()
  return useMemo(() => {
    const started = async (request: () => Promise<{ course: CourseView }>) => {
      try {
        const { course } = await request()
        void refresh(course)
        return course
      } catch (error) {
        toast({
          tone: 'danger',
          title: 'Could not start the draft',
          description: errorMessage(error),
        })
        void refresh()
        return null
      }
    }
    return {
      /** Opens the draft of a published course, or answers the one there is. */
      startDraft: (id: string) =>
        started(async () =>
          unwrap(await scoped.courses[':id'].draft.$post({ param: { profileId, id } })),
        ),
      startMajorVersion: (id: string) =>
        started(async () =>
          unwrap(await scoped.courses[':id']['major-version'].$post({ param: { profileId, id } })),
        ),
    }
  }, [profileId, refresh, toast])
}

/** `hold` and `resume` are only about new learners. `discard` is for the draft beside a course. */
export type CourseMove = 'hold' | 'resume' | 'archive' | 'restore' | 'delete' | 'discard'

const MOVED: Record<CourseMove, { done: string; about?: string; failed: string }> = {
  hold: {
    done: 'The course is on hold',
    about: 'Nobody new can enrol until you reopen it.',
    failed: 'Could not put the course on hold',
  },
  resume: {
    done: 'The course takes new learners again',
    about: 'It is back on your course site.',
    failed: 'Could not reopen the course',
  },
  archive: {
    done: 'The course is archived',
    about: 'You find it under Archived on the Courses page.',
    failed: 'Could not archive the course',
  },
  restore: { done: 'The course is restored', failed: 'Could not restore the course' },
  delete: { done: 'Deleted', failed: 'Could not delete it' },
  discard: { done: 'The draft is discarded', failed: 'Could not discard the draft' },
}

/** Makes a move and says how it went. Answers whether it was made. */
export function useCourseMove() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  const refresh = useRefreshCourses()
  const { toast } = useToast()
  return useCallback(
    async (move: CourseMove, { id, publishedAt }: Pick<CourseView, 'id' | 'publishedAt'>) => {
      const course = scoped.courses[':id']
      const param = { profileId, id }
      const { done, about, failed } = MOVED[move]
      try {
        if (move === 'delete') {
          await unwrap(await course.$delete({ param }))
          queryClient.removeQueries({ queryKey: courseKeys.detail(profileId, id) })
          void refresh()
        } else {
          const response =
            move === 'hold'
              ? await course.hold.$post({ param })
              : move === 'resume'
                ? await course.resume.$post({ param })
                : move === 'archive'
                  ? await course.archive.$post({ param })
                  : move === 'restore'
                    ? await course.restore.$post({ param })
                    : await course.draft.$delete({ param })
          void refresh((await unwrap(response)).course as CourseView)
        }
        const back = publishedAt
          ? 'It is on hold until you take new learners again.'
          : 'It is a draft again.'
        toast({
          tone: 'success',
          title: done,
          description: move === 'restore' ? back : about,
        })
        return true
      } catch (error) {
        toast({ tone: 'danger', title: failed, description: errorMessage(error) })
        void refresh()
        return false
      }
    },
    [profileId, queryClient, refresh, toast],
  )
}

export async function createCourse(profileId: string, input: CreateCourse): Promise<CourseView> {
  return (await unwrap(await scoped.courses.$post({ param: { profileId }, json: input })))
    .course as CourseView
}

/**
 * Requests of one session that are on their way. Each answers with the course as it found it, so
 * when two overlap, whichever arrives last may not know of the other: then the course is read again.
 */
const onTheirWay = new WeakMap<EditSession, { now: number; overlapped: boolean }>()
function setOut(session: EditSession): () => boolean {
  const all = onTheirWay.get(session) ?? { now: 0, overlapped: false }
  onTheirWay.set(session, all)
  all.now += 1
  if (all.now > 1) all.overlapped = true
  return () => {
    all.now -= 1
    const again = all.now === 0 && all.overlapped
    if (again) all.overlapped = false
    return again
  }
}

/** Every builder mutation returns the whole CourseView; keep the cache in step and toast failures. */
export function useCourseActions(courseId: string) {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { session } = useEditSession()
  return useMemo(() => {
    const sent = () => lockHeader(session.token)
    const apply = (result: { course: CourseView }) => {
      queryClient.setQueryData(courseKeys.detail(profileId, courseId), result.course)
      void queryClient.invalidateQueries({ queryKey: courseKeys.list(profileId) })
      // What publishing would change is not what it was.
      void queryClient.invalidateQueries({ queryKey: courseKeys.changes(profileId, courseId) })
      if (!isDraft(result.course)) session.ended()
      return result.course
    }
    const run = async (
      label: string,
      fn: () => Promise<{ course: CourseView }>,
    ): Promise<CourseView> => {
      const arrived = setOut(session)
      try {
        const course = apply(await session.watch(fn()))
        if (arrived() && isDraft(course))
          void queryClient.invalidateQueries({
            queryKey: courseKeys.detail(profileId, courseId),
            exact: true,
          })
        return course
      } catch (error) {
        arrived()
        // The page says that someone took over, and keeps what was typed: reading the course again
        // could take the item away from under it.
        if (lostTo(error) && session.state.phase === 'lost') throw error
        toast({ tone: 'danger', title: label, description: errorMessage(error) })
        // A step may have been saved before the failure; read the course again.
        void queryClient.invalidateQueries({ queryKey: courseKeys.detail(profileId, courseId) })
        throw error
      }
    }
    const course = { profileId, id: courseId }
    const on = (id: string) => ({ profileId, id })
    return {
      /** The course as it was last saved or read, also for an editor that is no longer shown. */
      current: () => queryClient.getQueryData<CourseView>(courseKeys.detail(profileId, courseId)),
      updateCourse: (patch: UpdateCourse) =>
        run('Could not save course', async () =>
          unwrap(await scoped.courses[':id'].$patch({ param: course, json: patch }, sent())),
        ),
      /**
       * Saves the course details and, when `priceCents` is given, the price. Price has its own
       * route, which not every role may use, so it is sent only when it changed.
       */
      saveDetails: (patch: UpdateCourse, priceCents: number | null) =>
        run('Could not save course', async () => {
          const saved = Object.keys(patch).length
            ? await unwrap(
                await scoped.courses[':id'].$patch({ param: course, json: patch }, sent()),
              )
            : null
          if (priceCents === null) {
            if (!saved) throw new Error('there is nothing to save')
            return saved
          }
          return unwrap(
            await scoped.courses[':id'].price.$put({ param: course, json: { priceCents } }, sent()),
          )
        }),
      publishCourse: async (note?: string) => {
        const published = await run('Could not publish', async () =>
          unwrap(
            await scoped.courses[':id'].publish.$post(
              { param: course, json: note ? { note } : {} },
              sent(),
            ),
          ),
        )
        // The version it replaces is another course record, and so is what was shown beside it.
        for (const { id } of published.versions)
          if (id !== courseId)
            void queryClient.invalidateQueries({ queryKey: courseKeys.detail(profileId, id) })
        queryClient.removeQueries({ queryKey: courseKeys.published(profileId, courseId) })
        return published
      },
      /** Tries again to make the hover-preview clip of a live course. */
      makeClip: async () => {
        const made = await run('Could not make the clip', async () =>
          unwrap(await scoped.courses[':id']['preview-clip'].$post({ param: course }, sent())),
        )
        void queryClient.invalidateQueries({ queryKey: courseKeys.published(profileId, courseId) })
        return made
      },
      addLesson: (title = 'Untitled lesson') =>
        run('Could not add lesson', async () =>
          unwrap(
            await scoped.courses[':id'].lessons.$post({ param: course, json: { title } }, sent()),
          ),
        ),
      updateLesson: (lessonId: string, patch: { title?: string; summary?: string | null }) =>
        run('Could not save lesson', async () =>
          unwrap(await scoped.lessons[':id'].$patch({ param: on(lessonId), json: patch }, sent())),
        ),
      deleteLesson: (lessonId: string) =>
        run('Could not delete lesson', async () =>
          unwrap(await scoped.lessons[':id'].$delete({ param: on(lessonId) }, sent())),
        ),
      reorderLessons: (ids: string[]) =>
        run('Could not reorder', async () =>
          unwrap(
            await scoped.courses[':id'].lessons.order.$put(
              { param: course, json: { ids } },
              sent(),
            ),
          ),
        ),
      setPrerequisites: (lessonId: string, prerequisiteIds: string[]) =>
        run('Could not save prerequisites', async () =>
          unwrap(
            await scoped.lessons[':id'].prerequisites.$put(
              {
                param: on(lessonId),
                json: { prerequisiteIds },
              },
              sent(),
            ),
          ),
        ),
      /** Replaces every prerequisite of the course at once. */
      setPaths: (links: PrerequisiteEdge[]) =>
        run('Could not save the order', async () =>
          unwrap(
            await scoped.courses[':id'].prerequisites.$put(
              { param: course, json: { links } },
              sent(),
            ),
          ),
        ),
      moveArtefact: (artefactId: string, lessonId: string) =>
        run('Could not move it', async () =>
          unwrap(
            await scoped.artefacts[':id'].lesson.$put(
              { param: on(artefactId), json: { lessonId } },
              sent(),
            ),
          ),
        ),
      addArtefact: (lessonId: string, type: 'video' | 'audio' | 'text' | 'quiz', title: string) =>
        run('Could not add content', async () =>
          unwrap(
            await scoped.lessons[':id'].artefacts.$post(
              {
                param: on(lessonId),
                json: { type, title },
              },
              sent(),
            ),
          ),
        ),
      updateArtefact: (
        artefactId: string,
        patch: {
          title?: string
          mediaAssetId?: string | null
          contentJson?: RichTextDoc | null
          durationSeconds?: number | null
        },
      ) =>
        run('Could not save content', async () =>
          unwrap(
            await scoped.artefacts[':id'].$patch({ param: on(artefactId), json: patch }, sent()),
          ),
        ),
      deleteArtefact: (artefactId: string) =>
        run('Could not delete content', async () =>
          unwrap(await scoped.artefacts[':id'].$delete({ param: on(artefactId) }, sent())),
        ),
      reorderArtefacts: (lessonId: string, ids: string[]) =>
        run('Could not reorder', async () =>
          unwrap(
            await scoped.lessons[':id'].artefacts.order.$put(
              {
                param: on(lessonId),
                json: { ids },
              },
              sent(),
            ),
          ),
        ),
      saveQuiz: (artefactId: string, quiz: QuizDefinition) =>
        run('Could not save quiz', async () =>
          unwrap(
            await scoped.artefacts[':id'].quiz.$put({ param: on(artefactId), json: quiz }, sent()),
          ),
        ),
    }
  }, [profileId, courseId, queryClient, toast, session])
}

export type CourseActions = ReturnType<typeof useCourseActions>

/**
 * Uploads a picked image through the media API and returns its public URL (for inline images).
 * The image is stored as the profile's media, so everyone on the profile can use it.
 */
export async function uploadInlineImage(profileId: string): Promise<string | null> {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/jpeg,image/png,image/webp'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.click()
  })
  if (!file) return null
  const instructions = await unwrap(
    await api.media.uploads.$post({
      json: {
        kind: 'image',
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        profileId,
      },
    }),
  )
  await fetch(instructions.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  })
  const { asset } = await unwrap(
    await api.media.assets[':id'].complete.$post({ param: { id: instructions.asset.id } }),
  )
  return asset.url
}
