import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DRAFT_LOCK, DRAFT_LOCK_HEADER } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * One person edits a draft at a time (ADR 022). `api` takes a lock by itself for an edit that names
 * none, so every edit here says which lock it has.
 */
let t: TestApp
let profileId: string
let states: ReturnType<typeof courseStates>
const who = { owner: '', manager: '', writer: '', staff: '' }
type Who = keyof typeof who

const lockPath = (courseId: string) => states.teach(`/courses/${courseId}/lock`)
const holderOf = async (courseId: string) =>
  (await t.db.query.courseDraftLocks.findFirst({ where: { courseId } }))?.userId ?? null
/** With `takeOver`, as someone whose page shows who has the lock. */
const take = async (as: Who, courseId: string, takeOver = false) =>
  t.api('POST', lockPath(courseId), {
    token: who[as],
    body: { takeOverFrom: takeOver ? await holderOf(courseId) : null },
  })
const taken = async (as: Who, courseId: string, takeOver = false) => {
  const res = await take(as, courseId, takeOver)
  expect(res.status).toBe(200)
  return res.body.token as string
}
const renew = (as: Who, courseId: string, lock: string) =>
  t.api('PUT', lockPath(courseId), { token: who[as], lock })
const release = (as: Who, courseId: string, lock: string) =>
  t.api('DELETE', lockPath(courseId), { token: who[as], lock })
const rename = (as: Who, courseId: string, title: string, lock: string | null) =>
  t.api('PATCH', states.teach(`/courses/${courseId}`), { token: who[as], body: { title }, lock })
const view = async (courseId: string, as: Who = 'owner') =>
  (await t.api('GET', states.teach(`/courses/${courseId}`), { token: who[as] })).body.course
const draft = async () => {
  const course = await t.createCourse(profileId)
  await t.makePublishable(course)
  return course
}

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  await t.addMember(profileId, 'manager@example.com', 'manager')
  await t.addMember(profileId, 'writer@example.com', 'writer')
  await t.grantRole('staff@example.com', 'super_admin')
  await t.db.update(s.users).set({ name: 'Mei' }).where(eq(s.users.email, 'writer@example.com'))
  await t.db.update(s.users).set({ name: 'Priya' }).where(eq(s.users.email, 'staff@example.com'))
  for (const name of Object.keys(who) as Who[])
    who[name] = (await t.signIn(`${name}@example.com`, 'teach')).token as string
  states = courseStates(t, profileId, who.owner)
})
afterAll(async () => {
  await t.close()
})

describe('holding the lock', () => {
  it('lets only the tab that holds it edit', async () => {
    const { courseId } = await draft()
    const none = await rename('writer', courseId, 'No lock', null)
    expect([none.status, none.body.error.code]).toEqual([409, 'draft_locked'])
    const lock = await taken('writer', courseId)
    expect((await rename('writer', courseId, 'With the lock', lock)).status).toBe(200)
    const other = await rename('owner', courseId, 'By the owner', null)
    expect([other.status, other.body.error.code]).toEqual([409, 'draft_locked'])
    expect(other.body.error.details).toEqual({ holder: 'Mei' })
    // the right token from the wrong person
    expect((await rename('owner', courseId, 'By the owner', lock)).status).toBe(409)
    expect((await view(courseId)).title).toBe('With the lock')
  })

  it('covers the whole draft: lessons, items, quizzes, order, prerequisites and price', async () => {
    const c = await draft()
    const lessons = (await view(c.courseId)).lessons as Array<{
      id: string
      artefacts: Array<{ id: string; type: string }>
    }>
    const [first, second] = lessons as [(typeof lessons)[0], (typeof lessons)[0]]
    const quiz = lessons.flatMap((l) => l.artefacts).find((a) => a.type === 'quiz')
    const item = first.artefacts[0]
    const before = await view(c.courseId)
    const edits: Array<[string, string, unknown?]> = [
      ['PUT', `/courses/${c.courseId}/price`, { priceCents: 900 }],
      ['POST', `/courses/${c.courseId}/lessons`, { title: 'New' }],
      ['PUT', `/courses/${c.courseId}/lessons/order`, { ids: [second.id, first.id] }],
      ['PATCH', `/lessons/${first.id}`, { title: 'New' }],
      ['PUT', `/lessons/${second.id}/prerequisites`, { prerequisiteIds: [] }],
      ['POST', `/lessons/${first.id}/artefacts`, { type: 'text', title: 'New' }],
      ['PUT', `/lessons/${first.id}/artefacts/order`, { ids: first.artefacts.map((a) => a.id) }],
      ['PATCH', `/artefacts/${item?.id}`, { title: 'New' }],
      ['PUT', `/artefacts/${quiz?.id}/quiz`, { passMarkPercent: 10, questions: [] }],
      ['DELETE', `/artefacts/${item?.id}`],
      ['DELETE', `/lessons/${first.id}`],
    ]
    for (const [method, path, body] of edits) {
      const res = await t.api(method, states.teach(path), { token: who.owner, body, lock: null })
      expect([res.status, res.body.error?.code], `${method} ${path}`).toEqual([409, 'draft_locked'])
    }
    expect(await view(c.courseId)).toEqual(before)
  })

  it('shows who is editing and when they last saved, and never the token', async () => {
    const { courseId } = await draft()
    expect((await view(courseId)).lock).toBeNull()
    const lock = await taken('writer', courseId)
    expect((await view(courseId)).lock).toMatchObject({ name: 'Mei', lastSavedAt: null })
    t.advanceClock(30_000)
    await rename('writer', courseId, 'Saved once', lock)
    const seen = await view(courseId, 'manager')
    expect(seen.lock).toMatchObject({ name: 'Mei', lastSavedAt: t.now().toISOString() })
    expect(JSON.stringify(seen)).not.toContain(lock)
  })

  it('does not name Elevate staff to the organisation', async () => {
    const { courseId } = await draft()
    await taken('staff', courseId)
    expect((await view(courseId)).lock.name).toBe('Elevate Support')
  })

  it('ends when it is released, and only for the tab that holds it', async () => {
    const { courseId } = await draft()
    const lock = await taken('writer', courseId)
    expect((await release('owner', courseId, crypto.randomUUID())).status).toBe(200)
    expect((await view(courseId)).lock).not.toBeNull()
    expect((await release('writer', courseId, lock)).status).toBe(200)
    expect((await view(courseId)).lock).toBeNull()
    expect((await rename('writer', courseId, 'After release', lock)).status).toBe(409)
  })
})

