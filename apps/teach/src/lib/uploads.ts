import type { MediaAssetView, MediaKind, StorageLimitDetails } from '@elevate/core'
import { ACCEPTED_MIME, formatBytes } from '@elevate/core'
import { ApiError, errorMessage, unwrap } from '@elevate/web-ui/portal'
import { UpChunk } from '@mux/upchunk'
import { api } from './api'

/**
 * - `waiting`: others go first.
 * - `uploading`: the file is on its way.
 * - `done`: the file has arrived and is on the course. A video may still be being processed, which
 *   the course itself says.
 * - `failed`: nothing was put on the course.
 */
export type UploadState = 'waiting' | 'uploading' | 'done' | 'failed'

export type Upload = {
  id: number
  /** What the file is for. A newer file for the same thing takes the place of an older one. */
  target: string
  filename: string
  state: UploadState
  percent: number
  /** Why it failed. */
  message: string | null
}

/** Sends one file. Answers what it became, and can be stopped. */
export type Send = (
  file: File,
  kind: MediaKind,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) => Promise<MediaAssetView>

export type UploadRequest = {
  target: string
  kind: MediaKind
  file: File
  /** Puts the file on the course. False when what it was for is gone. */
  attach: (asset: MediaAssetView, seconds: number | null) => Promise<boolean>
}

/** Files on their way at the same time. The others wait, so that one large video is not starved. */
const AT_ONCE = 2

/**
 * The files of one builder, which outlive the item they were chosen in: someone can go on working
 * elsewhere in the course while they arrive. A file is put on the course as soon as it has arrived
 * and not when it has been processed, so nothing that happens to the page after that can lose it.
 */
export class Uploads {
  private items: readonly Upload[] = []
  private readonly requests = new Map<
    number,
    UploadRequest & { stop: AbortController; over: () => void }
  >()
  private readonly listeners = new Set<() => void>()
  private last = 0

  constructor(
    private readonly send: Send,
    /** Told when a file starts to keep the builder busy. Answers how to say that it is over. */
    private readonly hold: () => () => void,
  ) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  readonly all = () => this.items

  /** Takes a file, or says at once why it cannot be used. */
  add(request: UploadRequest): void {
    this.cancel(request.target)
    const id = ++this.last
    const refused = fileProblem(request.kind, request.file)
    const upload: Upload = {
      id,
      target: request.target,
      filename: request.file.name,
      state: refused ? 'failed' : 'waiting',
      percent: 0,
      message: refused,
    }
    this.set([...this.items, upload])
    if (refused) return
    this.requests.set(id, { ...request, stop: new AbortController(), over: this.hold() })
    this.next()
  }

  /** Stops what is on its way for `target`, and forgets what became of it. */
  cancel(target: string): void {
    for (const upload of this.items) if (upload.target === target) this.stop(upload.id)
    this.set(this.items.filter((u) => u.target !== target))
    this.next()
  }

  /** Takes the list of finished files off the page. */
  clearDone(): void {
    this.set(this.items.filter((u) => this.requests.has(u.id)))
  }

  /** The builder is going: nothing more can be put on the course. */
  stopAll(): void {
    for (const id of [...this.requests.keys()]) this.stop(id)
    this.set([])
  }

  private next(): void {
    const running = this.items.filter((u) => u.state === 'uploading').length
    for (const upload of this.items
      .filter((u) => u.state === 'waiting')
      .slice(0, AT_ONCE - running))
      void this.run(upload.id)
  }

  private async run(id: number): Promise<void> {
    const request = this.requests.get(id)
    if (!request) return
    const { file, kind, attach, stop } = request
    this.update(id, { state: 'uploading' })
    try {
      const seconds = mediaSeconds(file, kind)
      const asset = await this.send(
        file,
        kind,
        (percent) => this.update(id, { percent }),
        stop.signal,
      )
      if (stop.signal.aborted) return
      const attached = await attach(asset, asset.durationSeconds ? null : await seconds)
      this.update(id, attached ? { state: 'done', percent: 100 } : { state: 'failed' })
    } catch (error) {
      if (stop.signal.aborted) return
      this.update(id, { state: 'failed', message: uploadError(error) })
    } finally {
      this.end(id)
      this.next()
    }
  }

