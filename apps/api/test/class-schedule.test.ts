import { CLASS_TIME_ZONE, instantToZoned } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { translate } from '@elevate/i18n'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { datedOnly } from '../src/lib/class-blocks'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The three schedule refusals and the removal of a block, through `PATCH classes/:id`
 * (docs/designs/scheduled-classes-materials.md, "A class's end, and changes to its blocks"; D12,
 * S41, S42, S46): the order of the refusals, that a refused edit writes nothing, and that a removed
 * block's set moves to "before the class" and is open at once. The fixture is that of
 * `class-plan.test.ts`. Classes are published unless a case says draft.
 */
let t: TestApp
let profileId: string
let courseId: string
let lessonA: string
let lessonB: string
let owner: string
let base: string

const HOUR = 60 * 60_000
const DAY = 24 * HOUR
/** Started an hour ago, ends in an hour. */
const NOW = { startMs: -HOUR, endMs: HOUR }
const TOMORROW = { startMs: DAY, endMs: DAY + HOUR }
const LATER = { startMs: 2 * DAY, endMs: 2 * DAY + HOUR }
/** Two blocks that have both ended. */
const ENDED = [
  { startMs: -6 * HOUR, endMs: -5 * HOUR },
  { startMs: -3 * HOUR, endMs: -2 * HOUR },
]
const REASON = 'The venue was closed that day'

type Block = { id: string; startsAt: Date; endsAt: Date }

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com')).profile.id
  const course = await t.createCourse(profileId, { status: 'live' })
  courseId = course.courseId
  lessonA = course.lessonA
  lessonB = course.lessonB
  await t.addMember(profileId, 'writer@example.com', 'member')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  base = `/api/teach/profiles/${profileId}/classes`
})
afterAll(async () => {
  await t.close()
})

let learners = 0

const newClass = (options: Parameters<TestApp['createClass']>[2] = {}) =>
  t.createClass(profileId, courseId, { plan: false, ...options })

const blocksOf = async (classId: string): Promise<Block[]> =>
  datedOnly(
    await t.db.query.classBlocks.findMany({ where: { classId }, orderBy: { position: 'asc' } }),
  ).map((b) => ({ id: b.id, startsAt: b.startsAt, endsAt: b.endsAt }))

/** The block as the route takes it, moved by `shiftMs`; with no `id`, a new block. */
const asInput = (block: { id?: string; startsAt: Date; endsAt: Date }, shiftMs = 0) => {
  const from = instantToZoned(new Date(block.startsAt.getTime() + shiftMs), CLASS_TIME_ZONE)
  const to = instantToZoned(new Date(block.endsAt.getTime() + shiftMs), CLASS_TIME_ZONE)
  return {
    ...(block.id ? { id: block.id } : {}),
    date: from.date,
    startTime: from.time,
    endTime: to.time,
  }
}

/** A new block a week from the test clock. */
const nextWeek = () =>
  asInput({
    startsAt: new Date(t.now().getTime() + 7 * DAY),
    endsAt: new Date(t.now().getTime() + 7 * DAY + HOUR),
  })

const patch = (classId: string, body: Record<string, unknown>) =>
  t.api('PATCH', `${base}/${classId}`, { token: owner, body })

const audits = (action: string, classId: string) =>
  t.db.query.auditLog.findMany({ where: { action, entityId: classId } })

async function seat(classId: string, locale: 'en' | 'zh' = 'en') {
  const enrollment = await t.enrolInClass(`schedule-learner-${++learners}@example.com`, classId)
  if (locale === 'zh') {
    await t.db.update(s.users).set({ locale: 'zh' }).where(eq(s.users.id, enrollment.userId))
  }
  const user = await t.db.query.users.findFirst({ where: { id: enrollment.userId } })
  return { enrollment, email: user?.email as string }
}

