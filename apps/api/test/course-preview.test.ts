import { COURSE_PREVIEW, previewChangesLeft, SITE_HEADER } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { CoursePreviewService } from '../src/services/course-preview.service'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The hover preview on course cards (docs/designs/learner-hover-preview.md, item 16), on the fake
 * video and storage drivers. A fixture course with `videos: 1` has a 60-second video in its first
 * lesson; `videos: 2` adds one to its second lesson.
 */

type Preview = {
  enabled: boolean
  mediaId: string | null
  startSeconds: number | null
  resolved: { mediaId: string; startSeconds: number } | null
  videos: Array<{ mediaId: string; lessonTitle: string; itemTitle: string; changesLeft: number }>
  clipUrl: string | null
  state: string
}

/** Helpers bound to one test app and one profile. */
function bind(app: TestApp, profileId: string, owner: string) {
  const previews = new CoursePreviewService(app.deps)
  let n = 0
  const states = courseStates(app, profileId, owner)
  const { teach } = states
  const helpers = {
    ...states,
    previews,
    /** A fixture course with a title the catalog search finds alone. */
    async course(options: Parameters<TestApp['createCourse']>[1] = {}) {
      const title = `Preview fixture ${++n} q${Math.random().toString(36).slice(2, 7)}`
      return { ...(await app.createCourse(profileId, { title, ...options })), title }
    },
    /** A draft that its checklist lets through. */
    async ready(options: { videos?: 1 | 2 } = {}) {
      const c = await helpers.course(options)
      await app.makePublishable(c)
      return c
    },
    /** A live course with its clip already made, which its checklist lets through again. */
    async live(options: { videos?: 1 | 2; videoSeconds?: number } = {}) {
      const c = await helpers.course({ status: 'live', videos: options.videos ?? 1, ...options })
      await app.makePublishable(c)
      expect(await previews.refresh(c.courseId)).toBe('made')
      const key = (await helpers.row(c.courseId)).previewKey as string
      return { ...c, key }
    },
    row: async (courseId: string) =>
      (await app.db.query.courses.findFirst({
        where: { id: courseId },
      })) as typeof s.courses.$inferSelect,
    media: async (mediaId: string) =>
      (await app.db.query.mediaAssets.findFirst({
        where: { id: mediaId },
      })) as typeof s.mediaAssets.$inferSelect,
    preview: async (courseId: string, token = owner): Promise<Preview> =>
      (await app.api('GET', teach(`/courses/${courseId}`), { token })).body.course.preview,
    patch: (courseId: string, body: Record<string, unknown>, token = owner) =>
      app.api('PATCH', teach(`/courses/${courseId}`), { token, body }),
    /** Unpublishes the course, saves these details, and publishes it again. */
    async save(courseId: string, ...patches: Record<string, unknown>[]) {
      return states.change(courseId, async () => {
        for (const body of patches) expect((await helpers.patch(courseId, body)).status).toBe(200)
      })
    },
    /** Unpublishes the course, deletes the copy of a published row, and publishes it again. */
    async without(courseId: string, kind: 'lessons' | 'artefacts', id: string | undefined) {
      return states.change(courseId, async () => {
        const path = teach(`/${kind}/${await states.copyOf(id as string)}`)
        expect((await app.api('DELETE', path, { token: owner })).status).toBe(200)
      })
    },
    /** "Make clip" on a live course. */
    makeClip: (courseId: string) =>
      app.api('POST', teach(`/courses/${courseId}/preview-clip`), { token: owner }),
    /** The catalog card's `previewUrl`, or undefined when the course is not listed. */
    async previewUrl(c: { courseId: string; title: string }, token?: string) {
      const list = await app.api('GET', `/api/catalog/courses?q=${encodeURIComponent(c.title)}`, {
        token,
      })
      return list.body.items.find((i: { id: string }) => i.id === c.courseId)?.previewUrl as
        | string
        | null
        | undefined
    },
    objects: (courseId: string) =>
      [...app.storage.objects.keys()].filter((k) => k.startsWith(`public/previews/${courseId}/`)),
    calls: () => app.video.previewCalls,
    async audits(courseId: string) {
      return app.db
        .select()
        .from(s.auditLog)
        .where(and(eq(s.auditLog.entityId, courseId), eq(s.auditLog.action, 'course.preview')))
    },
    async setFetches(mediaId: string, previewFetches: number) {
      await app.db
        .update(s.mediaAssets)
        .set({ previewFetches })
        .where(eq(s.mediaAssets.id, mediaId))
    },
  }
  return helpers
}

