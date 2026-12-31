import { Link, usePathname } from 'expo-router'
import { Pressable, View } from 'react-native'
import { SiteBrand } from '@/components/SiteBrand'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { Text } from '@/ui/Text'

export const TOP_NAV_HEIGHT = 68

/** Wide-web navigation: the teacher · Courses · My Learning · avatar. */
export function TopNav() {
  const theme = useTheme()
  const pathname = usePathname()
  const { isSignedIn, user } = useSession()
  const t = useT()

  const link = (href: '/' | '/learning', label: string, active: boolean) => (
    <Link href={href} asChild>
      <Pressable
        style={{
          paddingHorizontal: 14,
          height: theme.sizes.controlMd,
          justifyContent: 'center',
          borderRadius: theme.radii.control,
          backgroundColor: active ? theme.colors.surfaceMuted : 'transparent',
        }}
      >
        <Text variant="smallStrong" tone={active ? 'ink' : 'secondary'}>
          {label}
        </Text>
      </Pressable>
    </Link>
  )

  return (
    <View
      style={{
        height: TOP_NAV_HEIGHT,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.canvas,
      }}
    >
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: theme.space[8],
          maxWidth: theme.layout.contentMaxWidth + theme.space[8] * 2,
          width: '100%',
          alignSelf: 'center',
        }}
      >
        <Link href="/" asChild>
          <Pressable>
            <SiteBrand />
          </Pressable>
        </Link>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {link('/', t('nav.courses'), pathname === '/' || pathname.startsWith('/course'))}
          {isSignedIn
            ? link('/learning', t('nav.myLearning'), pathname.startsWith('/learn'))
            : null}
          {isSignedIn ? (
            <Link href="/profile" asChild>
              <Pressable
                testID="nav-profile"
                style={{ marginLeft: 12 }}
                accessibilityLabel={t('nav.profile')}
              >
                <Avatar name={user?.name ?? user?.email} url={user?.avatarUrl} />
              </Pressable>
            </Link>
          ) : (
            <Link href="/sign-in" asChild>
              <Button testID="nav-sign-in" label={t('nav.signIn')} size="sm" variant="secondary" />
            </Link>
          )}
        </View>
      </View>
    </View>
  )
}
