import type {
  ChangeMember,
  CoursePeopleView,
  InstructorOption,
  InvitationPreview,
  Invite,
  MemberAccess,
  MembersView,
} from '@elevate/core'
import { unwrap } from '@elevate/web-ui/portal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api'
import { teachKeys } from './keys'
import { useCurrentProfile } from './profile'

const scoped = api.teach.profiles[':profileId']

/** Everyone but the owner, and the invitations still waiting on someone. */
export function useMembers(enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: teachKeys.members(profileId),
    enabled,
    queryFn: async () =>
      (await unwrap(await scoped.members.$get({ param: { profileId } }))) as MembersView,
  })
}

/** Who can be chosen to teach a class: everyone in the organisation, the owner first. */
export function useInstructors(enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: teachKeys.instructors(profileId),
    enabled,
    queryFn: async () =>
      (await unwrap(await scoped.instructors.$get({ param: { profileId } })))
        .items as InstructorOption[],
  })
}

/** The choices of an instructor field. The owner comes first. */
export const instructorOptions = (people: readonly InstructorOption[] = []) =>
  people.map((p, i) => ({ userId: p.userId, label: i === 0 ? `${p.name} (owner)` : p.name }))

/** Who can open a course. */
export function useCoursePeople(courseId: string, enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: teachKeys.coursePeople(profileId, courseId),
    enabled,
    queryFn: async () =>
      (
        await unwrap(
          await scoped.courses[':id'].people.$get({ param: { profileId, id: courseId } }),
        )
      ).people as CoursePeopleView,
  })
}

/** Every change to members answers with the list as it is afterwards; the cache takes it as is. */
export function useMemberActions() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return useMemo(() => {
    const store = (list: MembersView) => {
      // Who has which course may have changed with it.
      void queryClient.invalidateQueries({ queryKey: [...teachKeys.members(profileId), 'course'] })
      queryClient.setQueryData(teachKeys.members(profileId), list)
      return list
    }
    const reload = () => queryClient.invalidateQueries({ queryKey: teachKeys.members(profileId) })
    return {
      invite: async (json: Invite) => {
        const sent = await unwrap(await scoped.invitations.$post({ param: { profileId }, json }))
        await reload()
        return sent
      },
      resend: async (id: string) => {
        const sent = await unwrap(
          await scoped.invitations[':id'].resend.$post({ param: { profileId, id } }),
        )
        await reload()
        return sent
      },
      revoke: async (id: string) =>
        store(await unwrap(await scoped.invitations[':id'].$delete({ param: { profileId, id } }))),
      confirm: async (id: string) =>
        store(
          await unwrap(await scoped.invitations[':id'].confirm.$post({ param: { profileId, id } })),
        ),
      remove: async (userId: string) =>
        store(
          await unwrap(await scoped.members[':userId'].$delete({ param: { profileId, userId } })),
        ),
      change: async (userId: string, json: ChangeMember) =>
        store(
          await unwrap(
            await scoped.members[':userId'].$patch({ param: { profileId, userId }, json }),
          ),
        ),
      /** What an open invitation will give. */
      changeInvitation: async (id: string, access: MemberAccess) =>
        store(
          await unwrap(
            await scoped.invitations[':id'].$patch({ param: { profileId, id }, json: { access } }),
          ),
        ),
      setCoursePeople: async (courseId: string, userIds: string[]) => {
        const { people } = await unwrap(
          await scoped.courses[':id'].people.$put({
            param: { profileId, id: courseId },
            json: { userIds },
          }),
        )
        queryClient.setQueryData(teachKeys.coursePeople(profileId, courseId), people)
        await queryClient.invalidateQueries({ queryKey: teachKeys.members(profileId), exact: true })
      },
      leave: async () => {
        await unwrap(await scoped.members.me.$delete({ param: { profileId } }))
      },
    }
  }, [profileId, queryClient])
}

/** What an invitation link leads to. Needs no sign-in: the token in the link is the proof. */
export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: ['teach', 'invitation', token],
    enabled: !!token,
    retry: false,
    queryFn: async () =>
      (await unwrap(await api.teach.invitations[':token'].$get({ param: { token } })))
        .invitation as InvitationPreview,
  })
}

export async function acceptInvitation(token: string) {
  return (await unwrap(await api.teach.invitations[':token'].accept.$post({ param: { token } })))
    .accepted
}