function reset(app: TestApp) {
  app.video.previewCalls.length = 0
  app.video.previewMode = 'ok'
  app.video.onPreview = undefined
  app.storage.failDeleteKeys.clear()
}

let t: TestApp
let profileId: string
let owner: string
let writer: string
let h: ReturnType<typeof bind>

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  await t.addMember(profileId, 'writer@example.com', 'writer')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
  h = bind(t, profileId, owner)
})
afterAll(async () => {
  await t.close()
})
beforeEach(() => reset(t))

const publish = (courseId: string) => h.publish(courseId)
const PREVIEW_PARAGRAPH = 'short silent preview'
const publishedMail = (title: string) =>
  t.mailer.sent.filter((m) => m.subject.includes(title) && m.subject.includes('is live'))

describe('making the clip', () => {
  it('publishing makes the clip, and the email says so', async () => {
    const c = await h.ready({ videos: 1 })
    expect((await publish(c.courseId)).status).toBe(200)
    expect(h.calls()).toEqual([
      {
        assetId: c.videos[0]?.mediaId,
        options: { startSeconds: 10, endSeconds: 14, width: 480, fps: 10 },
      },
    ])
    const [key] = h.objects(c.courseId)
    expect(h.objects(c.courseId)).toHaveLength(1)
    expect(t.storage.objects.get(key as string)?.mimeType).toBe('image/webp')
    const url = await h.previewUrl(c)
    expect(url).toBeTruthy()
    const served = await t.app.request(new URL(url as string).pathname)
    expect(served.status).toBe(200)
    expect(served.headers.get('content-type')).toBe('image/webp')
    expect(served.headers.get('cache-control')).toContain('immutable')
    const mails = publishedMail(c.title)
    expect(mails.length).toBeGreaterThan(0)
    expect(mails.every((m) => m.text.includes(PREVIEW_PARAGRAPH))).toBe(true)
  })

  it('makes no clip for a course with no video', async () => {
    const c = await h.ready()
    expect((await publish(c.courseId)).status).toBe(200)
    expect(h.calls()).toHaveLength(0)
    expect(await h.previewUrl(c)).toBeNull()
    expect(publishedMail(c.title).some((m) => m.text.includes(PREVIEW_PARAGRAPH))).toBe(false)
  })

  for (const mode of ['null', 'throw'] as const) {
    it(`does not block anything when the driver returns ${mode}`, async () => {
      // Publishing.
      t.video.previewMode = mode
      const draft = await h.ready({ videos: 1 })
      const published = await publish(draft.courseId)
      expect(published.status).toBe(200)
      expect(published.body.course.status).toBe('live')
      expect((await h.row(draft.courseId)).previewKey).toBeNull()

      // A draft with another start keeps the old clip when it is published, and says that the clip
      // is not up to date. "Make clip" tries again.
      t.video.previewMode = 'ok'
      const c = await h.live({ videos: 2 })
      t.video.previewMode = mode
      const saved = await h.save(c.courseId, { previewStartSeconds: 30 })
      expect(saved.body.course.preview.state).toBe('pending')
      expect((await h.row(c.courseId)).previewKey).toBe(c.key)
      expect(h.objects(c.courseId)).toEqual([c.key])
      expect(await h.previewUrl(c)).toBeTruthy()

      expect((await h.makeClip(c.courseId)).body.course.preview.state).toBe('pending')
      t.video.previewMode = 'ok'
      expect((await h.makeClip(c.courseId)).body.course.preview.state).toBe('ready')
      expect((await h.row(c.courseId)).previewKey).not.toBe(c.key)
    })
  }

  it('keeps the choice in the draft, with its audit row, and asks Mux only on publishing', async () => {
    const c = await h.live()
    const calls = h.calls().length
    await h.unpublish(c.courseId)
    const saved = await h.patch(c.courseId, { previewStartSeconds: 30 })
    expect(saved.body.course.preview).toMatchObject({ startSeconds: 30, state: 'not_live' })
    expect(await h.audits(c.courseId)).toHaveLength(1)
    expect(h.calls()).toHaveLength(calls)
    // the course row, and so the clip there is, are as published
    expect((await h.row(c.courseId)).previewStartSeconds).toBeNull()
    expect((await h.publish(c.courseId)).body.course.preview.state).toBe('ready')
    expect((await h.row(c.courseId)).previewSourceStartSeconds).toBe(30)
    expect(h.calls()).toHaveLength(calls + 1)
  })

  it('refuses to make a clip of a course that is not live', async () => {
    const c = await h.ready({ videos: 1 })
    const refused = await h.makeClip(c.courseId)
    expect(refused.status).toBe(409)
    expect(refused.body.error.code).toBe('not_live')
    expect(h.calls()).toHaveLength(0)
  })

  it("makes a teacher's choice with a new key, and repeats ask for nothing", async () => {
    const c = await h.live({ videos: 2 })
    const second = c.videos[1]?.mediaId as string
    const saved = await h.save(c.courseId, { previewMediaId: second, previewStartSeconds: 30 })
    const row = await h.row(c.courseId)
    expect(row.previewKey).not.toBe(c.key)
    expect(row.previewSourceMediaId).toBe(second)
    expect(row.previewSourceStartSeconds).toBe(30)
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect(h.objects(c.courseId)).toEqual([row.previewKey])
    expect(await h.audits(c.courseId)).toHaveLength(1)
    expect((await h.media(second)).previewFetches).toBe(1)
    expect(saved.body.course.preview.state).toBe('ready')

    const calls = h.calls().length
    await h.save(c.courseId, { previewMediaId: second, previewStartSeconds: 30 })
    expect(h.calls()).toHaveLength(calls)
    expect(await h.audits(c.courseId)).toHaveLength(1)
    expect((await h.row(c.courseId)).previewKey).toBe(row.previewKey)
  })

  it('cuts a start past the video to its last allowed start, and refuses one not in steps', async () => {
    const c = await h.ready({ videos: 1 })
    expect((await h.patch(c.courseId, { previewStartSeconds: 35 })).status).toBe(400)
    expect((await h.patch(c.courseId, { previewStartSeconds: 90 })).status).toBe(200)
    expect((await publish(c.courseId)).status).toBe(200)
    expect((await h.row(c.courseId)).previewStartSeconds).toBe(90)
    expect(h.calls().at(-1)?.options.startSeconds).toBe(50)
  })

  it('keeps a draft course setting and makes no clip', async () => {
    const c = await h.course({ videos: 1 })
    const saved = await h.patch(c.courseId, { previewStartSeconds: 20 })
    expect(saved.status).toBe(200)
    expect((await h.row(c.courseId)).previewStartSeconds).toBe(20)
    expect(h.calls()).toHaveLength(0)
    expect(saved.body.course.preview.state).toBe('not_live')
  })

  it('gives no clip for a video item with no file, or a video under 5 seconds', async () => {
    const empty = await h.course({ status: 'live' })
    await t.db
      .insert(s.artefacts)
      .values({ lessonId: empty.lessonA, type: 'video', title: 'No file yet', position: 1 })
    expect(await h.previews.refresh(empty.courseId)).toBe('none')
    expect((await h.preview(empty.courseId)).state).toBe('no_video')

    const short = await h.course({ status: 'live', videos: 1, videoSeconds: 4 })
    expect(await h.previews.refresh(short.courseId)).toBe('none')
    expect((await h.preview(short.courseId)).state).toBe('no_video')
    expect(h.calls()).toHaveLength(0)
  })

  it('counts only a clip the driver returned', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    t.video.previewMode = 'null'
    expect(await h.previews.refresh(c.courseId)).toBe('failed')
    expect((await h.media(c.videos[0]?.mediaId as string)).previewFetches).toBe(0)
  })

  it('keeps the course updated_at when a refresh writes the row', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    const before = (await h.row(c.courseId)).updatedAt
    expect(await h.previews.refresh(c.courseId)).toBe('made')
    const row = await h.row(c.courseId)
    expect(row.previewKey).toBeTruthy()
    expect(row.updatedAt).toEqual(before)
  })
})

