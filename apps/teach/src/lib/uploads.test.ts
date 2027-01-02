import type { MediaAssetView } from '@elevate/core'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ api: {} }))

import { type Send, titleOfFile, Uploads } from './uploads'

// There is no browser here to say how long a video is.
Object.assign(URL, { createObjectURL: undefined })

const file = (name: string, type = 'video/mp4') => new File(['x'], name, { type })
const tick = () => new Promise((resolve) => setTimeout(resolve))

function setup() {
  const sent: Array<{ name: string; arrive: () => void; signal: AbortSignal }> = []
  const send: Send = (f, _kind, _progress, signal) =>
    new Promise((resolve) => {
      const asset = { id: f.name, durationSeconds: null } as MediaAssetView
      sent.push({ name: f.name, arrive: () => resolve(asset), signal })
    })
  const holds = new Set<object>()
  const uploads = new Uploads(send, () => {
    const hold = {}
    holds.add(hold)
    return () => void holds.delete(hold)
  })
  const attached: string[] = []
  const add = (target: string, name: string, type?: string, there = true) =>
    uploads.add({
      target,
      kind: 'video',
      file: file(name, type),
      attach: async (asset) => {
        if (there) attached.push(`${target}: ${asset.id}`)
        return there
      },
    })
  const states = () => uploads.all().map((u) => `${u.filename} ${u.state}`)
  return { uploads, sent, holds, attached, add, states }
}

describe('uploads', () => {
  it('hold the builder until the last one is on the course', async () => {
    const { sent, holds, attached, add, states } = setup()
    for (const name of ['a', 'b', 'c']) add(name, name)
    expect(states()).toEqual(['a uploading', 'b uploading', 'c waiting'])
    expect(holds.size).toBe(3)
    for (const at of [0, 1, 2]) {
      sent[at]?.arrive()
      await tick()
    }
    expect(states()).toEqual(['a done', 'b done', 'c done'])
    expect(attached).toEqual(['a: a', 'b: b', 'c: c'])
    expect(holds.size).toBe(0)
  })

  it('put only the newest file in a place, however late the older one arrives', async () => {
    const { sent, attached, add, states } = setup()
    add('item', 'old')
    add('item', 'new')
    expect(sent[0]?.signal.aborted).toBe(true)
    sent[1]?.arrive()
    sent[0]?.arrive()
    await tick()
    expect(attached).toEqual(['item: new'])
    expect(states()).toEqual(['new done'])
  })

  it('refuse a file of another kind without sending it', () => {
    const { uploads, sent, holds, add } = setup()
    add('item', 'notes.pdf', 'application/pdf')
    expect(uploads.all()[0]).toMatchObject({
      state: 'failed',
      message: 'Choose an MP4, MOV or WebM video.',
    })
    expect([sent.length, holds.size]).toEqual([0, 0])
  })

  it('do not say that a file is on the course when its item is gone', async () => {
    const { sent, add, states } = setup()
    add('item', 'a', undefined, false)
    sent[0]?.arrive()
    await tick()
    expect(states()).toEqual(['a failed'])
  })

  it('stop with the builder', async () => {
    const { uploads, sent, holds, attached, add } = setup()
    add('item', 'a')
    uploads.stopAll()
    sent[0]?.arrive()
    await tick()
    expect([attached.length, holds.size, uploads.all().length]).toEqual([0, 0, 0])
  })
})

it('a file name becomes a title', () => {
  expect(titleOfFile('centring-v2.final.mp4')).toBe('Centring v2.final')
  expect(titleOfFile('__.mov')).toBe('Untitled')
})
