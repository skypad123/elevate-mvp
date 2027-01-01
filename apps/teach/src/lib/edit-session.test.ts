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
    take: async (takeOver) => {
      log.push(takeOver ? 'take over' : 'take')
      return over.take ? over.take() : 'token-1'
    },
    renew: async () => {
      log.push('renew')
      return over.renew?.()
    },
    release: async (token) => void log.push(`release ${token}`),
    lostTo: (error) => (error instanceof Taken ? { holder: error.holder } : null),
  })
  return { log, session }
}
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
    session.addSaver(() => void log.push('save'))
    await minutes(2)
    expect(log).toEqual(['take', 'save', 'renew', 'save', 'renew'])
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

describe('losing the lock', () => {
  it('stops saving, and keeps the page as it is until the person closes it', async () => {
    const { log, session } = setup({ renew: () => Promise.reject(new Taken('Priya')) })
    const save = vi.fn()
    await session.start()
    session.addSaver(save)
    await minutes(1)
    expect(session.state).toMatchObject({ phase: 'lost', holder: 'Priya' })
    expect(session.token).toBeNull()
    await minutes(5)
    expect(save).toHaveBeenCalledTimes(1)
    expect(log).not.toContain('release token-1')
    session.close()
    expect(session.state.phase).toBe('reading')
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
    session.addSaver(() => {
      void session.watch(
        new Promise<void>((resolve) => {
          arrive = resolve
        }).then(() => void log.push('saved')),
      )
    })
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
    const remove = session.addSaver(() => false)
    expect(await session.stop()).toBe(false)
    expect(session.state).toMatchObject({ phase: 'editing', unsaved: true })
    remove()
    session.addSaver(() => void session.watch(Promise.reject(new Error('offline'))).catch(() => {}))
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
