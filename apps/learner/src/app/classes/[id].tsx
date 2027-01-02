import { type ClassPublicView, formatSgd } from '@elevate/core'
import type { MessageKey } from '@elevate/i18n'
import { Image } from 'expo-image'
import { Link, useLocalSearchParams, useRouter } from 'expo-router'
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  FileDown,
  type LucideIcon,
  MapPin,
  User,
  Users,
  Video,
} from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PoweredBy } from '@/components/PoweredBy'
import { ApiError, useErrorMessage } from '@/lib/api-error'
import { useClassDetail } from '@/lib/catalog'
import {
  formatSessionStart,
  lessonsText,
  seatsLeftText,
  sessionName,
  useBookClass,
} from '@/lib/class-sale'
import { formatBlockTime, formatClassDay } from '@/lib/classes'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar, Badge, Button, Card, EmptyState, Screen, Skeleton, Split, Text } from '@/ui'

/** The booking card lists this many sessions; more are told in one line, and listed on the page. */
const LISTED = 3
/** The height of the bar at the foot of a narrow page, which the page leaves room for. */
const BAR_HEIGHT = 120

/**
 * A class's own page on the course site (ADR 027): what it is, when it meets, who teaches it, and
 * the booking card. A class needs no course; the courses it is linked to are named at the end.
 */
