import type { Deps } from '../deps'
import { classDetailsChangedEmail } from '../emails/class-notices'
import { learnerLocale, learnerLocaleColumns } from '../lib/account-settings'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit } from './audit.service'
import { profileSiteUrl } from './sites.service'

/** What changed; a key is set only for a field that changed. */
export type ClassDetailsChange = {
  venue?: { before: string; after: string }
  /**
   * Instructors' names as `teachingNameOnly` gives them, or null when they have none; never `teachingName(...)`,
   * which falls back to the email address (S35).
   */
  instructor?: { before: string | null; after: string | null }
  joining?: true
}

const FIELDS = ['venue', 'instructor', 'joining'] as const

/**
 * Tells the seats of a class that its venue, instructor or joining details changed
 * (docs/designs/scheduled-classes-materials.md, "Joining details and change emails"). It imports
 * no other service, so `ClassesService` and `ClassJoiningService` can build one anywhere.
 */
export class ClassNoticesService {
  constructor(private readonly deps: Deps) {}

  /**
   * Called after the caller's commit. Only a published class that is not cancelled is told, and
   * only its active seats. One audit row records which fields changed and how many seats were
   * told, before the first email; a send that throws is not caught, and the learners after it
   * are not told. Nothing is stored per learner. Answers the number of seats told.
   */
  async detailsChanged(
    classId: string,
    changed: ClassDetailsChange,
    actor: ProfileActor,
  ): Promise<number> {
    const { db } = this.deps
    const fields = FIELDS.filter((field) => changed[field] !== undefined)
    const row = await db.query.classes.findFirst({
      where: { id: classId },
      columns: { id: true, profileId: true, name: true, status: true, cancelledAt: true },
    })
    if (row?.status !== 'published' || row.cancelledAt !== null || fields.length === 0) {
      return 0
    }
    const seats = await db.query.enrollments.findMany({
      where: { classId: row.id, status: 'active' },
      columns: { id: true },
      with: { user: { columns: { email: true, ...learnerLocaleColumns } } },
    })
    if (seats.length === 0) return 0
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: 'class.details_changed',
      entityType: 'class',
      entityId: row.id,
      profileId: row.profileId,
      metadata: { fields, seats: seats.length },
    })
    const learnerUrl = await profileSiteUrl(this.deps, row.profileId)
    for (const seat of seats) {
      await this.deps.mailer.send(
        classDetailsChangedEmail({
          to: seat.user.email,
          locale: learnerLocale(seat.user) ?? 'en',
          learnerUrl,
          enrollmentId: seat.id,
          className: row.name,
          venue: changed.venue ?? null,
          instructor: changed.instructor ?? null,
          joiningChanged: changed.joining === true,
        }),
      )
    }
    return seats.length
  }
}
