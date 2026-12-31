import { View } from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'

/** A square bar as thick as the lift line, filled with the accent. */
export function ProgressBar({ percent }: { percent: number }) {
  const { colors, sizes } = useTheme()
  const clamped = Math.max(0, Math.min(100, percent))
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={{ height: sizes.lift, backgroundColor: colors.border }}
    >
      <View
        style={{ width: `${clamped}%`, height: sizes.lift, backgroundColor: colors.accentLine }}
      />
    </View>
  )
}
