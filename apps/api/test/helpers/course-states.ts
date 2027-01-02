import type { TestApp } from './test-app'

/**
 * Editing a course that was published: unpublish it, edit its draft copy, publish it again
 * (ADR 021). `token` is a session of someone who may publish on the profile.
 */
export function courseStates(t: TestApp, profileId: string, token: string) {
  const teach = (path: string) => `/api/teach/profiles/${profileId}${path}`
  const move =
    (name: 'publish' | 'unpublish' | 'archive' | 'restore') =>
    (courseId: string, as = token) =>
      t.api('POST', teach(`/courses/${courseId}/${name}`), { token: as })
  const states = {
    teach,
    publish: move('publish'),
    unpublish: move('unpublish'),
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
    /** Unpublishes the course, runs the edits, and publishes it. Answers the publication. */
    async change(courseId: string, edits: () => Promise<unknown>) {
      const taken = await states.unpublish(courseId)
      if (taken.status !== 200) throw new Error(`unpublish answered ${taken.status}`)
      await edits()
      const published = await states.publish(courseId)
      if (published.status !== 200)
        throw new Error(`publish answered ${published.status}: ${JSON.stringify(published.body)}`)
      return published
    },
  }
  return states
}
