import { randomBytes } from 'node:crypto'
import {
  CLASS_TIME_ZONE,
  instantToZoned,
  ORGANISATION_TERMS_HASHES,
  ORGANISATION_TERMS_VERSION,
  quizDefinitionSchema,
  suggestSiteSlug,
  withSuffix,
  zonedToInstant,
} from '@elevate/core'
import { eq } from 'drizzle-orm'
import type { AnyDb } from '../index'

import * as s from '../schema'
import {
  DEMO_CLASS_NAME_PREFIX,
  DEMO_CLASS_VENUE_ADDRESS,
  type SeedCourse,
  type SeedTeacher,
  seedCourses,
  seedTeachers,
} from './content'

/** Where the seed writes course thumbnails. `put` has the signature of the API's storage provider. */
export type SeedStorage = {
  /** Recorded on the seeded media rows, so the API reads the files from the right place. */
  provider: 'local' | 's3'
  put(key: string, body: Uint8Array, mimeType: string): Promise<void>
}

export type SeedOptions = {
  superAdminEmail: string
  /**
   * `admin-only` creates the super admin and nothing else. `demo` also creates a support agent,
   * the demo teachers (as open organisations with no payout account, so their courses
   * cannot be bought), a standard member in the first of those, an open organisation that is a company,
   * with an admin, the demo courses, two promo codes and a learner. With `classes`, `demo` also
   * creates a demo class with class learners.
   */
  mode: 'demo' | 'admin-only'
  /** Null skips the thumbnail files; the media rows are still created. */
  storage: SeedStorage | null
  log?: (message: string) => void
  /**
   * In demo mode, a published demo class on the first demo profile with a lesson planned in each
   * block and 20 class enrollments, and a fresh class once the last has ended. Pass the API's
   * `CLASSES` setting, so class data exists only where class routes are on. Default false.
   */
  classes?: boolean
  /** Testers' addresses to add to the demo class; a user is created for an unknown one. */
  classLearnerEmails?: readonly string[]
  /** The time the demo class is dated from and checked against. Default: the current time. */
  now?: Date
}

function thumbnailSvg(course: SeedCourse): string {
  const words = course.title.split(' ')
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    if (`${current} ${w}`.trim().length > 22) {
      lines.push(current.trim())
      current = w
    } else current = `${current} ${w}`
  }
  if (current.trim()) lines.push(current.trim())
  const text = lines
    .slice(0, 3)
    .map(
      (l, i) =>
        `<text x="48" y="${150 + i * 44}" font-size="34" font-family="Georgia, serif" font-weight="600" fill="#FAF7F1">${l.replace(/&/g, '&amp;')}</text>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${course.accent}"/><stop offset="1" stop-color="#1A1C1A"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="660" cy="120" r="160" fill="#FAF7F1" fill-opacity="0.08"/><path d="M48 520 L200 400 L320 470 L520 300 L752 380" fill="none" stroke="#FAF7F1" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>${text}</svg>`
}

async function upsertUser(db: AnyDb, email: string, name: string) {
  const [user] = await db
    .insert(s.users)
    .values({ email, name })
    .onConflictDoUpdate({ target: s.users.email, set: { name } })
    .returning()
  if (!user) throw new Error(`failed to upsert user ${email}`)
  await db
    .insert(s.identities)
    .values({ userId: user.id, provider: 'email', providerSubject: email.toLowerCase() })
    .onConflictDoNothing()
  return user
}

async function grantRole(db: AnyDb, userId: string, role: 'support_agent' | 'super_admin') {
  await db.insert(s.userRoles).values({ userId, role }).onConflictDoNothing()
  await db.update(s.users).set({ supportName: s.users.name }).where(eq(s.users.id, userId))
}

/** The address of a demo profile's course site: its name, numbered when that is taken. */
async function freeSiteSlug(db: AnyDb, displayName: string): Promise<string> {
  const base = suggestSiteSlug(displayName) ?? 'demo-teacher'
  for (let n = 1; ; n++) {
    const siteSlug = withSuffix(base, n)
    if (!(await db.query.profiles.findFirst({ where: { siteSlug }, columns: { id: true } })))
      return siteSlug
  }
}

