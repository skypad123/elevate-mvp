import { Link, usePathname } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SiteBrand } from '@/components/SiteBrand'
import { useT } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Button } from '@/ui/Button'

/**
 * What a signed-out visitor gets in place of the menu, on a wide screen and a phone alike: the
 * branding, which leads to the teacher's courses, and the way to sign in at the top right.
 */
export function VisitorHeader() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const { isMd } = useBreakpoint()
  const t = useT()
  const gutter = isMd ? theme.space[8] : theme.space[4]

  return (
    <View
      testID="visitor-header"
      role="banner"
      style={{
        paddingTop: insets.top,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.canvas,
      }}
    >
      {/* As wide as the page under it, so the button ends where the page does. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.space[4],
          width: '100%',
          maxWidth: theme.layout.contentMaxWidth,
          alignSelf: 'center',
          paddingVertical: theme.space[3],
          paddingHorizontal: gutter,
        }}
      >
        <Link href="/" asChild>
          <Pressable style={{ flexShrink: 1, minWidth: 0 }}>
            <SiteBrand />
          </Pressable>
        </Link>
        {/* Signing in comes back to the page it was asked for on. */}
        <Link
          href={
            pathname === '/' ? '/sign-in' : { pathname: '/sign-in', params: { redirect: pathname } }
          }
          asChild
        >
          <Button
            testID="nav-sign-in"
            label={t('nav.signIn')}
            size="sm"
            variant="secondary"
            centered
          />
        </Link>
      </View>
    </View>
  )
}
