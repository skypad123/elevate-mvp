import { Link, usePathname } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNavItems } from '@/components/nav-items'
import { useIsWideWeb } from '@/lib/responsive'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from '@/ui/Text'

const TAB_BAR_HEIGHT = 64

/** The tabs are a signed-in learner's menu wherever the side menu has no room. */
export function useHasTabBar(): boolean {
  const isWideWeb = useIsWideWeb()
  const { isSignedIn } = useSession()
  return isSignedIn && !isWideWeb
}

/** The space a page leaves at its foot for the tabs; 0 where there are none. */
export function useTabBarInset(): number {
  return useHasTabBar() ? TAB_BAR_HEIGHT : 0
}

export function TabBar() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const items = useNavItems()

  // One line of tabs on the screen's bottom edge. The open one carries the lift line on top.
  return (
    <View
      testID="tab-bar"
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        paddingHorizontal: theme.space[2],
        paddingBottom: insets.bottom,
        backgroundColor: theme.colors.surface,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
      }}
    >
      {items.map((item) => {
        const active = item.match(pathname)
        const color = active ? theme.colors.ink : theme.colors.inkSecondary
        return (
          <Link key={item.href} href={item.href} asChild>
            <Pressable
              testID={item.testID}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={{
                flex: 1,
                maxWidth: 160,
                height: TAB_BAR_HEIGHT,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                paddingTop: theme.sizes.lift,
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: theme.sizes.lift,
                  backgroundColor: active ? theme.colors.accentLine : 'transparent',
                }}
              />
              <item.icon size={20} color={color} strokeWidth={2} />
              <Text variant="caption" numberOfLines={1} style={{ color }}>
                {item.label}
              </Text>
            </Pressable>
          </Link>
        )
      })}
    </View>
  )
}
