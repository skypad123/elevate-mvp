import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { downloadName } from '../src/services/class-learning.service'
import {
  cancelClass,
  type LearnerSeat,
  learnerSeat,
  overturn,
  refundSeat,
  seatClass,
  seatPath,
} from './helpers/class-learning'
import { attendance } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Downloading a class file through a seat, `GET /api/me/classes/:enrollmentId/files/:fileId`
 * (docs/designs/scheduled-classes-materials.md; S4, S8, S9, S48). A file is found by its id and
 * the seat's class in one query, and answers a link of `CLASS_FILE_LINK_SECONDS` under a safe
 * name. Each case builds its own fixture: a class with lesson A "before the class" and lesson B
 * in block 1, a file in each of "before the class", block 0 and block 1, and one active seat.
 */
let t: TestApp

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

const MADE_UP = '00000000-0000-4000-8000-000000000000'

async function fixture() {
  const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
  const media = {
    notes: await t.createDocumentMedia(c.profileId),
    slides: await t.createDocumentMedia(c.profileId),
    worksheet: await t.createDocumentMedia(c.profileId),
  }
  const files = {
    notes: await t.classFile(c.classId, null, media.notes, 'Week 1: notes'),
    slides: await t.classFile(c.classId, c.blockIds[0] as string, media.slides, 'Slides'),
    worksheet: await t.classFile(
      c.classId,
      c.blockIds[1] as string,
      media.worksheet,
      'Worksheet.PDF',
    ),
  }
  const learner = await learnerSeat(t, c.classId)
  return { c, media, files, learner }
}

const download = (learner: LearnerSeat, fileId: string, token = learner.token) =>
  t.api('GET', seatPath(learner.enrollmentId, `/files/${fileId}`), { token })

const blockStart = async (blockId: string) => {
  const found = await t.db.query.classBlocks.findFirst({ where: { id: blockId } })
  if (!found?.startsAt) throw new Error(`no block ${blockId}`)
  return found.startsAt
}

describe('class file downloads', () => {
  it('answers an open file with a short link under a safe name (S9)', async () => {
    const { media, files, learner } = await fixture()
    const res = await download(learner, files.notes)
    expect(res.status).toBe(200)
    expect(Object.keys(res.body)).toEqual(['download'])
    expect(res.body.download.filename).toBe('Week 1 notes.pdf')
    expect(res.body.download.expiresAt).toBe(new Date(t.now().getTime() + 300_000).toISOString())
    const asset = await t.db.query.mediaAssets.findFirst({ where: { id: media.notes } })
    const key = asset?.storageKey as string
    expect(t.storage.urlRequests.at(-1)).toEqual({
      key,
      ttlSeconds: 300,
      downloadName: 'Week 1 notes.pdf',
    })
    expect(res.body.download.url).toBe(await t.storage.getUrl(key))
  })

  it('names a download safely', () => {
    expect(downloadName('Handout.PDF')).toBe('Handout.pdf')
    expect(downloadName('///')).toBe('file.pdf')
    expect(downloadName('x'.repeat(130))).toBe(`${'x'.repeat(120)}.pdf`)
    expect(downloadName('a\u0000b   c')).toBe('ab c.pdf')
    expect(downloadName('Week\t1\nnotes')).toBe('Week 1 notes.pdf')
  })

  it("refuses a file whose block has not started, and opens it at the block's start", async () => {
    const { c, files, learner } = await fixture()
    const res = await download(learner, files.worksheet)
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('file_not_open')
    expect(res.body.error.details).toEqual({ reason: 'not_started', blockId: c.blockIds[1] })

    t.setClock(await blockStart(c.blockIds[1] as string))
    const fresh = await learnerSeat(t, c.classId)
    const open = await download(fresh, files.worksheet)
    expect(open.status).toBe(200)
    expect(open.body.download.filename).toBe('Worksheet.pdf')
  })

  it('closes nothing on an overturned check-in', async () => {
    const { c, files, learner } = await fixture()
    const checkIn = await attendance(t, learner, c.classId, c.blockIds[0] as string)
    await overturn(t, checkIn)
    expect((await download(learner, files.slides)).status).toBe(200)
  })

  it("answers 404 for another class's file, also with a seat in that class", async () => {
    const { learner } = await fixture()
    const second = await seatClass(t, { plan: { a: 'before', b: null } })
    const elsewhere = await t.classFile(
      second.classId,
      null,
      await t.createDocumentMedia(second.profileId),
      'Elsewhere',
    )
    expect((await download(learner, elsewhere)).status).toBe(404)
    await t.enrolInClass(learner.email, second.classId)
    expect((await download(learner, elsewhere)).status).toBe(404)
  })

  it("answers 404 to another learner's token and to an id that names no file", async () => {
    const { c, files, learner } = await fixture()
    const other = await learnerSeat(t, c.classId)
    expect((await download(learner, files.notes, other.token)).status).toBe(404)
    expect((await download(learner, 'not-a-uuid')).status).toBe(404)
    expect((await download(learner, MADE_UP)).status).toBe(404)
  })

  it('answers 409 asset_not_ready for a file whose media is not ready', async () => {
    const { c, learner } = await fixture()
    const pending = await t.classFile(
      c.classId,
      null,
      await t.createDocumentMedia(c.profileId, { status: 'pending' }),
      'Pending',
    )
    const res = await download(learner, pending)
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('asset_not_ready')
  })

  it('refuses a refunded seat every file', async () => {
    const { files, learner } = await fixture()
    await refundSeat(t, learner.enrollmentId)
    for (const fileId of Object.values(files)) {
      const res = await download(learner, fileId)
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('enrollment_inactive')
    }
  })

  it('keeps open what had started in a cancelled class, and nothing else (S48)', async () => {
    const { c, files, learner } = await fixture()
    await cancelClass(t, c.classId)
    expect((await download(learner, files.notes)).status).toBe(200)
    expect((await download(learner, files.slides)).status).toBe(200)
    const closed = async () => {
      const res = await download(learner, files.worksheet)
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('file_not_open')
      expect(res.body.error.details).toMatchObject({ reason: 'class_cancelled' })
    }
    await closed()
    t.setClock(new Date((await blockStart(c.blockIds[1] as string)).getTime() + 60_000))
    await closed()
  })

  it('answers 404 for a file taken off the class', async () => {
    const { files, learner } = await fixture()
    await t.db.delete(s.classFiles).where(eq(s.classFiles.id, files.notes))
    expect((await download(learner, files.notes)).status).toBe(404)
  })
})
