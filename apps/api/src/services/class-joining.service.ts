import { can, type JoiningDetailsView, type SetJoiningDetails } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { teachingName, teachingNameColumns } from '../lib/account-settings'
import { errors } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { ClassNoticesService } from './class-notices.service'
import { ClassesService, type ClassRow, isAssignedInstructor } from './classes.service'
import type { Tx } from './seat-refunds.service'

/**
 * A remote class's joining details (docs/designs/scheduled-classes-materials.md, "Joining details
 * and change emails"). This is the only file under `apps/api/src` that names
 * `class_joining_details`. The link and the note never go into an email, a log line or an audit
 * row. Three kinds of reader: whoever runs the class and the assigned instructor (`get`), the
 * Teach class answer (`isSet`) and an active seat (`forLearner`). No method clears the row (S34).
 */
export class ClassJoiningService {
  private readonly classes: ClassesService
  private readonly notices: ClassNoticesService
  constructor(private readonly deps: Deps) {
    this.classes = new ClassesService(deps)
    this.notices = new ClassNoticesService(deps)
  }

  /**
   * `GET .../joining-details`: for whoever runs the class or the assigned instructor; staff get 403. Null when
   * there is no row. It does not test the delivery or the status.
   */
  async get(actor: ProfileActor, classId: string): Promise<JoiningDetailsView | null> {
    const row = await this.classes.loadOpen(actor, classId)
    if (!(can(actor, 'class.manage') || isAssignedInstructor(actor, row))) {
      throw errors.forbidden()
    }
    return this.view(row.id)
  }

  /**
   * `PUT .../joining-details`. Saves the link and the note of a remote class that is not
   * cancelled. A save that changes neither writes nothing and tells no one; otherwise the seats
   * are told after the commit (only a published class's).
   */
  async set(
    actor: ProfileActor,
    classId: string,
    input: SetJoiningDetails,
  ): Promise<JoiningDetailsView> {
    const loaded = await this.classes.load(actor, classId)
    const now = this.deps.now()
    const note = input.note ? input.note : null
    const written = await this.deps.db.transaction(async (t) => {
      const tx = t as unknown as Tx
      const [row] = await tx
        .select()
        .from(s.classes)
        .where(eq(s.classes.id, loaded.id))
        .for('update')
      if (!row) throw errors.notFound('Class')
      if (row.status === 'cancelled' || row.cancelledAt !== null) {
        throw errors.conflict('class_cancelled', 'This class was cancelled')
      }
      if (row.delivery !== 'remote') {
        throw errors.unprocessable('class_not_remote', 'Only a remote class has joining details.')
      }
      const [stored] = await tx
        .select({ url: s.classJoiningDetails.url, note: s.classJoiningDetails.note })
        .from(s.classJoiningDetails)
        .where(eq(s.classJoiningDetails.classId, row.id))
      const storedNote = stored?.note ? stored.note : null
      const urlChanged = stored?.url !== input.url
      const noteChanged = storedNote !== note
      if (stored && !urlChanged && !noteChanged) return false
      await tx
        .insert(s.classJoiningDetails)
        .values({ classId: row.id, url: input.url, note, updatedAt: now, updatedBy: actor.userId })
        .onConflictDoUpdate({
          target: s.classJoiningDetails.classId,
          set: { url: input.url, note, updatedAt: now, updatedBy: actor.userId },
        })
      await tx.insert(s.auditLog).values({
        actorId: actor.userId,
        action: 'class.joining_details_changed',
        entityType: 'class',
        entityId: row.id,
        profileId: row.profileId,
        metadata: { first: !stored, urlChanged, noteChanged },
      })
      return true
    })
    if (written) await this.notices.detailsChanged(loaded.id, { joining: true }, actor)
    const view = await this.view(loaded.id)
    if (!view) throw new Error('the joining details were not saved')
    return view
  }

  /**
   * The joining details as a seat sees them: null unless the seat is active, the class is remote
   * and not cancelled, and a row exists. The only way learner code reaches the link.
   */
  async forLearner(
    classRow: Pick<ClassRow, 'id' | 'delivery' | 'status' | 'cancelledAt'>,
    seatActive: boolean,
  ): Promise<{ url: string; note: string | null } | null> {
    if (
      !seatActive ||
      classRow.delivery !== 'remote' ||
      classRow.status === 'cancelled' ||
      classRow.cancelledAt !== null
    ) {
      return null
    }
    const row = await this.deps.db.query.classJoiningDetails.findFirst({
      where: { classId: classRow.id },
      columns: { url: true, note: true },
    })
    return row ? { url: row.url, note: row.note } : null
  }

  /** Whether the class has a row. `ClassesService.detail` calls it. */
  async isSet(tx: Tx, classId: string): Promise<boolean> {
    const [row] = await tx
      .select({ classId: s.classJoiningDetails.classId })
      .from(s.classJoiningDetails)
      .where(eq(s.classJoiningDetails.classId, classId))
      .limit(1)
    return !!row
  }

  /** The view `get` and `set` answer; `updatedByName` is null when `updated_by` is. */
  private async view(classId: string): Promise<JoiningDetailsView | null> {
    const row = await this.deps.db.query.classJoiningDetails.findFirst({
      where: { classId },
    })
    if (!row) return null
    const by = row.updatedBy
      ? await this.deps.db.query.users.findFirst({
          where: { id: row.updatedBy },
          columns: teachingNameColumns,
        })
      : null
    return {
      url: row.url,
      note: row.note,
      updatedAt: row.updatedAt.toISOString(),
      updatedByName: by ? teachingName(by) : null,
    }
  }
}
