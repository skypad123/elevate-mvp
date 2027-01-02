import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditSession } from './edit-session'

class Taken extends Error {
  constructor(readonly holder: string | null) {
    super('draft_locked')
  }
}
function setup(over: { take?: () => Promise<string>; renew?: () => Promise<unknown> } = {}) {
  const log: string[] = []
  const session = new EditSession({
    take: async (from) => {
      log.push(from ? `take from ${from}` : 'take')
      return over.take ? over.take() : 'token-1'
    },
    renew: async () => {
      log.push('renew')
      return over.renew?.()
    },
    release: async (token) => void log.push(`release ${token}`),
    refresh: async () => void log.push('refresh'),
    lostTo: (error) => (error instanceof Taken ? { holder: error.holder } : null),
  })
  return { log, session }
}
/** Types something that saves with `request`. */
const typing = (session: EditSession, request: () => Promise<unknown> | null, complete = true) =>
  session.change('quiz', {}, { label: 'Quiz', save: () => ({ request: request(), complete }) })
const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * 60_000)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('starting to edit', () => {
  it('edits once it has the lock, and only then sends its token', async () => {
    const { session } = setup()
    expect([session.state.phase, session.token]).toEqual(['reading', null])
    const started = session.start()
    expect(session.state.phase).toBe('starting')
    expect(await started).toBe(true)
    expect([session.state.phase, session.token]).toEqual(['editing', 'token-1'])
  })
  it('goes on reading when someone else has the lock', async () => {
    const { session } = setup({ take: () => Promise.reject(new Taken('Mei')) })
    await expect(session.start()).rejects.toThrow()
    expect([session.state.phase, session.token]).toEqual(['reading', null])
  })
})

describe('while editing', () => {
  it('saves what is waiting and renews the lock every minute', async () => {
    const { log, session } = setup()
    await session.start()
    typing(session, async () => void log.push('save'))
    await minutes(2)
    expect(log).toEqual(['take', 'save', 'renew', 'renew'])
    expect(session.hasUnsaved()).toBe(false)
  })
  it('keeps editing through a lost connection', async () => {
    const { session } = setup({ renew: () => Promise.reject(new TypeError('offline')) })
    await session.start()
    await minutes(2)
    expect(session.state.phase).toBe('editing')
  })
  it('saves and gives the lock up after ten minutes without a change', async () => {
    const { log, session } = setup()
    await session.start()
    await minutes(5)
    session.touch()
    await minutes(9)
    expect(session.state.phase).toBe('editing')
    await minutes(1)
    expect(session.state).toMatchObject({ phase: 'reading', idled: true })
    expect(log.at(-1)).toBe('release token-1')
  })
})

describe('the ten idle minutes', () => {
  it('do not pass while a file uploads', async () => {
    const { session } = setup()
    await session.start()
    const over = session.addUpload()
    await minutes(30)
    expect(session.state.phase).toBe('editing')
    over()
    await minutes(10)
    expect(session.state.phase).toBe('reading')
  })
  it('pass while a save fails again and again, and the lock is renewed no more', async () => {
    const { log, session } = setup()
    await session.start()
    typing(session, () => session.watch(Promise.reject(new Error('refused'))))
    await minutes(10)
    expect(session.state).toMatchObject({ phase: 'editing', unsaved: ['Quiz'] })
    const renewed = log.filter((l) => l === 'renew').length
    await minutes(5)
    expect(log.filter((l) => l === 'renew').length).toBe(renewed)
    expect(session.hasUnsaved()).toBe(true)
  })
})

describe('losing the lock', () => {
  it('stops saving, and keeps the page as it is until the person closes it', async () => {
    const { log, session } = setup({ renew: () => Promise.reject(new Taken('Priya')) })
    const save = vi.fn(() => Promise.reject(new Error('offline')))
    await session.start()
    typing(session, save)
    await minutes(1)
    expect(session.state).toMatchObject({ phase: 'lost', holder: 'Priya' })
    expect(session.token).toBeNull()
    await minutes(5)
    expect(save).toHaveBeenCalledTimes(1)
    expect(log).not.toContain('release token-1')
    expect(session.hasUnsaved()).toBe(true)
    await session.close()
    expect(log.at(-1)).toBe('refresh')
    expect(session.state.phase).toBe('reading')
    expect(session.hasUnsaved()).toBe(false)
  })
  it('notices it from a refused save as well', async () => {
    const { session } = setup()
    await session.start()
    await session.watch(Promise.reject(new Taken('Priya'))).catch(() => {})
    expect(session.state.phase).toBe('lost')
  })
  it('does not count a refusal when it was not editing', async () => {
    const { session } = setup()
    await session.watch(Promise.reject(new Taken('Priya'))).catch(() => {})
    expect(session.state.phase).toBe('reading')
  })
})

describe('finishing', () => {
  it('saves, waits for saves on their way, and then gives the lock up', async () => {
    const { log, session } = setup()
    await session.start()
    let arrive = () => {}
    typing(session, () =>
      new Promise<void>((resolve) => {
        arrive = resolve
      }).then(() => void log.push('saved')),
    )
    const done = session.stop()
    await vi.advanceTimersByTimeAsync(0)
    expect([session.state.phase, session.token]).toEqual(['stopping', 'token-1'])
    arrive()
    expect(await done).toBe(true)
    expect(log).toEqual(['take', 'saved', 'release token-1'])
    expect(session.state.phase).toBe('reading')
  })
  it('goes on editing when something did not save, unless told to drop it', async () => {
    const { log, session } = setup()
    await session.start()
    typing(session, () => null, false)
    expect(await session.stop()).toBe(false)
    expect(session.state).toMatchObject({ phase: 'editing', unsaved: ['Quiz'] })
    typing(session, () => Promise.reject(new Error('offline')))
    expect(await session.stop()).toBe(false)
    expect(await session.stop({ dropUnsaved: true })).toBe(true)
    expect(log.at(-1)).toBe('release token-1')
  })
  it('has nothing to give up once the course was published', async () => {
    const { log, session } = setup()
    await session.start()
    session.ended()
    await minutes(3)
    expect([session.state.phase, session.token]).toEqual(['reading', null])
    expect(log).toEqual(['take'])
  })
  it('gives the lock up when the page is left, even while it was being taken', async () => {
    const { log, session } = setup()
    const started = session.start()
    session.leave()
    await started
    await vi.advanceTimersByTimeAsync(0)
    expect(log).toEqual(['take', 'release token-1'])
  })
})

describe('a change that waits', () => {
  const later = (session: EditSession, save: () => Promise<unknown>) =>
    session.change('delete:x', true, {
      label: 'deleting x',
      ms: 90_000,
      patient: true,
      save: () => ({ request: save(), complete: true }),
    })

  it('is not sent with the rest every minute, and can be dropped until it is', async () => {
    const { session } = setup()
    await session.start()
    const save = vi.fn(async () => {})
    later(session, save)
    await minutes(1.1)
    expect(save).not.toHaveBeenCalled()
    expect(session.drop('delete:x')).toBe(true)
    await minutes(2)
    expect(save).not.toHaveBeenCalled()
  })
  it('is sent when its time is up, or when the person is done', async () => {
    const { session } = setup()
    await session.start()
    const save = vi.fn(async () => {})
    later(session, save)
    await minutes(1.6)
    expect(save).toHaveBeenCalledTimes(1)
    expect(session.drop('delete:x')).toBe(false)
    later(session, save)
    expect(await session.stop()).toBe(true)
    expect(save).toHaveBeenCalledTimes(2)
  })
})
