import { MAX_UPLOAD_BYTES } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The Teach writes of class files (docs/designs/scheduled-classes-materials.md, "The plan and
 * class files"; S4, S8, S40; the limit of 50 files a class; the risk "Uploaded bytes are not what
 * the file says"). The fixture is that of `class-plan.test.ts`. The learner download is tested in
 * `class-file-download.test.ts`.
 */
let t: TestApp
let profileId: string
let courseId: string
let owner: string
let base: string

const HOUR = 60 * 60_000
const DAY = 24 * HOUR
const NOW = { startMs: -HOUR, endMs: HOUR }
const EARLIER = { startMs: -4 * HOUR, endMs: -3 * HOUR }
const TOMORROW = { startMs: DAY, endMs: DAY + HOUR }
const LATER = { startMs: 2 * DAY, endMs: 2 * DAY + HOUR }

type FileView = {
  id: string
  blockId: string | null
  title: string
  position: number
  filename: string
  sizeBytes: number | null
}
type PlanSet = { blockId: string | null; files: FileView[] }
type Plan = { sets: PlanSet[]; filesCount: number }

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com')).profile.id
  courseId = (await t.createCourse(profileId, { status: 'live' })).courseId
  await t.addMember(profileId, 'writer@example.com', 'writer')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  base = `/api/teach/profiles/${profileId}/classes`
})
afterAll(async () => {
  await t.close()
})

let seats = 0

const newClass = (options: Parameters<TestApp['createClass']>[2] = {}) =>
  t.createClass(profileId, courseId, { plan: false, status: 'draft', ...options })

const addFile = (classId: string, mediaAssetId: string, blockId: string | null, title = 'Notes') =>
  t.api('POST', `${base}/${classId}/files`, {
    token: owner,
    body: { mediaAssetId, blockId, title },
  })

const patchFile = (classId: string, fileId: string, body: unknown) =>
  t.api('PATCH', `${base}/${classId}/files/${fileId}`, { token: owner, body })

const removeFile = (classId: string, fileId: string) =>
  t.api('DELETE', `${base}/${classId}/files/${fileId}`, { token: owner })

const getPlan = async (classId: string): Promise<Plan> =>
  (await t.api('GET', `${base}/${classId}/plan`, { token: owner })).body.plan

/** The files of one set as `[id, position]`, in position order. */
const setFiles = (plan: Plan, blockId: string | null) =>
  (plan.sets.find((set) => set.blockId === blockId)?.files ?? []).map((f) => [f.id, f.position])

const audits = (action: string, classId: string) =>
  t.db.query.auditLog.findMany({
    where: { action, entityId: classId },
    orderBy: { createdAt: 'asc' },
  })

const seat = (classId: string) => t.enrolInClass(`files-seat-${++seats}@example.com`, classId)

const cancel = (classId: string) =>
  t.db
    .update(s.classes)
    .set({ status: 'cancelled', cancelledAt: t.now(), cancelReason: 'The teacher is unwell.' })
    .where(eq(s.classes.id, classId))

/** A file put on the class through the fixture, with its own new PDF. */
const fileOn = async (classId: string, blockId: string | null, title = 'Fixture file') =>
  t.classFile(classId, blockId, await t.createDocumentMedia(profileId), title)

function expectRefused(
  res: { status: number; body: { error: { code: string } } },
  status: number,
  code: string,
) {
  expect(res.status).toBe(status)
  expect(res.body.error.code).toBe(code)
}

