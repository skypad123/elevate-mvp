import { View } from 'react-native'
import { useSite } from '@/lib/site'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar } from '@/ui/Avatar'
import { Logo } from '@/ui/Logo'
import { Text } from '@/ui/Text'

/** Whose site this is, where a logo would be: the teacher's picture and name. */
export function SiteBrand({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const theme = useTheme()
  const site = useSite()
  if (!site) return <Logo size={size} />
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
      <Avatar name={site.displayName} url={site.avatarUrl} size={size === 'lg' ? 'lg' : 'md'} />
      <Text
        variant={size === 'lg' ? 'h2' : 'bodyStrong'}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {site.displayName}
      </Text>
    </View>
  )
}
