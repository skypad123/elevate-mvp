import type { PropsWithChildren } from 'react'
import { View } from 'react-native'
import { SiteBrand } from '@/components/SiteBrand'
import { useBreakpoint } from '@/lib/responsive'
import { useSite } from '@/lib/site'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from '@/ui/Text'

/**
 * Signing in is one short form, which a wide page would only stretch. From `lg` the teacher's
 * branding and their own line about themselves take the other half of the window, as in Teach and
 * Support; below that the form stands alone with the branding over it.
 */
export function SignInFrame({ children }: PropsWithChildren) {
  const theme = useTheme()
  const { isLg, isXl } = useBreakpoint()
  const site = useSite()
  if (!isLg) return children
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.colors.canvas }}>
      <View
        testID="sign-in-side"
        style={{
          flex: 1,
          justifyContent: 'space-between',
          gap: theme.space[10],
          padding: theme.space[10],
          backgroundColor: theme.colors.brandTint,
        }}
      >
        <SiteBrand size="lg" />
        {site?.headline ? (
          <Text
            variant={isXl ? 'display' : 'h1'}
            style={{ maxWidth: theme.layout.readingMaxWidth }}
          >
            {site.headline}
          </Text>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}
