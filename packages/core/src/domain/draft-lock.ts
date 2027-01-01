/**
 * One person edits a course's draft at a time (ADR 022). A browser tab takes the draft's lock,
 * renews it while it is open, and sends its token with every edit. The API decides; these are the
 * rules it and Teach share.
 */
export const DRAFT_LOCK = {
  /** How often the editing tab renews its lock, and saves what does not save as it is typed. */
  renewMs: 60_000,
  /** A lock that has gone this long without being renewed or used holds nothing. */
  expiresMs: 3 * 60_000,
  /** The editing tab gives the lock up after this long without a change. */
  idleMs: 10 * 60_000,
} as const

/** Carries the lock's token with each request from the tab that holds it. */
export const DRAFT_LOCK_HEADER = 'X-Elevate-Draft-Lock'

type HeldLock = { userId: string; renewedAt: Date }

/** Whether someone holds the lock. Read at the moment it matters, so nothing has to expire it. */
export function draftLockIsActive<T extends HeldLock>(lock: T | null, now: Date): lock is T {
  return lock !== null && now.getTime() - lock.renewedAt.getTime() < DRAFT_LOCK.expiresMs
}

/**
 * What happens when someone who may edit asks for the lock.
 *
 * - `take`: it is theirs. It was free, or it was their own in another tab and they said to move it.
 * - `take_over`: it is theirs, and someone else loses it. That goes in the audit log.
 * - `held`: they do not get it.
 */
export function takingDraftLock(input: {
  lock: HeldLock | null
  userId: string
  /** They have seen who holds it, and want it anyway. */
  takeOver: boolean
  /** They may publish the course. */
  mayTakeOver: boolean
  now: Date
}): 'take' | 'take_over' | 'held' {
  const { lock } = input
  if (!draftLockIsActive(lock, input.now)) return 'take'
  if (!input.takeOver) return 'held'
  if (lock.userId === input.userId) return 'take'
  return input.mayTakeOver ? 'take_over' : 'held'
}
