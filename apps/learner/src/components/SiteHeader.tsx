import { Link } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SiteBrand } from '@/components/SiteBrand'
import { useTheme } from '@/theme/ThemeProvider'

/** The branding across the top of a narrow screen for a signed-in learner, whose menu is the tabs. */
export function SiteHeader() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View
      testID="site-header"
      style={{
        paddingTop: insets.top + theme.space[3],
        paddingBottom: theme.space[3],
        paddingHorizontal: theme.space[4],
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.brandTint,
      }}
    >
      <Link href="/" asChild>
        <Pressable>
          <SiteBrand />
        </Pressable>
      </Link>
    </View>
  )
}
