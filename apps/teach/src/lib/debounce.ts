/**
 * Runs `fn` after `ms` without another call, with the latest arguments. `flush` runs a waiting call
 * at once. A call that fails waits for the next flush, unless a newer one has replaced it.
 */
export class Debounced<A extends unknown[]> {
  private timer: ReturnType<typeof setTimeout> | null = null
  private waiting: A | null = null

  constructor(
    public fn: (...args: A) => unknown,
    private readonly ms: number,
  ) {}

  readonly call = (...args: A): void => {
    this.waiting = args
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(this.flush, this.ms)
  }

  readonly flush = (): undefined => {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const args = this.waiting
    if (!args) return
    this.waiting = null
    const result = this.fn(...args)
    if (result instanceof Promise)
      result.catch(() => {
        this.waiting ??= args
      })
  }
}