  /** It is not on its way any more. */
  private end(id: number): void {
    const request = this.requests.get(id)
    this.requests.delete(id)
    request?.over()
  }

  private stop(id: number): void {
    this.requests.get(id)?.stop.abort()
    this.end(id)
  }

  private update(id: number, patch: Partial<Upload>): void {
    this.set(this.items.map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  private set(items: readonly Upload[]): void {
    this.items = items
    for (const listener of this.listeners) listener()
  }
}

const KINDS: Record<MediaKind, string> = {
  video: 'an MP4, MOV or WebM video',
  audio: 'an MP3, M4A or WAV file',
  image: 'a JPG, PNG or WebP image',
  document: 'a PDF',
}

/** Why a file cannot be used here, before anything is sent. Dropping a file skips the picker. */
export const fileProblem = (kind: MediaKind, file: File): string | null =>
  (ACCEPTED_MIME[kind] as readonly string[]).includes(file.type) ? null : `Choose ${KINDS[kind]}.`

export const accepts = (kind: MediaKind) => ACCEPTED_MIME[kind].join(',')

export function uploadError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'storage_limit') {
    const { usedBytes, limitBytes } = error.details as StorageLimitDetails
    return `This file does not fit. ${formatBytes(Math.max(0, limitBytes - usedBytes))} of your ${formatBytes(limitBytes)} is left.`
  }
  return errorMessage(error)
}

/** How long a sound or video is, as the browser reads it. Null when it cannot tell soon enough. */
function mediaSeconds(file: File, kind: MediaKind): Promise<number | null> {
  if ((kind !== 'video' && kind !== 'audio') || !URL.createObjectURL) return Promise.resolve(null)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const player = document.createElement(kind)
    const answer = (seconds: number | null) => {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(seconds)
    }
    const timer = setTimeout(() => answer(null), 5000)
    player.preload = 'metadata'
    player.onloadedmetadata = () =>
      answer(Number.isFinite(player.duration) ? Math.round(player.duration) : null)
    player.onerror = () => answer(null)
    player.src = url
  })
}

/** Uploads a file as the organisation's media: to the store, or in pieces to the video service. */
export const sendMedia =
  (profileId: string): Send =>
  async (file, kind, onProgress, signal) => {
    const { mode, uploadUrl, asset } = await unwrap(
      await api.media.uploads.$post({
        json: { kind, filename: file.name, mimeType: file.type, sizeBytes: file.size, profileId },
      }),
    )
    signal.throwIfAborted()
    if (mode !== 'put') {
      await sendInPieces(uploadUrl, file, onProgress, signal)
      return asset
    }
    await put(uploadUrl, file, onProgress, signal)
    return (await unwrap(await api.media.assets[':id'].complete.$post({ param: { id: asset.id } })))
      .asset
  }

function put(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`))
    xhr.onerror = () => reject(new Error('Upload failed'))
    xhr.onabort = () => reject(new Error('Upload stopped'))
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(file)
  })
}

function sendInPieces(
  endpoint: string,
  file: File,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const upload = UpChunk.createUpload({ endpoint, file, dynamicChunkSize: true })
    upload.on('progress', (e) => onProgress(Math.round(e.detail as number)))
    upload.on('success', () => resolve())
    upload.on('error', () => reject(new Error('Upload failed')))
    signal.addEventListener(
      'abort',
      () => {
        upload.abort()
        reject(new Error('Upload stopped'))
      },
      { once: true },
    )
  })
}

/** "centring-v2.mp4" as a title: "Centring v2". */
export function titleOfFile(filename: string): string {
  const name = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim()
  return name ? name[0]?.toUpperCase() + name.slice(1) : 'Untitled'
}
