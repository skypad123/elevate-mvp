import { Pressable, ScrollView, View } from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from './Text'

/** The parts of one page in a line. The open one carries the lift line on top, as in the portals. */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  testID,
}: {
  /** What a screen reader calls the line of tabs. */
  label: string
  tabs: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  testID?: string
}) {
  const { colors, sizes, space } = useTheme()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.border }}
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel={label}
        style={{ flexDirection: 'row', gap: space[6] }}
      >
        {tabs.map((tab) => {
          const open = tab.value === value
          return (
            <Pressable
              key={tab.value}
              testID={testID ? `${testID}-${tab.value}` : undefined}
              accessibilityRole="tab"
              accessibilityState={{ selected: open }}
              // React Native Web does not turn accessibilityState into aria-selected.
              aria-selected={open}
              onPress={() => onChange(tab.value)}
              style={{
                justifyContent: 'center',
                height: sizes.controlLg,
                borderTopWidth: sizes.lift,
                borderTopColor: open ? colors.accentLine : 'transparent',
                // As much below as the line takes above, so the words sit in the middle.
                paddingBottom: sizes.lift,
              }}
            >
              <Text variant="smallStrong" tone={open ? 'ink' : 'secondary'}>
                {tab.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </ScrollView>
  )
}
