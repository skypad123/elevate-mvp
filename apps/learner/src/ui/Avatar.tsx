import { Image } from 'expo-image'
import { View } from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from './Text'

export function initialsOf(name: string | null | undefined, fallback = '?'): string {
  if (!name) return fallback
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase() || fallback
}

const INITIALS = { sm: 'caption', md: 'smallStrong', lg: 'price' } as const

export function Avatar({
  name,
  url,
  size = 'md',
  onTint = false,
}: {
  name: string | null | undefined
  url?: string | null
  size?: 'sm' | 'md' | 'lg'
  /** On a tinted ground, such as the side menu, where the usual tint would not show. */
  onTint?: boolean
}) {
  const { colors, radii, sizes } = useTheme()
  const dim = { sm: sizes.avatarSm, md: sizes.avatarMd, lg: sizes.avatarLg }[size]
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        style={{ width: dim, height: dim, borderRadius: radii.pill }}
        contentFit="cover"
      />
    )
  }
  return (
    <View
      style={{
        width: dim,
        height: dim,
        borderRadius: radii.pill,
        backgroundColor: onTint ? colors.surface : colors.brandTint,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant={INITIALS[size]} tone="brand">
        {initialsOf(name)}
      </Text>
    </View>
  )
}
