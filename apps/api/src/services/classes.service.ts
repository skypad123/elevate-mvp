import { randomUUID } from 'node:crypto'
import {
  type AttendanceEventFacts,
  type AttendanceEventType,
  attendanceState,
  type CheckInMix,
  CLASS_TIME_ZONE,
  type ClassBlockInput,
  type ClassBlockView,
  type ClassCourseLink,
  type ClassCourseRef,
  type ClassDetail,
  type ClassPublishProblem,
  type ClassSessionView,
  type ClassSummary,
  type CreateClass,
  checkInMix,
  checkInWindow,
  classEnded,
  DEFAULT_MINIMUM_CHARGE_CENTS,
  type DisputeDecision,
  type InstructorOption,
  type Locale,
  type LocationStatus,
  type RefusalReason,
  SEAT_HORIZON_MS,
  type SetClassCourses,
  type SetVenueLocation,
  type UpdateClass,
  VENUE_ACCURACY_CONFIRM_M,
  validateBlocks,
  zonedToInstant,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, inArray } from 'drizzle-orm'
import type { Deps } from '../deps'
import { classTimesChangedEmail } from '../emails/class-sales'
import { openClasses, runClasses, runsClass } from '../lib/access'
import {
  learnerLocale,
  learnerLocaleColumns,
  type TeachingNamed,
  teachingName,
  teachingNameColumns,
  teachingNameOnly,
} from '../lib/account-settings'
import { type Dated, datedOnly, isDated } from '../lib/class-blocks'
import { newBlockSecret } from '../lib/class-code'
import { errors, HttpError } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { AttendanceService } from './attendance.service'
import { recordAudit } from './audit.service'
import { onSale, seatsTaken } from './class-checkout.service'
import { assertLinkable, courseRefs } from './class-courses'
import { ClassJoiningService } from './class-joining.service'
import { type ClassDetailsChange, ClassNoticesService } from './class-notices.service'
import { ClassPlanService } from './class-plan.service'
import { ClassTemplatesService } from './class-templates.service'
import { MediaService } from './media.service'
import { giveMadeClass } from './member-access.service'
import type { Tx } from './seat-refunds.service'
import { profileSiteUrl } from './sites.service'

export type ClassRow = typeof s.classes.$inferSelect
export type ClassBlockRow = typeof s.classBlocks.$inferSelect
export type AttendanceEventRow = typeof s.attendanceEvents.$inferSelect

/** The fields of an event row the state rules in `@elevate/core` read. */
export function toFacts(event: AttendanceEventRow): AttendanceEventFacts {
  return {
    id: event.id,
    type: event.type as AttendanceEventType,
    createdAt: event.createdAt,
    locationStatus: event.locationStatus as LocationStatus | null,
    refusalReason: event.refusalReason as RefusalReason | null,
    decision: event.decision as DisputeDecision | null,
    refersToEventId: event.refersToEventId,
  }
}

/** A session with its date as every answer shows it, with its check-in window. Never its code secret. */
export function blockView(
  block: Pick<ClassBlockRow, 'id' | 'position' | 'name'> & Dated,
  frozen: boolean,
  removable: boolean,
): ClassBlockView {
  const { opensAt, closesAt } = checkInWindow(block)
  return {
    id: block.id,
    position: block.position,
    name: block.name,
    startsAt: block.startsAt.toISOString(),
    endsAt: block.endsAt.toISOString(),
    frozen,
    removable,
    checkInOpensAt: opensAt.toISOString(),
    checkInClosesAt: closesAt.toISOString(),
  }
}

/** A session on the class's own page, where a draft's may have no date yet. */
function sessionView(block: ClassBlockRow, frozen: boolean, removable: boolean): ClassSessionView {
  const { id, position, name, durationMinutes } = block
  if (isDated(block)) return { ...blockView(block, frozen, removable), durationMinutes }
  return {
    id,
    position,
    name,
    durationMinutes,
    startsAt: null,
    endsAt: null,
    frozen,
    removable,
    checkInOpensAt: null,
    checkInClosesAt: null,
  }
}

const spanIso = (span: Span) => ({
  startsAt: span.startsAt.toISOString(),
  endsAt: span.endsAt.toISOString(),
})

/** A block whose learner has a check-in or a manual mark: its times can no longer change. */
const FREEZING: readonly string[] = ['check_in', 'manual_mark']

/**
 * The one test of "is this actor the class's assigned instructor", used by every roster action.
 * Staff are never the instructor: the instructor is always the owner or a member.
 */
export function isAssignedInstructor(
  actor: ProfileActor,
  classRow: Pick<ClassRow, 'instructorUserId'>,
): boolean {
  return actor.role !== 'staff' && classRow.instructorUserId === actor.userId
}

const EMPTY_MIX: CheckInMix = {
  enrolled: 0,
  selfCheckIn: 0,
  flaggedFromApp: 0,
  flaggedOther: 0,
  overturned: 0,
  markedByHand: 0,
  notArrived: 0,
}

function addMixes(a: CheckInMix, b: CheckInMix): CheckInMix {
  const out = { ...a }
  for (const key of Object.keys(out) as (keyof CheckInMix)[]) out[key] = a[key] + b[key]
  return out
}

const SUMMARY_RELATIONS = {
  thumbnail: { columns: { storageKey: true, status: true } },
  instructor: { columns: { id: true, ...teachingNameColumns } },
  blocks: { orderBy: { position: 'asc' } },
  enrollments: { columns: { id: true }, where: { status: 'active' } },
  // What `onSale` asks of the profile.
  profile: { columns: { classSalesAcceptedAt: true }, with: { payoutAccount: true } },
} as const

type SummaryRow = ClassRow & {
  thumbnail: Pick<typeof s.mediaAssets.$inferSelect, 'storageKey' | 'status'> | null
  instructor: TeachingNamed & { id: string }
  blocks: ClassBlockRow[]
  enrollments: { id: string }[]
  profile: Pick<typeof s.profiles.$inferSelect, 'classSalesAcceptedAt'> & {
    payoutAccount: typeof s.payoutAccounts.$inferSelect | null
  }
}

