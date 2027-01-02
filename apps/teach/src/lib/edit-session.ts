import { DRAFT_LOCK } from '@elevate/core'
import { type Save, Unsaved } from './unsaved'

/**
 * One browser tab's turn at editing a course's draft (ADR 022), without React: it takes the lock,
 * keeps what is not saved yet, saves and renews every minute, and gives the lock up when the person
 * is done, leaves, or has not changed anything for a while. `EditSessionProvider` connects it to
 * the builder.
 *
 * - `reading`: this tab holds nothing.
 * - `starting`, `stopping`: taking the lock; saving what is left before giving it up.
 * - `editing`: this tab holds the lock.
 * - `lost`: someone took over. Nothing is saved any more, and the page keeps what was typed.
 */
export type EditPhase = 'reading' | 'starting' | 'editing' | 'stopping' | 'lost'

export type EditState = {
  phase: EditPhase
  /** Who took over, in `lost`, when it is known. */
  holder: string | null
  /** What the last attempt to save everything left unsaved, by name. */
  unsaved: readonly string[]
  /** The last attempt to finish found an upload running. */
  uploading: boolean
  /** The lock was given up because nothing had changed for a while. */
  idled: boolean
}

/** Hands over what an editor still holds back. False when it cannot be saved as it is. */
export type Flush = () => boolean

export type EditSessionDeps = {
  /** Answers the lock's token. `from` is the person the reader saw and wants to take over from. */
  take: (from: string | null) => Promise<string>
  renew: () => Promise<unknown>
  release: (token: string) => Promise<unknown>
  /** Reads the course again, for someone who goes back to reading after they lost the lock. */
  refresh: () => Promise<unknown>
  /** Whether an error says that the lock is no longer this tab's, and who has it. */
  lostTo: (error: unknown) => { holder: string | null } | null
}

const READING: EditState = {
  phase: 'reading',
  holder: null,
  unsaved: [],
  uploading: false,
  idled: false,
}

export class EditSession {
  state: EditState = READING
  /** Sent with every request while this tab holds the lock. */
  token: string | null = null

  private readonly listeners = new Set<() => void>()
  private readonly flushes = new Map<Flush, string>()
  private readonly changes = new Map<string, Unsaved>()
  private readonly uploads = new Set<object>()
  /** Requests that no `Unsaved` follows, such as adding a lesson. */
  private readonly onTheirWay = new Set<Promise<unknown>>()
  private savingChange = false
  private timer: ReturnType<typeof setInterval> | null = null
  private changedAt = 0
  /** Goes up when the page is left, so that a lock that arrives after that is given back. */
  private visit = 0

  constructor(private readonly deps: EditSessionDeps) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  readonly getState = () => this.state

  /** Registers an editor that holds typing back for a moment. Answers how to remove it. */
  addFlush(flush: Flush, label: string): () => void {
    this.flushes.set(flush, label)
    return () => void this.flushes.delete(flush)
  }

  /** What was typed under `key` and is not saved, or undefined. */
  unsaved<T>(key: string): Unsaved<T> | undefined {
    return this.changes.get(key) as Unsaved<T> | undefined
  }

  hasUnsaved(): boolean {
    return this.changes.size > 0
  }

  /** The keys of what is not saved yet. */
  unsavedKeys(): string[] {
    return [...this.changes.keys()]
  }

  hasUploads(): boolean {
    return this.uploads.size > 0
  }

  /** Forgets a change that was not sent yet. False when it is too late for that. */
  drop(key: string): boolean {
    const change = this.changes.get(key)
    if (!change || change.sending) return false
    change.hold()
    this.changes.delete(key)
    this.tell()
    return true
  }

  /**
   * Keeps a change until it is saved. It saves by itself after `ms`, or else every minute. A
   * `patient` one is not for the minute: it waits for its `ms`, or until the person is done here.
   */
  change<T>(
    key: string,
    value: T,
    how: { label: string; save: Save<T>; ms?: number; patient?: boolean },
  ): void {
    if (!this.token && this.state.phase !== 'lost') return
    this.touch()
    const save: Save<T> = (v) => {
      this.savingChange = true
      try {
        return how.save(v)
      } finally {
        this.savingChange = false
      }
    }
    let change = this.unsaved<T>(key)
    const patient = how.patient ?? false
    if (change) Object.assign(change, { value, label: how.label, save, patient })
    else {
      const added: Unsaved<T> = new Unsaved(
        value,
        how.label,
        save,
        () => this.token !== null,
        (done) => {
          if (done && this.changes.get(key) === added) this.changes.delete(key)
          this.tell()
        },
      )
      added.patient = patient
      change = added
      this.changes.set(key, added as Unsaved)
      this.tell()
    }
    if (how.ms !== undefined && this.token) change.later(how.ms)
  }

  /** An upload that must not be cut off. Answers how to say that it is over. */
  addUpload(): () => void {
    const upload = {}
    this.uploads.add(upload)
    return () => {
      if (this.uploads.delete(upload)) this.touch()
      if (this.state.uploading && this.uploads.size === 0)
        this.set({ ...this.state, uploading: false })
    }
  }