describe('adding a file', () => {
  it('puts a ready PDF last in its set, with the asset’s name and size', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const first = await t.createDocumentMedia(profileId, { filename: 'worksheet.pdf' })
    const res = await addFile(c.classId, first, c.blockId, 'Worksheet')
    expect(res.status).toBe(200)
    const [file] = res.body.plan.sets[1].files as FileView[]
    expect(file).toMatchObject({
      blockId: c.blockId,
      title: 'Worksheet',
      position: 0,
      filename: 'worksheet.pdf',
      sizeBytes: 9,
    })
    const second = await addFile(c.classId, await t.createDocumentMedia(profileId), c.blockId)
    expect((second.body.plan.sets[1].files as FileView[]).map((f) => f.position)).toEqual([0, 1])
  })

  it('refuses another profile’s asset', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const other = (await t.createProfile('other-owner@example.com')).profile.id
    await t.addMember(other, 'owner@example.com', 'writer')
    const theirs = await t.createDocumentMedia(other)
    expect((await addFile(c.classId, theirs, null)).status).toBe(404)
  })

  it('refuses an asset that is not a ready PDF', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    expectRefused(
      await addFile(c.classId, await t.createVideoMedia(profileId), null),
      400,
      'wrong_kind',
    )
    const pending = await t.createDocumentMedia(profileId, { status: 'pending' })
    expectRefused(await addFile(c.classId, pending, null), 409, 'asset_not_ready')
    const gone = await t.createDocumentMedia(profileId)
    const asset = await t.db.query.mediaAssets.findFirst({ where: { id: gone } })
    t.storage.objects.delete(asset?.storageKey as string)
    expectRefused(await addFile(c.classId, gone, null), 409, 'asset_not_ready')
  })

  it('refuses bytes that are not a PDF, and a file over the limit', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    for (const text of ['hello', '%PD']) {
      const media = await t.createDocumentMedia(profileId, {
        bytes: new TextEncoder().encode(text),
      })
      const res = await addFile(c.classId, media, null)
      expectRefused(res, 422, 'not_a_pdf')
      expect(res.body.error.message).toBe('That file is not a PDF.')
    }
    const large = await t.createDocumentMedia(profileId)
    const head = vi
      .spyOn(t.storage, 'head')
      .mockResolvedValueOnce({ size: MAX_UPLOAD_BYTES.document + 1 })
    try {
      const res = await addFile(c.classId, large, null)
      expectRefused(res, 422, 'file_too_large')
      expect(res.body.error.message).toBe('That file is larger than 25 MB.')
    } finally {
      head.mockRestore()
    }
    expect((await getPlan(c.classId)).filesCount).toBe(0)
  })

  it('refuses the same asset twice, a 51st file and a cancelled class', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const media = await t.createDocumentMedia(profileId)
    expect((await addFile(c.classId, media, null)).status).toBe(200)
    const twice = await addFile(c.classId, media, c.blockId)
    expectRefused(twice, 409, 'file_already_on_class')

    const full = await newClass({ blocks: [TOMORROW] })
    for (let i = 0; i < 50; i++) await fileOn(full.classId, null)
    const over = await addFile(full.classId, await t.createDocumentMedia(profileId), null)
    expectRefused(over, 422, 'too_many_class_files')
    expect(over.body.error.details).toEqual({ max: 50 })

    await cancel(c.classId)
    expectRefused(
      await addFile(c.classId, await t.createDocumentMedia(profileId), null),
      409,
      'class_cancelled',
    )
  })

  it('adds a file to a block that has started (S40)', async () => {
    const c = await newClass({ blocks: [NOW] })
    await seat(c.classId)
    const res = await addFile(c.classId, await t.createDocumentMedia(profileId), c.blockId)
    expect(res.status).toBe(200)
    expect(setFiles(res.body.plan, c.blockId)).toHaveLength(1)
  })
})

describe('changing a file', () => {
  it('keeps the file’s id through a new title, set or place, and numbers both sets from 0', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const [a, b, c3] = [
      await fileOn(c.classId, null, 'A'),
      await fileOn(c.classId, null, 'B'),
      await fileOn(c.classId, null, 'C'),
    ]
    const x = await fileOn(c.classId, c.blockId, 'X')

    const renamed = await patchFile(c.classId, b, { title: 'B, renamed' })
    expect(renamed.status).toBe(200)
    const file = (renamed.body.plan.sets[0].files as FileView[]).find((f) => f.id === b)
    expect(file?.title).toBe('B, renamed')

    const moved = await patchFile(c.classId, b, { blockId: c.blockId, position: 0 })
    expect(setFiles(moved.body.plan, null)).toEqual([
      [a, 0],
      [c3, 1],
    ])
    expect(setFiles(moved.body.plan, c.blockId)).toEqual([
      [b, 0],
      [x, 1],
    ])

    const placed = await patchFile(c.classId, c3, { position: 0 })
    expect(setFiles(placed.body.plan, null)).toEqual([
      [c3, 0],
      [a, 1],
    ])
  })

  it('puts a file last for a place past the end, and for a new set with no place', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const a = await fileOn(c.classId, null, 'A')
    const b = await fileOn(c.classId, null, 'B')
    const x = await fileOn(c.classId, c.blockId, 'X')
    const past = await patchFile(c.classId, a, { position: 99 })
    expect(setFiles(past.body.plan, null)).toEqual([
      [b, 0],
      [a, 1],
    ])
    const moved = await patchFile(c.classId, b, { blockId: c.blockId })
    expect(setFiles(moved.body.plan, c.blockId)).toEqual([
      [x, 0],
      [b, 1],
    ])
    expect(setFiles(moved.body.plan, null)).toEqual([[a, 0]])
  })

  it('writes nothing for the title the file already has', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const a = await fileOn(c.classId, null, 'Same title')
    expect((await patchFile(c.classId, a, { title: 'Same title' })).status).toBe(200)
    expect(await audits('class.file_changed', c.classId)).toEqual([])
  })

  it('keeps a file in a started set from moving to a set that has not started (S40)', async () => {
    const c = await newClass({ blocks: [EARLIER, NOW, TOMORROW] })
    const [earlier, now, tomorrow] = c.blockIds as [string, string, string]
    const inBlock = await fileOn(c.classId, now, 'In the block')
    const other = await fileOn(c.classId, now, 'Another')
    const refused = await patchFile(c.classId, inBlock, { blockId: tomorrow })
    expectRefused(refused, 409, 'plan_set_started')
    expect(refused.body.error.details).toEqual({ fileId: inBlock })

    // to another started block, and a new title and place in its own set
    expect((await patchFile(c.classId, other, { blockId: earlier })).status).toBe(200)
    expect((await patchFile(c.classId, other, { title: 'Renamed', position: 5 })).status).toBe(200)

    // "before the class" with an active seat has started too
    const before = await fileOn(c.classId, null, 'Before')
    await seat(c.classId)
    const fromBefore = await patchFile(c.classId, before, { blockId: tomorrow })
    expectRefused(fromBefore, 409, 'plan_set_started')
    expect(fromBefore.body.error.details).toEqual({ fileId: before })
    expect((await patchFile(c.classId, before, { blockId: now })).status).toBe(200)
    expect((await patchFile(c.classId, before, { blockId: null })).status).toBe(200)
    expect((await patchFile(c.classId, before, { title: 'Before, renamed' })).status).toBe(200)
  })

  it('moves a file in a block that has not started to any set', async () => {
    const c = await newClass({ blocks: [NOW, TOMORROW, LATER] })
    const [now, tomorrow, later] = c.blockIds as [string, string, string]
    const file = await fileOn(c.classId, tomorrow)
    for (const blockId of [later, null, now]) {
      const res = await patchFile(c.classId, file, { blockId })
      expect(res.status, String(blockId)).toBe(200)
      // later and "before the class" (no seat) have not started, so the file may move on
      if (blockId === now) expect(setFiles(res.body.plan, now)).toEqual([[file, 0]])
    }
  })

  it('refuses an empty body, and a file of another class', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const other = await newClass({ blocks: [TOMORROW] })
    const file = await fileOn(c.classId, null)
    expect((await patchFile(c.classId, file, {})).status).toBe(400)
    expect((await patchFile(other.classId, file, { title: 'Taken' })).status).toBe(404)
    expect((await removeFile(other.classId, file)).status).toBe(404)
    expect(await t.db.query.classFiles.findFirst({ where: { id: file } })).toMatchObject({
      classId: c.classId,
      title: 'Fixture file',
    })
  })
})

