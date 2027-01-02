import {
  type AddClassFile,
  type CancelClass,
  type ClassDetail,
  type ClassPlanView,
  type ClassSalesStatus,
  type ClassSummary,
  type CodeView,
  type CreateClass,
  type DisputeDecisionInput,
  type DisputeView,
  instantToZoned,
  type JoiningDetailsView,
  type ManualMark,
  type MoveTarget,
  type Overturn,
  type RosterView,
  type SeatRefundRequest,
  type SeatView,
  type SetJoiningDetails,
  type SetPlanLessons,
  type SetVenueLocation,
  type UpdateClass,
  type UpdateClassFile,
} from '@elevate/core'
import { ApiError, errorMessage, unwrap } from '@elevate/web-ui/portal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './api'
import { refusalText } from './class-plan'
import { classKeys, teachKeys, templateKeys } from './keys'
import { useCurrentProfile } from './profile'

export { classKeys }

/** Every call below is for the profile in the URL. */
const scoped = api.teach.profiles[':profileId']

/** How often the roster screen asks again. TanStack Query pauses it while the tab is hidden. */
export const ROSTER_POLL_MS = 3_000
/** How often the code screen asks again. Each answer holds three codes, a minute each. */
export const CODES_POLL_MS = 20_000

/** A refusal from the API is an answer, not a blip: asking again would only delay showing it. */
export const retryUnlessRefused = (count: number, error: unknown) =>
  !(error instanceof ApiError) && count < 2

/**
 * The words for a failed class call: the sentence for a Part 3 code, which is the API's own
 * message, else the API's message.
 */
export function classRefusal(error: unknown): string {
  return refusalText(error instanceof ApiError ? error.code : undefined, errorMessage(error))
}

export function useClasses(enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.list(profileId),
    enabled,
    queryFn: async () =>
      (await unwrap(await scoped.classes.$get({ param: { profileId } }))).items as ClassSummary[],
  })
}

export function useClass(id: string) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.detail(profileId, id),
    enabled: !!id,
    retry: retryUnlessRefused,
    queryFn: async () =>
      (await unwrap(await scoped.classes[':id'].$get({ param: { profileId, id } })))
        .class as ClassDetail,
  })
}

export function useRoster(id: string, blockId: string) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.roster(profileId, id, blockId),
    enabled: !!id && !!blockId,
    refetchInterval: ROSTER_POLL_MS,
    retry: retryUnlessRefused,
    queryFn: async () =>
      (
        await unwrap(
          await scoped.classes[':id'].blocks[':blockId'].roster.$get({
            param: { profileId, id, blockId },
          }),
        )
      ).roster as RosterView,
  })
}

/** The codes, with the moment the answer arrived on `performance.now()`'s clock. */
export type ReceivedCodes = CodeView & { receivedAt: number }

export function useCodes(id: string, blockId: string) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.codes(profileId, id, blockId),
    enabled: !!id && !!blockId,
    refetchInterval: CODES_POLL_MS,
    // The screen may sit on a projector with nobody touching it.
    refetchIntervalInBackground: true,
    staleTime: 0,
    retry: retryUnlessRefused,
    queryFn: async (): Promise<ReceivedCodes> => {
      const { code } = await unwrap(
        await scoped.classes[':id'].blocks[':blockId'].code.$get({
          param: { profileId, id, blockId },
        }),
      )
      return { ...(code as CodeView), receivedAt: performance.now() }
    },
  })
}

export function useDisputes(id: string, enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.disputes(profileId, id),
    enabled: enabled && !!id,
    queryFn: async () =>
      (await unwrap(await scoped.classes[':id'].disputes.$get({ param: { profileId, id } })))
        .items as DisputeView[],
  })
}

/** The class's plan: its lessons by set, the unplanned lessons, and its files. */
export function usePlan(id: string) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.plan(profileId, id),
    enabled: !!id,
    retry: retryUnlessRefused,
    staleTime: 0,
    queryFn: async () =>
      (await unwrap(await scoped.classes[':id'].plan.$get({ param: { profileId, id } })))
        .plan as ClassPlanView,
  })
}

