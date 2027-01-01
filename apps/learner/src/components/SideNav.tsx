import { Link, usePathname } from 'expo-router'
import { LogOut, Settings } from 'lucide-react-native'
import { Pressable, ScrollView, View } from 'react-native'
import { useNavItems } from '@/components/nav-items'
import { SiteBrand } from '@/components/SiteBrand'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar } from '@/ui/Avatar'
import { IconButton } from '@/ui/IconButton'
import { Text } from '@/ui/Text'

/** As wide as the menu in Teach and Support. */
export const SIDE_NAV_WIDTH = 248

/**
 * A signed-in learner's menu, beside every page on a wide screen and built like the one in Teach
 * and Support: the branding at the top, the pages, and at the foot who is signed in, which is the way
 * to their own settings. A signed-out
 * visitor gets `VisitorHeader` instead. Only the pages scroll when the window is too short for them,
 * so signing out is always in view.
 */
export function SideNav() {
  const theme = useTheme()
  const pathname = usePathname()
  const { user, signOut } = useSession()
  const t = useT()
  const items = useNavItems()
  const inSettings = pathname.startsWith('/profile')

  return (
    <View
      testID="side-nav"
      role="navigation"
      style={{
        width: SIDE_NAV_WIDTH,
        backgroundColor: theme.colors.brandTint,
        borderRightWidth: 1,
        borderRightColor: theme.colors.border,
      }}
    >
      <Link href="/" asChild>
        <Pressable
          style={{
            paddingHorizontal: theme.space[5],
            paddingTop: theme.space[6],
            paddingBottom: theme.space[5],
          }}
        >
          <SiteBrand />
        </Pressable>
      </Link>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: theme.space[1], paddingHorizontal: theme.space[3] }}
      >
        {items.map((item) => {
          const active = item.match(pathname)
          return (
            <Link key={item.href} href={item.href} asChild>
              <Pressable
                aria-current={active ? 'page' : undefined}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.space[3],
                  height: theme.sizes.controlMd,
                  paddingHorizontal: theme.space[3],
                  borderRadius: theme.radii.control,
                  backgroundColor: active ? theme.colors.surface : 'transparent',
                }}
              >
                <item.icon
                  size={18}
                  strokeWidth={2}
                  color={active ? theme.colors.brandFg : theme.colors.inkSecondary}
                />
                <Text variant="smallStrong" tone={active ? 'ink' : 'secondary'}>
                  {item.label}
                </Text>
              </Pressable>
            </Link>
          )
        })}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.space[1],
          padding: theme.space[3],
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        {/* No menu item leads to the settings, so this looks like something to press. */}
        <Link href="/profile" asChild>
          <Pressable
            testID="nav-profile"
            aria-current={inSettings ? 'page' : undefined}
            style={{
              flex: 1,
              minWidth: 0,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[2],
              paddingHorizontal: theme.space[2],
              paddingVertical: theme.space[2],
              borderRadius: theme.radii.control,
              borderWidth: 1,
              borderColor: inSettings ? theme.colors.brand : theme.colors.borderStrong,
              backgroundColor: theme.colors.surface,
            }}
          >
            <Avatar name={user?.name ?? user?.email} url={user?.avatarUrl} size="sm" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="smallStrong" numberOfLines={1}>
                {user?.name || user?.email}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
                <Settings size={14} strokeWidth={2} color={theme.colors.brandFg} />
                <Text variant="note" tone="brand" numberOfLines={1}>
                  {t('nav.settings')}
                </Text>
              </View>
            </View>
          </Pressable>
        </Link>
        <IconButton icon={LogOut} label={t('nav.signOut')} onPress={signOut} />
      </View>
    </View>
  )
}
