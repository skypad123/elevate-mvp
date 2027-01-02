import { describe, expect, it } from 'vitest'
import { DRAFT_LOCK, draftLockIsActive, takingDraftLock } from '../src/domain/draft-lock'

const now = new Date('2027-01-02T10:00:00.000Z')
const ago = (ms: number) => new Date(now.getTime() - ms)
const held = (userId: string, renewedAt = now) => ({ userId, renewedAt })

describe('when a draft lock holds', () => {
  it('holds until it has gone unrenewed for the whole limit', () => {
    expect(draftLockIsActive(held('mei', ago(DRAFT_LOCK.expiresMs - 1)), now)).toBe(true)
    expect(draftLockIsActive(held('mei', ago(DRAFT_LOCK.expiresMs)), now)).toBe(false)
  })
  it('does not hold when nobody took it', () => {
    expect(draftLockIsActive(null, now)).toBe(false)
  })
  it('outlives two missed renewals', () => {
    expect(DRAFT_LOCK.expiresMs).toBeGreaterThan(2 * DRAFT_LOCK.renewMs)
  })
})

describe('taking a draft lock', () => {
  const take = (over: Partial<Parameters<typeof takingDraftLock>[0]>) =>
    takingDraftLock({
      lock: null,
      userId: 'sam',
      takeOver: false,
      mayTakeOver: false,
      now,
      ...over,
    })

  it('gives a free or expired lock to anyone who may edit', () => {
    expect(take({})).toBe('take')
    expect(take({ lock: held('mei', ago(DRAFT_LOCK.expiresMs)) })).toBe('take')
  })
  it('does not take an active lock without being asked to', () => {
    expect(take({ lock: held('mei'), mayTakeOver: true })).toBe('held')
    expect(take({ lock: held('sam') })).toBe('held')
  })
  it('lets someone who may publish take it from another person, and nobody else', () => {
    expect(take({ lock: held('mei'), takeOver: true, mayTakeOver: true })).toBe('take_over')
    expect(take({ lock: held('mei'), takeOver: true })).toBe('held')
  })
  it('lets anyone move their own lock to another tab', () => {
    expect(take({ lock: held('sam'), takeOver: true })).toBe('take')
  })
})
