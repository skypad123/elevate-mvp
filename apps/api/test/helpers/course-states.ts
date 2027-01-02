import type { TestApp } from './test-app'

/**
 * The moves of a course, and editing one that was published: start its draft, edit that, publish
 * it (ADR 023, ADR 025). `token` is a session of someone who may publish on the profile.
 */
export function courseStates(t: TestApp, profileId: string, token: string) {
  const teach = (path: string) => `/api/teach/profiles/${profileId}${path}`
  const move =
    (name: 'publish' | 'draft' | 'hold' | 'resume' | 'archive' | 'restore') =>
    (courseId: string, as = token) =>
      t.api('POST', teach(`/courses/${courseId}/${name}`), { token: as })
  const states = {
    teach,
    publish: move('publish'),
    draft: move('draft'),
    hold: move('hold'),
    resume: move('resume'),
    archive: move('archive'),
    restore: move('restore'),
    /** The draft copy's row that stands for a published lesson or artefact. */
    async copyOf(publishedId: string): Promise<string> {
      const where = { sourceId: publishedId, changeSetId: { isNotNull: true as const } }
      const row =
        (await t.db.query.lessons.findFirst({ where })) ??
        (await t.db.query.artefacts.findFirst({ where }))
      if (!row) throw new Error(`${publishedId} has no copy`)
      return row.id
    },
    /** Puts the course on hold and starts a draft of it. */
    async holdWithDraft(courseId: string) {
      const held = await states.hold(courseId)
      if (held.status !== 200) throw new Error(`hold answered ${held.status}`)
      return states.draft(courseId)
    },
    /** Starts a draft, runs the edits, and publishes it. Answers the publication. */
    async change(courseId: string, edits: () => Promise<unknown>) {
      const started = await states.draft(courseId)
      if (started.status !== 200) throw new Error(`draft answered ${started.status}`)
      await edits()
      const published = await states.publish(courseId)
      if (published.status !== 200)
        throw new Error(`publish answered ${published.status}: ${JSON.stringify(published.body)}`)
      return published
    },
  }
  return states
}