type Span = Dated

/** A session as an edit leaves it. Only a draft's has no date. */
type PlannedBlock = {
  position: number
  name: string | null
  durationMinutes: number | null
  startsAt: Date | null
  endsAt: Date | null
}

type BlockPlan = {
  /** The sessions that have a date now. */
  before: (Span & { id: string })[]
  removed: string[]
  kept: (PlannedBlock & { id: string })[]
  added: PlannedBlock[]
}

/** A seat holder told of a time change; `canWithdraw` when the edit gave them the right. */
type TimesChangedSeat = {
  enrollmentId: string
  email: string
  locale: Locale | null
  canWithdraw: boolean
}

/** The old and the new times, when an edit moves, adds or removes a block; else null. */
function timesChange(plan: BlockPlan): { before: Span[]; after: Span[] } | null {
  const was = new Map(plan.before.map((b) => [b.id, b]))
  const kept = datedOnly(plan.kept)
  const added = datedOnly(plan.added)
  const moved = kept.some((block) => {
    const old = was.get(block.id)
    return (
      !old ||
      old.startsAt.getTime() !== block.startsAt.getTime() ||
      old.endsAt.getTime() !== block.endsAt.getTime()
    )
  })
  if (!moved && plan.removed.length === 0 && added.length === 0) return null
  const byStart = (a: Span, b: Span) => a.startsAt.getTime() - b.startsAt.getTime()
  return {
    before: plan.before.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })).sort(byStart),
    after: [...kept, ...added].map(({ startsAt, endsAt }) => ({ startsAt, endsAt })).sort(byStart),
  }
}

/**
 * The linked courses with how much of each the class uses. Once someone has a seat, or is paying for
 * one, a course whose lessons are in the sessions stays linked: those lessons are part of what was
 * bought.
 */
export function courseLinks(
  refs: readonly ClassCourseRef[],
  byCourse: ReadonlyMap<string, { lessons: number; planned: number }>,
  seatTaken: boolean,
): ClassCourseLink[] {
  return refs.map((ref) => {
    const { lessons, planned } = byCourse.get(ref.id) ?? { lessons: 0, planned: 0 }
    return { ...ref, lessons, planned, locked: seatTaken && planned > 0 }
  })
}

/** What stops a draft class being published, in the order of `CLASS_PUBLISH_PROBLEMS`. */
function publishProblems(
  row: ClassRow,
  blocks: readonly Pick<ClassBlockRow, 'startsAt' | 'endsAt'>[],
  instructorOk: boolean,
  now: Date,
): ClassPublishProblem[] {
  const problems: ClassPublishProblem[] = []
  if (row.priceCents < DEFAULT_MINIMUM_CHARGE_CENTS) problems.push('price_missing')
  if (blocks.length === 0) problems.push('no_blocks')
  if (!blocks.every(isDated)) problems.push('session_undated')
  if (datedOnly(blocks).some((b) => b.endsAt.getTime() <= now.getTime()))
    problems.push('block_ended')
  if (!instructorOk) problems.push('instructor_not_member')
  if (row.delivery === 'in_person' && !row.venueAddress?.trim()) {
    problems.push('venue_address_missing')
  }
  return problems
}

/** A class that was cancelled is closed: nothing about it can change any more. */
function assertNotCancelled(row: ClassRow): void {
  if (row.status === 'cancelled' || row.cancelledAt !== null) {
    throw errors.conflict('class_cancelled', 'This class was cancelled')
  }
}

/**
 * Classes and their blocks (docs/designs/scheduled-classes-attendance.md). Every lookup goes
 * through `load` or `loadOpen`, which filter by the actor's profile and by the classes they were
 * given in the same query (ADR 029): any other class is not found.
 *
 * It reads `attendance_events` to decide whether a block is frozen and to count the check-in
 * mix; it never writes them.
 *
 * It reads the plan and the joining details through `ClassPlanService` and `ClassJoiningService`
 * and never writes their tables (docs/designs/scheduled-classes-materials.md). The two writes it
 * asks `ClassPlanService` for are `moveBlockRows`, when a block is removed, and `clearCourses`,
 * when a course is unlinked. Both of those services hold a `ClassesService`, so they are built
 * where they are used.
 */
export class ClassesService {
  private readonly notices: ClassNoticesService
  private readonly media: MediaService
  constructor(private readonly deps: Deps) {
    this.notices = new ClassNoticesService(deps)
    this.media = new MediaService(deps)
  }

  /** The summaries of rows loaded with `SUMMARY_RELATIONS`, in the same order. */
  private async summariesOf(rows: readonly SummaryRow[]): Promise<ClassSummary[]> {
    const now = this.deps.now()
    const courses = await courseRefs(
      this.deps.db,
      rows.map((row) => row.id),
    )
    return Promise.all(
      rows.map(async (row) => {
        const dated = datedOnly(row.blocks)
        const starts = dated.map((b) => b.startsAt.getTime())
        const ends = dated.map((b) => b.endsAt.getTime())
        const sale = onSale(this.deps, { ...row, blocks: dated }, now)
        return {
          id: row.id,
          name: row.name,
          category: row.category,
          thumbnailUrl: await this.media.publicUrl(row.thumbnail),
          priceCents: row.priceCents,
          courses: courses.get(row.id) ?? [],
          delivery: row.delivery,
          venueAddress: row.venueAddress,
          status: row.status,
          onHold: row.onHoldAt !== null,
          notOnSaleReason: sale === true ? null : sale,
          sessions: row.blocks.map((b) => ({
            id: b.id,
            name: b.name,
            startsAt: b.startsAt?.toISOString() ?? null,
            endsAt: b.endsAt?.toISOString() ?? null,
          })),
          seats: row.seats,
          timeZone: row.timeZone,
          instructor: { userId: row.instructor.id, displayName: teachingName(row.instructor) },
          firstBlockStartsAt: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
          lastBlockEndsAt: ends.length ? new Date(Math.max(...ends)).toISOString() : null,
          enrolledCount: row.enrollments.length,
          viewerRuns: true,
        }
      }),
    )
  }

