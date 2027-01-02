import type { AttendanceState, LearnerClass, LearnerClassSet } from '@elevate/core'
import type { Locale } from '@elevate/i18n'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, CalendarDays, CheckCircle2, MapPin, Video } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { ClassCertificateCard } from '@/components/ClassCertificateCard'
import { ClassJoining } from '@/components/ClassJoining'
import { ClassMaterialsSummary, ClassSet, hasSeveralCourses } from '@/components/ClassMaterials'
import { ClassSeat } from '@/components/ClassSeat'
import { ApiError, useErrorMessage } from '@/lib/api-error'
import { sessionName } from '@/lib/class-sale'
import {
  applyClassUpdate,
  disputeMark,
  formatBlockTime,
  formatClassDay,
  seatInactive,
  seatState,
  useClassPage,
} from '@/lib/classes'
import { formatList } from '@/lib/format'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  EmptyState,
  Grid,
  Input,
  Screen,
  Skeleton,
  Split,
  Text,
} from '@/ui'

type Block = LearnerClass['blocks'][number]

const STATE_TONE: Record<AttendanceState, BadgeTone> = {
  marked_by_hand: 'success',
  present: 'success',
  present_flagged: 'warning',
  mark_voided: 'neutral',
  overturned: 'danger',
  not_arrived: 'neutral',
}

/** States from which the learner can still check in, while the session's window is open. */
const CAN_CHECK_IN: readonly AttendanceState[] = ['not_arrived', 'mark_voided']

/** The states after which a check-in that landed here shows the "checked in" banner. */
const CHECKED_IN: readonly AttendanceState[] = ['present', 'present_flagged']

/**
 * One class enrolment: the class and its instructor, the joining details, the seat (withdrawing,
 * a refund, a cancelled class), the materials (what is open and what opens when, and progress),
 * each session with the learner's own state and its own materials, check-in while a session's
 * window is open, "This was not me" on a manual mark, and the class certificate. A check-in lands
 * here with `checkedIn`, the session's id, and the page shows the result from that session's own
 * state (docs/designs/scheduled-classes-materials.md).
 */
