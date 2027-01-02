import { type ClassAccess, type ClassAccessInput, classAccess } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { asc, eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { type Dated, datedOnly } from '../lib/class-blocks'
import { errors } from '../lib/errors'
import { type ClassBlockRow, type ClassRow, toFacts } from './classes.service'

export type EnrollmentRow = typeof s.enrollments.$inferSelect
export type ClassFileRow = typeof s.classFiles.$inferSelect

/** A class seat, its current class, the class's plan and the seat's attendance there. */
export type SeatFacts = {
  seat: EnrollmentRow
  classRow: ClassRow
  blocks: (ClassBlockRow & Dated)[]
  planLessons: { lessonId: string; blockId: string | null }[]
  files: ClassFileRow[]
  input: ClassAccessInput
  access: ClassAccess
}

/**
 * What is open to a class seat (docs/designs/scheduled-classes-materials.md, "The rule for
 * open"). It loads the facts core's `classAccess` reads and calls it; it writes nothing. The
 * seat's current class decides (D14). The course's lessons come from the `live_lessons` view,
 * never from `lessons`, so a writer's draft is never planned through a seat.
 */
export class ClassAccessService {
  constructor(private readonly deps: Deps) {}

  /**
   * A class seat's facts, in any status: rule 1 of "open" closes every set of a seat that is not
   * active. A seat that is not a class seat, or not the given user's, answers 404 `Class`.
   *
   * With `tx`, every read goes through it, the live lesson ids included: the test database has
   * one session, and a query on another client would wait for the open transaction. The seat's
   * attendance events are always loaded, for `classCertificateEarned`; what is open does not
   * read them.
   */
  async forSeat(
    enrollmentId: string,
    options: { userId?: string; tx?: Deps['db']; now?: Date } = {},
  ): Promise<SeatFacts> {
    const db = options.tx ?? this.deps.db
    const seat = await db.query.enrollments.findFirst({
      where: {
        id: enrollmentId,
        classId: { isNotNull: true },
        ...(options.userId ? { userId: options.userId } : {}),
      },
    })
    if (!seat?.classId) throw errors.notFound('Class')
    const classId = seat.classId
    const classRow = await db.query.classes.findFirst({ where: { id: classId } })
    if (!classRow) throw errors.notFound('Class')

    // One after another, not in parallel: with `tx` they share one connection.
    // Only a published class has seats, and each of its sessions has a date.
    const blocks = datedOnly(
      await db.query.classBlocks.findMany({ where: { classId }, orderBy: { startsAt: 'asc' } }),
    )
    const planLessons = await db.query.classPlanLessons.findMany({
      where: { classId },
      columns: { lessonId: true, blockId: true },
    })
    const files = await db.query.classFiles.findMany({
      where: { classId },
      orderBy: { position: 'asc', id: 'asc' },
    })
    const liveLessons = await db
      .select({ id: s.liveLessons.id })
      .from(s.classCourses)
      .innerJoin(s.liveLessons, eq(s.liveLessons.courseId, s.classCourses.courseId))
      .where(eq(s.classCourses.classId, classId))
      .orderBy(
        asc(s.classCourses.position),
        asc(s.classCourses.createdAt),
        asc(s.liveLessons.position),
        asc(s.liveLessons.createdAt),
      )
    // A moved seat's events in its old class are left out by the class filter.
    const events = await db.query.attendanceEvents.findMany({
      where: { enrollmentId: seat.id, classId },
      orderBy: { createdAt: 'asc' },
    })

    const eventsByBlock = new Map<string, ReturnType<typeof toFacts>[]>()
    for (const event of events) {
      eventsByBlock.set(event.blockId, [
        ...(eventsByBlock.get(event.blockId) ?? []),
        toFacts(event),
      ])
    }

    const input: ClassAccessInput = {
      seat: { status: seat.status, completedAt: seat.completedAt },
      class: { status: classRow.status, cancelledAt: classRow.cancelledAt },
      blocks: blocks.map((b) => ({
        id: b.id,
        startsAt: b.startsAt,
        endsAt: b.endsAt,
        events: eventsByBlock.get(b.id) ?? [],
      })),
      plan: {
        lessons: planLessons.map((p) => ({ lessonId: p.lessonId, blockId: p.blockId })),
        files: files.map((f) => ({ id: f.id, blockId: f.blockId })),
      },
      liveLessonIds: liveLessons.map((l) => l.id),
      now: options.now ?? this.deps.now(),
    }
    return { seat, classRow, blocks, planLessons, files, input, access: classAccess(input) }
  }
}
