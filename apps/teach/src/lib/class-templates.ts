import type {
  ClassPlanView,
  ClassTemplateDetail,
  ClassTemplateSummary,
  CreateClassTemplate,
  SetPlanLessons,
  UpdateClassFile,
  UpdateClassTemplate,
} from '@elevate/core'
import { unwrap } from '@elevate/web-ui/portal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api'
import { retryUnlessRefused } from './classes'
import { templateKeys } from './keys'
import { useCurrentProfile } from './profile'

/** Class templates (ADR 028). Only those who set classes up see them, so only they ask. */
const scoped = api.teach.profiles[':profileId']
const templates = scoped['class-templates']

export function useTemplates() {
  const { profileId, can } = useCurrentProfile()
  return useQuery({
    queryKey: templateKeys.list(profileId),
    enabled: can('class.manage'),
    retry: retryUnlessRefused,
    staleTime: 0,
    queryFn: async () =>
      (await unwrap(await templates.$get({ param: { profileId } })))
        .items as ClassTemplateSummary[],
  })
}

export function useTemplate(id: string) {
  const { profileId, can } = useCurrentProfile()
  return useQuery({
    queryKey: templateKeys.detail(profileId, id),
    enabled: !!id && can('class.manage'),
    retry: retryUnlessRefused,
    staleTime: 0,
    queryFn: async () =>
      (await unwrap(await templates[':id'].$get({ param: { profileId, id } })))
        .template as ClassTemplateDetail,
  })
}

/** Its lessons and files by session, in the shape of a class's plan. */
export function useTemplatePlan(id: string) {
  const { profileId, can } = useCurrentProfile()
  return useQuery({
    queryKey: templateKeys.plan(profileId, id),
    enabled: !!id && can('class.manage'),
    retry: retryUnlessRefused,
    staleTime: 0,
    queryFn: async () =>
      (await unwrap(await templates[':id'].plan.$get({ param: { profileId, id } })))
        .plan as ClassPlanView,
  })
}

/** Every write to a template. A failure is thrown for the page to show. */
export function useTemplateActions() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return useMemo(() => {
    const on = (id: string) => ({ profileId, id })
    const store = ({ template }: { template: unknown }) => {
      const detail = template as ClassTemplateDetail
      queryClient.setQueryData(templateKeys.detail(profileId, detail.id), detail)
      void queryClient.invalidateQueries({ queryKey: templateKeys.list(profileId) })
      void queryClient.invalidateQueries({ queryKey: templateKeys.plan(profileId, detail.id) })
      return detail
    }
    const storePlan = (id: string, { plan }: { plan: unknown }) => {
      queryClient.setQueryData(templateKeys.plan(profileId, id), plan)
      // Its counts and when it was last changed have changed too.
      void queryClient.invalidateQueries({
        queryKey: templateKeys.detail(profileId, id),
        exact: true,
      })
      return plan as ClassPlanView
    }
    return {
      create: async (input: CreateClassTemplate) =>
        store(await unwrap(await templates.$post({ param: { profileId }, json: input }))),
      saveClass: async (classId: string, name: string) =>
        store(
          await unwrap(
            await scoped.classes[':id'].template.$post({ param: on(classId), json: { name } }),
          ),
        ),
      update: async (id: string, json: UpdateClassTemplate) =>
        store(await unwrap(await templates[':id'].$patch({ param: on(id), json }))),
      setCourses: async (id: string, courseIds: string[]) =>
        store(
          await unwrap(await templates[':id'].courses.$put({ param: on(id), json: { courseIds } })),
        ),
      remove: async (id: string) => {
        await unwrap(await templates[':id'].$delete({ param: on(id) }))
        queryClient.removeQueries({ queryKey: templateKeys.detail(profileId, id) })
        await queryClient.invalidateQueries({ queryKey: templateKeys.list(profileId) })
      },
      saveLessons: async (id: string, json: SetPlanLessons) =>
        storePlan(
          id,
          await unwrap(await templates[':id'].plan.lessons.$put({ param: on(id), json })),
        ),
      addFile: async (
        id: string,
        json: { mediaAssetId: string; blockId: string | null; title: string },
      ) => storePlan(id, await unwrap(await templates[':id'].files.$post({ param: on(id), json }))),
      updateFile: async (id: string, fileId: string, json: UpdateClassFile) =>
        storePlan(
          id,
          await unwrap(
            await templates[':id'].files[':fileId'].$patch({ param: { ...on(id), fileId }, json }),
          ),
        ),
      removeFile: async (id: string, fileId: string) =>
        storePlan(
          id,
          await unwrap(
            await templates[':id'].files[':fileId'].$delete({ param: { ...on(id), fileId } }),
          ),
        ),
    }
  }, [profileId, queryClient])
}