describe('who gets the lock', () => {
  it('gives a free lock to one of two people who ask at once', async () => {
    const { courseId } = await draft()
    const answers = await Promise.all([take('writer', courseId), take('manager', courseId)])
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409])
  })

  it('makes writers and staff wait, whatever they ask for', async () => {
    const { courseId } = await draft()
    await taken('owner', courseId)
    for (const as of ['writer', 'staff'] as const) {
      const res = await take(as, courseId, true)
      expect([res.status, res.body.error.code]).toEqual([409, 'draft_locked'])
    }
  })

  it('lets a manager take over, even from the owner, and refuses the late save', async () => {
    const { courseId } = await draft()
    const owners = await taken('owner', courseId)
    // not without saying so
    expect((await take('manager', courseId)).status).toBe(409)
    const managers = await taken('manager', courseId, true)
    expect((await rename('manager', courseId, 'By the manager', managers)).status).toBe(200)
    expect((await rename('owner', courseId, 'Too late', owners)).status).toBe(409)
    expect((await renew('owner', courseId, owners)).status).toBe(409)
    expect((await view(courseId)).title).toBe('By the manager')
    const audit = await t.db.query.auditLog.findMany({
      where: { entityId: courseId, action: 'course.lock_taken_over' },
    })
    const users = await t.db.query.users.findMany()
    const id = (email: string) => users.find((u) => u.email === email)?.id
    expect(audit.map((a) => [a.actorId, a.metadata])).toEqual([
      [id('manager@example.com'), { from: id('owner@example.com') }],
    ])
  })

  it('is taken only from the person the page showed', async () => {
    const { courseId: id } = await draft()
    await taken('owner', id)
    const shown = await holderOf(id)
    const manager = await taken('manager', id, true)
    const late = await t.api('POST', lockPath(id), {
      token: who.owner,
      body: { takeOverFrom: shown },
    })
    expect([late.status, late.body.error.code]).toEqual([409, 'draft_locked'])
    expect((await rename('manager', id, 'Still mine', manager)).status).toBe(200)
  })
  it('moves a writer’s own lock to another of their tabs', async () => {
    const { courseId } = await draft()
    const first = await taken('writer', courseId)
    expect((await take('writer', courseId)).status).toBe(409)
    const second = await taken('writer', courseId, true)
    expect((await rename('writer', courseId, 'Old tab', first)).status).toBe(409)
    expect((await rename('writer', courseId, 'New tab', second)).status).toBe(200)
  })

  it('frees a lock that is not renewed, and keeps one that is', async () => {
    const { courseId } = await draft()
    const lock = await taken('owner', courseId)
    t.advanceClock(DRAFT_LOCK.expiresMs - 1000)
    expect((await renew('owner', courseId, lock)).status).toBe(200)
    t.advanceClock(DRAFT_LOCK.expiresMs - 1000)
    expect((await take('writer', courseId)).status).toBe(409)
    t.advanceClock(1000)
    expect((await view(courseId)).lock).toBeNull()
    // nobody else wanted it, so the sleeping tab carries on
    expect((await rename('owner', courseId, 'Awake again', lock)).status).toBe(200)
    t.advanceClock(DRAFT_LOCK.expiresMs)
    await taken('writer', courseId)
    expect((await rename('owner', courseId, 'Too late', lock)).status).toBe(409)
  })

  it('has no lock for a course that is not a draft', async () => {
    const live = await t.createCourse(profileId, { status: 'live' })
    expect((await take('owner', live.courseId)).body.error.code).toBe('course_live')
    await states.archive(live.courseId)
    expect((await take('owner', live.courseId)).body.error.code).toBe('course_archived')
  })

  it('finds no course of another organisation', async () => {
    const other = (await t.createProfile('other@example.com')).profile.id
    const { courseId } = await t.createCourse(other)
    for (const method of ['POST', 'PUT', 'DELETE'])
      expect((await t.api(method, lockPath(courseId), { token: who.owner, body: {} })).status).toBe(
        404,
      )
  })
})

