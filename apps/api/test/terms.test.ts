import { createHash } from 'node:crypto'
import {
  ORGANISATION_TERMS_HASHES,
  ORGANISATION_TERMS_VERSION,
  ORGANISATION_TERMS_VERSIONS,
  type ProfileView,
  supportedLocales,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { organisationTerms } from '@elevate/i18n'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

let t: TestApp
beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

let n = 0
/** An organisation whose owner has not accepted, and a way to call its routes as someone. */
async function unaccepted() {
  const email = `terms-${++n}@example.com`
  const { profile } = await t.createProfile(email, { terms: false })
  const base = `/api/teach/profiles/${profile.id}`
  const token = async (who = email) => (await t.signIn(who, 'teach')).token as string
  return { email, profileId: profile.id, base, token }
}

const rows = (profileId: string) => t.db.query.termsAcceptances.findMany({ where: { profileId } })

describe('the organisation terms', () => {
  it('closes the organisation until the owner accepts, once', async () => {
    const f = await unaccepted()
    const token = await f.token()
    const before = await t.api('GET', `${f.base}/courses`, { token })
    expect([before.status, before.body.error.code]).toEqual([403, 'terms_required'])
    const view = await t.api<{ profile: ProfileView }>('GET', `${f.base}/profile`, { token })
    expect(view.body.profile.terms).toEqual({ version: ORGANISATION_TERMS_VERSION, accepted: null })

    const accept = () => t.api('POST', `${f.base}/terms/accept`, { token, body: TERMS })
    expect((await accept()).status).toBe(200)
    expect((await accept()).status).toBe(200)
    expect((await t.api('GET', `${f.base}/courses`, { token })).status).toBe(200)
    expect(await rows(f.profileId)).toMatchObject([
      {
        version: ORGANISATION_TERMS_VERSION,
        locale: 'en',
        contentHash: ORGANISATION_TERMS_HASHES[ORGANISATION_TERMS_VERSION].en,
      },
    ])
    expect(
      await t.db.$count(s.auditLog, sql`action = 'terms.accept' and profile_id = ${f.profileId}`),
    ).toBe(1)
  })

  it('asks again of an organisation that accepted an earlier version', async () => {
    const f = await unaccepted()
    const token = await f.token()
    await t.db.insert(s.termsAcceptances).values({
      profileId: f.profileId,
      version: '2027-01',
      locale: 'en',
      contentHash: ORGANISATION_TERMS_HASHES['2027-01'].en,
      acceptedAt: new Date('2027-01-02T00:00:00Z'),
    })
    const before = await t.api('GET', `${f.base}/courses`, { token })
    expect([before.status, before.body.error.code]).toEqual([403, 'terms_required'])
    await t.api('POST', `${f.base}/terms/accept`, { token, body: TERMS })
    expect((await t.api('GET', `${f.base}/courses`, { token })).status).toBe(200)
    expect(await rows(f.profileId)).toHaveLength(2)
  })

  it('refuses a version that is not the current one', async () => {
    const f = await unaccepted()
    const res = await t.api('POST', `${f.base}/terms/accept`, {
      token: await f.token(),
      body: { ...TERMS, termsVersion: '2025-01' },
    })
    expect([res.status, res.body.error.code]).toEqual([422, 'terms_version'])
    expect(await rows(f.profileId)).toEqual([])
  })

  it('is the owner’s to accept: a superadmin and staff are refused, and kept out until then', async () => {
    const f = await unaccepted()
    await t.addMember(f.profileId, 'terms-superadmin@example.com', 'superadmin')
    await t.grantRole('terms-staff@example.com', 'super_admin')
    for (const who of ['terms-superadmin@example.com', 'terms-staff@example.com']) {
      const token = await f.token(who)
      const accept = await t.api('POST', `${f.base}/terms/accept`, { token, body: TERMS })
      expect(accept.status, who).toBe(403)
      const read = await t.api('GET', `${f.base}/members`, { token })
      expect(read.body.error.code, who).toBe('terms_required')
    }
  })

  it('leaves learners and the way to stop selling alone while the organisation is closed', async () => {
    const email = `terms-${++n}@example.com`
    const { profile } = await t.createProfile(email, { payable: true, terms: false })
    const course = await t.createCourse(profile.id, { status: 'live', priceCents: 50_000 })
    const day = 24 * 60 * 60 * 1000
    const { classId } = await t.createClass(profile.id, course.courseId, {
      blocks: [{ startMs: day, endMs: day + 60 * 60 * 1000 }],
    })
    await t.optIn(profile.id)
    const learner = await t.learnerToken('terms-learner@example.com')
    const checkout = () => t.api('GET', `/api/checkout/classes/${classId}`, { token: learner })
    expect((await checkout()).status).toBe(200)

    const token = (await t.signIn(email, 'teach')).token as string
    const left = await t.api('POST', `/api/teach/profiles/${profile.id}/class-sales/leave`, {
      token,
    })
    expect(left.status).toBe(200)
    expect(left.body.classSales.leaveRequestedAt).not.toBeNull()
    expect((await checkout()).body.error.details.reason).toBe('profile_leaving')
    const start = await t.api('POST', `/api/teach/profiles/${profile.id}/class-sales/start`, {
      token,
    })
    expect(start.body.error.code).toBe('terms_required')
  })

  it('refuses a course upload for the organisation', async () => {
    const f = await unaccepted()
    const res = await t.api('POST', '/api/media/uploads', {
      token: await f.token(),
      body: {
        kind: 'document',
        filename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 100,
        profileId: f.profileId,
      },
    })
    expect([res.status, res.body.error.code]).toEqual([403, 'terms_required'])
  })

  it('records the acceptance when an organisation is opened, and none for old wording', async () => {
    const token = (await t.signIn('terms-new@example.com', 'teach')).token as string
    const form = {
      displayName: 'Terms New',
      headline: 'A headline that is long enough',
      bio: 'A biography that is comfortably longer than the fifty characters the form asks for.',
    }
    const stale = await t.api('POST', '/api/teach/apply', {
      token,
      body: { ...form, ...TERMS, termsVersion: '2025-01' },
    })
    expect(stale.status).toBe(422)
    const opened = await t.api('POST', '/api/teach/apply', { token, body: { ...form, ...TERMS } })
    expect(opened.body.profile.terms.accepted).not.toBeNull()
    expect(await rows(opened.body.profile.id)).toHaveLength(1)
  })

  it('cannot be rewritten or removed by the API’s database user', async () => {
    const f = await unaccepted()
    await t.api('POST', `${f.base}/terms/accept`, { token: await f.token(), body: TERMS })
    const where = eq(s.termsAcceptances.profileId, f.profileId)
    const refused = async (statement: PromiseLike<unknown>) => {
      try {
        await statement
        return null
      } catch (error) {
        return (error as { cause?: { code?: string } }).cause?.code
      }
    }
    expect(await refused(t.db.update(s.termsAcceptances).set({ version: 'x' }).where(where))).toBe(
      '42501',
    )
    expect(await refused(t.db.delete(s.termsAcceptances).where(where))).toBe('42501')
  })
})

describe('the published text', () => {
  const documents = organisationTerms[ORGANISATION_TERMS_VERSION]

  it('is the text the pinned hashes were taken of, in every version there was', () => {
    for (const version of ORGANISATION_TERMS_VERSIONS)
      for (const locale of supportedLocales) {
        const text = JSON.stringify(organisationTerms[version][locale])
        const hash = createHash('sha256').update(text).digest('hex')
        expect(hash, `${version} ${locale}`).toBe(ORGANISATION_TERMS_HASHES[version][locale])
      }
  })

  it('changed terms 24 and 28 and nothing else in its second version', () => {
    for (const locale of supportedLocales) {
      const [before, after] = (['2027-01', '2027-01.2'] as const).map((version) =>
        organisationTerms[version][locale].sections.flatMap((section) => section.blocks),
      )
      const changed = after?.filter((b, i) => JSON.stringify(b) !== JSON.stringify(before?.[i]))
      expect(after).toHaveLength(before?.length ?? 0)
      expect(changed?.map((b) => ('n' in b ? b.n : 0))).toEqual([24, 28])
    }
  })

  it('numbers the same terms in every language', () => {
    const numbers = supportedLocales.map((locale) =>
      documents[locale].sections.flatMap((section) =>
        section.blocks.flatMap((block) => ('n' in block ? [block.n] : [])),
      ),
    )
    for (const list of numbers) expect(list).toEqual(numbers[0])
  })
})
