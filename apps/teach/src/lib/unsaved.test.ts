import { describe, expect, it, vi } from 'vitest'
import { Unsaved } from './unsaved'

function setup(save: (value: string) => Promise<unknown> | null, complete = true) {
  const moved = vi.fn()
  const sent: string[] = []
  const unsaved = new Unsaved<string>(
    'a',
    'Quiz',
    (value: string) => {
      sent.push(value)
      return { request: save(value), complete }
    },
    () => true,
    moved,
  )
  return { unsaved, sent, moved }
}

describe('something not saved yet', () => {
  it('is saved once the API has answered', async () => {
    const { unsaved, sent, moved } = setup(async () => {})
    expect(await unsaved.flush()).toBe(true)
    expect(sent).toEqual(['a'])
    expect(moved).toHaveBeenLastCalledWith(true)
  })
  it('sends a change made meanwhile after the one on its way, never beside it', async () => {
    const answers: (() => void)[] = []
    const { unsaved, sent, moved } = setup(() => new Promise<void>((r) => answers.push(r)))
    const first = unsaved.flush()
    unsaved.value = 'b'
    const second = unsaved.flush()
    const third = unsaved.flush()
    expect(sent).toEqual(['a'])
    answers[0]?.()
    expect(await first).toBe(true)
    await vi.waitFor(() => expect(sent).toEqual(['a', 'b']))
    expect(moved).not.toHaveBeenCalledWith(true)
    answers[1]?.()
    expect(await Promise.all([second, third])).toEqual([true, true])
    expect(sent).toEqual(['a', 'b'])
    expect(moved).toHaveBeenLastCalledWith(true)
  })
  it('stays after a failure, and after a save of only a part of it', async () => {
    const failed = setup(() => Promise.reject(new Error('offline')))
    expect(await failed.unsaved.flush()).toBe(false)
    expect(failed.moved).not.toHaveBeenCalledWith(true)
    const part = setup(async () => {}, false)
    expect(await part.unsaved.flush()).toBe(false)
    expect(part.moved).not.toHaveBeenCalledWith(true)
  })
  it('saves once after a pause, with the latest value', async () => {
    vi.useFakeTimers()
    const { unsaved, sent } = setup(async () => {})
    unsaved.later(700)
    unsaved.value = 'ab'
    unsaved.later(700)
    await vi.advanceTimersByTimeAsync(700)
    expect(sent).toEqual(['ab'])
    vi.useRealTimers()
  })
})