describe('the placement in a publication', () => {
  it('stores the clip before the emails, so a failed email leaves the clip', async () => {
    const c = await h.ready({ videos: 1 })
    const spy = vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new Error('mail down'))
    try {
      expect((await publish(c.courseId)).status).toBe(500)
    } finally {
      spy.mockRestore()
    }
    const row = await h.row(c.courseId)
    expect(row.status).toBe('live')
    const audits = await t.db
      .select()
      .from(s.auditLog)
      .where(and(eq(s.auditLog.entityId, c.courseId), eq(s.auditLog.action, 'course.publish')))
    expect(audits).toHaveLength(1)
    expect(row.previewKey).toBeTruthy()
    expect(t.storage.objects.has(row.previewKey as string)).toBe(true)
  })

  it('leaves the preview paragraph out when no clip was made', async () => {
    t.video.previewMode = 'null'
    const c = await h.ready({ videos: 1 })
    expect((await publish(c.courseId)).status).toBe(200)
    const mails = publishedMail(c.title)
    expect(mails.length).toBeGreaterThan(0)
    expect(mails.some((m) => m.text.includes(PREVIEW_PARAGRAPH))).toBe(false)
  })
})

describe('turning the preview off', () => {
  it('clears the key, deletes the file and hides it from the catalog', async () => {
    const c = await h.live()
    await h.save(c.courseId, { previewEnabled: false })
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect(await h.previewUrl(c)).toBeNull()
  })

  it('ignores a stale chosen video in the same request', async () => {
    const c = await h.live({ videos: 2 })
    const second = c.videos[1]?.mediaId as string
    await h.save(c.courseId, { previewMediaId: second, previewStartSeconds: 30 })
    await h.without(c.courseId, 'artefacts', c.videos[1]?.artefactId)
    await h.save(c.courseId, { previewEnabled: false, previewMediaId: second })
    const row = await h.row(c.courseId)
    expect(row.previewEnabled).toBe(false)
    expect(row.previewMediaId).toBe(second)
    expect(row.previewStartSeconds).toBe(30)
  })

  it('ignores everything else in the request', async () => {
    const c = await h.live()
    const notOnCourse = await t.createVideoMedia(profileId)
    await h.save(c.courseId, { previewEnabled: false, previewMediaId: notOnCourse })
    let row = await h.row(c.courseId)
    expect(row.previewKey).toBeNull()
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect(row.previewMediaId).toBeNull()
    expect(row.previewStartSeconds).toBeNull()

    const other = await h.live()
    await h.save(
      other.courseId,
      { previewStartSeconds: 20 },
      { previewEnabled: false, previewMediaId: null, previewStartSeconds: null },
    )
    row = await h.row(other.courseId)
    expect(row.previewEnabled).toBe(false)
    expect(row.previewStartSeconds).toBe(20)
    expect(row.previewKey).toBeNull()
  })

  it('a tab left open cannot turn it back on', async () => {
    const c = await h.live()
    const calls = h.calls().length
    const stale = await h.save(
      c.courseId,
      { previewEnabled: false },
      { previewMediaId: c.videos[0]?.mediaId, previewStartSeconds: 20 },
    )
    const row = await h.row(c.courseId)
    expect(row.previewEnabled).toBe(false)
    expect(row.previewKey).toBeNull()
    expect(h.calls()).toHaveLength(calls)
    expect(stale.body.course.preview.state).toBe('off')
  })

  it('hides the clip when the delete fails, and the next refresh deletes it', async () => {
    const c = await h.live()
    t.storage.failDeleteKeys.add(c.key)
    const off = await h.save(c.courseId, { previewEnabled: false })
    expect(off.body.course.preview.state).toBe('off')
    expect(await h.previewUrl(c)).toBeNull()
    let row = await h.row(c.courseId)
    expect(row.previewKey).toBe(c.key)
    expect(row.previewSourceMediaId).toBeNull()
    expect(t.storage.objects.has(c.key)).toBe(true)

    t.storage.failDeleteKeys.clear()
    expect(await h.previews.refresh(c.courseId)).toBe('cleared')
    row = await h.row(c.courseId)
    expect(row.previewKey).toBeNull()
    expect(t.storage.objects.has(c.key)).toBe(false)
  })
})