describe('the course while someone is editing', () => {
  it('is not published, archived or deleted under them', async () => {
    const { courseId } = await draft()
    const lock = await taken('writer', courseId)
    const course = states.teach(`/courses/${courseId}`)
    for (const [method, path] of [
      ['POST', `${course}/publish`],
      ['POST', `${course}/archive`],
      ['DELETE', course],
    ] as const) {
      const res = await t.api(method, path, { token: who.owner })
      expect([res.status, res.body.error?.code], path).toEqual([409, 'draft_locked'])
    }
    await release('writer', courseId, lock)
    expect((await states.publish(courseId)).status).toBe(200)
  })

  it('can be published by the person editing, which ends the lock', async () => {
    const { courseId } = await draft()
    const lock = await taken('owner', courseId)
    expect((await states.publish(courseId)).status).toBe(200)
    await states.unpublish(courseId)
    expect((await rename('owner', courseId, 'Old lock', lock)).status).toBe(409)
  })
})

describe('an unfinished quiz', () => {
  it('is saved, and keeps the course from being published', async () => {
    const c = await draft()
    const lessons = (await view(c.courseId)).lessons as Array<{
      artefacts: Array<{ id: string; type: string }>
    }>
    const quiz = lessons.flatMap((l) => l.artefacts).find((a) => a.type === 'quiz')
    const questions = [
      { id: 'q', prompt: '', options: [{ id: 'a', text: 'Half an', correct: true }] },
    ]
    const saved = await t.api('PUT', states.teach(`/artefacts/${quiz?.id}/quiz`), {
      token: who.owner,
      body: { passMarkPercent: 70, maxAttempts: 1, timeLimitMinutes: null, questions },
    })
    expect(saved.status).toBe(200)
    const course = await view(c.courseId)
    expect(course.checklist.problems.map((p: { code: string }) => p.code)).toEqual([
      'incomplete_quiz',
    ])
    expect((await states.publish(c.courseId)).body.error.code).toBe('not_ready')
  })
})

describe('the browser', () => {
  it('may send the lock from another origin', async () => {
    const res = await t.app.request('/api/teach/profiles', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://teach.test',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': DRAFT_LOCK_HEADER,
      },
    })
    expect(res.headers.get('access-control-allow-headers')).toContain(DRAFT_LOCK_HEADER)
  })
})

describe('staff', () => {
  it('leave one audit row for taking the lock, and none for each renewal', async () => {
    const { courseId } = await draft()
    const lock = await taken('staff', courseId)
    for (let i = 0; i < 3; i++) await renew('staff', courseId, lock)
    const rows = (await t.db.query.auditLog.findMany()).filter(
      (a) =>
        a.action.startsWith('staff.') &&
        JSON.stringify(a.metadata).includes(`/courses/${courseId}/lock`),
    )
    expect(rows.map((a) => a.action.split(' ')[0])).toEqual(['staff.POST'])
  })
})

describe('the code', () => {
  it('reads and writes the locks in one file', () => {
    const src = fileURLToPath(new URL('../src', import.meta.url))
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
      f.endsWith('.ts'),
    )
    expect(
      files.filter((f) =>
        /courseDraftLocks|course_draft_locks/.test(readFileSync(`${src}/${f}`, 'utf8')),
      ),
    ).toEqual(['services/draft-lock.service.ts'])
  })
})
