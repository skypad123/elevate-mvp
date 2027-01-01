import { Check, Lock, Play } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { formatList } from '@/lib/format'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from '@/ui/Text'

export type TrailStatus = 'locked' | 'available' | 'in_progress' | 'completed'

export type TrailItem = {
  id: string
  title: string
  summary?: string | null
  meta?: string
  status?: TrailStatus
  requires?: string[]
  /** Shown in an `available` node in place of the item's place in the list. */
  number?: number
  /** Not pressable, whatever its status. */
  disabled?: boolean
}

/** The course "trail": lessons as a path of square steps, used on course pages and in the player. */
export function Trail({
  items,
  onPress,
  activeId,
  wide = false,
}: {
  items: TrailItem[]
  onPress?: (item: TrailItem) => void
  activeId?: string | null
  /** What a lesson holds stands at the end of its line, for a list with a wide page to itself. */
  wide?: boolean
}) {
  const theme = useTheme()
  const { t } = usePreferences()
  return (
    <View>
      {items.map((item, index) => {
        const status = item.status ?? 'available'
        const last = index === items.length - 1
        const nodeColor =
          status === 'completed'
            ? theme.colors.brand
            : status === 'locked'
              ? theme.colors.surfaceSunken
              : status === 'in_progress'
                ? theme.colors.accentTint
                : theme.colors.surface
        const nodeBorder =
          status === 'locked'
            ? theme.colors.border
            : status === 'in_progress'
              ? theme.colors.accentLine
              : theme.colors.brandFg
        const content = (
          <View style={{ flexDirection: 'row', gap: theme.space[4] }}>
            <View style={{ alignItems: 'center', width: 32 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: theme.radii.sm,
                  // The lesson under way stands higher than its neighbours.
                  marginTop: status === 'in_progress' ? -theme.sizes.lift : 0,
                  marginBottom: status === 'in_progress' ? theme.sizes.lift : 0,
                  backgroundColor: nodeColor,
                  borderWidth: 2,
                  borderColor: nodeBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {status === 'completed' ? (
                  <Check size={16} color={theme.colors.brandInk} strokeWidth={3} />
                ) : status === 'locked' ? (
                  <Lock size={14} color={theme.colors.inkTertiary} />
                ) : status === 'in_progress' ? (
                  <Play size={14} color={theme.colors.accentFg} fill={theme.colors.accentFg} />
                ) : (
                  <Text variant="smallStrong" tone="brand">
                    {item.number ?? index + 1}
                  </Text>
                )}
              </View>
              {!last ? (
                <View
                  style={{
                    flex: 1,
                    width: 2,
                    backgroundColor:
                      status === 'completed' ? theme.colors.brand : theme.colors.border,
                    marginVertical: 4,
                  }}
                />
              ) : null}
            </View>
            <View
              style={{
                flex: 1,
                flexDirection: wide ? 'row' : 'column',
                justifyContent: 'space-between',
                paddingBottom: last ? 0 : theme.space[6],
                gap: wide ? theme.space[6] : 4,
              }}
            >
              <View style={{ gap: 4, flexShrink: 1, maxWidth: theme.layout.readingMaxWidth }}>
                <Text
                  variant="h3"
                  tone={activeId === item.id ? 'brand' : status === 'locked' ? 'tertiary' : 'ink'}
                >
                  {item.title}
                </Text>
                {item.summary ? (
                  <Text variant="small" tone="secondary">
                    {item.summary}
                  </Text>
                ) : null}
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: theme.space[2],
                  alignItems: 'center',
                  ...(wide ? { alignSelf: 'flex-start', minHeight: 32 } : {}),
                }}
              >
                {item.meta ? (
                  <Text variant="note" tone="tertiary">
                    {item.meta}
                  </Text>
                ) : null}
                {item.requires?.length ? (
                  <Text variant="note" tone="tertiary">
                    {t('learnerLearn.trail.after', { list: formatList(item.requires, t) })}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        )
        if (!onPress || status === 'locked' || item.disabled)
          return <View key={item.id}>{content}</View>
        return (
          <Pressable
            key={item.id}
            onPress={() => onPress(item)}
            accessibilityRole="button"
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            {content}
          </Pressable>
        )
      })}
    </View>
  )
}
