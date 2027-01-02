/** A session with its date, as every published class's has (ADR 027). */
export type Dated = { startsAt: Date; endsAt: Date }

type MaybeDated = { startsAt: Date | null; endsAt: Date | null }

/** Whether a session has its date. Only a draft's may have none; the database keeps both or neither. */
export function isDated<T extends MaybeDated>(block: T): block is T & Dated {
  return block.startsAt !== null && block.endsAt !== null
}

/** The sessions that have a date, in the order given. Of a published class, all of them. */
export function datedOnly<T extends MaybeDated>(blocks: readonly T[]): (T & Dated)[] {
  return blocks.filter(isDated)
}
