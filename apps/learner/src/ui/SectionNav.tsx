import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from './Text'

/** The menu takes this much of a wide page; the rest is for what it opens. */
const MENU_WIDTH = 208

/**
 * A page's second menu, beside what it opens, as in the portals: the parts of one tab, one shown at
 * a time. The open one carries the lift line at its side. Where there is no room beside the page,
 * the same entries stand in one line above it, which scrolls sideways.
 */
export function SectionNav<T extends string>({
  label,
  items,
  open,
  onOpen,
  testID,
  children,
}: {
  /** What a screen reader calls the menu. */
  label: string
  items: { id: T; label: string; icon: LucideIcon }[]
  open: T | undefined
  onOpen: (id: T) => void
  testID?: string
  children: ReactNode
}) {
  const { colors, radii, sizes, space } = useTheme()
  const { isLg } = useBreakpoint()
  const entries = items.map((item) => {
    const isOpen = item.id === open
    return (
      <Pressable
        key={item.id}
        testID={testID ? `${testID}-${item.id}` : undefined}
        accessibilityRole="tab"
        accessibilityState={{ selected: isOpen }}
        // React Native Web does not turn accessibilityState into aria-selected.
        aria-selected={isOpen}
        onPress={() => onOpen(item.id)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          height: sizes.controlMd,
          paddingHorizontal: space[3],
          borderTopRightRadius: radii.control,
          borderBottomRightRadius: radii.control,
          borderTopLeftRadius: isLg ? 0 : radii.control,
          borderBottomLeftRadius: isLg ? 0 : radii.control,
          borderLeftWidth: isLg ? 2 : 0,
          borderLeftColor: isOpen ? colors.accentLine : colors.border,
          backgroundColor: isOpen ? colors.accentTint : 'transparent',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <item.icon size={16} color={isOpen ? colors.accentFg : colors.inkSecondary} />
        <Text variant="smallStrong" tone={isOpen ? 'ink' : 'secondary'}>
          {item.label}
        </Text>
      </Pressable>
    )
  })
  if (isLg)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[8] }}>
        <View accessibilityRole="tablist" accessibilityLabel={label} style={{ width: MENU_WIDTH }}>
          {entries}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: space[6] }}>{children}</View>
      </View>
    )
  return (
    <View style={{ gap: space[6] }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
        <View
          accessibilityRole="tablist"
          accessibilityLabel={label}
          style={{ flexDirection: 'row', gap: space[1] }}
        >
          {entries}
        </View>
      </ScrollView>
      <View style={{ gap: space[6] }}>{children}</View>
    </View>
  )
}