  /** A class the actor runs (ADR 029): the lookup for everything that changes one or shows money. */
  async load(actor: ProfileActor, id: string): Promise<ClassRow> {
    return this.found({ AND: [{ id }, runClasses(actor)] })
  }

  /** The same, or one the actor teaches: for what an instructor reads and does. */
  async loadOpen(actor: ProfileActor, id: string): Promise<ClassRow> {
    return this.found({ AND: [{ id }, openClasses(actor)] })
  }

  private async found(
    where: NonNullable<Parameters<Deps['db']['query']['classes']['findFirst']>[0]>['where'],
  ): Promise<ClassRow> {
    const row = await this.deps.db.query.classes.findFirst({ where })
    if (!row) throw errors.notFound('Class')
    return row
  }

  async list(actor: ProfileActor): Promise<ClassSummary[]> {
    const rows = await this.deps.db.query.classes.findMany({
      where: openClasses(actor),
      orderBy: { createdAt: 'desc' },
      with: SUMMARY_RELATIONS,
    })
    return (await this.summariesOf(rows)).map((summary) => ({
      ...summary,
      viewerRuns: runsClass(actor, summary.id),
    }))
  }

  /** The draft classes that the actor runs and that have a date, each with what stops it being published. */
  async datedDrafts(
    actor: ProfileActor,
  ): Promise<{ row: ClassRow; startsAt: Date; problems: ClassPublishProblem[] }[]> {
    const rows = await this.deps.db.query.classes.findMany({
      where: { AND: [runClasses(actor), { status: 'draft' }] },
      with: { blocks: { columns: { startsAt: true, endsAt: true } } },
    })
    const now = this.deps.now()
    const dated = rows.flatMap((row) => {
      const starts = datedOnly(row.blocks).map((b) => b.startsAt.getTime())
      return starts.length ? [{ row, startsAt: new Date(Math.min(...starts)) }] : []
    })
    return Promise.all(
      dated.map(async ({ row, startsAt }) => ({
        row,
        startsAt,
        problems: publishProblems(
          row,
          row.blocks,
          await this.isOwnerOrMember(row.profileId, row.instructorUserId),
          now,
        ),
      })),
    )
  }

  async get(actor: ProfileActor, id: string): Promise<ClassDetail> {
    const row = await this.loadOpen(actor, id)
    return this.detail(row.id, isAssignedInstructor(actor, row), runsClass(actor, row.id))
  }

  /** Summaries for Support's search, by id, in the order given. */
  async summaries(
    ids: readonly string[],
    actor?: ProfileActor,
  ): Promise<Map<string, ClassSummary>> {
    if (ids.length === 0) return new Map()
    const rows = await this.deps.db.query.classes.findMany({
      where: { AND: [{ id: { in: [...ids] } }, actor ? runClasses(actor) : {}] },
      with: SUMMARY_RELATIONS,
    })
    return new Map((await this.summariesOf(rows)).map((summary) => [summary.id, summary]))
  }

  /**
   * One class with its blocks and check-in mix. A block's mix counts each active class
   * enrollment once by state. The class's mix adds up the blocks whose check-in has opened, so a
   * block still to come does not count its learners as not arrived.
   */
  async detail(id: string, viewerIsInstructor: boolean, viewerRuns = true): Promise<ClassDetail> {
    const { db } = this.deps
    const now = this.deps.now()
    const row = await db.query.classes.findFirst({ where: { id }, with: SUMMARY_RELATIONS })
    if (!row) throw errors.notFound('Class')
    const [summary] = await this.summariesOf([row])
    if (!summary) throw errors.notFound('Class')
    const counts = await new ClassPlanService(this.deps).counts(db, row.id)
    const taken = await seatsTaken(db, id, now)
    const joiningDetailsSet =
      row.delivery === 'remote' && (await new ClassJoiningService(this.deps).isSet(db, id))
    const events = await db.query.attendanceEvents.findMany({ where: { classId: id } })
    const started = datedOnly(row.blocks).some((b) => b.startsAt.getTime() <= now.getTime())
    const attendance = started
      ? null
      : await new AttendanceService(this.deps).moneyAttendanceByEnrollment(db, id)
    const seatsWithChangeRight = attendance
      ? row.enrollments.filter((e) => !attendance.get(e.id)?.counted).length
      : 0
    const enrollmentIds = row.enrollments.map((e) => e.id)
    const blocks = row.blocks.map((block) => {
      const ofBlock = events.filter((e) => e.blockId === block.id)
      const frozen = ofBlock.some((e) => FREEZING.includes(e.type))
      const mix = checkInMix(
        enrollmentIds.map((enrollmentId) =>
          attendanceState(ofBlock.filter((e) => e.enrollmentId === enrollmentId).map(toFacts), now),
        ),
      )
      return { ...sessionView(block, frozen, ofBlock.length === 0), mix }
    })
    const mix = blocks
      .filter((b) => b.checkInOpensAt && new Date(b.checkInOpensAt).getTime() <= now.getTime())
      .reduce((total, b) => addMixes(total, b.mix), EMPTY_MIX)
    const venue =
      row.venueLat !== null &&
      row.venueLng !== null &&
      row.venueAccuracyM !== null &&
      row.venueSetAt !== null
        ? {
            lat: row.venueLat,
            lng: row.venueLng,
            accuracyM: row.venueAccuracyM,
            radiusM: row.venueRadiusM,
            setAt: row.venueSetAt.toISOString(),
          }
        : null
    return {
      ...summary,
      description: row.description,
      thumbnailMediaId: row.thumbnailMediaId,
      courses: courseLinks(summary.courses, counts.byCourse, taken > 0),
      venue,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      viewerIsInstructor,
      viewerRuns,
      blocks,
      mix,
      cancelReason: row.cancelReason,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      releasedAt: row.releasedAt?.toISOString() ?? null,
      seatsTaken: taken,
      seatsWithChangeRight,
      plan: {
        lessons: counts.lessons,
        courseLessons: [...counts.byCourse.values()].reduce((n, c) => n + c.lessons, 0),
        files: counts.files,
      },
      joiningDetailsSet,
    }
  }

