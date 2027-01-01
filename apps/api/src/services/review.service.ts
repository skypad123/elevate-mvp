import { ANALYTICS_EVENTS, type CourseSummary, type CourseView } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { errors } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { CoursePreviewService } from './course-preview.service'
import { CoursesService } from './courses.service'
import { ownerAndManagerEmails } from './recipients'
import { profileSiteUrl } from './sites.service'

/** Support-side course review. Approval here is the only way a course becomes live. */
export class ReviewService {
  private readonly courses: CoursesService
  private readonly previews: CoursePreviewService
  constructor(private readonly deps: Deps) {
    this.courses = new CoursesService(deps)
    this.previews = new CoursePreviewService(deps)
  }

  async queue(): Promise<CourseSummary[]> {
    return this.courses.listSummaries({ status: 'pending_review' }, 'submitted')
  }

  async all(status?: 'draft' | 'pending_review' | 'live' | 'rejected'): Promise<CourseSummary[]> {
    return this.courses.listSummaries({ status })
  }

  async view(courseId: string): Promise<CourseView> {
    return this.courses.loadForSupport(courseId)
  }

  /** Who hears about a review decision: the profile's owner and its managers. */
  private reviewRecipients(profile: { id: string }): Promise<string[]> {
    return ownerAndManagerEmails(this.deps, profile.id)
  }

  async approve(actor: SessionUser, courseId: string): Promise<CourseView> {
    const { db, mailer } = this.deps
    const course = await db.query.courses.findFirst({
      where: { id: courseId },
      with: { profile: { with: { owner: true } } },
    })
    if (!course) throw errors.notFound('Course')
    if (course.status !== 'pending_review')
      throw errors.conflict('not_pending', 'Only courses under review can be approved')
    const now = this.deps.now()
    await db
      .update(s.courses)
      .set({
        status: 'live',
        reviewedAt: now,
        reviewedBy: actor.id,
        publishedAt: course.publishedAt ?? now,
        rejectionReason: null,
      })
      .where(eq(s.courses.id, courseId))
    await recordAudit(this.deps, {
      actorId: actor.id,
      action: 'course.approve',
      entityType: 'course',
      entityId: courseId,
      profileId: course.profileId,
    })
    await trackEvent(this.deps, {
      userId: course.profile.ownerUserId,
      name: ANALYTICS_EVENTS.courseApproved,
      properties: { courseId, profileId: course.profileId },
    })
    // After the audit row, so a crash while waiting on Mux can't leave an approval unrecorded;
    // before the emails, which are awaited without a catch. `refresh` never throws.
    const preview = await this.previews.refresh(courseId)
    const learnerUrl = await profileSiteUrl(this.deps, course.profileId)
    for (const to of await this.reviewRecipients(course.profile)) {
      await mailer.send(
        simpleEmail({
          to,
          title: `"${course.title}" is live on Elevate`,
          paragraphs: [
            `Good news, ${course.profile.displayName}: your course passed review and is now listed for learners.`,
            'Share the course page to start enrolments. Earnings appear in Elevate Teach as learners pay.',
            ...(preview === 'made'
              ? [
                  "Its course card shows a short silent preview of your course's video when a visitor rests the mouse on it. You can change the preview or turn it off in Elevate Teach, under the course's Details tab.",
                ]
              : []),
          ],
          cta: { href: `${learnerUrl}/course/${course.slug}`, label: 'View course page' },
        }),
      )
    }
    return this.courses.loadForSupport(courseId)
  }

  async reject(actor: SessionUser, courseId: string, reason: string): Promise<CourseView> {
    const { db, env, mailer } = this.deps
    const course = await db.query.courses.findFirst({
      where: { id: courseId },
      with: { profile: { with: { owner: true } } },
    })
    if (!course) throw errors.notFound('Course')
    if (course.status !== 'pending_review')
      throw errors.conflict('not_pending', 'Only courses under review can be rejected')
    await db
      .update(s.courses)
      .set({
        status: 'rejected',
        reviewedAt: this.deps.now(),
        reviewedBy: actor.id,
        rejectionReason: reason,
      })
      .where(eq(s.courses.id, courseId))
    await recordAudit(this.deps, {
      actorId: actor.id,
      action: 'course.reject',
      entityType: 'course',
      entityId: courseId,
      profileId: course.profileId,
      metadata: { reason },
    })
    await trackEvent(this.deps, {
      userId: course.profile.ownerUserId,
      name: ANALYTICS_EVENTS.courseRejected,
      properties: { courseId, profileId: course.profileId },
    })
    for (const to of await this.reviewRecipients(course.profile)) {
      await mailer.send(
        simpleEmail({
          to,
          title: `Changes requested for "${course.title}"`,
          paragraphs: [
            `Our reviewer could not approve the course yet. Their note:`,
            reason,
            'Make the changes in Elevate Teach and submit again; most courses are approved on the second pass.',
          ],
          cta: {
            href: `${env.TEACH_URL}/p/${course.profileId}/courses/${course.id}`,
            label: 'Open the course builder',
          },
        }),
      )
    }
    return this.courses.loadForSupport(courseId)
  }
}