/** Puts an organisation on the plan new ones start on, unless it is on one (ADR 018). */
async function startPlan(db: AnyDb, profileId: string) {
  const plan = await db.query.plans.findFirst({ where: { isDefault: true } })
  if (!plan) throw new Error('there is no default plan: run the migrations first')
  await db.insert(s.subscriptions).values({ profileId, planId: plan.id }).onConflictDoNothing()
}

/** The demo owners have accepted the current organisation terms (ADR 024). */
async function acceptTerms(db: AnyDb, profileId: string, userId: string) {
  await db
    .insert(s.termsAcceptances)
    .values({
      profileId,
      userId,
      version: ORGANISATION_TERMS_VERSION,
      locale: 'en',
      contentHash: ORGANISATION_TERMS_HASHES[ORGANISATION_TERMS_VERSION].en,
      acceptedAt: new Date(),
    })
    .onConflictDoNothing()
}

/** The teacher's user and their open organisation. Re-seeding refreshes its text. */
async function upsertTeacher(db: AnyDb, t: SeedTeacher) {
  const user = await upsertUser(db, t.email, t.name)
  const details = {
    displayName: t.displayName,
    headline: t.headline,
    bio: t.bio,
  }
  const existing = await db.query.profiles.findFirst({
    where: { ownerUserId: user.id },
    orderBy: { appliedAt: 'asc' },
  })
  if (existing) {
    await db.update(s.profiles).set(details).where(eq(s.profiles.id, existing.id))
    await acceptTerms(db, existing.id, user.id)
    return { userId: user.id, profileId: existing.id }
  }
  const [profile] = await db
    .insert(s.profiles)
    .values({
      ownerUserId: user.id,
      siteSlug: await freeSiteSlug(db, t.displayName),
      ...details,
      status: 'approved',
      commissionBps: t.commissionBps,
    })
    .returning()
  if (!profile) throw new Error(`failed to create an organisation for ${t.email}`)
  await startPlan(db, profile.id)
  await acceptTerms(db, profile.id, user.id)
  return { userId: user.id, profileId: profile.id }
}

/** The demo company: made up, with a UEN that has the right format and belongs to no one. */
const DEMO_COMPANY = {
  uen: '201912345K',
  legalName: 'Kiln & Co Studio Pte. Ltd.',
  displayName: 'Kiln & Co Studio',
  headline: 'Studio ceramics classes, taught by a team of working potters',
  bio: 'Kiln & Co is a teaching studio. Its potters run beginner and intermediate classes in wheel throwing, glazing and firing, and build their courses together.',
  owner: { email: 'founder@example.com', name: 'Farah Founder' },
  manager: { email: 'manager@example.com', name: 'Maya Manager' },
}

/**
 * An open organisation that is a company, with one admin and no payout account: it can be shown
 * without a real company, and checkout never sends Stripe a made-up destination. Re-seeding
 * refreshes its text.
 */
async function upsertDemoCompany(db: AnyDb): Promise<string> {
  const owner = await upsertUser(db, DEMO_COMPANY.owner.email, DEMO_COMPANY.owner.name)
  const manager = await upsertUser(db, DEMO_COMPANY.manager.email, DEMO_COMPANY.manager.name)
  const details = {
    displayName: DEMO_COMPANY.displayName,
    headline: DEMO_COMPANY.headline,
    bio: DEMO_COMPANY.bio,
  }
  let entity = await db.query.legalEntities.findFirst({ where: { uen: DEMO_COMPANY.uen } })
  if (!entity) {
    const [created] = await db
      .insert(s.legalEntities)
      .values({
        uen: DEMO_COMPANY.uen,
        legalName: DEMO_COMPANY.legalName,
        entityType: 'private_limited',
      })
      .returning()
    if (!created) throw new Error('failed to create the demo company')
    entity = created
  }
  let profile = await db.query.profiles.findFirst({ where: { legalEntityId: entity.id } })
  if (profile) {
    await db.update(s.profiles).set(details).where(eq(s.profiles.id, profile.id))
  } else {
    const [created] = await db
      .insert(s.profiles)
      .values({
        ownerUserId: owner.id,
        legalEntityId: entity.id,
        siteSlug: await freeSiteSlug(db, DEMO_COMPANY.displayName),
        ...details,
        status: 'approved',
      })
      .returning()
    if (!created) throw new Error('failed to create the demo company’s organisation')
    profile = created
    await startPlan(db, profile.id)
  }
  await acceptTerms(db, profile.id, owner.id)
  await db
    .insert(s.profileMemberships)
    .values({
      profileId: profile.id,
      userId: manager.id,
      role: 'admin',
      allCourses: true,
      allClasses: true,
      addedBy: owner.id,
    })
    .onConflictDoNothing()
  return profile.id
}

