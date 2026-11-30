import { ANALYTICS_EVENTS } from '@elevate/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { certificateClass, certificateLearner } from './helpers/class-certificates'
import { seatPath } from './helpers/class-learning'
import { HOUR } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Support's analytics and learning through a seat (docs/designs/scheduled-classes-materials.md,
 * "Learning through a seat"): the drop-off query leaves a seat's `lesson_started` events out, and
 * a self-paced start of the same lesson still counts.
 */
let t: TestApp

beforeEach(async () => {
  t = await createTestApp()
})
afterEach(async () => {
  await t.close()
})

describe('class analytics', () => {
  it('leaves a seat’s lesson starts out of the drop-off and counts a self-paced one', async () => {
    const fixture = await certificateClass(t, { days: [0] })
    const learner = await certificateLearner(t, fixture)
    // The block has started, so its set is open.
    t.advanceClock(HOUR)
    await t.grantRole('agent@example.com', 'support_agent')
    const agent = (await t.signIn('agent@example.com', 'support')).token as string
    const selfPacedEmail = 'self-paced@example.com'
    const selfPaced = await t.enrol(selfPacedEmail, fixture.courseId)
    const selfPacedToken = await t.learnerToken(selfPacedEmail)

    const summary = async () => {
      const res = await t.api('GET', '/api/support/analytics', { token: agent })
      expect(res.status).toBe(200)
      return res.body.analytics
    }

    expect((await summary()).dropOff.lessons).toEqual([])

    const written = await t.api(
      'POST',
      seatPath(learner.enrollmentId, `/artefacts/${fixture.textArtefactId}/progress`),
      { token: learner.token, body: { status: 'in_progress' } },
    )
    expect(written.status).toBe(200)
    const started = await t.db.query.analyticsEvents.findMany({
      where: { name: ANALYTICS_EVENTS.lessonStarted },
    })
    expect(started).toHaveLength(1)
    expect(started[0]?.properties).toMatchObject({ classId: fixture.classId })

    expect((await summary()).dropOff.lessons).toEqual([])

    const selfPacedWrite = await t.api(
      'POST',
      `/api/me/enrollments/${selfPaced.id}/artefacts/${fixture.textArtefactId}/progress`,
      { token: selfPacedToken, body: { status: 'in_progress' } },
    )
    expect(selfPacedWrite.status).toBe(200)

    expect((await summary()).dropOff.lessons).toEqual([{ position: 0, starts: 1 }])
  })
})
