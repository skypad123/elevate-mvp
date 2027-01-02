import type {
  CourseSummary,
  CourseView,
  CreateCourse,
  DraftChanges,
  QuizDefinition,
  RichTextDoc,
  UpdateCourse,
} from '@elevate/core'
import { useToast } from '@elevate/web-ui'
import { errorMessage, unwrap } from '@elevate/web-ui/portal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api'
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
export function useCourse(id: string) {
  const { phase } = useEditSession().state
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: courseKeys.detail(profileId, id),
    queryFn: async () =>
      (await unwrap(await scoped.courses[':id'].$get({ param: { profileId, id }, query: {} })))
        .course as CourseView,
    // Someone who reads a draft follows the person who edits it.
    refetchInterval: (query) =>
      phase === 'reading' && query.state.data && isDraft(query.state.data) ? FOLLOW_MS : false,
  })
}

/** The published version of a course that has a draft. */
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

/** Starting and deleting a major version, which is a course record of its own. */
export function useVersionActions() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return useMemo(() => {
    /** Each version's view lists all of them, so all of them are read again. */
    const refresh = (course: CourseView, but?: string) => {
      void queryClient.invalidateQueries({ queryKey: courseKeys.list(profileId) })
      for (const { id } of course.versions)
        if (id !== but)
          void queryClient.invalidateQueries({ queryKey: courseKeys.detail(profileId, id) })
    }
    return {
      async startMajorVersion(from: CourseView): Promise<CourseView> {
        const { course } = await unwrap(
          await scoped.courses[':id']['major-version'].$post({ param: { profileId, id: from.id } }),
        )
        const next = course as CourseView
        queryClient.setQueryData(courseKeys.detail(profileId, next.id), next)
        refresh(next, next.id)
        return next
      },
      async deleteVersion(id: string, course: CourseView): Promise<void> {
        await unwrap(await scoped.courses[':id'].$delete({ param: { profileId, id } }))
        queryClient.removeQueries({ queryKey: courseKeys.detail(profileId, id) })
        refresh(course, id)
      },
    }
  }, [profileId, queryClient])
}

export async function createCourse(profileId: string, input: CreateCourse): Promise<CourseView> {
  return (await unwrap(await scoped.courses.$post({ param: { profileId }, json: input })))
    .course as CourseView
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
      if (!isDraft(result.course)) session.ended()
      return result.course
    }
    const run = async (
      label: string,
      fn: () => Promise<{ course: CourseView }>,
    ): Promise<CourseView> => {
      try {
        return apply(await session.watch(fn()))
      } catch (error) {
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
      /** Opens the draft of a published course, or answers the one there is. */
      startDraft: () =>
        run('Could not start a draft', async () =>
          unwrap(await scoped.courses[':id'].draft.$post({ param: course }, sent())),
        ),
      discardDraft: () =>
        run('Could not discard the draft', async () =>
          unwrap(await scoped.courses[':id'].draft.$delete({ param: course }, sent())),
        ),
      unpublishCourse: () =>
        run('Could not unpublish', async () =>
          unwrap(await scoped.courses[':id'].unpublish.$post({ param: course }, sent())),
        ),
      archiveCourse: () =>
        run('Could not archive', async () =>
          unwrap(await scoped.courses[':id'].archive.$post({ param: course }, sent())),
        ),
      restoreCourse: () =>
        run('Could not restore', async () =>
          unwrap(await scoped.courses[':id'].restore.$post({ param: course }, sent())),
        ),
      /** Tries again to make the hover-preview clip of a live course. */
      makeClip: () =>
        run('Could not make the clip', async () =>
          unwrap(await scoped.courses[':id']['preview-clip'].$post({ param: course }, sent())),
        ),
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
