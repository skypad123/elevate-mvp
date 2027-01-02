import { type ClassForSale, formatSgd } from '@elevate/core'
import { typeScale } from '@elevate/tokens'
import { Image } from 'expo-image'
import { Link } from 'expo-router'
import { Pressable, View } from 'react-native'
import { formatSessionStart, seatsLeftText, venuePlace } from '@/lib/class-sale'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Card } from '@/ui/Card'
import { Text } from '@/ui/Text'

/** A class that can be booked, beside the course cards: when it starts, with whom, and its seats. */
export function ClassCard({ item }: { item: ClassForSale }) {
  const theme = useTheme()
  const { t, locale } = usePreferences()
  const first = item.blocks[0]
  const start = first
    ? formatSessionStart(first.startsAt, { timeZone: item.timeZone, locale }, t)
    : ''
  const place = venuePlace(item)
  return (
    <Link href={`/classes/${item.id}`} asChild>
      <Pressable
        testID={`class-card-${item.id}`}
        accessibilityRole="link"
        style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
      >
        <Card padded={false}>
          <View style={{ aspectRatio: 4 / 3, backgroundColor: theme.colors.surfaceSunken }}>
            {item.thumbnailUrl ? (
              <Image
                source={{ uri: item.thumbnailUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
              />
            ) : null}
          </View>
          <View style={{ padding: theme.space[4], gap: theme.space[2] }}>
            <Text variant="smallStrong" style={{ color: theme.colors.brandFg }} numberOfLines={1}>
              {item.blocks.length > 1
                ? t('learnerClasses.card.startSessions', { start, count: item.blocks.length })
                : start}
            </Text>
            {/* Always two lines tall, so a short name doesn't make a shorter card. */}
            <Text variant="h3" numberOfLines={2} style={{ minHeight: 2 * typeScale.h3.lineHeight }}>
              {item.name}
            </Text>
            <Text variant="small" tone="secondary" numberOfLines={1}>
              {place === null
                ? t('learnerClasses.card.withOnline', { name: item.instructorName })
                : t('learnerClasses.card.withAt', { name: item.instructorName, place })}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: theme.space[1],
              }}
            >
              <Text variant="price">{formatSgd(item.priceCents)}</Text>
              <Text variant="note" tone={item.seatsLeft <= 0 ? 'warning' : 'tertiary'}>
                {seatsLeftText(item, t)}
              </Text>
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
  )
}