async function ensureThumbnail(
  db: AnyDb,
  owner: { userId: string; profileId: string },
  course: SeedCourse,
  storage: SeedStorage | null,
) {
  const storageKey = `public/seed/${course.slug}.svg`
  if (storage) {
    await storage.put(storageKey, Buffer.from(thumbnailSvg(course)), 'image/svg+xml')
  }
  const existing = await db.query.mediaAssets.findFirst({ where: { storageKey } })
  if (existing) return existing.id
  const [asset] = await db
    .insert(s.mediaAssets)
    .values({
      uploaderId: owner.userId,
      profileId: owner.profileId,
      kind: 'image',
      provider: storage?.provider ?? 'local',
      status: 'ready',
      storageKey,
      filename: `${course.slug}.svg`,
      mimeType: 'image/svg+xml',
      width: 800,
      height: 600,
    })
    .returning()
  return asset?.id ?? null
}

async function seedCourse(
  db: AnyDb,
  course: SeedCourse,
  owner: { userId: string; profileId: string },
  storage: SeedStorage | null,
) {
  const thumbnailMediaId = await ensureThumbnail(db, owner, course, storage)
  const existing = await db.query.courses.findFirst({ where: { slug: course.slug } })
  const statusFields = course.status === 'live' ? { publishedAt: new Date() } : {}
  const descriptionJson = {
    type: 'doc' as const,
    content: course.description
      .split('\n\n')
      .map((p) => ({ type: 'paragraph' as const, content: [{ type: 'text' as const, text: p }] })),
  }

  if (existing) {
    await db
      .update(s.courses)
      .set({
        title: course.title,
        summary: course.summary,
        category: course.category,
        priceCents: course.priceCents,
        thumbnailMediaId,
        descriptionJson,
      })
      .where(eq(s.courses.id, existing.id))
    return existing.id
  }

  const [created] = await db
    .insert(s.courses)
    .values({
      profileId: owner.profileId,
      title: course.title,
      slug: course.slug,
      summary: course.summary,
      descriptionJson,
      category: course.category,
      thumbnailMediaId,
      priceCents: course.priceCents,
      status: course.status,
      ...statusFields,
    })
    .returning()
  if (!created) throw new Error(`failed to create course ${course.slug}`)
  if (created.publishedAt)
    await db
      .insert(s.courseReleases)
      .values({ courseId: created.id, major: 1, minor: 0, publishedAt: created.publishedAt })

  const lessonIds = new Map<string, string>()
  for (const [index, lesson] of course.lessons.entries()) {
    const [l] = await db
      .insert(s.lessons)
      .values({
        courseId: created.id,
        title: lesson.title,
        summary: lesson.summary,
        position: index,
      })
      .returning()
    if (!l) throw new Error('failed to create lesson')
    lessonIds.set(lesson.key, l.id)
    for (const [aIndex, artefact] of lesson.artefacts.entries()) {
      if (artefact.type === 'text') {
        await db.insert(s.artefacts).values({
          lessonId: l.id,
          type: 'text',
          title: artefact.title,
          position: aIndex,
          contentJson: artefact.content,
          durationSeconds: (artefact.minutes ?? 3) * 60,
        })
      } else {
        const [a] = await db
          .insert(s.artefacts)
          .values({
            lessonId: l.id,
            type: 'quiz',
            title: artefact.title,
            position: aIndex,
            durationSeconds: 5 * 60,
          })
          .returning()
        if (!a) throw new Error('failed to create quiz artefact')
        const quiz = quizDefinitionSchema.parse(artefact.quiz)
        await db.insert(s.quizzes).values({
          artefactId: a.id,
          passMarkPercent: quiz.passMarkPercent,
          maxAttempts: quiz.maxAttempts,
          timeLimitMinutes: quiz.timeLimitMinutes,
          questionsJson: quiz.questions,
        })
      }
    }
  }
  for (const lesson of course.lessons) {
    for (const prereqKey of lesson.prerequisites ?? []) {
      const lessonId = lessonIds.get(lesson.key)
      const prerequisiteLessonId = lessonIds.get(prereqKey)
      if (lessonId && prerequisiteLessonId) {
        await db
          .insert(s.lessonPrerequisites)
          .values({ lessonId, prerequisiteLessonId })
          .onConflictDoNothing()
      }
    }
  }
  return created.id
}