describe('checks on a new choice', () => {
  it('answers 404, 400 wrong_kind, 422 and 400 as the design lists', async () => {
    const c = await h.course({ videos: 1 })
    const otherProfile = (await t.createProfile('other@example.com')).profile.id
    const foreign = await t.createVideoMedia(otherProfile)
    expect((await h.patch(c.courseId, { previewMediaId: foreign })).status).toBe(404)

    const [image] = await t.db
      .insert(s.mediaAssets)
      .values({
        profileId,
        kind: 'image',
        provider: 'local',
        status: 'ready',
        filename: 'cover.png',
        mimeType: 'image/png',
      })
      .returning()
    const wrongKind = await h.patch(c.courseId, { previewMediaId: image?.id })
    expect(wrongKind.status).toBe(400)
    expect(wrongKind.body.error.code).toBe('wrong_kind')

    const notOnCourse = await t.createVideoMedia(profileId)
    const refused = await h.patch(c.courseId, { previewMediaId: notOnCourse })
    expect(refused.status).toBe(422)
    expect(refused.body.error.code).toBe('preview_video_not_on_course')

    expect((await h.patch(c.courseId, { previewStartSeconds: -10 })).status).toBe(400)
  })

  it('a choice whose video has left the course falls back, and an empty choice clears it', async () => {
    const c = await h.live({ videos: 2 })
    const [first, second] = c.videos.map((v) => v.mediaId) as [string, string]
    await h.save(c.courseId, { previewMediaId: second, previewStartSeconds: 30 })
    const without = await h.without(c.courseId, 'artefacts', c.videos[1]?.artefactId)
    expect(h.calls().at(-1)).toEqual({
      assetId: first,
      options: expect.objectContaining({ startSeconds: 10 }),
    })
    expect(without.body.course.preview).toMatchObject({ mediaId: second, state: 'ready' })

    const calls = h.calls().length
    await h.save(
      c.courseId,
      // the stale choice, saved as it is, is not refused
      { previewMediaId: second, previewStartSeconds: 30 },
      { previewMediaId: null, previewStartSeconds: null },
    )
    const row = await h.row(c.courseId)
    expect(row.previewMediaId).toBeNull()
    expect(row.previewStartSeconds).toBeNull()
    expect(h.calls()).toHaveLength(calls)
  })
})