/** A remote class's joining link and note; null when none has been saved. */
export function useJoiningDetails(id: string, enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.joining(profileId, id),
    enabled: enabled && !!id,
    retry: retryUnlessRefused,
    queryFn: async () =>
      (
        await unwrap(
          await scoped.classes[':id']['joining-details'].$get({ param: { profileId, id } }),
        )
      ).joining as JoiningDetailsView | null,
  })
}

/** The profile's class sales: whether it has opted in, is switching, or has given notice. */
export function useClassSales(enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.sales(profileId),
    enabled,
    retry: retryUnlessRefused,
    queryFn: async () =>
      (await unwrap(await scoped['class-sales'].$get({ param: { profileId } })))
        .classSales as ClassSalesStatus,
  })
}

/** The seats bought in a class. Needs `earnings.read`, since each row shows money. */
export function useSeats(id: string, enabled = true) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.seats(profileId, id),
    enabled: enabled && !!id,
    retry: retryUnlessRefused,
    queryFn: async () =>
      (await unwrap(await scoped.classes[':id'].seats.$get({ param: { profileId, id } })))
        .items as SeatView[],
  })
}

/** The classes a learner can be moved to, each with the problems that stop the move. */
export function useMoveTargets(id: string, enrollmentId: string | null) {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: classKeys.moveTargets(profileId, id, enrollmentId ?? ''),
    enabled: !!id && !!enrollmentId,
    retry: retryUnlessRefused,
    // A seat elsewhere may have gone since the dialog was last opened.
    staleTime: 0,
    queryFn: async () =>
      (
        await unwrap(
          await scoped.classes[':id'].learners[':enrollmentId']['move-targets'].$get({
            param: { profileId, id, enrollmentId: enrollmentId ?? '' },
          }),
        )
      ).items as MoveTarget[],
  })
}

/**
 * Every write to a class. Each one answers with what changed (the class, the roster or the
 * dispute); the cache takes the class as it is, and the rest is read again. A failure is thrown
 * for the page to show.
 */