export default function ClassDetail() {
  const { id = '', checkout } = useLocalSearchParams<{ id: string; checkout?: string }>()
  const theme = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { isLg } = useBreakpoint()
  const { t, locale } = usePreferences()
  const errorMessage = useErrorMessage()
  const query = useClassDetail(id)

  if (query.isPending) {
    return (
      <Screen>
        <View style={{ gap: theme.space[4] }}>
          <Skeleton height={isLg ? 360 : 220} radius={theme.radii.card} />
          <Skeleton width="60%" height={32} />
          <Skeleton width="90%" height={18} />
        </View>
      </Screen>
    )
  }
  if (query.isError) {
    const gone = query.error instanceof ApiError && query.error.status === 404
    return (
      <Screen>
        <EmptyState
          tone="danger"
          title={t('learnerClasses.page.notFound.title')}
          body={gone ? t('learnerClasses.page.notFound.body') : errorMessage(query.error)}
          action={{
            label: t('learnerClasses.page.notFound.action'),
            onPress: () => router.replace('/classes'),
          }}
        />
      </Screen>
    )
  }

  const c = query.data
  const zoned = { timeZone: c.timeZone, locale }
  const facts = <ClassFacts item={c} withInstructor={!isLg} />
  const cancelled = checkout === 'cancelled'
  return (
    <View style={{ flex: 1 }}>
      <Screen bottomInset={isLg ? 0 : BAR_HEIGHT}>
        <View style={{ gap: theme.space[5] }}>
          <Link href="/classes" asChild>
            <Pressable
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                alignSelf: 'flex-start',
              }}
            >
              <ArrowLeft size={16} color={theme.colors.inkSecondary} />
              <Text variant="small" tone="secondary">
                {t('learnerClasses.page.back')}
              </Text>
            </Pressable>
          </Link>

          <Split
            aside={
              isLg ? (
                <Card style={{ gap: theme.space[4] }} testID="class-booking">
                  <View style={{ gap: theme.space[1] }}>
                    <Text variant="small" tone="secondary">
                      {t(bySessions(c, 'learnerClasses.book.eyebrow'), { count: c.blocks.length })}
                    </Text>
                    <Text variant="h1">{formatSgd(c.priceCents)}</Text>
                  </View>
                  <BookAction item={c} cancelled={cancelled} />
                  {facts}
                </Card>
              ) : null
            }
          >
            {/* The picture beside the words would leave neither a good width next to the card. */}
            {c.thumbnailUrl ? (
              <View
                style={{
                  aspectRatio: isLg ? 21 / 9 : 2,
                  borderRadius: theme.radii.card,
                  overflow: 'hidden',
                  backgroundColor: theme.colors.surfaceSunken,
                }}
              >
                <Image
                  source={{ uri: c.thumbnailUrl }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  transition={200}
                />
              </View>
            ) : null}
            <View style={{ gap: theme.space[3] }}>
              <Badge
                tone="brand"
                label={t(
                  c.delivery === 'remote'
                    ? 'learnerClasses.page.online'
                    : 'learnerClasses.page.inPerson',
                )}
              />
              <Text variant={isLg ? 'display' : 'h1'}>{c.name}</Text>
              {c.description ? (
                <Text variant="bodyLg" tone="secondary" style={{ maxWidth: 720 }}>
                  {c.description}
                </Text>
              ) : null}
            </View>
            {isLg ? null : facts}

            <View style={{ gap: theme.space[4] }} testID="class-sessions">
              <Text variant="h2">{t('learnerClasses.page.sessions')}</Text>
              {c.blocks.map((block, index) => (
                <View
                  key={block.startsAt}
                  style={{ flexDirection: 'row', gap: theme.space[3], alignItems: 'flex-start' }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: theme.radii.sm,
                      borderWidth: 2,
                      borderColor: theme.colors.brandFg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text variant="smallStrong" style={{ color: theme.colors.brandFg }}>
                      {index + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong">{sessionName(block, index, t)}</Text>
                    <Text variant="small" tone="secondary">
                      {formatBlockTime(block, zoned, t)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={{ gap: theme.space[4] }}>
              <Text variant="h2">{t('learnerClasses.page.instructor')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
                <Avatar name={c.instructorName} size="lg" />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{c.instructorName}</Text>
                  {c.teacher.displayName !== c.instructorName ? (
                    <Text variant="small" tone="secondary">
                      {c.teacher.displayName}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>

            {c.courses.length > 0 ? (
              <View style={{ gap: theme.space[3] }} testID="class-courses">
                <Text variant="h2">
                  {t(
                    c.courses.length === 1
                      ? 'learnerClasses.page.course'
                      : 'learnerClasses.page.courses',
                  )}
                </Text>
                <Text variant="small" tone="secondary">
                  {t('learnerClasses.page.coursesNote')}
                </Text>
                {c.courses.map((course) => (
                  <Link key={course.id} href={`/course/${course.slug}`} asChild>
                    <Pressable
                      accessibilityRole="link"
                      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                    >
                      <Card
                        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}
                      >
                        <BookOpen size={18} color={theme.colors.brandFg} />
                        <Text variant="bodyStrong" style={{ flex: 1 }}>
                          {course.title}
                        </Text>
                        <ArrowRight size={16} color={theme.colors.inkTertiary} />
                      </Card>
                    </Pressable>
                  </Link>
                ))}
              </View>
            ) : null}
          </Split>
          <PoweredBy />
        </View>
      </Screen>
      {/* On a narrow page the price and the button stay in reach while the page scrolls. */}
      {isLg ? null : (
        <View
          testID="class-booking"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            gap: theme.space[3],
            paddingHorizontal: theme.space[4],
            paddingTop: theme.space[3],
            paddingBottom: insets.bottom + theme.space[4],
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: theme.space[3],
            }}
          >
            <Text variant="price">{formatSgd(c.priceCents)}</Text>
            <Text variant="small" tone={c.seatsLeft <= 0 ? 'warning' : 'secondary'}>
              {seatsLeftText(c, t)}
            </Text>
          </View>
          <BookAction item={c} cancelled={cancelled} />
        </View>
      )}
    </View>
  )
}

/** One of three messages, for a class of one session, of two and of more. */
function bySessions<Base extends 'learnerClasses.book.eyebrow' | 'learnerClasses.book.certificate'>(
  c: ClassPublicView,
  base: Base,
): `${Base}.${'one' | 'both' | 'all'}` {
  return `${base}.${c.blocks.length === 1 ? 'one' : c.blocks.length === 2 ? 'both' : 'all'}`
}

/** The button, or the one thing that is true instead: a seat already, a full class, a class over. */
function BookAction({ item: c, cancelled }: { item: ClassPublicView; cancelled: boolean }) {
  const theme = useTheme()
  const router = useRouter()
  const { t } = usePreferences()
  const book = useBookClass()
  const [busy, setBusy] = useState(false)

  const seat = c.viewerSeat?.status === 'active' ? c.viewerSeat : null
  if (seat) {
    return (
      <View style={{ gap: theme.space[3] }}>
        <Badge label={t('learnerClasses.book.haveSeat')} tone="success" />
        <Button
          testID="class-view-seat"
          label={t('learnerClasses.book.viewSeat')}
          variant="primary"
          size="lg"
          fullWidth
          iconRight={ArrowRight}
          onPress={() => router.push(`/class/${seat.enrollmentId}`)}
        />
      </View>
    )
  }
  const closed: MessageKey | null =
    c.notOnSaleReason === 'cancelled'
      ? 'learnerClasses.book.classCancelled'
      : c.notOnSaleReason === 'started'
        ? 'learnerClasses.book.started'
        : c.notOnSaleReason !== null
          ? 'learnerClasses.book.closed'
          : c.seatsLeft <= 0
            ? 'learnerClasses.book.full'
            : null
  if (closed) {
    return (
      <Text tone="warning" testID="class-closed">
        {t(closed)}
      </Text>
    )
  }
  return (
    <View style={{ gap: theme.space[2] }}>
      <Button
        testID="class-book"
        label={t(
          Platform.OS === 'web' ? 'learnerClasses.book.action' : 'learnerClasses.book.onWeb',
        )}
        variant="accent"
        size="lg"
        fullWidth
        centered
        loading={busy}
        onPress={() => {
          setBusy(true)
          void book(c.id).finally(() => setBusy(false))
        }}
      />
      {cancelled ? (
        <Text variant="small" tone="warning">
          {t('learnerClasses.book.cancelled')}
        </Text>
      ) : null}
      {Platform.OS !== 'web' ? (
        <Text variant="note" tone="tertiary">
          {t('learnerClasses.book.nativeNote')}
        </Text>
      ) : null}
    </View>
  )
}

/** What a seat gives, a line each: when, where, the seats left, the material and the certificate. */
function ClassFacts({
  item: c,
  withInstructor,
}: {
  item: ClassPublicView
  /** On a narrow page, where the instructor is further down and the seats left are in the bar. */
  withInstructor: boolean
}) {
  const theme = useTheme()
  const { t, locale } = usePreferences()
  const zoned = { timeZone: c.timeZone, locale }
  const first = c.blocks[0]
  const last = c.blocks.at(-1)
  const facts: { icon: LucideIcon; text: string }[] = []
  if (c.blocks.length > LISTED && first && last) {
    facts.push({
      icon: CalendarDays,
      text: t('learnerClasses.book.manySessions', {
        count: c.blocks.length,
        start: formatSessionStart(first.startsAt, zoned, t),
        end: formatClassDay(last.startsAt, zoned),
      }),
    })
  } else {
    for (const block of c.blocks)
      facts.push({ icon: CalendarDays, text: formatBlockTime(block, zoned, t) })
  }
  facts.push(
    c.delivery === 'remote' || !c.venueAddress
      ? { icon: Video, text: t('learnerClasses.book.online') }
      : { icon: MapPin, text: c.venueAddress },
  )
  if (withInstructor)
    facts.push({
      icon: User,
      text: t('learnerClasses.book.instructor', { name: c.instructorName }),
    })
  else if (c.seatsLeft > 0) facts.push({ icon: Users, text: seatsLeftText(c, t) })
  if (c.plannedLessons > 0) facts.push({ icon: BookOpen, text: lessonsText(c, t) })
  if (c.files > 0)
    facts.push({
      icon: FileDown,
      text: t(c.files === 1 ? 'learnerClasses.book.files.one' : 'learnerClasses.book.files.other', {
        count: c.files,
      }),
    })
  facts.push({
    icon: Award,
    text:
      c.plannedLessons > 0
        ? t('learnerClasses.book.certificate.lessons')
        : t(bySessions(c, 'learnerClasses.book.certificate'), { count: c.blocks.length }),
  })
  return (
    <View style={{ gap: theme.space[3] }} testID="class-facts">
      {facts.map((fact) => (
        <View
          key={fact.text}
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.space[3] }}
        >
          <fact.icon size={18} color={theme.colors.inkSecondary} />
          <Text variant="small" style={{ flex: 1 }}>
            {fact.text}
          </Text>
        </View>
      ))}
    </View>
  )
}
