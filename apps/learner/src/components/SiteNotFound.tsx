import { SearchX } from 'lucide-react-native'
import { View } from 'react-native'
import { LanguageSwitch } from '@/components/LanguageSwitch'
import { useErrorMessage } from '@/lib/api-error'
import { useT } from '@/lib/preferences'
import { useSiteState } from '@/lib/site'
import { useTheme } from '@/theme/ThemeProvider'
import { EmptyState, Logo, Screen } from '@/ui'

/**
 * The whole app at an address with no course site: an unknown name, or the learner domain itself.
 * It names no teacher and lists no course, because there is no page across teachers. When the
 * API could not be reached, it says that instead and offers to try again.
 */
export function SiteNotFound() {
  const theme = useTheme()
  const t = useT()
  const errorMessage = useErrorMessage()
  const state = useSiteState()
  return (
    <Screen maxWidth={560} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={{ gap: theme.space[6] }}>
        <Logo size="lg" />
        <LanguageSwitch />
        {state.status === 'error' ? (
          <EmptyState
            tone="danger"
            title={t('learnerCommon.site.loadFailed')}
            body={errorMessage(state.error)}
            action={{ label: t('learnerCommon.error.retry'), onPress: state.retry }}
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title={t('learnerCommon.site.notFound.title')}
            body={t('learnerCommon.site.notFound.body')}
          />
        )}
      </View>
    </Screen>
  )
}