export default function ClassScreen() {
  const { enrollmentId = '', checkedIn } = useLocalSearchParams<{
    enrollmentId: string
    checkedIn?: string
  }>()
  const theme = useTheme()
  const { isLg, is2xl } = useBreakpoint()
  const router = useRouter()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const query = useClassPage(enrollmentId)
  const back = () => router.replace('/learning')

  if (query.isPending) {
    return (
      <Screen>
        <View style={{ gap: theme.space[4] }}>
          <Skeleton width="40%" height={14} />
          <Skeleton width="80%" height={32} />
          <Skeleton height={120} radius={theme.radii.card} />
          <Skeleton height={120} radius={theme.radii.card} />
        </View>
      </Screen>
    )
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404
    return (
      <Screen>
        <EmptyState
          tone="danger"
          title={t('learnerClass.class.loadError')}
          body={notFound ? t('learnerClass.class.notFound') : errorMessage(query.error)}
          action={{ label: t('learnerClass.class.backToLearning'), onPress: back }}
        />
      </Screen>
    )
  }

  const page = query.data
  const c = page.class
  const inactive = seatInactive(page)
  const nameCourses = hasSeveralCourses(page)
  const setOf = (blockId: string | null) =>
    page.materials.sets.find((set) => set.blockId === blockId)
  const beforeSet = setOf(null)
  const landed = checkedIn ? page.blocks.find((b) => b.id === checkedIn) : undefined
  const banner = landed && CHECKED_IN.includes(landed.state) ? landed : undefined
  // A seat given up, or a class cancelled, takes no more check-ins; an open mark can still be disputed.
  const seatEnded = page.seat.classCancelled || seatState(page).kind === 'withdrawn'
  // Last on a narrow page; in the side column on a wide one.
  const certificate = <ClassCertificateCard page={page} />
  return (
    <Screen>
      <View style={{ gap: theme.space[6] }}>
        <Link href="/learning" asChild>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={theme.colors.inkSecondary} />
            <Text variant="small" tone="secondary">
              {t('learnerClass.class.backToLearning')}
            </Text>
          </Pressable>
        </Link>

        <View style={{ gap: theme.space[2] }}>
          <Text variant="h1">{c.name}</Text>
          {page.courses.length > 0 ? (
            <Text variant="small" tone="secondary" testID="class-courses">
              {t(
                page.courses.length === 1
                  ? 'learnerClass.class.course'
                  : 'learnerClass.class.courses',
                {
                  courses: formatList(
                    page.courses.map((course) => course.title),
                    t,
                  ),
                },
              )}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            {c.delivery === 'remote' ? (
              <Video size={16} color={theme.colors.inkSecondary} />
            ) : (
              <MapPin size={16} color={theme.colors.inkSecondary} />
            )}
            <Text tone="secondary" style={{ flex: 1 }}>
              {c.delivery === 'remote' || !c.venueAddress
                ? t('learnerClass.class.remote')
                : t('learnerClass.class.venue', { address: c.venueAddress })}
            </Text>
          </View>
          <Text variant="small" tone="secondary" testID="class-instructor">
            {page.instructorName !== null
              ? t('learnerClass.class.instructor', { name: page.instructorName })
              : t('learnerClass.class.instructorUnnamed')}
          </Text>
        </View>

        {banner ? (
          <Card style={{ gap: theme.space[2] }} testID="class-checked-in">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
              <CheckCircle2 size={20} color={theme.colors.success} />
              <Text variant="bodyStrong">{t('learnerClass.checkIn.done')}</Text>
            </View>
            {banner.state === 'present_flagged' && banner.flagReason ? (
              <Text variant="small" tone="secondary">
                {t(`learnerClass.flag.${banner.flagReason}`)}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <Split
          asideFirst
          aside={
            <>
              <ClassJoining page={page} />

              <ClassSeat item={page} />

              <ClassMaterialsSummary page={page} />
              {isLg ? certificate : null}
            </>
          }
        >
          {!inactive && beforeSet ? (
            <ClassSet
              enrollmentId={page.enrollmentId}
              set={beforeSet}
              heading={t('learnerClass.materials.before')}
              nameCourses={nameCourses}
            />
          ) : null}

          <View style={{ gap: theme.space[3] }}>
            <Text variant="h2">{t('learnerClass.class.sessions')}</Text>
            <Grid columns={is2xl ? 2 : 1} gap={theme.space[4]}>
              {page.blocks.map((block, index) => (
                <BlockCard
                  key={block.id}
                  item={page}
                  block={block}
                  name={sessionName(block, index, t)}
                  nameCourses={nameCourses}
                  seatEnded={seatEnded}
                  set={inactive ? undefined : setOf(block.id)}
                />
              ))}
            </Grid>
          </View>

          {isLg ? null : certificate}
        </Split>
      </View>
    </Screen>
  )
}

function BlockCard({
  item,
  block,
  name,
  nameCourses,
  seatEnded,
  set,
}: {
  item: LearnerClass
  block: Block
  /** The session's name, or its number. */
  name: string
  nameCourses: boolean
  seatEnded: boolean
  /** The session's materials; left out while the seat is not active. */
  set?: LearnerClassSet
}) {
  const theme = useTheme()
  const router = useRouter()
  const { t, locale } = usePreferences()
  const zoned = { timeZone: item.class.timeZone, locale }
  const mark = block.state === 'marked_by_hand' ? block.manualMark : null

  return (
    <Card style={{ gap: theme.space[3] }} testID={`class-block-${block.id}`}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.space[3],
          flexWrap: 'wrap',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2], flex: 1 }}>
          <CalendarDays size={16} color={theme.colors.inkSecondary} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{name}</Text>
            <Text variant="small" tone="secondary">
              {formatBlockTime(block, zoned, t)}
            </Text>
          </View>
        </View>
        <Badge label={t(`learnerClass.state.${block.state}`)} tone={STATE_TONE[block.state]} />
      </View>

      {block.state === 'present_flagged' && block.flagReason ? (
        <Text variant="small" tone="secondary">
          {t(`learnerClass.flag.${block.flagReason}`)}
        </Text>
      ) : null}

      {block.state === 'overturned' && block.overturn ? (
        <Text variant="small" tone="secondary">
          {t('learnerClass.overturn.title', {
            reason: t(`learnerClass.overturnReason.${block.overturn.reasonCode}`),
          })}
        </Text>
      ) : null}

      {mark ? <MarkDetails item={item} mark={mark} zoned={zoned} /> : null}

      {set ? (
        <ClassSet
          enrollmentId={item.enrollmentId}
          set={set}
          heading={t('learnerClass.materials.session')}
          nameCourses={nameCourses}
        />
      ) : null}

      {!seatEnded && block.checkInOpen && CAN_CHECK_IN.includes(block.state) ? (
        <Button
          testID={`class-check-in-${block.id}`}
          label={t('learnerClass.class.checkIn')}
          variant="accent"
          onPress={() => router.push(`/class/check-in/${block.id}`)}
        />
      ) : null}
    </Card>
  )
}

function MarkDetails({
  item,
  mark,
  zoned,
}: {
  item: LearnerClass
  mark: NonNullable<Block['manualMark']>
  zoned: { timeZone: string; locale: Locale }
}) {
  const theme = useTheme()
  const queryClient = useQueryClient()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // Kept as data and worded at render, so a language switch rewords it.
  const [error, setError] = useState<{ kind: 'required' } | { kind: 'api'; error: unknown } | null>(
    null,
  )

  // The instructor's own note says more than "another reason".
  const reason =
    mark.reasonCode === 'other' && mark.reason
      ? mark.reason
      : t(`learnerClass.markReason.${mark.reasonCode}`)

  async function send() {
    const trimmed = note.trim()
    if (!trimmed) {
      setError({ kind: 'required' })
      return
    }
    setBusy(true)
    setError(null)
    try {
      const updated = await disputeMark(mark.eventId, trimmed)
      applyClassUpdate(queryClient, updated)
      setOpen(false)
      setNote('')
    } catch (e) {
      setError({ kind: 'api', error: e })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: theme.space[2] }}>
      <Text variant="small">{t('learnerClass.mark.title', { reason })}</Text>
      <Text variant="small" tone="secondary" testID={`class-mark-${mark.eventId}`}>
        {mark.subState === 'open'
          ? t('learnerClass.subState.open', { date: formatClassDay(mark.disputeUntil, zoned) })
          : t(`learnerClass.subState.${mark.subState}`)}
      </Text>
      {mark.subState === 'open' && !open ? (
        <Button
          testID={`class-dispute-${mark.eventId}`}
          label={t('learnerClass.dispute.action')}
          variant="secondary"
          size="sm"
          onPress={() => setOpen(true)}
        />
      ) : null}
      {mark.subState === 'open' && open ? (
        <View style={{ gap: theme.space[3] }}>
          <Input
            testID={`class-dispute-note-${item.enrollmentId}`}
            label={t('learnerClass.dispute.label')}
            placeholder={t('learnerClass.dispute.placeholder')}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={500}
            error={
              error === null
                ? null
                : error.kind === 'required'
                  ? t('learnerClass.dispute.required')
                  : errorMessage(error.error)
            }
          />
          <Text variant="small" tone="secondary" testID="class-dispute-certificate">
            {t('learnerClass.dispute.certificate')}
          </Text>
          <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
            <Button
              label={t('learnerClass.dispute.submit')}
              variant="primary"
              size="sm"
              loading={busy}
              onPress={send}
            />
            <Button
              label={t('learnerClass.dispute.cancel')}
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={() => {
                setOpen(false)
                setError(null)
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  )
}