/** One attendance row, written straight to the database as `withEvent` in `classes.test.ts` does. */
async function attendance(
  classId: string,
  blockId: string,
  type: 'check_in' | 'attempt_refused',
): Promise<void> {
  const enrollment = await t.enrolInClass(`schedule-${type}-${++learners}@example.com`, classId)
  await t.db.insert(s.attendanceEvents).values({
    classId,
    blockId,
    enrollmentId: enrollment.id,
    learnerUserId: enrollment.userId,
    type,
    actorUserId: enrollment.userId,
    actorRole: 'learner',
    refusalReason: type === 'attempt_refused' ? 'code_wrong' : null,
    requestId: 'test',
    createdAt: t.now(),
  })
}

function expectRefused(
  res: { status: number; body: { error: { code: string; message: string } } },
  status: number,
  code: string,
) {
  expect(res.status).toBe(status)
  expect(res.body.error.code).toBe(code)
}

describe('a started block whose set is open (S41, block_set_open)', () => {
  /** A started block and a block tomorrow. */
  const twoBlocks = () => newClass({ blocks: [NOW, TOMORROW] })

  it('refuses new times for a started block with a lesson, while a seat is active', async () => {
    const c = await twoBlocks()
    const started = c.blockId
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: started }])
    await seat(c.classId)
    const blocks = await blocksOf(c.classId)
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(blocks[0] as Block, HOUR), asInput(blocks[1] as Block)],
    })
    expectRefused(res, 409, 'block_set_open')
    expect(res.body.error.details).toEqual({ blockId: started })
    expect(res.body.error.message).toBe(
      'This session has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another session that has started, under Material.',
    )
    expect(await blocksOf(c.classId)).toEqual(blocks)
    expect(t.mailer.sent).toEqual([])
  })

  it('refuses the same for a started block with a file and no lesson', async () => {
    const c = await twoBlocks()
    const [started, tomorrow] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [{ lessonId: lessonB, blockId: tomorrow }])
    await t.classFile(c.classId, started, await t.createDocumentMedia(profileId))
    await seat(c.classId)
    const blocks = await blocksOf(c.classId)
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(blocks[0] as Block, HOUR), asInput(blocks[1] as Block)],
    })
    expectRefused(res, 409, 'block_set_open')
    expect(res.body.error.details).toEqual({ blockId: started })
    expect(await blocksOf(c.classId)).toEqual(blocks)
    expect(t.mailer.sent).toEqual([])
  })

  it('allows the edit for an empty started block, with no active seat, and for the block tomorrow', async () => {
    // the started block holds nothing
    const empty = await twoBlocks()
    await t.planLessons(empty.classId, [
      { lessonId: lessonB, blockId: empty.blockIds[1] as string },
    ])
    await seat(empty.classId)
    const emptyBlocks = await blocksOf(empty.classId)
    const moved = await patch(empty.classId, {
      blocks: [asInput(emptyBlocks[0] as Block, HOUR), asInput(emptyBlocks[1] as Block)],
    })
    expect(moved.status).toBe(200)

    // no active seat
    const quiet = await twoBlocks()
    await t.planLessons(quiet.classId, [{ lessonId: lessonA, blockId: quiet.blockId }])
    const quietBlocks = await blocksOf(quiet.classId)
    expect(
      (
        await patch(quiet.classId, {
          blocks: [asInput(quietBlocks[0] as Block, HOUR), asInput(quietBlocks[1] as Block)],
        })
      ).status,
    ).toBe(200)

    // the block tomorrow, which holds lessonB, has not started
    const busy = await twoBlocks()
    await t.planLessons(busy.classId, [
      { lessonId: lessonA, blockId: busy.blockIds[0] as string },
      { lessonId: lessonB, blockId: busy.blockIds[1] as string },
    ])
    await seat(busy.classId)
    const busyBlocks = await blocksOf(busy.classId)
    const res = await patch(busy.classId, {
      blocks: [asInput(busyBlocks[0] as Block), asInput(busyBlocks[1] as Block, HOUR)],
    })
    expect(res.status).toBe(200)
  })

  it('allows the edit once the teacher has moved the block’s lesson to "before the class"', async () => {
    const c = await twoBlocks()
    const [started, tomorrow] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [
      { lessonId: lessonA, blockId: started },
      { lessonId: lessonB, blockId: tomorrow },
    ])
    await seat(c.classId)
    const blocks = await blocksOf(c.classId)
    const body = { blocks: [asInput(blocks[0] as Block, HOUR), asInput(blocks[1] as Block)] }
    expectRefused(await patch(c.classId, body), 409, 'block_set_open')
    const replanned = await t.api('PUT', `${base}/${c.classId}/plan/lessons`, {
      token: owner,
      body: {
        lessons: [
          { lessonId: lessonA, blockId: null },
          { lessonId: lessonB, blockId: tomorrow },
        ],
      },
    })
    expect(replanned.status).toBe(200)
    expect((await patch(c.classId, body)).status).toBe(200)
  })
})

