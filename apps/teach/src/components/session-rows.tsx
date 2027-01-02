import { MAX_BLOCKS } from '@elevate/core'
import { ActionMenu, Button, cn, Input } from '@elevate/web-ui'
import { CalendarX2, CircleAlert, Lock, PencilLine, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { zoneLabel } from '../lib/classes'
import {
  changeRow,
  datedCount,
  isDated,
  isUndated,
  lengthLabel,
  newRow,
  type SessionRow,
} from '../lib/session-rows'
import { Bar } from './class-status'

/** "2 of 5 dated" with its bar, for the head of the card. */
export function DatedSoFar({ rows }: { rows: readonly SessionRow[] }) {
  const dated = datedCount(rows)
  return (
    <div className="w-full sm:w-52">
      <p className="text-small-strong text-ink tabular-nums sm:text-right">
        {dated} of {rows.length} dated
      </p>
      <Bar share={dated / rows.length} className="mt-1.5" />
    </div>
  )
}

/**
 * The class's sessions, one row each, to name and to date (ADR 027). Nothing is filled in but the
 * end, which follows the session's length. `problems` stop the class being saved and `notes` do
 * not; both are by row key. A session that has attendance keeps its times.
 */
export function SessionRows({
  rows,
  onChange,
  timeZone,
  problems,
  notes,
  disabled,
}: {
  rows: SessionRow[]
  onChange: (rows: SessionRow[]) => void
  timeZone: string
  problems: ReadonlyMap<string, string>
  notes: ReadonlyMap<string, string>
  disabled?: boolean
}) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const set = (key: string, patch: Partial<SessionRow>) =>
    onChange(rows.map((row) => (row.key === key ? changeRow(row, patch) : row)))
  const remove = (key: string) => onChange(rows.filter((row) => row.key !== key))

  return (
    <div>
      <ol className="divide-y divide-border">
        {rows.map((row, index) => {
          const problem = problems.get(row.key)
          const note = problem ? undefined : notes.get(row.key)
          const locked = disabled || row.frozen
          const label = `session ${index + 1}`
          const empty = isUndated(row)
          // A session that was planned before shows its plan; a new one asks for its name.
          const planned = row.material !== undefined
          const canRemove = !disabled && !row.frozen && row.removable && rows.length > 1
          const field = cn(
            empty && !locked && 'border-dashed bg-surface-muted',
            problem && 'border-danger',
          )
          return (
            <li key={row.key} className="py-4 first:pt-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full border text-note font-semibold tabular-nums',
                      isDated(row)
                        ? 'border-brand bg-brand text-brand-ink'
                        : 'border-border-strong text-ink-secondary',
                    )}
                  >
                    {index + 1}
                  </span>
                  {planned && renaming !== row.key ? (
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-body-strong text-ink">
                        {row.name.trim() || `Session ${index + 1}`}
                      </p>
                      <p className="text-note text-ink-secondary">{row.material}</p>
                    </div>
                  ) : (
                    <Input
                      aria-label={`Name of ${label}`}
                      placeholder={`Session ${index + 1}`}
                      value={row.name}
                      maxLength={80}
                      disabled={disabled}
                      autoFocus={renaming === row.key}
                      onChange={(e) => set(row.key, { name: e.target.value })}
                      onBlur={() => setRenaming(null)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' || renaming !== row.key) return
                        e.preventDefault()
                        setRenaming(null)
                      }}
                      wrapperClassName="min-w-0 flex-1"
                    />
                  )}
                  <span className="w-16 shrink-0 text-right text-small text-ink-secondary">
                    {lengthLabel(row.minutes)}
                  </span>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <Input
                    type="date"
                    aria-label={`Date of ${label}`}
                    value={row.date}
                    onChange={(e) => set(row.key, { date: e.target.value })}
                    disabled={locked}
                    aria-invalid={problem ? true : undefined}
                    wrapperClassName="min-w-0 flex-1 sm:w-36 sm:flex-none"
                    className={cn('px-2.5 text-small', field)}
                  />
                  <Input
                    type="time"
                    aria-label={`Start of ${label}`}
                    value={row.startTime}
                    onChange={(e) => set(row.key, { startTime: e.target.value })}
                    disabled={locked}
                    aria-invalid={problem ? true : undefined}
                    wrapperClassName="w-24 shrink-0 sm:w-28"
                    className={cn('px-2.5 text-small', field)}
                  />
                  <Input
                    type="time"
                    aria-label={`End of ${label}`}
                    value={row.endTime}
                    onChange={(e) => set(row.key, { endTime: e.target.value })}
                    disabled={locked}
                    aria-invalid={problem ? true : undefined}
                    wrapperClassName="w-24 shrink-0 sm:w-28"
                    className={cn('px-2.5 text-small', field)}
                  />
                  <span className="flex w-10 shrink-0 justify-end">
                    {planned ? (
                      <ActionMenu
                        label={`Actions for ${label}`}
                        entries={[
                          {
                            key: 'rename',
                            label: 'Rename',
                            icon: PencilLine,
                            disabled,
                            // After the menu has given the focus back.
                            onSelect: () => setTimeout(() => setRenaming(row.key)),
                          },
                          {
                            key: 'clear',
                            label: 'Clear the date',
                            icon: CalendarX2,
                            disabled: locked || empty,
                            onSelect: () =>
                              onChange(
                                rows.map((r) =>
                                  r.key === row.key
                                    ? { ...r, date: '', startTime: '', endTime: '' }
                                    : r,
                                ),
                              ),
                          },
                          {
                            key: 'remove',
                            label: 'Remove session',
                            icon: Trash2,
                            danger: true,
                            disabled: !canRemove,
                            onSelect: () => remove(row.key),
                          },
                        ]}
                      />
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${label}`}
                        disabled={!canRemove}
                        onClick={() => remove(row.key)}
                      >
                        <Trash2 className="size-5" aria-hidden />
                      </Button>
                    )}
                  </span>
                </div>
              </div>
              {row.frozen || !row.removable ? (
                <p className="mt-2 flex items-start gap-2 pl-11 text-small text-ink-secondary">
                  <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {row.frozen
                    ? 'Attendance has been taken, so its times can no longer change.'
                    : 'Check-in attempts were made, so it can move but cannot be removed.'}
                </p>
              ) : null}
              {problem || note ? (
                <p
                  role={problem ? 'alert' : 'status'}
                  className={cn(
                    'mt-2 flex items-start gap-2 pl-11 text-small-strong',
                    problem ? 'text-danger' : 'text-ink',
                  )}
                >
                  <CircleAlert
                    className={cn('mt-0.5 size-4 shrink-0', problem ? '' : 'text-brand-fg')}
                    aria-hidden
                  />
                  {problem ?? note}
                </p>
              ) : null}
            </li>
          )
        })}
      </ol>
      <Button
        variant="ghost"
        icon={Plus}
        disabled={disabled || rows.length >= MAX_BLOCKS}
        onClick={() => onChange([...rows, newRow({ minutes: rows.at(-1)?.minutes ?? null })])}
      >
        Add a session
      </Button>
      <p className="mt-3 max-w-reading text-note text-ink-secondary">
        {datedCount(rows) < rows.length
          ? 'You can save now and add the other dates later. Every session needs a date before you publish. '
          : ''}
        Times are in {zoneLabel(timeZone)}. The end follows the session’s length until you change
        it.
      </p>
    </div>
  )
}