  /** The person changed something. */
  touch(): void {
    this.changedAt = Date.now()
  }

  /** Follows a request that changes the draft, and notices when it is refused for want of the lock. */
  watch<T>(request: Promise<T>): Promise<T> {
    const followed = request.catch((error) => {
      const lost = this.deps.lostTo(error)
      if (lost) this.lose(lost.holder)
      throw error
    })
    // A kept change answers for itself, and trying it again is not the person doing something.
    if (this.savingChange) return followed
    this.touch()
    this.onTheirWay.add(followed)
    const done = () => void this.onTheirWay.delete(followed)
    followed.then(done, done)
    return followed
  }

  /** Takes the lock: a free one, or with `from` the one that person has. */
  async start(from: string | null = null): Promise<boolean> {
    if (this.state.phase !== 'reading') return false
    const visit = this.visit
    this.set({ ...READING, phase: 'starting' })
    let token: string
    try {
      token = await this.deps.take(from)
    } catch (error) {
      if (visit === this.visit) this.set(READING)
      throw error
    }
    if (visit !== this.visit) {
      await this.deps.release(token).catch(() => {})
      return false
    }
    this.token = token
    this.touch()
    this.timer = setInterval(() => void this.tick(), DRAFT_LOCK.renewMs)
    this.set({ ...READING, phase: 'editing' })
    return true
  }

  /** Saves everything that is waiting, and waits for it. Answers the names of what is left. */
  async saveAll({ patient = true } = {}): Promise<string[]> {
    if (!this.token) return []
    const left = new Set<string>()
    for (const [flush, label] of [...this.flushes]) if (!flush()) left.add(label)
    const others = Promise.allSettled([...this.onTheirWay])
    await Promise.all(
      [...this.changes.values()].map(async (change) => {
        if (change.patient && !patient) return
        if (!(await change.flush())) left.add(change.label)
      }),
    )
    if ((await others).some((r) => r.status === 'rejected')) left.add('your last change')
    const names = [...left]
    if (this.token && (names.length > 0 || this.state.unsaved.length > 0))
      this.set({ ...this.state, unsaved: names })
    return names
  }

  /** Saves and gives the lock up. Goes on editing when something did not save or still uploads. */
  async stop(options: { dropUnsaved?: boolean; idled?: boolean } = {}): Promise<boolean> {
    if (this.state.phase !== 'editing') return false
    const { token } = this
    this.set({ ...this.state, phase: 'stopping' })
    const left = await this.saveAll()
    // Someone may have taken over, or the page may have gone, while it saved.
    if (this.token !== token || !token) return false
    const uploading = this.uploads.size > 0
    if ((left.length > 0 || uploading) && !options.dropUnsaved) {
      this.set({ ...this.state, phase: 'editing', uploading })
      return false
    }
    await this.deps.release(token).catch(() => {})
    if (this.token === token) this.end({ ...READING, idled: options.idled ?? false })
    return true
  }

  /** The page is going: saves what it can and gives the lock up, without waiting to be asked. */
  async leave(): Promise<void> {
    this.visit++
    const { token } = this
    if (!token) {
      if (this.state.phase !== 'reading') this.end(READING)
      return
    }
    await this.saveAll()
    if (this.token !== token) return
    this.end(READING)
    await this.deps.release(token).catch(() => {})
  }

  /** The course is not a draft any more, so the API has ended the lock. */
  ended(): void {
    if (this.token) this.end(READING)
  }

  /** The person has seen that someone took over, and goes back to reading the draft as it is. */
  async close(): Promise<void> {
    if (this.state.phase !== 'lost') return
    await this.deps.refresh().catch(() => {})
    if (this.state.phase === 'lost') this.end(READING)
  }

  /** Saves and renews; also called when a tab that slept is looked at again. */
  async tick(): Promise<void> {
    if (this.state.phase !== 'editing') return
    if (this.uploads.size > 0) this.touch()
    if (Date.now() - this.changedAt >= DRAFT_LOCK.idleMs) {
      // What cannot be saved stays on the page, but it no longer keeps the lock from others: a
      // lock that is not renewed runs out.
      await this.stop({ idled: true })
      return
    }
    await this.saveAll({ patient: false })
    if ((this.state.phase as EditPhase) !== 'editing') return
    try {
      await this.deps.renew()
    } catch (error) {
      // Offline is not lost: the API decides when the connection is back.
      const lost = this.deps.lostTo(error)
      if (lost) this.lose(lost.holder)
    }
  }

  private lose(holder: string | null): void {
    if (this.token) this.end({ ...READING, phase: 'lost', holder })
  }

  private end(state: EditState): void {
    this.token = null
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    for (const change of this.changes.values()) change.hold()
    // After a takeover the page goes on showing what was typed, until it is closed.
    if (state.phase !== 'lost') this.changes.clear()
    this.set(state)
  }

  private set(state: EditState): void {
    this.state = state
    this.tell()
  }

  private tell(): void {
    for (const listener of this.listeners) listener()
  }
}