export function useClassActions() {
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  return useMemo(() => {
    const storeClass = (detail: ClassDetail) => {
      queryClient.setQueryData(classKeys.detail(profileId, detail.id), detail)
      void queryClient.invalidateQueries({ queryKey: classKeys.list(profileId) })
      return detail
    }
    /** The class, its rosters and its disputes. */
    const reloadClass = (id: string) =>
      queryClient.invalidateQueries({ queryKey: classKeys.detail(profileId, id) })
    const on = (id: string) => ({ profileId, id })
    const learner = (id: string, blockId: string, enrollmentId: string) => ({
      profileId,
      id,
      blockId,
      enrollmentId,
    })
    const storeRoster = async (id: string, blockId: string, roster: RosterView) => {
      queryClient.setQueryData(classKeys.roster(profileId, id, blockId), roster)
      await reloadClass(id)
      return roster
    }
    /** The plan as the write answered it; the class is read again for its counts and on-sale reason. */
    const storePlan = (id: string, plan: ClassPlanView) => {
      queryClient.setQueryData(classKeys.plan(profileId, id), plan)
      void queryClient.invalidateQueries({ queryKey: classKeys.detail(profileId, id), exact: true })
      return plan
    }
    const onFile = (id: string, fileId: string) => ({ profileId, id, fileId })
    return {
      create: async (input: CreateClass) => {
        const detail = storeClass(
          (await unwrap(await scoped.classes.$post({ param: { profileId }, json: input })))
            .class as ClassDetail,
        )
        // A template says which classes were made from it.
        if (input.templateId)
          void queryClient.invalidateQueries({ queryKey: templateKeys.all(profileId) })
        return detail
      },
      update: async (id: string, patch: UpdateClass) => {
        const detail = storeClass(
          (await unwrap(await scoped.classes[':id'].$patch({ param: on(id), json: patch })))
            .class as ClassDetail,
        )
        // Removing a block moves its plan rows and files.
        void queryClient.invalidateQueries({ queryKey: classKeys.plan(profileId, id) })
        return detail
      },
      publish: async (id: string) =>
        storeClass(
          (await unwrap(await scoped.classes[':id'].publish.$post({ param: on(id) })))
            .class as ClassDetail,
        ),
      /** Takes no new learners, or takes them again. Everyone with a seat keeps it. */
      setOnHold: async (id: string, onHold: boolean) =>
        storeClass(
          (
            await unwrap(
              await scoped.classes[':id'][onHold ? 'hold' : 'resume'].$post({ param: on(id) }),
            )
          ).class as ClassDetail,
        ),
      /** Links the class to these courses and to no others. */
      setCourses: async (id: string, courseIds: string[]) => {
        const detail = storeClass(
          (
            await unwrap(
              await scoped.classes[':id'].courses.$put({ param: on(id), json: { courseIds } }),
            )
          ).class as ClassDetail,
        )
        void queryClient.invalidateQueries({ queryKey: classKeys.plan(profileId, id) })
        return detail
      },
      setInstructor: async (id: string, userId: string) => {
        const detail = storeClass(
          (
            await unwrap(
              await scoped.classes[':id'].instructor.$put({ param: on(id), json: { userId } }),
            )
          ).class as ClassDetail,
        )
        // Whether the viewer may run a block has changed with it.
        await reloadClass(id)
        return detail
      },
      remove: async (id: string) => {
        await unwrap(await scoped.classes[':id'].$delete({ param: on(id) }))
        queryClient.removeQueries({ queryKey: classKeys.detail(profileId, id) })
        await queryClient.invalidateQueries({ queryKey: classKeys.list(profileId) })
      },
      setVenueLocation: async (id: string, input: SetVenueLocation) => {
        const detail = storeClass(
          (
            await unwrap(
              await scoped.classes[':id']['venue-location'].$put({ param: on(id), json: input }),
            )
          ).class as ClassDetail,
        )
        await reloadClass(id)
        return detail
      },
      overturn: async (id: string, blockId: string, enrollmentId: string, input: Overturn) =>
        storeRoster(
          id,
          blockId,
          (
            await unwrap(
              await scoped.classes[':id'].blocks[':blockId'].learners[
                ':enrollmentId'
              ].overturn.$post({ param: learner(id, blockId, enrollmentId), json: input }),
            )
          ).roster as RosterView,
        ),
      manualMark: async (id: string, blockId: string, enrollmentId: string, input: ManualMark) =>
        storeRoster(
          id,
          blockId,
          (
            await unwrap(
              await scoped.classes[':id'].blocks[':blockId'].learners[':enrollmentId'][
                'manual-mark'
              ].$post({ param: learner(id, blockId, enrollmentId), json: input }),
            )
          ).roster as RosterView,
        ),
      decide: async (id: string, eventId: string, input: DisputeDecisionInput) => {
        const { dispute } = await unwrap(
          await scoped.classes[':id'].disputes[':eventId'].decision.$post({
            param: { profileId, id, eventId },
            json: input,
          }),
        )
        await reloadClass(id)
        return dispute as DisputeView
      },

      // ── The plan, the files and the joining details ──
      /** Saves the whole plan: every lesson in a set; a lesson left out is not in the class. */
      savePlanLessons: async (id: string, input: SetPlanLessons) =>
        storePlan(
          id,
          (
            await unwrap(
              await scoped.classes[':id'].plan.lessons.$put({ param: on(id), json: input }),
            )
          ).plan as ClassPlanView,
        ),
      addClassFile: async (id: string, input: AddClassFile) =>
        storePlan(
          id,
          (await unwrap(await scoped.classes[':id'].files.$post({ param: on(id), json: input })))
            .plan as ClassPlanView,
        ),
      updateClassFile: async (id: string, fileId: string, input: UpdateClassFile) =>
        storePlan(
          id,
          (
            await unwrap(
              await scoped.classes[':id'].files[':fileId'].$patch({
                param: onFile(id, fileId),
                json: input,
              }),
            )
          ).plan as ClassPlanView,
        ),
      removeClassFile: async (id: string, fileId: string) =>
        storePlan(
          id,
          (
            await unwrap(
              await scoped.classes[':id'].files[':fileId'].$delete({ param: onFile(id, fileId) }),
            )
          ).plan as ClassPlanView,
        ),
      setJoiningDetails: async (id: string, input: SetJoiningDetails) => {
        const { joining } = await unwrap(
          await scoped.classes[':id']['joining-details'].$put({ param: on(id), json: input }),
        )
        const view = joining as JoiningDetailsView
        queryClient.setQueryData(classKeys.joining(profileId, id), view)
        void queryClient.invalidateQueries({
          queryKey: classKeys.detail(profileId, id),
          exact: true,
        })
        return view
      },

      // ── Class sales ──
      /** The owner starts selling classes; the terms that cover it are already accepted. */
      startClassSales: async () => {
        const { classSales } = await unwrap(
          await scoped['class-sales'].start.$post({ param: { profileId } }),
        )
        queryClient.setQueryData(classKeys.sales(profileId), classSales)
        // Whether each class is on sale, and the earnings page's held money, follow from it.
        void queryClient.invalidateQueries({ queryKey: ['teach', profileId, 'class'] })
        void queryClient.invalidateQueries({ queryKey: teachKeys.earnings(profileId) })
        return classSales as ClassSalesStatus
      },
      /** The owner gives 30 days' notice to stop selling classes. */
      leaveClassSales: async () => {
        const { classSales } = await unwrap(
          await scoped['class-sales'].leave.$post({ param: { profileId } }),
        )
        queryClient.setQueryData(classKeys.sales(profileId), classSales)
        void queryClient.invalidateQueries({ queryKey: ['teach', profileId, 'class'] })
        return classSales as ClassSalesStatus
      },

      // ── Seats ──
      /** Cancels the class. Every seat's refund is written now and sent by the release job. */
      cancelClass: async (id: string, input: CancelClass) => {
        const detail = storeClass(
          (await unwrap(await scoped.classes[':id'].cancel.$post({ param: on(id), json: input })))
            .class as ClassDetail,
        )
        await queryClient.invalidateQueries({ queryKey: classKeys.seats(profileId, id) })
        return detail
      },
      /** Moves a learner's seat, and its payment, to another class at the same price. */
      moveSeat: async (id: string, enrollmentId: string, toClassId: string) => {
        const { seat } = await unwrap(
          await scoped.classes[':id'].learners[':enrollmentId'].move.$post({
            param: { profileId, id, enrollmentId },
            json: { toClassId },
          }),
        )
        // Both classes' seat counts and rosters change.
        await Promise.all([reloadClass(id), reloadClass(toClassId)])
        void queryClient.invalidateQueries({ queryKey: classKeys.list(profileId) })
        return seat as SeatView
      },
      /** A discretionary refund. The learner keeps the seat. */
      refundSeat: async (id: string, enrollmentId: string, input: SeatRefundRequest) => {
        const { seat } = await unwrap(
          await scoped.classes[':id'].learners[':enrollmentId'].refund.$post({
            param: { profileId, id, enrollmentId },
            json: input,
          }),
        )
        const view = seat as SeatView
        queryClient.setQueryData<SeatView[]>(classKeys.seats(profileId, id), (list) =>
          list?.map((s) => (s.enrollmentId === view.enrollmentId ? view : s)),
        )
        void queryClient.invalidateQueries({ queryKey: teachKeys.earnings(profileId) })
        return view
      },
    }
  }, [profileId, queryClient])
}