describe('an ended class (S46, schedule_locked)', () => {
  it('refuses a new block and new times', async () => {
    const c = await newClass({ blocks: ENDED })
    const blocks = await blocksOf(c.classId)
    const added = await patch(c.classId, { blocks: [...blocks.map((b) => asInput(b)), nextWeek()] })
    expectRefused(added, 409, 'schedule_locked')
    expect(added.body.error.message).toBe(
      'This class has ended. A session can still be removed, but none can be added or given new times.',
    )
    const retimed = await patch(c.classId, {
      blocks: [asInput(blocks[0] as Block, 30 * 60_000), asInput(blocks[1] as Block)],
    })
    expectRefused(retimed, 409, 'schedule_locked')
    expect(await blocksOf(c.classId)).toEqual(blocks)
  })

  it('answers schedule_locked, not block_set_open, for a block with a lesson and a seat', async () => {
    const c = await newClass({ blocks: ENDED })
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])
    await seat(c.classId)
    const blocks = await blocksOf(c.classId)
    expectRefused(
      await patch(c.classId, {
        blocks: [asInput(blocks[0] as Block, 30 * 60_000), asInput(blocks[1] as Block)],
      }),
      409,
      'schedule_locked',
    )
  })

  it('removes a block with a reason', async () => {
    const c = await newClass({ blocks: ENDED })
    const blocks = await blocksOf(c.classId)
    const res = await patch(c.classId, {
      blocks: [asInput(blocks[0] as Block)],
      removalReason: REASON,
    })
    expect(res.status).toBe(200)
    expect(await blocksOf(c.classId)).toEqual([blocks[0]])
  })

  it('adds a block while the last one is still running, and to a draft', async () => {
    const running = await newClass({ blocks: [ENDED[0] as (typeof ENDED)[0], NOW] })
    const runningBlocks = await blocksOf(running.classId)
    const res = await patch(running.classId, {
      blocks: [...runningBlocks.map((b) => asInput(b)), nextWeek()],
    })
    expect(res.status).toBe(200)
    expect(await blocksOf(running.classId)).toHaveLength(3)

    const draft = await newClass({ status: 'draft', blocks: ENDED })
    const draftBlocks = await blocksOf(draft.classId)
    const added = await patch(draft.classId, {
      blocks: [...draftBlocks.map((b) => asInput(b)), nextWeek()],
    })
    expect(added.status).toBe(200)
  })

  it('answers Part 1’s block_frozen first for a block with a check-in', async () => {
    const c = await newClass({ blocks: ENDED })
    await attendance(c.classId, c.blockId, 'check_in')
    const blocks = await blocksOf(c.classId)
    expectRefused(
      await patch(c.classId, {
        blocks: [asInput(blocks[0] as Block, 30 * 60_000), asInput(blocks[1] as Block)],
      }),
      409,
      'block_frozen',
    )
  })
})