describe('the allowance', () => {
  it('stops asking Mux at the allowance and keeps the clip that is stored', async () => {
    const c = await h.live({ videos: 2 })
    const [first, second] = c.videos.map((v) => v.mediaId) as [string, string]
    await h.setFetches(first, COURSE_PREVIEW.maxClipsPerVideo)
    const calls = h.calls().length
    const saved = await h.save(c.courseId, { previewStartSeconds: 20 })
    expect(h.calls()).toHaveLength(calls)
    expect((await h.row(c.courseId)).previewKey).toBe(c.key)
    expect(await h.previewUrl(c)).toBeTruthy()
    const preview = saved.body.course.preview as Preview
    expect(preview.state).toBe('limit')
    expect(preview.videos.find((v) => v.mediaId === first)?.changesLeft).toBe(0)

    await h.save(c.courseId, { previewMediaId: second })
    expect((await h.row(c.courseId)).previewSourceMediaId).toBe(second)

    const other = await h.live({ videos: 2 })
    await h.setFetches(other.videos[0]?.mediaId as string, COURSE_PREVIEW.maxClipsPerVideo)
    await h.save(other.courseId, { previewEnabled: false })
    expect((await h.row(other.courseId)).previewKey).toBeNull()
    expect(t.storage.objects.has(other.key)).toBe(false)
  })
})

