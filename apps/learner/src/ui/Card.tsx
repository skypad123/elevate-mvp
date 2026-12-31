import { View, type ViewProps } from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'

export type CardProps = ViewProps & { padded?: boolean; muted?: boolean }

/** Sits flat on the page: a hairline and no shadow. */
export function Card({ padded = true, muted, style, ...rest }: CardProps) {
  const theme = useTheme()
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: muted ? theme.colors.surfaceMuted : theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: theme.radii.card,
          padding: padded ? theme.sizes.cardPad : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    />
  )
}
