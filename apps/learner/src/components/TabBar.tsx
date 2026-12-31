import { Link, usePathname } from 'expo-router'
import { Compass, GraduationCap, LogIn, type LucideIcon, UserRound } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from '@/ui/Text'

type Item = {
  href: '/' | '/learning' | '/profile' | '/sign-in'
  label: string
  icon: LucideIcon
  match: (p: string) => boolean
  testID?: string
}

export const TAB_BAR_HEIGHT = 64

export function TabBar() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const { isSignedIn } = useSession()
  const t = useT()

  const items: Item[] = isSignedIn
    ? [
        {
          href: '/',
          label: t('nav.explore'),
          icon: Compass,
          match: (p) => p === '/' || p.startsWith('/course'),
        },
        {
          href: '/learning',
          label: t('nav.myLearning'),
          icon: GraduationCap,
          match: (p) => p.startsWith('/learning') || p.startsWith('/learn'),
        },
        {
          href: '/profile',
          label: t('nav.profile'),
          icon: UserRound,
          testID: 'nav-profile',
          match: (p) => p.startsWith('/profile'),
        },
      ]
    : [
        {
          href: '/',
          label: t('nav.explore'),
          icon: Compass,
          match: (p) => p === '/' || p.startsWith('/course'),
        },
        {
          href: '/sign-in',
          label: t('nav.signIn'),
          icon: LogIn,
          testID: 'nav-sign-in',
          match: (p) => p.startsWith('/sign-in'),
        },
      ]

  // One line of tabs on the screen's bottom edge. The open one carries the lift line on top.
  return (
    <View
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
