import { Image } from 'expo-image'
import { View } from 'react-native'
import { useSite } from '@/lib/site'
import { buildTheme } from '@/theme'
import { useTheme } from '@/theme/ThemeProvider'
import { Logo } from '@/ui/Logo'
import { Text } from '@/ui/Text'

const LIGHT_GROUND = buildTheme('light').colors.surface

/**
 * The branding of a course site: the logo the teacher chose in Teach, or Elevate's with the
 * teacher's name under it, so that every page says whose site it is.
 */
export function SiteBrand({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const theme = useTheme()
  const site = useSite()
  if (site?.logoUrl) {
    const dark = theme.scheme === 'dark'
    return (
      <View
        style={{
          height: size === 'lg' ? 72 : 48,
          width: size === 'lg' ? 280 : 200,
          maxWidth: '100%',
          // Most logos are drawn for a white page, so a dark one keeps a light ground under them.
          ...(dark
            ? {
                backgroundColor: LIGHT_GROUND,
                borderRadius: theme.radii.control,
                padding: theme.space[2],
              }
            : {}),
        }}
      >
        <Image
          testID="site-logo"
          source={{ uri: site.logoUrl }}
          accessibilityLabel={site.displayName}
          style={{ flex: 1 }}
          contentFit="contain"
          contentPosition={dark ? 'center' : 'left center'}
        />
      </View>
    )
  }
  return (
    <View style={{ gap: theme.space[1] }}>
      <Logo size={size} />
      {site ? (
        <Text
          variant={size === 'lg' ? 'h3' : 'small'}
          tone={size === 'lg' ? 'ink' : 'secondary'}
          numberOfLines={1}
        >
          {site.displayName}
        </Text>
      ) : null}
    </View>
  )
}