export async function seedDatabase(db: AnyDb, options: SeedOptions) {
  const log = options.log ?? (() => {})

  const admin = await upsertUser(db, options.superAdminEmail, 'Elevate Admin')
  await grantRole(db, admin.id, 'super_admin')
  log(`super admin: ${options.superAdminEmail}`)

  /** Owner email → their organisation. */
  const profileIds = new Map<string, string>()
  const courseIds = new Map<string, string>()
  if (options.mode === 'admin-only') return { adminId: admin.id, profileIds, courseIds }

  const agent = await upsertUser(db, 'support@example.com', 'Sam Support')
  await grantRole(db, agent.id, 'support_agent')

  const owners = new Map<string, { userId: string; profileId: string }>()
  for (const t of seedTeachers) {
    const owner = await upsertTeacher(db, t)
    owners.set(t.email, owner)
    profileIds.set(t.email, owner.profileId)
  }
  log(`${seedTeachers.length} organisations (no payout accounts: demo courses cannot be bought)`)

  // A standard member in the first organisation, to try the roles and drafts with. They are given
  // its first course below, once there is one (ADR 029).
  const firstTeacher = seedTeachers[0]
  const firstOwner = firstTeacher ? owners.get(firstTeacher.email) : undefined
  if (firstTeacher && firstOwner) {
    const writer = await upsertUser(db, 'writer@example.com', 'Wei Writer')
    await db
      .insert(s.profileMemberships)
      .values({
        profileId: firstOwner.profileId,
        userId: writer.id,
        role: 'member',
        addedBy: firstOwner.userId,
      })
      .onConflictDoNothing()
    log(`writer@example.com is a standard member of ${firstTeacher.displayName}`)
  }

  await upsertDemoCompany(db)
  log(
    `${DEMO_COMPANY.displayName}: a company, owned by ${DEMO_COMPANY.owner.email}, with ${DEMO_COMPANY.manager.email} as an admin`,
  )

  for (const course of seedCourses) {
    const owner = owners.get(course.teacherEmail)
    if (!owner) throw new Error(`unknown teacher ${course.teacherEmail}`)
    courseIds.set(course.slug, await seedCourse(db, course, owner, options.storage))
  }
  log(`${seedCourses.length} courses`)
  const given = seedCourses.find((course) => course.teacherEmail === firstTeacher?.email)
  const givenCourse = given
    ? await db.query.courses.findFirst({
        where: { id: courseIds.get(given.slug) as string },
        columns: { versionGroupId: true },
      })
    : undefined
  const firstMember = await db.query.users.findFirst({ where: { email: 'writer@example.com' } })
  if (givenCourse && firstMember && firstOwner) {
    await db
      .insert(s.memberCourses)
      .values({ profileId: firstOwner.profileId, userId: firstMember.id, ...givenCourse })
      .onConflictDoNothing()
  }

  const ceramicsId = courseIds.get('wheel-thrown-ceramics-for-beginners') ?? null
  const promos = [
    {
      code: 'WELCOME10',
      type: 'percent' as const,
      value: 10,
      courseId: null,
      maxRedemptions: null,
    },
    {
      code: 'CERAMICS20',
      type: 'fixed' as const,
      value: 2000,
      courseId: ceramicsId,
      maxRedemptions: 50,
    },
  ]
  for (const promo of promos) {
    await db
      .insert(s.promoCodes)
      .values({ ...promo, createdBy: admin.id })
      .onConflictDoUpdate({ target: s.promoCodes.code, set: { value: promo.value, active: true } })
  }
  log(`${promos.length} promo codes`)

  // A learner part-way through Sourdough so My Learning has something to show.
  const learner = await upsertUser(db, 'learner@example.com', 'Alex Learner')
  const sourdoughId = courseIds.get('sourdough-from-scratch')
  if (sourdoughId) {
    const existing = await db.query.enrollments.findFirst({
      where: { userId: learner.id, courseId: sourdoughId, classId: { isNull: true } },
    })
    if (!existing) {
      const [enrollment] = await db
        .insert(s.enrollments)
        .values({
          userId: learner.id,
          courseId: sourdoughId,
          status: 'active',
          enrolledAt: new Date(),
        })
        .returning()
      const firstLesson = await db.query.lessons.findFirst({
        where: { courseId: sourdoughId, changeSetId: { isNull: true } },
        orderBy: { position: 'asc' },
        with: { artefacts: { orderBy: { position: 'asc' } } },
      })
      const firstText = firstLesson?.artefacts.find((a) => a.type === 'text')
      if (enrollment && firstText) {
        await db.insert(s.artefactProgress).values({
          enrollmentId: enrollment.id,
          artefactId: firstText.id,
          status: 'completed',
          completedAt: new Date(),
        })
        await db.update(s.courses).set({ enrolCount: 1 }).where(eq(s.courses.id, sourdoughId))
      }
    }
  }
  log('demo learner enrolled in Sourdough from Scratch')

  if (options.classes && firstTeacher && firstOwner) {
    await seedDemoClass(db, {
      teacher: firstTeacher,
      owner: firstOwner,
      courseIds,
      learnerEmails: options.classLearnerEmails ?? [],
      now: options.now ?? new Date(),
      log,
    })
  }

  return { adminId: admin.id, profileIds, courseIds }
}