describe('removing a file', () => {
  it('works on a cancelled class, numbers the set again and keeps the asset (S4)', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const a = await fileOn(c.classId, null, 'A')
    const mediaB = await t.createDocumentMedia(profileId)
    const b = await t.classFile(c.classId, null, mediaB, 'B')
    const third = await fileOn(c.classId, null, 'C')
    await cancel(c.classId)
    const res = await removeFile(c.classId, a)
    expect(res.status).toBe(200)
    expect(setFiles(res.body.plan, null)).toEqual([
      [b, 0],
      [third, 1],
    ])
    const removedB = await removeFile(c.classId, b)
    expect(removedB.status).toBe(200)
    const entries = await audits('class.file_removed', c.classId)
    expect(entries.map((e) => e.metadata)).toContainEqual({
      fileId: b,
      mediaAssetId: mediaB,
      blockId: null,
      title: 'B',
    })
    const asset = await t.db.query.mediaAssets.findFirst({ where: { id: mediaB } })
    expect(asset).toBeDefined()
    expect(t.storage.objects.has(asset?.storageKey as string)).toBe(true)
  })
})

describe('the audit and the counts', () => {
  it('records each write, and the plan and the class answer count the files', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const detailFiles = async () =>
      (await t.api('GET', `${base}/${c.classId}`, { token: owner })).body.class.plan.files
    const media = await t.createDocumentMedia(profileId)
    const added = await addFile(c.classId, media, null, 'Handout')
    expect(added.body.plan.filesCount).toBe(1)
    expect(await detailFiles()).toBe(1)
    const fileId = (added.body.plan.sets[0].files as FileView[])[0]?.id as string
    expect((await audits('class.file_added', c.classId)).map((e) => e.metadata)).toEqual([
      { fileId, mediaAssetId: media, blockId: null },
    ])

    const changed = await patchFile(c.classId, fileId, {
      title: 'Handout, new',
      blockId: c.blockId,
    })
    expect(changed.status).toBe(200)
    expect((await audits('class.file_changed', c.classId)).map((e) => e.metadata)).toEqual([
      { fileId, fields: ['title', 'blockId'] },
    ])

    const second = await addFile(c.classId, await t.createDocumentMedia(profileId), null)
    expect(second.body.plan.filesCount).toBe(2)
    expect(await detailFiles()).toBe(2)

    const removed = await removeFile(c.classId, fileId)
    expect(removed.body.plan.filesCount).toBe(1)
    expect(await detailFiles()).toBe(1)
    expect((await audits('class.file_removed', c.classId)).map((e) => e.metadata)).toEqual([
      { fileId, mediaAssetId: media, blockId: c.blockId, title: 'Handout, new' },
    ])
  })
})
