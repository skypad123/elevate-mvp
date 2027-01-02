/** What came of asking to save a value. */
export type Saving = {
  /** The request on its way, or null when there was nothing to send. */
  request: Promise<unknown> | null
  /** False when some of the value cannot be saved as it is, such as an empty title. */
  complete: boolean
}

export type Save<T> = (value: T) => Saving

/**
 * Something a person changed that the API may not have yet. It belongs to the editing session and
 * not to the field it was typed in, so it outlives the field: opening the same item again shows
 * it, and nothing counts as saved until the API has answered.
 *
 * One save is on its way at a time. A change made meanwhile goes after it, so an older value can
 * never arrive last.
 */
export class Unsaved<T = unknown> {
  sending = false
  /** Not saved with the rest every minute. */
  patient = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private answer: Promise<boolean> | null = null
  private sent: T | undefined

  constructor(
    public value: T,
    /** What to call it when it did not save. */
    public label: string,
    public save: Save<T>,
    private readonly may: () => boolean,
    private readonly moved: (done: boolean) => void,
  ) {}

  /** Saves after `ms` without another call. */
  later(ms: number): void {
    this.hold()
    this.timer = setTimeout(() => void this.flush(), ms)
  }

  /** Does not save by itself any more. */
  hold(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Saves it as it is now. False when some of it is still not saved. */
  async flush(): Promise<boolean> {
    this.hold()
    if (this.answer) {
      const ok = await this.answer
      if (ok && this.value === this.sent) return true
      if (this.answer) return this.answer
    }
    return this.send()
  }

  private send(): Promise<boolean> | boolean {
    if (!this.may()) return false
    const { value } = this
    const { request, complete } = this.save(value)
    if (!request) {
      if (complete) this.moved(true)
      return complete
    }
    this.sent = value
    this.sending = true
    this.moved(false)
    this.answer = request
      .then(
        () => complete,
        () => false,
      )
      .then((ok) => {
        this.answer = null
        this.sending = false
        this.moved(ok && this.value === value)
        return ok
      })
    return this.answer
  }
}
