import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Debounced } from './debounce'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('a debounced save', () => {
  it('runs once with the latest value', () => {
    const save = vi.fn()
    const d = new Debounced(save, 700)
    d.call('a')
    d.call('ab')
    vi.advanceTimersByTime(700)
    expect(save.mock.calls).toEqual([['ab']])
  })
  it('runs at once when it is flushed, and not again', () => {
    const save = vi.fn()
    const d = new Debounced(save, 700)
    d.call('a')
    d.flush()
    d.flush()
    vi.advanceTimersByTime(700)
    expect(save.mock.calls).toEqual([['a']])
  })
  it('tries a failed save again on the next flush, unless there is a newer one', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const d = new Debounced(save, 700)
    d.call('a')
    d.flush()
    await vi.advanceTimersByTimeAsync(0)
    d.flush()
    expect(save.mock.calls).toEqual([['a'], ['a']])
    save.mockRejectedValueOnce(new Error('offline'))
    d.call('b')
    d.flush()
    d.call('c')
    await vi.advanceTimersByTimeAsync(700)
    d.flush()
    expect(save.mock.calls.slice(2)).toEqual([['b'], ['c']])
  })
})