describe('a draft that changes the clip video', () => {
  it('keeps the clip until the draft is published, then makes one from the next video', async () => {
    const c = await h.live({ videos: 2 })
    await h.unpublish(c.courseId)
    const removed = await t.api(
      'DELETE',
      h.teach(`/artefacts/${await h.copyOf(c.videos[0]?.artefactId as string)}`),
      // a writer edits a draft like anyone else on the profile
      { token: writer },
    )
    expect(removed.status).toBe(200)
    // the draft's own videos are the ones to choose from
    const preview = removed.body.course.preview as Preview
    expect(preview.videos.map((v) => v.mediaId)).toEqual([c.videos[1]?.mediaId])
    expect(preview.state).toBe('not_live')
    expect((await h.row(c.courseId)).previewKey).toBe(c.key)
    expect(t.storage.objects.has(c.key)).toBe(true)

    expect((await h.publish(c.courseId)).status).toBe(200)
    expect(t.storage.objects.has(c.key)).toBe(false)
    const row = await h.row(c.courseId)
    expect(row.previewSourceMediaId).toBe(c.videos[1]?.mediaId)
    expect(t.storage.objects.has(row.previewKey as string)).toBe(true)
  })

  it('does the same when the lesson goes, and when the file is swapped or emptied', async () => {
    const lesson = await h.live({ videos: 2 })
    await h.without(lesson.courseId, 'lessons', lesson.lessonA)
    expect(t.storage.objects.has(lesson.key)).toBe(false)
    expect((await h.row(lesson.courseId)).previewSourceMediaId).toBe(lesson.videos[1]?.mediaId)

    const swapped = await h.live({ videos: 2 })
    const another = await t.createVideoMedia(profileId)
    await h.change(swapped.courseId, async () => {
      const id = await h.copyOf(swapped.videos[0]?.artefactId as string)
      const swap = await t.api('PATCH', h.teach(`/artefacts/${id}`), {
        token: owner,
        body: { mediaAssetId: another },
      })
      expect(swap.status).toBe(200)
    })
    expect(t.storage.objects.has(swapped.key)).toBe(false)
    expect((await h.row(swapped.courseId)).previewSourceMediaId).toBe(another)
  })

  it('leaves no clip when the only video goes', async () => {
    const c = await h.live()
    const published = await h.without(c.courseId, 'artefacts', c.videos[0]?.artefactId)
    expect(h.objects(c.courseId)).toEqual([])
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    expect(published.body.course.preview.state).toBe('no_video')
  })

  it('still deletes the clip when the new one cannot be made', async () => {
    const failing = await h.live({ videos: 2 })
    t.video.previewMode = 'null'
    await h.without(failing.courseId, 'artefacts', failing.videos[0]?.artefactId)
    expect(t.storage.objects.has(failing.key)).toBe(false)
    expect(await h.previewUrl(failing)).toBeNull()

    // The next video has no clip changes left.
    t.video.previewMode = 'ok'
    const spent = await h.live({ videos: 2 })
    await h.setFetches(spent.videos[1]?.mediaId as string, COURSE_PREVIEW.maxClipsPerVideo)
    await h.without(spent.courseId, 'artefacts', spent.videos[0]?.artefactId)
    expect(t.storage.objects.has(spent.key)).toBe(false)
    expect(await h.previewUrl(spent)).toBeNull()
  })

  it('keeps the clip through other edits, and through a round trip with none', async () => {
    const c = await h.live()
    const url = await h.previewUrl(c)
    await h.unpublish(c.courseId)
    // not listed, so no card shows the clip; the file waits for the next publication
    expect(await h.previewUrl(c)).toBeUndefined()
    expect(t.storage.objects.has(c.key)).toBe(true)
    const renamed = await t.api(
      'PATCH',
      h.teach(`/artefacts/${await h.copyOf(c.videos[0]?.artefactId as string)}`),
      { token: owner, body: { title: 'Renamed video' } },
    )
    expect(renamed.status).toBe(200)
    await h.publish(c.courseId)
    expect((await h.row(c.courseId)).previewKey).toBe(c.key)
    expect(await h.previewUrl(c)).toBe(url)
  })

  it('hides the clip when the delete fails, and the next refresh deletes it', async () => {
    const c = await h.live({ videos: 2 })
    t.storage.failDeleteKeys.add(c.key)
    await h.without(c.courseId, 'artefacts', c.videos[0]?.artefactId)
    expect(await h.previewUrl(c)).toBeNull()
    let row = await h.row(c.courseId)
    expect(row.previewKey).toBe(c.key)
    expect(row.previewSourceMediaId).toBeNull()
    expect(t.storage.objects.has(c.key)).toBe(true)

    t.storage.failDeleteKeys.clear()
    await h.previews.refresh(c.courseId)
    row = await h.row(c.courseId)
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect(row.previewKey).not.toBe(c.key)
  })
})

describe('archiving', () => {
  it('deletes the public clip, and a restored course gets one when it is published', async () => {
    const c = await h.live()
    expect((await h.archive(c.courseId)).status).toBe(200)
    expect(h.objects(c.courseId)).toEqual([])
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    await h.restore(c.courseId)
    expect((await h.publish(c.courseId)).body.course.preview.state).toBe('ready')
    expect(h.objects(c.courseId)).toHaveLength(1)
  })
})

describe('refresh', () => {
  it('retires a clip whose video is no longer on the course, before a failed fetch', async () => {
    const c = await h.live()
    const elsewhere = await t.createVideoMedia(profileId)
    await t.db
      .update(s.courses)
      .set({ previewSourceMediaId: elsewhere })
      .where(eq(s.courses.id, c.courseId))
    t.video.previewMode = 'null'
    expect(await h.previews.refresh(c.courseId)).toBe('failed')
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect((await h.row(c.courseId)).previewKey).toBeNull()
  })

  it('discards its clip when the video is removed while Mux answers', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    t.video.onPreview = async () => {
      await t.db.delete(s.artefacts).where(eq(s.artefacts.id, c.videos[0]?.artefactId as string))
    }
    expect(await h.previews.refresh(c.courseId)).toBe('unchanged')
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    expect(h.objects(c.courseId)).toEqual([])
  })

  it('discards its clip when the setting changes while Mux answers', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    t.video.onPreview = async () => {
      await t.db
        .update(s.courses)
        .set({ previewEnabled: false })
        .where(eq(s.courses.id, c.courseId))
    }
    expect(await h.previews.refresh(c.courseId)).toBe('unchanged')
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    expect(h.objects(c.courseId)).toEqual([])
  })

  it('leaves one file when two refreshes run together', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    const outcomes = await Promise.all([
      h.previews.refresh(c.courseId),
      h.previews.refresh(c.courseId),
    ])
    expect(outcomes.sort()).toEqual(['made', 'unchanged'])
    const objects = h.objects(c.courseId)
    expect(objects).toHaveLength(1)
    expect((await h.row(c.courseId)).previewKey).toBe(objects[0])
  })

  it('keeps the old clip when deleting it fails during a replacement, and retries later', async () => {
    const c = await h.live()
    t.storage.failDeleteKeys.add(c.key)
    const saved = await h.save(c.courseId, { previewStartSeconds: 30 })
    expect(h.objects(c.courseId)).toEqual([c.key])
    let row = await h.row(c.courseId)
    expect(row.previewKey).toBe(c.key)
    expect(row.previewSourceMediaId).toBeNull()
    expect(await h.previewUrl(c)).toBeNull()
    expect(saved.body.course.preview.state).toBe('pending')

    t.storage.failDeleteKeys.clear()
    const made = await h.makeClip(c.courseId)
    expect(made.body.course.preview.state).toBe('ready')
    row = await h.row(c.courseId)
    expect(t.storage.objects.has(c.key)).toBe(false)
    expect(h.objects(c.courseId)).toEqual([row.previewKey])
    expect(row.previewSourceStartSeconds).toBe(30)
  })
})

