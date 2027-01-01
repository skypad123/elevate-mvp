import { DRAFT_LOCK } from '@elevate/core'

/**
 * One browser tab's turn at editing a course's draft (ADR 022), without React: it takes the lock,
 * saves and renews every minute, and gives the lock up when the person is done, leaves, or has not
 * changed anything for a while. `EditSessionProvider` connects it to the builder.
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
  /** The last attempt to finish left something unsaved. */
  unsaved: boolean
  /** The lock was given up because nothing had changed for a while. */
  idled: boolean
}

/** Saves what is waiting. False when something cannot be saved as it is. */
export type Saver = () => boolean | undefined

export type EditSessionDeps = {
  /** Answers the lock's token. */
  take: (takeOver: boolean) => Promise<string>
  renew: () => Promise<unknown>
  release: (token: string) => Promise<unknown>
  /** Whether an error says that the lock is no longer this tab's, and who has it. */
  lostTo: (error: unknown) => { holder: string | null } | null
}

const READING: EditState = { phase: 'reading', holder: null, unsaved: false, idled: false }

export class EditSession {
  state: EditState = READING
  /** Sent with every request while this tab holds the lock. */
  token: string | null = null

  private readonly listeners = new Set<() => void>()
  private readonly savers = new Set<Saver>()
  private readonly onTheirWay = new Set<Promise<unknown>>()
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

  /** Registers a part of the page that has something to save. Answers how to remove it. */
  addSaver(saver: Saver): () => void {
    this.savers.add(saver)
    return () => void this.savers.delete(saver)
  }

  /** The person changed something. */
  touch(): void {
    this.changedAt = Date.now()
  }

  /** Follows a request that saves something, and notices when it is refused for want of the lock. */
  watch<T>(request: Promise<T>): Promise<T> {
    this.touch()
    const followed = request.catch((error) => {
      const lost = this.deps.lostTo(error)
      if (lost) this.lose(lost.holder)
      throw error
    })
    this.onTheirWay.add(followed)
    const done = () => void this.onTheirWay.delete(followed)
    followed.then(done, done)
    return followed
  }

  async start(takeOver = false): Promise<boolean> {
    if (this.state.phase !== 'reading') return false
    const visit = this.visit
    this.set({ ...READING, phase: 'starting' })
    let token: string
    try {
      token = await this.deps.take(takeOver)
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

  /** Saves everything that is waiting, and waits for it. False when something is left unsaved. */
  async saveAll(): Promise<boolean> {
    if (!this.token) return true
    let ok = true
    for (const save of [...this.savers]) if (save() === false) ok = false
    const results = await Promise.allSettled([...this.onTheirWay])
    return ok && results.every((r) => r.status === 'fulfilled')
  }

  /** Saves and gives the lock up. Goes on editing when something did not save. */
  async stop(options: { dropUnsaved?: boolean; idled?: boolean } = {}): Promise<boolean> {
    if (this.state.phase !== 'editing') return false
    this.set({ ...this.state, phase: 'stopping' })
    const saved = await this.saveAll()
    // Someone may have taken over while it saved.
    if ((this.state.phase as EditPhase) !== 'stopping') return false
    if (!saved && !options.dropUnsaved) {
      this.set({ ...this.state, phase: 'editing', unsaved: true })
      return false
    }
    const token = this.token
    this.end({ ...READING, idled: options.idled ?? false })
    if (token) await this.deps.release(token).catch(() => {})
    return true
  }

  /** The page is going: saves what it can and gives the lock up, without waiting to be asked. */
  leave(): void {
    this.visit++
    const { token } = this
    if (!token) {
      if (this.state.phase !== 'reading') this.set(READING)
      return
    }
    void this.saveAll().then(() => {
      if (this.token === token) this.end(READING)
      return this.deps.release(token).catch(() => {})
    })
  }

  /** The course is not a draft any more, so the API has ended the lock. */
  ended(): void {
    if (this.token) this.end(READING)
  }

  /** The person has seen that someone took over, and goes back to reading. */
  close(): void {
    if (this.state.phase === 'lost') this.set(READING)
  }

  /** Saves and renews; also called when a tab that slept is looked at again. */
  async tick(): Promise<void> {
    if (this.state.phase !== 'editing') return
    if (Date.now() - this.changedAt >= DRAFT_LOCK.idleMs) {
      await this.stop({ idled: true })
      return
    }
    await this.saveAll()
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
    this.set(state)
  }

  private set(state: EditState): void {
    this.state = state
    for (const listener of this.listeners) listener()
  }
}