  /**
   * A new draft class. One that starts from a template is given the template's lessons and files for
   * each session it keeps (ADR 028); everything else about it comes with the request.
   */
  async create(actor: ProfileActor, input: CreateClass): Promise<ClassDetail> {
    const { db } = this.deps
    const courseIds = input.courseIds ?? []
    const material = input.templateId
      ? await new ClassTemplatesService(this.deps).material(actor, input.templateId)
      : null
    await assertLinkable(db, actor, courseIds, { offered: new Set(material?.courseIds) })
    await this.assertInstructor(actor.profileId, input.instructorUserId)
    await this.assertPicture(actor, input.thumbnailMediaId)
    const planned = this.planned(input.blocks, CLASS_TIME_ZONE, new Map())
    // Each session has its ID from here on, so that it can be given what its template's one has.
    const blocks = this.ordered(
      planned.map((block, index) => ({
        ...block,
        id: randomUUID() as string,
        templateSessionId: input.blocks[index]?.templateSessionId,
      })),
    )
    const now = this.deps.now()
    const id = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(s.classes)
        .values({
          profileId: actor.profileId,
          name: input.name,
          description: input.description || null,
          category: input.category,
          thumbnailMediaId: input.thumbnailMediaId ?? null,
          priceCents: input.priceCents,
          delivery: input.delivery,
          venueAddress: input.venueAddress || null,
          instructorUserId: input.instructorUserId,
          seats: input.seats,
          timeZone: CLASS_TIME_ZONE,
          status: 'draft',
          templateId: input.templateId ?? null,
          createdBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!created) throw new Error('failed to create the class')
      await giveMadeClass(tx, actor, created.id)
      await tx.insert(s.classBlocks).values(
        blocks.map(({ templateSessionId: _t, ...block }) => ({
          ...block,
          classId: created.id,
          codeSecret: newBlockSecret(),
        })),
      )
      if (courseIds.length)
        await tx.insert(s.classCourses).values(
          courseIds.map((courseId, position) => ({
            classId: created.id,
            courseId,
            position,
            addedBy: actor.userId,
            createdAt: now,
          })),
        )
      if (material) {
        // A session of the template that was left out of the class takes what it held with it.
        const blockOf = new Map<string | null, string | null>([
          [null, null],
          ...blocks.flatMap(({ id, templateSessionId }) =>
            templateSessionId ? [[templateSessionId, id] as const] : [],
          ),
        ])
        const placed = <T extends { sessionId: string | null }>(items: readonly T[]) =>
          items.flatMap(({ sessionId, ...item }) => {
            const blockId = blockOf.get(sessionId)
            return blockId === undefined ? [] : [{ ...item, blockId }]
          })
        await new ClassPlanService(this.deps).copyMaterial(
          tx as unknown as Tx,
          created.id,
          {
            lessons: placed(material.lessons.filter((l) => courseIds.includes(l.courseId))).map(
              ({ lessonId, blockId }) => ({ lessonId, blockId }),
            ),
            files: placed(material.files),
          },
          actor.userId,
        )
      }
      return created.id
    })
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'class.created',
      entityType: 'class',
      entityId: id,
      profileId: actor.profileId,
      metadata: {
        courseIds,
        blocks: blocks.length,
        ...(input.templateId ? { templateId: input.templateId } : {}),
      },
    })
    return this.detail(id, isAssignedInstructor(actor, input))
  }

  /**
   * Edits fields and replaces the blocks. A block sent with its `id` keeps it; one sent without is
   * new; one left out is removed. A frozen block can be neither moved nor removed, and a block
   * with only refused attempts can be moved but not removed. Once published, the delivery cannot
   * change and every session keeps a date. Every check runs before anything is written. Courses are
   * linked and unlinked with `setCourses`.
   */
  async update(actor: ProfileActor, id: string, input: UpdateClass): Promise<ClassDetail> {
    const { db } = this.deps
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    const published = row.status === 'published'
    const deliveryChanges = input.delivery !== undefined && input.delivery !== row.delivery
    if (published && deliveryChanges) {
      throw errors.conflict('class_published', 'The delivery of a published class cannot change')
    }
    if (
      published &&
      input.priceCents !== undefined &&
      input.priceCents < DEFAULT_MINIMUM_CHARGE_CENTS
    ) {
      throw errors.unprocessable('price_missing', 'A published class needs a price.', {
        minimumCents: DEFAULT_MINIMUM_CHARGE_CENTS,
      })
    }
    if (input.thumbnailMediaId !== row.thumbnailMediaId)
      await this.assertPicture(actor, input.thumbnailMediaId)
    // A draft may clear its address; a published in-person class keeps one (S33).
    if (
      published &&
      row.delivery === 'in_person' &&
      input.venueAddress !== undefined &&
      input.venueAddress.trim() === ''
    ) {
      throw errors.unprocessable(
        'venue_address_missing',
        'A published in-person class needs a venue address.',
      )
    }
    // A new map pin and a new name are not venue changes.
    const venueChanges =
      published &&
      row.delivery === 'in_person' &&
      input.venueAddress !== undefined &&
      input.venueAddress.trim() !== (row.venueAddress ?? '').trim()
    const instructorChanges =
      input.instructorUserId !== undefined && input.instructorUserId !== row.instructorUserId
    if (instructorChanges && input.instructorUserId) {
      await this.assertInstructor(actor.profileId, input.instructorUserId)
    }
    const plan = input.blocks ? await this.planBlocks(row, input.blocks) : null
    const change = plan ? timesChange(plan) : null

    const fields = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.thumbnailMediaId !== undefined ? { thumbnailMediaId: input.thumbnailMediaId } : {}),
      ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
      ...(input.delivery !== undefined ? { delivery: input.delivery } : {}),
      ...(input.venueAddress !== undefined ? { venueAddress: input.venueAddress || null } : {}),
      ...(input.seats !== undefined ? { seats: input.seats } : {}),
      ...(input.instructorUserId !== undefined ? { instructorUserId: input.instructorUserId } : {}),
    }
    const now = this.deps.now()
    const planService = new ClassPlanService(this.deps)
    const told = await db.transaction(async (tx) => {
      // The class row is locked first, as checkout and fulfilment lock it, so the seats counted
      // here cannot change before this edit commits.
      await tx
        .select({ id: s.classes.id })
        .from(s.classes)
        .where(eq(s.classes.id, row.id))
        .for('update')
      if (plan) await this.assertScheduleChange(tx as unknown as Tx, row, plan, input, now)
      if (input.seats !== undefined) {
        const taken = await seatsTaken(tx as unknown as Tx, row.id, now)
        if (input.seats < taken) {
          throw errors.unprocessable(
            'capacity_below_taken',
            'More seats are taken than that capacity allows',
            { taken },
          )
        }
      }
      const seats = change
        ? await this.timesChangedSeats(tx as unknown as Tx, row, change, now)
        : []
      await tx
        .update(s.classes)
        .set({ ...fields, updatedAt: now })
        .where(eq(s.classes.id, row.id))
      if (!plan) return seats
      if (plan.removed.length) {
        // The rows move before the delete, so they are counted and the files are placed after
        // the last file of "before the class". The `set null` keys are only the backstop.
        const moved = await planService.moveBlockRows(tx as unknown as Tx, row.id, plan.removed)
        if (published) {
          const removed = new Set(plan.removed)
          await tx.insert(s.auditLog).values({
            actorId: actor.userId,
            action: 'class.block_removed',
            entityType: 'class',
            entityId: row.id,
            profileId: row.profileId,
            metadata: {
              reason: input.removalReason,
              blocks: plan.before
                .filter((block) => removed.has(block.id))
                .map((block) => ({ blockId: block.id, ...spanIso(block) })),
              lessonsMoved: moved.lessons,
              filesMoved: moved.files,
            },
          })
        }
        await tx.delete(s.classBlocks).where(inArray(s.classBlocks.id, plan.removed))
      }
      // Out of the way first, so the new order never collides with the old one.
      for (const [index, block] of plan.kept.entries()) {
        await tx
          .update(s.classBlocks)
          .set({ position: -1 - index })
          .where(eq(s.classBlocks.id, block.id))
      }
      for (const { id: blockId, ...block } of plan.kept) {
        await tx
          .update(s.classBlocks)
          .set({ ...block, updatedAt: now })
          .where(eq(s.classBlocks.id, blockId))
      }
      if (plan.added.length) {
        await tx.insert(s.classBlocks).values(
          plan.added.map((block) => ({
            ...block,
            classId: row.id,
            codeSecret: newBlockSecret(),
          })),
        )
      }
      return seats
    })
    if (change && told.length > 0) {
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'class.times_changed',
        entityType: 'class',
        entityId: row.id,
        profileId: actor.profileId,
        metadata: {
          before: change.before.map(spanIso),
          after: change.after.map(spanIso),
          seats: told.length,
          withdrawRight: told.filter((seat) => seat.canWithdraw).length,
        },
      })
      const className = input.name ?? row.name
      const removedReason =
        published && plan && plan.removed.length > 0 ? (input.removalReason ?? null) : null
      const learnerUrl = await profileSiteUrl(this.deps, actor.profileId)
      for (const seat of told) {
        await this.deps.mailer.send(
          classTimesChangedEmail({
            to: seat.email,
            locale: seat.locale ?? 'en',
            learnerUrl,
            enrollmentId: seat.enrollmentId,
            className,
            timeZone: row.timeZone,
            before: change.before,
            after: change.after,
            canWithdraw: seat.canWithdraw,
            removedReason,
          }),
        )
      }
    }
    if (published) {
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'class.updated',
        entityType: 'class',
        entityId: row.id,
        profileId: actor.profileId,
        metadata: { fields: Object.keys(input).sort() },
      })
    }
    if (instructorChanges) {
      await this.auditInstructor(actor, row, input.instructorUserId as string)
    }
    if (published && (venueChanges || instructorChanges)) {
      const changed: ClassDetailsChange = {
        ...(venueChanges && input.venueAddress !== undefined
          ? {
              venue: {
                before: (row.venueAddress ?? '').trim(),
                after: input.venueAddress.trim(),
              },
            }
          : {}),
        ...(instructorChanges
          ? {
              instructor: await this.instructorNames(
                row.instructorUserId,
                input.instructorUserId as string,
              ),
            }
          : {}),
      }
      await this.notices.detailsChanged(row.id, changed, actor)
    }
    const instructorUserId = input.instructorUserId ?? row.instructorUserId
    return this.detail(row.id, isAssignedInstructor(actor, { instructorUserId }))
  }

  /**
   * Publishes a draft once every check passes, reporting every failed check together. A class
   * that is already published is answered unchanged.
   */
  async publish(actor: ProfileActor, id: string): Promise<ClassDetail> {
    const { db } = this.deps
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    if (row.status === 'published') return this.detail(row.id, isAssignedInstructor(actor, row))
    const now = this.deps.now()
    const [blocks, instructorOk] = await Promise.all([
      db.query.classBlocks.findMany({
        where: { classId: row.id },
        columns: { startsAt: true, endsAt: true },
      }),
      this.isOwnerOrMember(row.profileId, row.instructorUserId),
    ])
    const problems = publishProblems(row, blocks, instructorOk, now)
    if (problems.length) {
      throw errors.unprocessable('class_not_publishable', 'The class cannot be published yet', {
        problems,
      })
    }
    await db
      .update(s.classes)
      .set({ status: 'published', publishedAt: now, updatedAt: now })
      .where(and(eq(s.classes.id, row.id), eq(s.classes.status, 'draft')))
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'class.published',
      entityType: 'class',
      entityId: row.id,
      profileId: actor.profileId,
    })
    return this.detail(row.id, isAssignedInstructor(actor, row))
  }

  /**
   * Stops a published class taking new learners, and lets it again. On hold it is off the course
   * site; everyone who has a seat keeps it, with its sessions, files and lessons. Someone who is
   * paying when it is put on hold still gets the seat. Asking for what it is already changes nothing.
   */
  async setOnHold(actor: ProfileActor, id: string, onHold: boolean): Promise<ClassDetail> {
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    if (row.status !== 'published')
      throw errors.conflict('class_not_published', 'This class has not been published')
    if (onHold !== (row.onHoldAt !== null)) {
      const now = this.deps.now()
      await this.deps.db
        .update(s.classes)
        .set({
          onHoldAt: onHold ? now : null,
          onHoldBy: onHold ? actor.userId : null,
          updatedAt: now,
        })
        .where(eq(s.classes.id, row.id))
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: onHold ? 'class.held' : 'class.resumed',
        entityType: 'class',
        entityId: row.id,
        profileId: actor.profileId,
      })
    }
    return this.detail(row.id, isAssignedInstructor(actor, row))
  }

  /**
   * Links the class to these courses, in this order, and to no others (ADR 027). A course can be
   * linked at any time. One is unlinked with its lessons, which leave the sessions, unless someone
   * has a seat, or is paying for one, and any of its lessons is in a session.
   */
  async setCourses(actor: ProfileActor, id: string, input: SetClassCourses): Promise<ClassDetail> {
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    const now = this.deps.now()
    const plan = new ClassPlanService(this.deps)
    await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const [locked] = await tx
        .select()
        .from(s.classes)
        .where(eq(s.classes.id, row.id))
        .for('update')
      if (!locked) throw errors.notFound('Class')
      assertNotCancelled(locked)
      const linked = (
        await tx
          .select({ courseId: s.classCourses.courseId })
          .from(s.classCourses)
          .where(eq(s.classCourses.classId, row.id))
      ).map((link) => link.courseId)
      await assertLinkable(tx, actor, input.courseIds, { kept: new Set(linked) })
      const added = input.courseIds.filter((courseId) => !linked.includes(courseId))
      const removed = linked.filter((courseId) => !input.courseIds.includes(courseId))
      if (removed.length) {
        const { byCourse } = await plan.counts(tx, row.id)
        const used = removed.filter((courseId) => (byCourse.get(courseId)?.planned ?? 0) > 0)
        if (used.length && (await seatsTaken(tx, row.id, now)) > 0)
          throw new HttpError(
            409,
            'course_in_use',
            'Someone has a seat in this class, and lessons of this course are in its sessions, so the course stays linked.',
            { courseIds: used },
          )
        await plan.clearCourses(tx, row.id, removed)
        await tx
          .delete(s.classCourses)
          .where(and(eq(s.classCourses.classId, row.id), inArray(s.classCourses.courseId, removed)))
      }
      for (const [position, courseId] of input.courseIds.entries()) {
        await tx
          .insert(s.classCourses)
          .values({ classId: row.id, courseId, position, addedBy: actor.userId, createdAt: now })
          .onConflictDoUpdate({
            target: [s.classCourses.classId, s.classCourses.courseId],
            set: { position },
          })
      }
      if (added.length + removed.length > 0) {
        await tx.update(s.classes).set({ updatedAt: now }).where(eq(s.classes.id, row.id))
        await tx.insert(s.auditLog).values({
          actorId: actor.userId,
          action: 'class.courses_changed',
          entityType: 'class',
          entityId: row.id,
          profileId: row.profileId,
          metadata: { added, removed },
        })
      }
    })
    return this.detail(row.id, isAssignedInstructor(actor, row))
  }

  /** Reassigns the instructor. Choosing the current one changes nothing and is not audited. */
  async setInstructor(actor: ProfileActor, id: string, userId: string): Promise<ClassDetail> {
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    if (userId !== row.instructorUserId) {
      await this.assertInstructor(actor.profileId, userId)
      await this.deps.db
        .update(s.classes)
        .set({ instructorUserId: userId, updatedAt: this.deps.now() })
        .where(eq(s.classes.id, row.id))
      await this.auditInstructor(actor, row, userId)
      if (row.status === 'published') {
        await this.notices.detailsChanged(
          row.id,
          { instructor: await this.instructorNames(row.instructorUserId, userId) },
          actor,
        )
      }
    }
    return this.detail(row.id, isAssignedInstructor(actor, { instructorUserId: userId }))
  }

  /** Deletes a draft class; its blocks go with it. A published class cannot be deleted. */
  async remove(actor: ProfileActor, id: string): Promise<void> {
    const row = await this.load(actor, id)
    assertNotCancelled(row)
    if (row.status !== 'draft') {
      throw errors.conflict('class_published', 'A published class cannot be deleted')
    }
    await this.deps.db
      .delete(s.classes)
      .where(and(eq(s.classes.id, row.id), eq(s.classes.status, 'draft')))
  }

  /**
   * Sets the venue position from the instructor's device. A reading worse than 100 m needs
   * `confirmPoorAccuracy`. The audit entry records the accuracy and never the coordinates.
   */
  async setVenueLocation(
    actor: ProfileActor,
    id: string,
    input: SetVenueLocation,
  ): Promise<ClassDetail> {
    const row = await this.loadOpen(actor, id)
    if (!isAssignedInstructor(actor, row)) throw errors.forbidden()
    if (row.delivery === 'remote') {
      throw errors.conflict('class_is_remote', 'A remote class has no venue position')
    }
    if (input.accuracyM > VENUE_ACCURACY_CONFIRM_M && !input.confirmPoorAccuracy) {
      throw errors.unprocessable(
        'venue_accuracy_poor',
        'The reading is not precise enough. Confirm to use it anyway.',
        { accuracyM: input.accuracyM },
      )
    }
    const now = this.deps.now()
    await this.deps.db
      .update(s.classes)
      .set({
        venueLat: input.lat,
        venueLng: input.lng,
        venueAccuracyM: input.accuracyM,
        venueSetAt: now,
        venueSetBy: actor.userId,
        updatedAt: now,
      })
      .where(eq(s.classes.id, row.id))
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'class.venue_set',
      entityType: 'class',
      entityId: row.id,
      profileId: actor.profileId,
      metadata: { accuracyM: input.accuracyM },
    })
    return this.detail(row.id, true, runsClass(actor, row.id))
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  /**
   * The three schedule refusals of a block edit, inside the edit's transaction after the class
   * row lock and Part 1's own refusals, before the first write (S46, S41, S42). In this order: an
   * ended class takes no new or moved block; a started block with plan rows or files in a class
   * with an active seat keeps its times; a published class's removal needs a reason.
   */
  private async assertScheduleChange(
    tx: Tx,
    row: ClassRow,
    plan: BlockPlan,
    input: UpdateClass,
    now: Date,
  ): Promise<void> {
    const published = row.status === 'published'
    const was = new Map(plan.before.map((b) => [b.id, b]))
    const retimed = datedOnly(plan.kept).filter((block) => {
      const old = was.get(block.id)
      return (
        !old ||
        old.startsAt.getTime() !== block.startsAt.getTime() ||
        old.endsAt.getTime() !== block.endsAt.getTime()
      )
    })
    // 1. Once a class has ended every block has started, so this answer comes first.
    if (
      published &&
      classEnded(plan.before, now) &&
      (plan.added.length > 0 || retimed.length > 0)
    ) {
      throw errors.conflict(
        'schedule_locked',
        'This class has ended. A session can still be removed, but none can be added or given new times.',
      )
    }
    // 2. A started block whose lessons and files learners can open keeps its times.
    const startedRetimed = retimed.filter((block) => {
      const old = was.get(block.id)
      return old !== undefined && old.startsAt.getTime() <= now.getTime()
    })
    if (startedRetimed.length > 0) {
      const [seat] = await tx
        .select({ id: s.enrollments.id })
        .from(s.enrollments)
        .where(and(eq(s.enrollments.classId, row.id), eq(s.enrollments.status, 'active')))
        .limit(1)
      if (seat) {
        const withMaterials = await new ClassPlanService(this.deps).blocksWithMaterials(
          tx,
          startedRetimed.map((block) => block.id),
        )
        const open = startedRetimed.find((block) => withMaterials.has(block.id))
        if (open) {
          throw new HttpError(
            409,
            'block_set_open',
            'This session has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another session that has started, under Material.',
            { blockId: open.id },
          )
        }
      }
    }
    // 3. Every seat holder is emailed the reason for a removal.
    if (published && plan.removed.length > 0 && input.removalReason === undefined) {
      throw errors.unprocessable(
        'removal_reason_required',
        'Give a reason for removing a session. Every learner with a seat is emailed the reason.',
      )
    }
  }

  /**
   * The two instructors' names for the change email, or null for one who has none or is missing. Never the email address (S35).
   */
  private async instructorNames(
    beforeId: string,
    afterId: string,
  ): Promise<{ before: string | null; after: string | null }> {
    const users = await this.deps.db.query.users.findMany({
      where: { id: { in: [beforeId, afterId] } },
      columns: { id: true, name: true, teachingName: true },
    })
    const nameOfId = (id: string) => {
      const user = users.find((u) => u.id === id)
      return user ? teachingNameOnly(user) : null
    }
    return { before: nameOfId(beforeId), after: nameOfId(afterId) }
  }

  /**
   * A block-time edit in a class with seats (R3), inside the edit's transaction. It is refused
   * when the class would end more than `SEAT_HORIZON_MS` after any seat's payment. Before the
   * class starts, each seat whose learner is not counted as attended gets `classChangedAt`, the
   * right to withdraw in full. Returns every seat holder, to be emailed after the commit.
   */
  private async timesChangedSeats(
    tx: Tx,
    row: ClassRow,
    change: { before: Span[]; after: Span[] },
    now: Date,
  ): Promise<TimesChangedSeat[]> {
    const seats = await tx.query.enrollments.findMany({
      where: { classId: row.id, status: 'active' },
      columns: { id: true, stripeCheckoutSessionId: true },
      with: {
        user: { columns: { email: true, ...learnerLocaleColumns } },
        payments: { columns: { stripeCheckoutSessionId: true, paidAt: true } },
      },
    })
    if (seats.length === 0) return []
    // The seat's payment is the one its enrollment points at; a seeded seat has none.
    const paidAt = seats.flatMap((seat) =>
      seat.payments
        .filter((p) => p.stripeCheckoutSessionId === seat.stripeCheckoutSessionId)
        .map((p) => p.paidAt.getTime()),
    )
    const newEnd = Math.max(...change.after.map((b) => b.endsAt.getTime()))
    if (paidAt.length > 0) {
      const earliest = Math.min(...paidAt)
      if (newEnd - earliest > SEAT_HORIZON_MS) {
        throw errors.unprocessable(
          'class_too_late_for_seat',
          'The class would end too long after a seat in it was paid for',
          { latestEndsAt: new Date(earliest + SEAT_HORIZON_MS).toISOString() },
        )
      }
    }
    const started = change.before.some((b) => b.startsAt.getTime() <= now.getTime())
    const attendance = started
      ? null
      : await new AttendanceService(this.deps).moneyAttendanceByEnrollment(tx, row.id)
    const withRight = attendance
      ? seats.filter((seat) => !attendance.get(seat.id)?.counted).map((seat) => seat.id)
      : []
    if (withRight.length > 0) {
      await tx
        .update(s.enrollments)
        .set({ classChangedAt: now })
        .where(inArray(s.enrollments.id, withRight))
    }
    return seats.map((seat) => ({
      enrollmentId: seat.id,
      email: seat.user.email,
      locale: learnerLocale(seat.user),
      canWithdraw: withRight.includes(seat.id),
    }))
  }

  /** A class's picture is one of the profile's own, as a course's is. */
  private async assertPicture(actor: ProfileActor, assetId: string | null | undefined) {
    if (assetId) await this.media.getProfileAsset(actor, assetId, { kind: 'image' })
  }

  /** Who can be chosen to teach: the owner and every member, whatever they can open (ADR 029). */
  async instructors(profileId: string): Promise<InstructorOption[]> {
    const person = { columns: { id: true, ...teachingNameColumns } } as const
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      columns: {},
      with: {
        owner: person,
        memberships: { columns: {}, with: { user: person }, orderBy: { createdAt: 'asc' } },
      },
    })
    if (!profile) return []
    return [profile.owner, ...profile.memberships.map((m) => m.user)].map((user) => ({
      userId: user.id,
      name: teachingName(user),
    }))
  }

  /** Whether the user owns the profile or is a current member of it. */
  async isOwnerOrMember(profileId: string, userId: string): Promise<boolean> {
    const { db } = this.deps
    const profile = await db.query.profiles.findFirst({
      where: { id: profileId },
      columns: { ownerUserId: true },
    })
    if (profile?.ownerUserId === userId) return true
    const membership = await db.query.profileMemberships.findFirst({
      where: { profileId, userId },
      columns: { userId: true },
    })
    return !!membership
  }

  private async assertInstructor(profileId: string, userId: string): Promise<void> {
    if (!(await this.isOwnerOrMember(profileId, userId))) {
      throw errors.unprocessable(
        'instructor_not_member',
        'The instructor must be the owner or a member of the organisation',
      )
    }
  }

  private async auditInstructor(actor: ProfileActor, row: ClassRow, to: string) {
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'class.instructor_changed',
      entityType: 'class',
      entityId: row.id,
      profileId: actor.profileId,
      metadata: { from: row.instructorUserId, to },
    })
  }

  /**
   * The sessions as sent, with their times as instants in the class's time zone, refused together if
   * any has a problem. A name or a length left out stays as it is in `current`; a length that nothing
   * gives is the time from start to end.
   */
  private planned(
    inputs: readonly (ClassBlockInput & { id?: string })[],
    timeZone: string,
    current: ReadonlyMap<string, ClassBlockRow>,
  ): (Omit<PlannedBlock, 'position'> & { id?: string })[] {
    const blocks = inputs.map((input) => {
      const was = input.id ? current.get(input.id) : undefined
      const { date, startTime, endTime } = input
      const startsAt = date && startTime ? zonedToInstant(date, startTime, timeZone) : null
      const endsAt = date && endTime ? zonedToInstant(date, endTime, timeZone) : null
      const given =
        input.durationMinutes === undefined ? was?.durationMinutes : input.durationMinutes
      const minutes =
        startsAt && endsAt ? Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000) : 0
      return {
        ...(input.id ? { id: input.id } : {}),
        name: (input.name === undefined ? was?.name : input.name) || null,
        durationMinutes: given ?? (minutes > 0 ? minutes : null),
        startsAt,
        endsAt,
      }
    })
    const at = blocks.flatMap((block, index) => (isDated(block) ? [{ ...block, index }] : []))
    const problems = validateBlocks(at).map(({ index, problem }) => ({
      index: at[index]?.index ?? index,
      problem,
    }))
    if (problems.length) {
      throw errors.unprocessable('blocks_invalid', 'Check the dates and times', { problems })
    }
    return blocks
  }

  /** Sessions follow their dates. While any has none, they stay in the order they were sent in. */
  private ordered<T extends Omit<PlannedBlock, 'position'>>(
    blocks: readonly T[],
  ): (T & { position: number })[] {
    const order = blocks.every(isDated)
      ? [...blocks].sort((a, b) => (a.startsAt as Date).getTime() - (b.startsAt as Date).getTime())
      : blocks
    return order.map((block, position) => ({ ...block, position }))
  }

  private async planBlocks(
    row: ClassRow,
    inputs: NonNullable<UpdateClass['blocks']>,
  ): Promise<BlockPlan> {
    const { db } = this.deps
    const existing = await db.query.classBlocks.findMany({ where: { classId: row.id } })
    const byId = new Map(existing.map((b) => [b.id, b]))
    const spans = this.planned(inputs, row.timeZone, byId)
    const undated = spans.findIndex((span) => !isDated(span))
    if (row.status === 'published' && undated >= 0) {
      throw errors.unprocessable(
        'session_undated',
        'Every session of a published class needs a date.',
        { index: undated },
      )
    }
    const seen = new Set<string>()
    for (const span of spans) {
      if (!span.id) continue
      if (!byId.has(span.id) || seen.has(span.id)) throw errors.notFound('Session')
      seen.add(span.id)
    }
    const kinds = existing.length
      ? await db
          .selectDistinct({ blockId: s.attendanceEvents.blockId, type: s.attendanceEvents.type })
          .from(s.attendanceEvents)
          .where(
            inArray(
              s.attendanceEvents.blockId,
              existing.map((b) => b.id),
            ),
          )
      : []
    const frozen = new Set(kinds.filter((k) => FREEZING.includes(k.type)).map((k) => k.blockId))
    const withEvents = new Set(kinds.map((k) => k.blockId))
    const blockError = (code: string, message: string, blockId: string) =>
      new HttpError(409, code, message, { blockId })

    for (const span of spans) {
      const current = span.id ? byId.get(span.id) : undefined
      if (!current || !frozen.has(current.id)) continue
      const moved =
        current.startsAt?.getTime() !== span.startsAt?.getTime() ||
        current.endsAt?.getTime() !== span.endsAt?.getTime()
      if (moved) {
        throw blockError(
          'block_frozen',
          'This session has attendance and cannot change',
          current.id,
        )
      }
    }
    const removed = existing.filter((b) => !seen.has(b.id))
    for (const block of removed) {
      if (frozen.has(block.id)) {
        throw blockError('block_frozen', 'This session has attendance and cannot change', block.id)
      }
      if (withEvents.has(block.id)) {
        throw blockError(
          'block_has_attempts',
          'This session has check-in attempts and cannot be removed',
          block.id,
        )
      }
    }
    const ordered = this.ordered(spans)
    return {
      before: datedOnly(existing).map(({ id, startsAt, endsAt }) => ({ id, startsAt, endsAt })),
      removed: removed.map((b) => b.id),
      kept: ordered.flatMap((span) => (span.id ? [{ ...span, id: span.id }] : [])),
      added: ordered.flatMap(({ id, ...span }) => (id ? [] : [span])),
    }
  }
}