describe('removing a block (S42)', () => {
  /**
   * Two future blocks: lessonA in the first, lessonB and a file in the second, a file already in
   * "before the class", and two seats, the second in Chinese.
   */
  async function removalClass(options: { status?: 'draft' | 'published'; seats?: boolean } = {}) {
    const c = await newClass({ status: options.status, blocks: [TOMORROW, LATER] })
    const [first, second] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [
      { lessonId: lessonA, blockId: first },
      { lessonId: lessonB, blockId: second },
    ])
    const beforeFile = await t.classFile(c.classId, null, await t.createDocumentMedia(profileId))
    const blockFile = await t.classFile(c.classId, second, await t.createDocumentMedia(profileId))
    const learnersOf =
      options.seats === false ? [] : [await seat(c.classId), await seat(c.classId, 'zh')]
    const blocks = await blocksOf(c.classId)
    return { ...c, first, second, beforeFile, blockFile, learners: learnersOf, blocks }
  }

  const planOf = async (classId: string) =>
    Object.fromEntries(
      (await t.db.query.classPlanLessons.findMany({ where: { classId } })).map((r) => [
        r.lessonId,
        r.blockId,
      ]),
    )
  const filesOf = async (classId: string) =>
    (await t.db.query.classFiles.findMany({ where: { classId } }))
      .map((f) => ({ id: f.id, blockId: f.blockId, position: f.position }))
      .sort((a, b) => a.id.localeCompare(b.id))

  it('needs a reason on a published class, and writes nothing without one', async () => {
    const c = await removalClass()
    const plan = await planOf(c.classId)
    const files = await filesOf(c.classId)
    t.mailer.sent.length = 0
    const res = await patch(c.classId, { blocks: [asInput(c.blocks[0] as Block)] })
    expectRefused(res, 422, 'removal_reason_required')
    expect(res.body.error.message).toBe(
      'Give a reason for removing a session. Every learner with a seat is emailed the reason.',
    )
    expect(await blocksOf(c.classId)).toEqual(c.blocks)
    expect(await planOf(c.classId)).toEqual(plan)
    expect(await filesOf(c.classId)).toEqual(files)
    expect(t.mailer.sent).toEqual([])
  })

  it('moves the removed block’s lessons and files to "before the class", open at once', async () => {
    const c = await removalClass()
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(c.blocks[0] as Block)],
      removalReason: REASON,
    })
    expect(res.status).toBe(200)
    expect((await blocksOf(c.classId)).map((b) => b.id)).toEqual([c.first])
    expect(await planOf(c.classId)).toEqual({ [lessonA]: c.first, [lessonB]: null })
    const files = await filesOf(c.classId)
    expect(files.find((f) => f.id === c.blockFile)).toEqual({
      id: c.blockFile,
      blockId: null,
      position: 1,
    })
    expect(files.find((f) => f.id === c.beforeFile)?.position).toBe(0)

    const plan = (await t.api('GET', `${base}/${c.classId}/plan`, { token: owner })).body.plan
    const before = plan.sets[0]
    expect(before).toMatchObject({ blockId: null, started: true })
    expect(before.lessons.map((l: { id: string }) => l.id)).toEqual([lessonB])
    expect(before.files.map((f: { id: string }) => f.id)).toEqual([c.beforeFile, c.blockFile])

    const removed = c.blocks[1] as Block
    expect((await audits('class.block_removed', c.classId)).map((e) => e.metadata)).toEqual([
      {
        reason: REASON,
        blocks: [
          {
            blockId: removed.id,
            startsAt: removed.startsAt.toISOString(),
            endsAt: removed.endsAt.toISOString(),
          },
        ],
        lessonsMoved: 1,
        filesMoved: 1,
      },
    ])
    expect(await audits('class.times_changed', c.classId)).toHaveLength(1)

    for (const [learner, locale] of [
      [c.learners[0], 'en'],
      [c.learners[1], 'zh'],
    ] as const) {
      const mails = t.mailer.sent.filter((m) => m.to === learner?.email)
      expect(mails).toHaveLength(1)
      const mail = mails[0]
      expect(mail?.subject).toBe(
        translate(locale, 'email.classTimesChanged.title', { className: res.body.class.name }),
      )
      const reasonLine = translate(locale, 'email.classTimesChanged.removedReason', {
        reason: REASON,
      })
      const afterHeading = translate(locale, 'email.classTimesChanged.after', {
        timeZone: '\u0000',
      }).split('\u0000')[0] as string
      const text = mail?.text ?? ''
      expect(text).toContain(reasonLine)
      expect(text.indexOf(reasonLine)).toBeGreaterThan(text.indexOf(afterHeading))
      expect(text.indexOf(afterHeading)).toBeGreaterThan(-1)
    }
  })

  it('escapes a reason in the email’s html', async () => {
    const c = await removalClass()
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(c.blocks[0] as Block)],
      removalReason: 'Closed <script>alert(1)</script>',
    })
    expect(res.status).toBe(200)
    expect(t.mailer.sent.length).toBe(2)
    for (const mail of t.mailer.sent) {
      expect(mail.html).not.toContain('<script>')
      expect(mail.html).toContain('&lt;script&gt;')
    }
  })

  it('records the removal on a class with no active seat, and emails nobody', async () => {
    const c = await removalClass({ seats: false })
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(c.blocks[0] as Block)],
      removalReason: REASON,
    })
    expect(res.status).toBe(200)
    expect(await audits('class.block_removed', c.classId)).toHaveLength(1)
    expect(t.mailer.sent).toEqual([])
  })

  it('needs no reason on a draft, and records no removal', async () => {
    // A draft is not on sale, so it has no seats to tell.
    const c = await removalClass({ status: 'draft', seats: false })
    t.mailer.sent.length = 0
    const res = await patch(c.classId, { blocks: [asInput(c.blocks[0] as Block)] })
    expect(res.status).toBe(200)
    expect(await planOf(c.classId)).toEqual({ [lessonA]: c.first, [lessonB]: null })
    expect((await filesOf(c.classId)).every((f) => f.blockId === null)).toBe(true)
    expect(await audits('class.block_removed', c.classId)).toEqual([])
    expect(t.mailer.sent).toEqual([])
  })

  it('ignores a reason sent with an edit that only moves a block', async () => {
    const c = await removalClass()
    t.mailer.sent.length = 0
    const res = await patch(c.classId, {
      blocks: [asInput(c.blocks[0] as Block, HOUR), asInput(c.blocks[1] as Block)],
      removalReason: REASON,
    })
    expect(res.status).toBe(200)
    expect(await audits('class.block_removed', c.classId)).toEqual([])
    expect(t.mailer.sent).toHaveLength(2)
    for (const mail of t.mailer.sent) expect(mail.text).not.toContain(REASON)
  })

  it('refuses a reason of spaces only, and one of 501 characters', async () => {
    const c = await removalClass({ seats: false })
    for (const removalReason of ['   ', 'x'.repeat(501)]) {
      const res = await patch(c.classId, { blocks: [asInput(c.blocks[0] as Block)], removalReason })
      expect(res.status).toBe(400)
    }
    expect(await blocksOf(c.classId)).toEqual(c.blocks)
  })

  it('answers Part 1’s refusals first', async () => {
    const frozen = await removalClass({ seats: false })
    await attendance(frozen.classId, frozen.second, 'check_in')
    expectRefused(
      await patch(frozen.classId, { blocks: [asInput(frozen.blocks[0] as Block)] }),
      409,
      'block_frozen',
    )
    const tried = await removalClass({ seats: false })
    await attendance(tried.classId, tried.second, 'attempt_refused')
    expectRefused(
      await patch(tried.classId, { blocks: [asInput(tried.blocks[0] as Block)] }),
      409,
      'block_has_attempts',
    )
  })
})
