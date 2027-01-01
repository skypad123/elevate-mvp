import { Link, usePathname } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SiteBrand } from '@/components/SiteBrand'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar } from '@/ui/Avatar'

/**
 * The top of a narrow screen for a signed-in learner, whose menu is the tabs: the branding, and the
 * learner's picture, which is the way to their own settings as their name is in the side menu.
 */
export function SiteHeader() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const { user } = useSession()
  const t = useT()
  const inSettings = pathname.startsWith('/profile')
  return (
    <View
      testID="site-header"
      style={{
        paddingTop: insets.top + theme.space[3],
        paddingBottom: theme.space[3],
        paddingHorizontal: theme.space[4],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.space[4],
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.brandTint,
      }}
    >
      <Link href="/" asChild>
        <Pressable style={{ flexShrink: 1, minWidth: 0 }}>
          <SiteBrand />
        </Pressable>
      </Link>
      <Link href="/profile" asChild>
        <Pressable
          testID="nav-profile"
          accessibilityRole="link"
          accessibilityLabel={t('userSettings.title')}
          aria-current={inSettings ? 'page' : undefined}
          hitSlop={4}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.space[2],
            height: theme.sizes.controlMd,
            paddingHorizontal: theme.space[2],
            borderRadius: theme.radii.control,
            borderWidth: 1,
            borderColor: inSettings ? theme.colors.brand : theme.colors.borderStrong,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Avatar name={user?.name ?? user?.email} url={user?.avatarUrl} size="sm" />
          <Settings size={18} strokeWidth={2} color={theme.colors.brandFg} />
        </Pressable>
      </Link>
    </View>
  )
}