const DEMO_CLASS_DAYS = 3
const DEMO_CLASS_SEATS = 30
const MADE_UP_CLASS_LEARNERS = 19

/** `date` plus `days`, both `YYYY-MM-DD`. */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/**
 * The demo class on the first demo profile: the newest one, or a new one dated today in Singapore
 * when there is none or the newest has ended. Then, for a class with no plan row, one live lesson
 * of its course in each block, in course order (docs/designs/scheduled-classes-materials.md, S50). Then any missing class enrollment for the
 * demo learner, the made-up class learners and the testers. No existing row is changed.
 */
async function seedDemoClass(
  db: AnyDb,
  input: {
    teacher: SeedTeacher
    owner: { userId: string; profileId: string }
    courseIds: Map<string, string>
    learnerEmails: readonly string[]
    now: Date
    log: (message: string) => void
  },
) {
  const { owner, now, log } = input
  const candidates = await db.query.classes.findMany({
    where: { profileId: owner.profileId, name: { like: `${DEMO_CLASS_NAME_PREFIX}%` } },
    orderBy: { createdAt: 'desc' },
    limit: 1,
    with: { blocks: { columns: { endsAt: true } } },
  })
  let demo: { id: string; name: string } | undefined = candidates[0]
  if (!demo || !candidates[0]?.blocks.some((b) => b.endsAt && b.endsAt > now)) {
    // The first course of the profile, in content order, that is on sale.
    const course = seedCourses.find(
      (c) => c.teacherEmail === input.teacher.email && c.status === 'live',
    )
    const courseId = course ? input.courseIds.get(course.slug) : undefined
    const instructor = await db.query.users.findFirst({ where: { email: 'writer@example.com' } })
    const courseRow = courseId
      ? await db.query.courses.findFirst({ where: { id: courseId } })
      : undefined
    if (!courseRow || !instructor)
      throw new Error('the demo class needs a live course and a writer')
    const today = instantToZoned(now, CLASS_TIME_ZONE).date
    const [created] = await db
      .insert(s.classes)
      .values({
        profileId: owner.profileId,
        name: `${DEMO_CLASS_NAME_PREFIX}${today}`,
        description: courseRow.summary,
        category: courseRow.category,
        thumbnailMediaId: courseRow.thumbnailMediaId,
        priceCents: courseRow.priceCents,
        delivery: 'in_person',
        venueAddress: DEMO_CLASS_VENUE_ADDRESS,
        instructorUserId: instructor.id,
        seats: DEMO_CLASS_SEATS,
        timeZone: CLASS_TIME_ZONE,
        status: 'published',
        publishedAt: now,
        createdBy: owner.userId,
        createdAt: now,
      })
      .returning()
    if (!created) throw new Error('failed to create the demo class')
    await db
      .insert(s.classCourses)
      .values({ classId: created.id, courseId: courseRow.id, addedBy: owner.userId })
    await db.insert(s.classBlocks).values(
      Array.from({ length: DEMO_CLASS_DAYS }, (_, position) => {
        const date = addDays(today, position)
        return {
          classId: created.id,
          position,
          durationMinutes: 8 * 60,
          startsAt: zonedToInstant(date, '09:00', CLASS_TIME_ZONE),
          endsAt: zonedToInstant(date, '17:00', CLASS_TIME_ZONE),
          codeSecret: randomBytes(32).toString('base64url'),
        }
      }),
    )
    demo = created
    log(
      `${created.name}: a published class with ${DEMO_CLASS_DAYS} blocks, taught by writer@example.com`,
    )
  }
  const classRow = await db.query.classes.findFirst({ where: { id: demo.id } })
  if (!classRow) throw new Error('the demo class disappeared')

  const planned = await db.query.classPlanLessons.findFirst({
    where: { classId: classRow.id },
    columns: { lessonId: true },
  })
  if (!planned) {
    const blocks = await db.query.classBlocks.findMany({
      where: { classId: classRow.id },
      orderBy: { position: 'asc' },
      columns: { id: true },
    })
    const linked = await db.query.classCourses.findMany({
      where: { classId: classRow.id },
      orderBy: { position: 'asc' },
      columns: { courseId: true },
    })
    const liveLessons = await db.query.lessons.findMany({
      where: {
        courseId: { in: linked.map((link) => link.courseId) },
        changeSetId: { isNull: true },
      },
      orderBy: { position: 'asc' },
      columns: { id: true },
    })
    // Block n with lesson n, as far as the shorter list reaches.
    const rows = blocks.slice(0, liveLessons.length).map((block, n) => ({
      classId: classRow.id,
      lessonId: (liveLessons[n] as { id: string }).id,
      blockId: block.id,
      createdBy: owner.userId,
      createdAt: now,
      updatedAt: now,
    }))
    if (rows.length > 0) await db.insert(s.classPlanLessons).values(rows)
    log(`${classRow.name}: ${rows.length} lessons planned, one per block`)
  }

  const learners = [await upsertUser(db, 'learner@example.com', 'Alex Learner')]
  for (let n = 1; n <= MADE_UP_CLASS_LEARNERS; n++) {
    const two = String(n).padStart(2, '0')
    learners.push(await upsertUser(db, `class-learner-${two}@example.com`, `Class Learner ${two}`))
  }
  for (const email of input.learnerEmails) {
    // A tester's own name is never overwritten: the user is created only if nobody has the address.
    await db.insert(s.users).values({ email }).onConflictDoNothing()
    const user = await db.query.users.findFirst({ where: { email } })
    if (user) learners.push(user)
  }
  let added = 0
  for (const learner of learners) {
    const existing = await db.query.enrollments.findFirst({
      where: { userId: learner.id, classId: classRow.id },
      columns: { id: true },
    })
    if (existing) continue
    await db.insert(s.enrollments).values({
      userId: learner.id,
      classId: classRow.id,
      status: 'active',
      enrolledAt: now,
    })
    added++
  }
  log(`${classRow.name}: ${added} class enrollments added`)
}
