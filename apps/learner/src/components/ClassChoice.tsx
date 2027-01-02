import { type ClassForSale, type CoursePublicView, formatSgd } from '@elevate/core'
import { Link, useRouter } from 'expo-router'
import { ArrowRight, BookOpen, CalendarDays, MapPin, Users, Video } from 'lucide-react-native'
import { Platform, Pressable, View } from 'react-native'
import { formatSessionStart, lessonsText, seatsLeftText, useBookClass } from '@/lib/class-sale'
import { formatBlockTime, formatClassDay } from '@/lib/classes'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Badge, Button, Card, Text } from '@/ui'

/** A class with more sessions than this is told in one line; its own page lists them all. */
const LISTED = 3

/**
 * The classes linked to a course, on the course's page (ADR 027): those that can be booked, each
 * with a way to its own page and its own button. A class the learner has a seat in links to their
 * class screen instead.
 */
export function ClassChoice({ course }: { course: CoursePublicView }) {
  const theme = useTheme()
  const { t } = usePreferences()
  const listed = new Set(course.classes.map((c) => c.id))
  const seatElsewhere = course.viewerClassSeats.find(
    (s) => s.status === 'active' && !listed.has(s.classId),
  )
  if (course.classes.length === 0 && !seatElsewhere) return null

  return (
    <View style={{ gap: theme.space[3] }} testID="class-choice">
      <Text variant="h2">{t('learnerCourse.class.title')}</Text>
      <Text tone="secondary">{t('learnerCourse.class.intro')}</Text>
      {seatElsewhere ? (
        <SeatLink
          enrollmentId={seatElsewhere.enrollmentId}
          text={t('learnerCourse.class.seatElsewhere')}
        />
      ) : null}
      {course.classes.map((c) => (
        <ClassRow key={c.id} course={course} item={c} />
      ))}
      {Platform.OS !== 'web' && course.classes.length > 0 ? (
        <Text variant="note" tone="tertiary">
          {t('learnerCourse.class.nativeNote')}
        </Text>
      ) : null}
    </View>
  )
}

export function SeatLink({ enrollmentId, text }: { enrollmentId: string; text?: string }) {
  const theme = useTheme()
  const router = useRouter()
  const { t } = usePreferences()
  return (
    <View style={{ gap: theme.space[2], alignItems: 'flex-start' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
        <Badge label={t('learnerCourse.class.haveSeat')} tone="success" />
        {text ? (
          <Text variant="small" tone="secondary" style={{ flexShrink: 1 }}>
            {text}
          </Text>
        ) : null}
      </View>
      <Button
        testID={`class-view-${enrollmentId}`}
        label={t('learnerCourse.class.viewSeat')}
        variant="secondary"
        size="sm"
        iconRight={ArrowRight}
        onPress={() => router.push(`/class/${enrollmentId}`)}
      />
    </View>
  )
}

function ClassRow({ course, item }: { course: CoursePublicView; item: ClassForSale }) {
  const theme = useTheme()
  const { t, locale } = usePreferences()
  const book = useBookClass()
  const zoned = { timeZone: item.timeZone, locale }
  const seat = course.viewerClassSeats.find((s) => s.classId === item.id && s.status === 'active')
  const full = item.seatsLeft <= 0
  const last = item.blocks.at(-1)
  const times =
    item.blocks.length > LISTED && item.blocks[0] && last
      ? [
          t('learnerClasses.book.manySessions', {
            count: item.blocks.length,
            start: formatSessionStart(item.blocks[0].startsAt, zoned, t),
            end: formatClassDay(last.startsAt, zoned),
          }),
        ]
      : item.blocks.map((block) => formatBlockTime(block, zoned, t))

  return (
    <Card testID={`class-row-${item.id}`} style={{ gap: theme.space[3] }}>
      <Link href={`/classes/${item.id}`} asChild>
        <Pressable
          testID={`class-open-${item.id}`}
          accessibilityRole="link"
          style={({ pressed }) => ({ gap: 2, opacity: pressed ? 0.8 : 1 })}
        >
          <Text variant="h3">{item.name}</Text>
          <Text variant="small" tone="secondary">
            {t('learnerCourse.class.instructor', { name: item.instructorName })}
          </Text>
          <Text variant="smallStrong" style={{ color: theme.colors.brandFg }}>
            {t('learnerCourse.class.details')}
          </Text>
        </Pressable>
      </Link>
      <View style={{ gap: theme.space[1] }}>
        {times.map((time) => (
          <View
            key={time}
            style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}
          >
            <CalendarDays size={14} color={theme.colors.inkTertiary} />
            <Text variant="small" style={{ flexShrink: 1 }}>
              {time}
            </Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
          {item.delivery === 'remote' ? (
            <Video size={14} color={theme.colors.inkTertiary} />
          ) : (
            <MapPin size={14} color={theme.colors.inkTertiary} />
          )}
          <Text variant="small" tone="secondary" style={{ flexShrink: 1 }}>
            {item.delivery === 'remote' || !item.venueAddress
              ? t('learnerCourse.class.remote')
              : t('learnerCourse.class.venue', { address: item.venueAddress })}
          </Text>
        </View>
        {item.plannedLessons > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <BookOpen size={14} color={theme.colors.inkTertiary} />
            <Text variant="small" tone="secondary" testID={`class-covers-${item.id}`}>
              {lessonsText(item, t)}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
          <Users size={14} color={theme.colors.inkTertiary} />
          <Text variant="small" tone={full ? 'warning' : 'secondary'}>
            {full ? t('learnerCourse.class.full') : seatsLeftText(item, t)}
          </Text>
        </View>
      </View>
      {seat ? (
        <SeatLink enrollmentId={seat.enrollmentId} />
      ) : full ? null : (
        <Button
          testID={`class-book-${item.id}`}
          label={
            Platform.OS === 'web'
              ? t('learnerCourse.class.book', { price: formatSgd(item.priceCents) })
              : t('learnerCourse.class.bookOnWeb')
          }
          variant="secondary"
          iconRight={ArrowRight}
          fullWidth
          onPress={() => void book(item.id)}
        />
      )}
    </Card>
  )
}
