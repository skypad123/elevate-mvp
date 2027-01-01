import type { ChoosePlan, OrganisationFiles, OrganisationPlanView, PlanTerms } from '@elevate/core'
import { formatSgd } from '@elevate/core'
import { unwrap } from '@elevate/web-ui/portal'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { teachKeys } from './keys'
import { useCurrentProfile } from './profile'

const scoped = api.teach.profiles[':profileId']

/** The organisation's plan, what it uses of it and the plans it can move to (ADR 018). */
export function usePlan() {
  const { profileId, can } = useCurrentProfile()
  return useQuery({
    queryKey: teachKeys.plan(profileId),
    enabled: can('plan.read'),
    queryFn: async () =>
      (await unwrap(await scoped.plan.$get({ param: { profileId } }))).plan as OrganisationPlanView,
  })
}

/** Its files, largest first. */
export function useFiles(unused: boolean) {
  const { profileId, can } = useCurrentProfile()
  return useInfiniteQuery({
    queryKey: [...teachKeys.files(profileId), unused],
    enabled: can('plan.read'),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query: Record<string, string> = { limit: '20' }
      if (unused) query.unused = '1'
      if (pageParam) query.cursor = pageParam
      return (await unwrap(
        await scoped.files.$get({ param: { profileId }, query }),
      )) as OrganisationFiles
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function usePlanActions() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return {
    choose: async (input: ChoosePlan) => {
      const { plan } = await unwrap(await scoped.plan.$put({ param: { profileId }, json: input }))
      queryClient.setQueryData(teachKeys.plan(profileId), plan)
      // The members page shows the seats.
      await queryClient.invalidateQueries({ queryKey: teachKeys.members(profileId) })
    },
    deleteFile: async (id: string) => {
      await unwrap(await scoped.files[':id'].$delete({ param: { profileId, id } }))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: teachKeys.files(profileId) }),
        queryClient.invalidateQueries({ queryKey: teachKeys.plan(profileId) }),
      ])
    },
  }
}

/** An interval's price in words: `S$49.00`. Null when the plan is not offered that way. */
export function priceOf(
  plan: Pick<PlanTerms, 'monthlyPriceCents' | 'yearlyPriceCents'>,
  interval: 'monthly' | 'yearly',
): string | null {
  const cents = interval === 'monthly' ? plan.monthlyPriceCents : plan.yearlyPriceCents
  return cents === null ? null : formatSgd(cents)
}
