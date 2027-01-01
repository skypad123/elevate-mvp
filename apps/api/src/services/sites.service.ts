import { type SiteView, siteUrl } from '@elevate/core'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import { MediaService } from './media.service'
import { profileAvatarUrl } from './profiles.service'

/** The profile whose course site a learner request is for (ADR 016). */
export type Site = { profileId: string; slug: string }

/** The approved profile at an address. An address of a profile still in review has no site yet. */
export async function findSite(deps: Deps, slug: string): Promise<Site | null> {
  const profile = await deps.db.query.profiles.findFirst({
    where: { siteSlug: slug, status: 'approved' },
    columns: { id: true },
  })
  return profile ? { profileId: profile.id, slug } : null
}

/** The site of an approved profile, by the profile's ID. */
export async function siteOfProfile(deps: Deps, profileId: string): Promise<Site | null> {
  const profile = await deps.db.query.profiles.findFirst({
    where: { id: profileId, status: 'approved' },
    columns: { siteSlug: true },
  })
  return profile?.siteSlug ? { profileId, slug: profile.siteSlug } : null
}

/**
 * Where a learner of this profile is sent: every link in a learner email, a checkout return and a
 * check-in code starts with this. Only the address that proves a certificate stays on the learner
 * domain itself (`CertificatesService.verifyUrl`), because it must outlive the profile's address.
 */
export async function profileSiteUrl(deps: Deps, profileId: string): Promise<string> {
  const site = await siteOfProfile(deps, profileId)
  // Only a profile that was never approved has none, and it has no learners to write to.
  return site ? siteUrl(deps.env.LEARNER_URL, site.slug) : deps.env.LEARNER_URL
}

/**
 * Keeps a learner request inside the site it came from. Each check answers 404, exactly as for
 * something that does not exist, so one teacher's site never confirms what another's holds.
 */
export class SitesService {
  private readonly media: MediaService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
  }

  async view(site: Site): Promise<SiteView> {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: site.profileId },
      with: { avatar: true, logo: true, owner: { columns: { avatarUrl: true } } },
    })
    if (!profile) throw errors.siteNotFound()
    return {
      slug: site.slug,
      displayName: profile.displayName,
      headline: profile.headline,
      bio: profile.bio,
      avatarUrl: await profileAvatarUrl(this.media, profile),
      logoUrl: await this.media.publicUrl(profile.logo),
    }
  }

  async assertCourse(site: Site, courseId: string): Promise<void> {
    const course = await this.deps.db.query.courses.findFirst({
      where: { id: courseId, profileId: site.profileId },
      columns: { id: true },
    })
    if (!course) throw errors.notFound('Course')
  }

  async assertClass(site: Site, classId: string): Promise<void> {
    const found = await this.deps.db.query.classes.findFirst({
      where: { id: classId, profileId: site.profileId },
      columns: { id: true },
    })
    if (!found) throw errors.notFound('Class')
  }

  async assertBlock(site: Site, blockId: string): Promise<void> {
    const block = await this.deps.db.query.classBlocks.findFirst({
      where: { id: blockId, class: { profileId: site.profileId } },
      columns: { id: true },
    })
    if (!block) throw errors.notFound('Class')
  }

  async assertAttendanceEvent(site: Site, eventId: string): Promise<void> {
    const event = await this.deps.db.query.attendanceEvents.findFirst({
      where: { id: eventId, class: { profileId: site.profileId } },
      columns: { id: true },
    })
    if (!event) throw errors.notFound('Mark')
  }

  /** A self-paced enrollment, read through the learner client, which has no class enrollments. */
  async assertEnrollment(site: Site, enrollmentId: string): Promise<void> {
    const enrollment = await this.deps.learnerDb.query.enrollments.findFirst({
      where: { id: enrollmentId, course: { profileId: site.profileId } },
      columns: { id: true },
    })
    if (!enrollment) throw errors.notFound('Enrollment')
  }

  /** A class seat. */
  async assertSeat(site: Site, enrollmentId: string): Promise<void> {
    const seat = await this.deps.db.query.enrollments.findFirst({
      where: {
        id: enrollmentId,
        classId: { isNotNull: true },
        course: { profileId: site.profileId },
      },
      columns: { id: true },
    })
    if (!seat) throw errors.notFound('Class')
  }
}