// ── Showing times ───────────────────────────────────────────────────────────
// Every time is shown in the class's zone, whatever zone the browser is in, and the zone is named
// where a time stands by itself.

/** The label shown beside a time in a class's zone. */
export function zoneLabel(timeZone: string): string {
  return timeZone === 'Asia/Singapore' ? 'SGT' : timeZone
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(
  key: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  locale = 'en-SG',
) {
  const id = `${key}|${timeZone}|${locale}`
  let f = formatters.get(id)
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { timeZone, ...options })
    formatters.set(id, f)
  }
  return f
}

/** "Sat 7 Mar 2026" in the class's zone. */
export function formatClassDate(iso: string, timeZone: string): string {
  return formatter('date', timeZone, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

/** "7 Mar" in the class's zone, where the year is plain. */
export function formatShortDate(iso: string, timeZone: string): string {
  return formatter('short', timeZone, { day: 'numeric', month: 'short' }).format(new Date(iso))
}

/** What a date's tile says: "Sat", "7", "Mar". The day is the number alone in every language. */
export function dateParts(iso: string, timeZone: string, locale?: string) {
  const at = new Date(iso)
  return {
    weekday: formatter('weekday', timeZone, { weekday: 'short' }, locale).format(at),
    day: formatter('dayOfMonth', timeZone, { day: 'numeric' }).format(at),
    month: formatter('month', timeZone, { month: 'short' }, locale).format(at),
  }
}

/** "09:30" in the class's zone. */
export function formatClassTime(iso: string, timeZone: string): string {
  return formatter('time', timeZone, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

/** A session's times, or what stands for them while a draft has none. */
type Span = { startsAt: string | null; endsAt: string | null }
const NO_DATE = 'No date yet'

/** "09:30 to 12:30". */
export function formatTimes({ startsAt, endsAt }: Span, timeZone: string): string {
  if (!startsAt || !endsAt) return NO_DATE
  return `${formatClassTime(startsAt, timeZone)} to ${formatClassTime(endsAt, timeZone)}`
}

/** "Sat 7 Mar 2026, 09:30 to 12:30 SGT". */
export function formatBlockSpan(block: Span, timeZone: string): string {
  if (!block.startsAt || !block.endsAt) return NO_DATE
  return `${formatClassDate(block.startsAt, timeZone)}, ${formatTimes(block, timeZone)} ${zoneLabel(timeZone)}`
}

/** "7 Mar 2026, 09:30 SGT": one instant, such as when something was marked. */
export function formatClassInstant(iso: string, timeZone: string): string {
  return `${formatter('day', timeZone, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))}, ${formatClassTime(iso, timeZone)} ${zoneLabel(timeZone)}`
}

/** Where a class meets in a few words: the name that its venue's address starts with. */
export const placeOf = (c: Pick<ClassSummary, 'delivery' | 'venueAddress'>): string =>
  c.delivery === 'remote' ? 'Online' : c.venueAddress?.split(',')[0]?.trim() || 'No venue yet'

/** When a class meets, beside the tile of its first date: "4 sessions, to 10 Jan". */
export function sessionsLine(c: Pick<ClassSummary, 'sessions' | 'timeZone'>): string {
  const dated = c.sessions.filter((x) => x.startsAt)
  const last = dated.at(-1)
  if (!last?.startsAt) {
    const n = c.sessions.length
    return n === 1 ? '1 session, no date yet' : `${n} sessions, no dates yet`
  }
  if (dated.length < c.sessions.length) return `${dated.length} of ${c.sessions.length} dated`
  if (dated.length === 1) return formatTimes(last, c.timeZone)
  return `${dated.length} sessions, to ${formatShortDate(last.startsAt, c.timeZone)}`
}

/** "today", "tomorrow" or "in 13 days", counting days in the class's zone. */
export function daysUntil(iso: string, timeZone: string, now: number): string | null {
  const dayOf = (at: number) => Date.parse(`${instantToZoned(at, timeZone).date}T00:00:00Z`)
  const days = Math.round((dayOf(Date.parse(iso)) - dayOf(now)) / 86_400_000)
  if (days < 0) return null
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
}
