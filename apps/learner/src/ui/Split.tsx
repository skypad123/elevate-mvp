import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'

/**
 * The page's main content beside a narrower column, from `lg`. The side column has a set width, so
 * a wider window goes to the main one. On a narrow page the two are stacked: the side column
 * under the main one, or over it with `asideFirst`.
 */
export function Split({
  aside,
  asideFirst = false,
  children,
}: {
  aside: ReactNode
  asideFirst?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const { isLg, isXl } = useBreakpoint()
  const side = (
    <View key="side" style={{ width: isXl ? 400 : isLg ? 340 : '100%', gap: theme.space[5] }}>
      {aside}
    </View>
  )
  const main = (
    <View key="main" style={[{ gap: theme.space[6] }, isLg ? { flex: 1, minWidth: 0 } : null]}>
      {children}
    </View>
  )
  return (
    <View
      style={{
        flexDirection: isLg ? 'row' : 'column',
        alignItems: isLg ? 'flex-start' : 'stretch',
        gap: isLg ? theme.space[8] : theme.space[6],
      }}
    >
      {asideFirst && !isLg ? [side, main] : [main, side]}
    </View>
  )
}