describe('the catalog', () => {
  it('gives a plain address, the same with and without a session', async () => {
    const c = await h.live()
    const url = await h.previewUrl(c)
    expect(url).toBe(await t.storage.getUrl(c.key))
    expect(url).not.toContain('?')
    const learner = (await t.signIn('learner@example.com')).token as string
    expect(await h.previewUrl(c, learner)).toBe(url)
  })

  it('does not show a key with no source', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    await t.db
      .update(s.courses)
      .set({ previewKey: `public/previews/${c.courseId}/leftover.webp` })
      .where(eq(s.courses.id, c.courseId))
    expect(await h.previewUrl(c)).toBeNull()
  })

  it('leaves a leftover out of the count', async () => {
    const before = await h.previews.count()
    const c = await h.course({ status: 'live', videos: 1 })
    await t.db
      .update(s.courses)
      .set({ previewKey: `public/previews/${c.courseId}/leftover.webp` })
      .where(eq(s.courses.id, c.courseId))
    expect(await h.previews.count()).toEqual({ live: before.live + 1, withClip: before.withClip })
  })
})

describe('check', () => {
  it('asks for one clip, stores nothing and counts it', async () => {
    const c = await h.course({ status: 'live', videos: 1 })
    const mediaId = c.videos[0]?.mediaId as string
    const stored = t.storage.objects.size
    const result = await h.previews.check(mediaId)
    expect(result).toMatchObject({ ok: true, bytes: 8, mimeType: 'image/webp' })
    expect(t.storage.objects.size).toBe(stored)
    expect((await h.row(c.courseId)).previewKey).toBeNull()
    expect((await h.media(mediaId)).previewFetches).toBe(1)
  })

  it('is not stopped at the allowance', async () => {
    const mediaId = await t.createVideoMedia(profileId, {
      previewFetches: COURSE_PREVIEW.maxClipsPerVideo,
    })
    expect((await h.previews.check(mediaId)).ok).toBe(true)
    expect(h.calls()).toHaveLength(1)
    const fetches = (await h.media(mediaId)).previewFetches
    expect(fetches).toBe(COURSE_PREVIEW.maxClipsPerVideo + 1)
    expect(previewChangesLeft(fetches)).toBe(0)
  })

  it('reports ok: false for an image', async () => {
    const [image] = await t.db
      .insert(s.mediaAssets)
      .values({
        profileId,
        kind: 'image',
        provider: 'local',
        status: 'ready',
        filename: 'still.png',
        mimeType: 'image/png',
      })
      .returning()
    expect((await h.previews.check(image?.id as string)).ok).toBe(false)
    expect(h.calls()).toHaveLength(0)
  })
})

