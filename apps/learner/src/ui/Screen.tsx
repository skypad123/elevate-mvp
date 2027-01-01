import type { PropsWithChildren } from 'react'
import { ScrollView, type ScrollViewProps, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'

export type ScreenProps = PropsWithChildren<{
  scroll?: boolean
  maxWidth?: number
  padded?: boolean
  bottomInset?: number
  contentContainerStyle?: ScrollViewProps['contentContainerStyle']
}>

/**
 * Page container: safe areas and horizontal gutters. A page is as wide as the window beside the menu
 * and lays itself out in more columns as it grows (ADR 015). `maxWidth` is for a page that is one
 * short form or message.
 */
export function Screen({
  children,
  scroll = true,
  maxWidth,
  padded = true,
  bottomInset = 0,
  contentContainerStyle,
}: ScreenProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { gutter } = useBreakpoint()
  const inner = {
    width: '100%' as const,
    maxWidth,
    alignSelf: 'center' as const,
    paddingHorizontal: padded ? gutter : 0,
  }
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.canvas, paddingTop: insets.top }}>
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      </View>
    )
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.canvas }}
      contentContainerStyle={[
        {
          paddingTop: insets.top + theme.space[4],
          paddingBottom: insets.bottom + bottomInset + theme.space[8],
        },
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={inner}>{children}</View>
    </ScrollView>
  )
}
