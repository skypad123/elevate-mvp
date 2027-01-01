import type { AccountRolesView } from '@elevate/core'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { unwrap } from './api-error'
import { useSession } from './session'

/** The learner's other roles, and where the settings of each are. */
export function useAccountRoles() {
  const { user } = useSession()
  return useQuery({
    queryKey: ['me', 'roles', user?.id],
    enabled: !!user,
    queryFn: async () => (await unwrap(await api.me.roles.$get())).roles as AccountRolesView,
  })
}