describe('with COURSE_PREVIEWS off', () => {
  let p: TestApp
  let pOwner: string
  let ph: ReturnType<typeof bind>
  /** The same database and drivers with previews switched on. */
  let on: CoursePreviewService

  beforeAll(async () => {
    p = await createTestApp({ COURSE_PREVIEWS: 'false' })
    const id = (await p.createProfile('paused@example.com', { payable: true })).profile.id
    pOwner = (await p.signIn('paused@example.com', 'teach')).token as string
    ph = bind(p, id, pOwner)
    on = new CoursePreviewService({ ...p.deps, env: { ...p.deps.env, COURSE_PREVIEWS: true } })
  })
  afterAll(async () => {
    await p.close()
  })
  beforeEach(() => reset(p))

  /** A live course with a clip made while previews were on. */
  async function pausedWithClip(videos: 1 | 2 = 1) {
    const c = await ph.course({ status: 'live', videos })
    await p.makePublishable(c)
    expect(await on.refresh(c.courseId)).toBe('made')
    return { ...c, key: (await ph.row(c.courseId)).previewKey as string }
  }

  it('publishing makes no clip, and a stored key gives no address', async () => {
    const c = await ph.ready({ videos: 1 })
    const published = await p.api('POST', ph.teach(`/courses/${c.courseId}/publish`), {
      token: pOwner,
    })
    expect(published.status).toBe(200)
    expect(p.video.previewCalls).toHaveLength(0)
    expect((await ph.preview(c.courseId)).state).toBe('paused')

    const direct = await ph.course({ status: 'live', videos: 1 })
    await p.db
      .update(s.courses)
      .set({
        previewKey: `public/previews/${direct.courseId}/x.webp`,
        previewSourceMediaId: direct.videos[0]?.mediaId,
        previewSourceStartSeconds: 10,
      })
      .where(eq(s.courses.id, direct.courseId))
    expect(await ph.previewUrl(direct)).toBeNull()
  })

  it('keeps a stored clip through the pause, and shows it again when switched on', async () => {
    const c = await pausedWithClip()
    expect(await ph.previews.refresh(c.courseId)).toBe('paused')
    expect((await ph.row(c.courseId)).previewKey).toBe(c.key)
    const served = await p.app.request(`/api/files/${c.key}`)
    expect(served.status).toBe(200)
    expect(await ph.previewUrl(c)).toBeNull()

    const switchedOn = createApp({ ...p.deps, env: { ...p.deps.env, COURSE_PREVIEWS: true } })
    const course = await p.db.query.courses.findFirst({
      where: { id: c.courseId },
      with: { profile: true },
    })
    const list = await switchedOn.request(`/api/catalog/courses?q=${encodeURIComponent(c.title)}`, {
      headers: { [SITE_HEADER]: course?.profile.siteSlug as string },
    })
    const body = (await list.json()) as { items: Array<{ id: string; previewUrl: string | null }> }
    expect(body.items.find((i) => i.id === c.courseId)?.previewUrl).toBe(
      await p.storage.getUrl(c.key),
    )
  })

  it('still deletes the clip when the preview is turned off', async () => {
    const c = await pausedWithClip()
    await ph.save(c.courseId, { previewEnabled: false })
    expect((await ph.row(c.courseId)).previewKey).toBeNull()
    expect(p.storage.objects.has(c.key)).toBe(false)
  })

  it('still deletes the clip when a draft without its video is published', async () => {
    const c = await pausedWithClip(2)
    await ph.without(c.courseId, 'artefacts', c.videos[0]?.artefactId)
    expect(p.storage.objects.has(c.key)).toBe(false)
    expect(await ph.previewUrl(c)).toBeNull()
  })

  it('cleans up a leftover before it stops', async () => {
    const c = await pausedWithClip()
    await p.db
      .update(s.courses)
      .set({ previewSourceMediaId: null, previewSourceStartSeconds: null })
      .where(eq(s.courses.id, c.courseId))
    expect(await ph.previews.refresh(c.courseId)).toBe('paused')
    expect((await ph.row(c.courseId)).previewKey).toBeNull()
    expect(p.storage.objects.has(c.key)).toBe(false)
  })
})

describe('backfill and count', () => {
  it('makes the missing clips, leaves the rest, and counts them', async () => {
    const b = await createTestApp()
    try {
      const id = (await b.createProfile('backfill@example.com')).profile.id
      const bh = bind(b, id, '')
      await bh.course({ status: 'live', videos: 1 })
      await bh.course({ status: 'live', videos: 1 })
      await bh.live()
      await bh.course({ videos: 1 })
      const calls = b.video.previewCalls.length

      const first = await bh.previews.backfill()
      expect(first).toMatchObject({ made: 2, unchanged: 1, not_live: 0, failed: 0 })
      expect(b.video.previewCalls.length).toBe(calls + 2)
      expect(await bh.previews.count()).toEqual({ live: 3, withClip: 3 })

      const second = await bh.previews.backfill()
      expect(second).toMatchObject({ made: 0, unchanged: 3 })
      expect(b.video.previewCalls.length).toBe(calls + 2)
    } finally {
      await b.close()
    }
  })
})
