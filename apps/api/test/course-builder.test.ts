import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

let t: TestApp
let teacher: string
let profileId: string
let agent: string
let courseId: string
let lessonA: string
let lessonB: string
let lessonC: string

beforeAll(async () => {
  t = await createTestApp()
  const { profile } = await t.createProfile('builder@example.com', { displayName: 'Builder' })
  profileId = profile.id
  teacher = (await t.signIn('builder@example.com', 'teach')).token as string
  await t.grantRole('reviewer@example.com', 'support_agent')
  agent = (await t.signIn('reviewer@example.com', 'support')).token as string
})
afterAll(async () => {
  await t.close()
})

/** Every Teach route for this teacher sits under their profile. */
const teach = (path: string) => `/api/teach/profiles/${profileId}${path}`
const course = () => t.api('GET', teach(`/courses/${courseId}`), { token: teacher })

describe('course builder', () => {
  it('creates a draft course with a unique slug', async () => {
    const a = await t.api('POST', teach('/courses'), {
      token: teacher,
      body: { title: 'Sourdough from Scratch', category: 'food-drink' },
    })
    expect(a.status).toBe(200)
    expect(a.body.course.slug).toBe('sourdough-from-scratch')
    expect(a.body.course.status).toBe('draft')
    courseId = a.body.course.id
    const b = await t.api('POST', teach('/courses'), {
      token: teacher,
      body: { title: 'Sourdough from Scratch', category: 'food-drink' },
    })
    expect(b.body.course.slug).toBe('sourdough-from-scratch-2')
    const list = await t.api('GET', teach('/courses'), { token: teacher })
    expect(list.body.items).toHaveLength(2)
    expect(
      (
        await t.api('POST', teach('/courses'), {
          token: teacher,
          body: { title: 'x', category: 'nope' },
        })
      ).status,
    ).toBe(400)
  })

  it('builds lessons and artefacts, reorders, and sets a valid prerequisite graph', async () => {
    for (const title of ['Starter', 'Mixing', 'Baking']) {
      const r = await t.api('POST', teach(`/courses/${courseId}/lessons`), {
        token: teacher,
        body: { title },
      })
      expect(r.status).toBe(200)
    }
    let view = (await course()).body.course
    ;[lessonA, lessonB, lessonC] = view.lessons.map((l: { id: string }) => l.id)
    expect(view.lessons.map((l: { position: number }) => l.position)).toEqual([0, 1, 2])

    const reordered = await t.api('PUT', teach(`/courses/${courseId}/lessons/order`), {
      token: teacher,
      body: { ids: [lessonC, lessonA, lessonB] },
    })
    expect(reordered.body.course.lessons.map((l: { title: string }) => l.title)).toEqual([
      'Baking',
      'Starter',
      'Mixing',
    ])
    await t.api('PUT', teach(`/courses/${courseId}/lessons/order`), {
      token: teacher,
      body: { ids: [lessonA, lessonB, lessonC] },
    })
    expect(
      (
        await t.api('PUT', teach(`/courses/${courseId}/lessons/order`), {
          token: teacher,
          body: { ids: [lessonA, lessonB] },
        })
      ).status,
    ).toBe(400)

    const text = await t.api('POST', teach(`/lessons/${lessonA}/artefacts`), {
      token: teacher,
      body: { type: 'text', title: 'Why starters work' },
    })
    const artefactId = text.body.course.lessons[0].artefacts[0].id
    const content = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Wild yeast and bacteria.' }] },
      ],
    }
    const saved = await t.api('PATCH', teach(`/artefacts/${artefactId}`), {
      token: teacher,
      body: { contentJson: content },
    })
    expect(saved.body.course.lessons[0].artefacts[0].contentJson.content[0].content[0].text).toBe(
      'Wild yeast and bacteria.',
    )
    expect(
      (
        await t.api('PATCH', teach(`/artefacts/${artefactId}`), {
          token: teacher,
          body: { contentJson: { type: 'doc', content: [{ type: 'table' }] } },
        })
      ).status,
    ).toBe(400)

    const quiz = await t.api('POST', teach(`/lessons/${lessonC}/artefacts`), {
      token: teacher,
      body: { type: 'quiz', title: 'Final check' },
    })
    const quizArtefactId = quiz.body.course.lessons[2].artefacts[0].id
    // an unfinished quiz is saved, and keeps the course from being published (ADR 022)
    const unfinished = await t.api('PUT', teach(`/artefacts/${quizArtefactId}/quiz`), {
      token: teacher,
      body: {
        passMarkPercent: 70,
        questions: [
          {
            id: 'q1',
            prompt: 'x',
            options: [
              { id: 'a', text: 'a', correct: true },
              { id: 'b', text: 'b', correct: true },
            ],
          },
        ],
      },
    })
    expect(unfinished.status).toBe(200)
    const problems = (body: { course: { checklist: { problems: Array<{ code: string }> } } }) =>
      body.course.checklist.problems.map((p) => p.code)
    expect(problems(unfinished.body)).toContain('incomplete_quiz')
    const good = await t.api('PUT', teach(`/artefacts/${quizArtefactId}/quiz`), {
      token: teacher,
      body: {
        passMarkPercent: 70,
        questions: [
          {
            id: 'q1',
            prompt: 'Which organism leavens sourdough?',
            options: [
              { id: 'a', text: 'Wild yeast', correct: true },
              { id: 'b', text: 'Baking powder', correct: false },
            ],
          },
        ],
      },
    })
    expect(good.status).toBe(200)
    expect(good.body.course.lessons[2].artefacts[0].quiz.questions).toHaveLength(1)
    expect(problems(good.body)).not.toContain('incomplete_quiz')

    // Baking requires Mixing, Mixing requires Starter
    expect(
      (
        await t.api('PUT', teach(`/lessons/${lessonB}/prerequisites`), {
          token: teacher,
          body: { prerequisiteIds: [lessonA] },
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await t.api('PUT', teach(`/lessons/${lessonC}/prerequisites`), {
          token: teacher,
          body: { prerequisiteIds: [lessonB] },
        })
      ).status,
    ).toBe(200)
    // Starter requiring Baking would close a loop
    const cycle = await t.api('PUT', teach(`/lessons/${lessonA}/prerequisites`), {
      token: teacher,
      body: { prerequisiteIds: [lessonC] },
    })
    expect(cycle.status).toBe(422)
    expect(cycle.body.error.code).toBe('prerequisite_cycle')
    view = (await course()).body.course
    expect(view.lessons[2].prerequisiteIds).toEqual([lessonB])
  })

  it('refuses to publish until the checklist passes, then puts the course live at once', async () => {
    const early = await t.api('POST', teach(`/courses/${courseId}/publish`), { token: teacher })
    expect(early.status).toBe(422)
    const codes = early.body.error.details.map((p: { code: string }) => p.code)
    expect(codes).toEqual(
      expect.arrayContaining(['summary', 'description', 'thumbnail', 'stripe', 'empty_lesson']),
    )

    // fix: summary, description, price, thumbnail, content for lesson B, stripe enabled
    const upload = await t.api('POST', '/api/media/uploads', {
      token: teacher,
      // course media is uploaded to the profile, as the builder does
      body: {
        kind: 'image',
        filename: 'cover.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        profileId,
      },
    })
    const row = await t.db.query.mediaAssets.findFirst({
      where: { id: upload.body.asset.id },
    })
    await t.storage.put(row?.storageKey as string, new Uint8Array([1]), 'image/png')
    await t.api('POST', `/api/media/assets/${upload.body.asset.id}/complete`, { token: teacher })
    const patched = await t.api('PATCH', teach(`/courses/${courseId}`), {
      token: teacher,
      body: {
        summary:
          'Build a starter, mix and fold, and bake a loaf with a real ear in a humid kitchen.',
        descriptionJson: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'A full description of the course.' }],
            },
          ],
        },
        thumbnailMediaId: upload.body.asset.id,
      },
    })
    expect(patched.status).toBe(200)
    expect(patched.body.course.thumbnail.url).toContain('/api/files/public/')
    // price is set through its own route, and the general update ignores it
    const ignored = await t.api('PATCH', teach(`/courses/${courseId}`), {
      token: teacher,
      body: { priceCents: 100 },
    })
    expect(ignored.body.course.priceCents).toBe(0)
    const priced = await t.api('PUT', teach(`/courses/${courseId}/price`), {
      token: teacher,
      body: { priceCents: 8900 },
    })
    expect(priced.status).toBe(200)
    expect(priced.body.course.priceCents).toBe(8900)
    const textB = await t.api('POST', teach(`/lessons/${lessonB}/artefacts`), {
      token: teacher,
      body: { type: 'text', title: 'Folding' },
    })
    const bId = textB.body.course.lessons[1].artefacts[0].id
    await t.api('PATCH', teach(`/artefacts/${bId}`), {
      token: teacher,
      body: {
        contentJson: {
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Four sets of folds.' }] },
          ],
        },
      },
    })
    await t.makePayable(profileId)

    const ready = (await course()).body.course
    expect(ready.checklist.ok).toBe(true)
    // what the course page on the site answers before and after
    const site = async () => {
      const row = await t.db.query.profiles.findFirst({ where: { id: profileId } })
      const path = `/api/catalog/courses/${ready.slug}`
      return (await t.api('GET', path, { site: row?.siteSlug as string })).status
    }
    expect(await site()).toBe(404)
    const published = await t.api('POST', teach(`/courses/${courseId}/publish`), { token: teacher })
    expect(published.status).toBe(200)
    expect(published.body.course.status).toBe('live')
    expect(published.body.course.publishedAt).toBeTruthy()
    expect(await site()).toBe(200)
    expect(t.mailer.last()?.subject).toContain('is live')
    const audit = await t.db.query.auditLog.findMany({ where: { entityId: courseId } })
    expect(audit.map((a) => a.action)).toContain('course.publish')

    // a second press changes nothing and sends nothing
    const mails = t.mailer.sent.length
    const again = await t.api('POST', teach(`/courses/${courseId}/publish`), { token: teacher })
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('already_live')
    expect(t.mailer.sent).toHaveLength(mails)
    // a live course can be neither edited nor deleted (`course-states.test.ts` has the rest)
    const renamed = await t.api('PATCH', teach(`/courses/${courseId}`), {
      token: teacher,
      body: { title: 'Sourdough from Scratch, Second Pass' },
    })
    expect(renamed.status).toBe(409)
    expect((await t.api('DELETE', teach(`/courses/${courseId}`), { token: teacher })).status).toBe(
      409,
    )
  })

  it('lets Support read the course, and gives it nothing to approve', async () => {
    const preview = await t.api('GET', `/api/support/courses/${courseId}`, { token: agent })
    expect(preview.body.course.lessons).toHaveLength(3)
    expect(preview.body.course.profile).toMatchObject({
      id: profileId,
      ownerEmail: 'builder@example.com',
      payable: true,
    })

    expect(
      (await t.api('GET', `/api/support/courses/${courseId}`, { token: teacher })).status,
    ).toBe(403)
    for (const path of [
      `/courses/${courseId}/approve`,
      `/courses/${courseId}/reject`,
      `/profiles/${profileId}/approve`,
      `/profiles/${profileId}/reject`,
    ])
      expect((await t.api('POST', `/api/support${path}`, { token: agent, body: {} })).status).toBe(
        404,
      )
  })
})
