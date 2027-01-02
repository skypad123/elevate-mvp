import type { CourseVersion } from '@elevate/core'
import { Button, cn, Dialog } from '@elevate/web-ui'
import { Copy, type LucideIcon, PencilLine } from 'lucide-react'
import { type ComponentProps, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { useVersionActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { versionLabel } from '../lib/versions'

/** The published version that a new draft starts from. */
export type PublishedVersion = {
  id: string
  version: CourseVersion
  enrolCount: number
  onSale: boolean
}
type Kind = 'minor' | 'major'

/**
 * Starts a draft of what is published and opens it. With both kinds to choose from it asks which:
 * an update of this version, or the next major one (ADR 023).
 */
export function NewDraftButton({
  from,
  kinds,
  children = 'New draft',
  ...look
}: {
  from: PublishedVersion
  kinds: Kind[]
  children?: string
} & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const { path } = useCurrentProfile()
  const { startDraft, startMajorVersion } = useVersionActions()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const [kind, setKind] = useState<Kind>(kinds[0] ?? 'minor')
  const [busy, setBusy] = useState(false)
  const name = useId()
  if (kinds.length === 0) return null
  const { major, minor } = from.version
  const now = versionLabel(from.version)
  const next: Record<Kind, string> = {
    minor: versionLabel({ major, minor: minor + 1 }),
    major: versionLabel({ major: major + 1, minor: 0 }),
  }
  const who = (verb: [string, string]) =>
    from.enrolCount === 0
      ? `Anyone enrolled ${verb[0]}`
      : from.enrolCount === 1
        ? `Your 1 learner ${verb[0]}`
        : `Your ${from.enrolCount} learners ${verb[1]}`

  async function start(what: Kind) {
    setBusy(true)
    const course = await (what === 'minor' ? startDraft(from.id) : startMajorVersion(from.id))
    setBusy(false)
    if (course) navigate(path(`/courses/${course.id}/draft`), { state: { edit: true } })
  }

  const icon: LucideIcon = kinds[0] === 'major' ? Copy : PencilLine
  return (
    <>
      <Button
        {...look}
        icon={icon}
        loading={busy && !asking}
        onClick={() =>
          kinds.length === 1 && kind === 'minor' ? void start(kind) : setAsking(true)
        }
      >
        {children}
      </Button>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={kinds.length > 1 ? 'What kind of change is it?' : `Start v${major + 1}?`}
        description={`It starts as a draft, and ${
          from.onSale ? `${now} stays on sale` : `learners keep ${now}`
        } until you publish.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void start(kind)}>
              Start {next[kind]}
            </Button>
          </>
        }
      >
        <fieldset className="space-y-3">
          <legend className="sr-only">Kind of change</legend>
          {kinds.map((k) => (
            <label
              key={k}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-card border p-4 text-small text-ink-secondary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus',
                k === kind ? 'border-brand bg-brand-tint/40' : 'border-border-strong',
              )}
            >
              <input
                type="radio"
                name={name}
                checked={k === kind}
                onChange={() => setKind(k)}
                className="mt-1 size-4 shrink-0 accent-brand"
              />
              <span className="space-y-1">
                <span className="block text-body-strong text-ink">
                  {k === 'minor' ? `An update: ${next.minor}` : `A new edition: ${next.major}`}
                </span>
                {k === 'minor' ? (
                  <>
                    <span className="block">
                      Fix or add things. {who(['gets', 'get'])} it when you publish.
                    </span>
                    <span className="block">
                      What is published can change, but not be taken out.
                    </span>
                  </>
                ) : (
                  <>
                    <span className="block">
                      A full copy of {now}, to rewrite freely and take lessons out of.
                    </span>
                    <span className="block">
                      New learners get v{major + 1}. {who(['keeps', 'keep'])} v{major} and{' '}
                      {from.enrolCount > 1 ? 'their' : 'the'} progress in it.
                    </span>
                  </>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      </Dialog>
    </>
  )
}
