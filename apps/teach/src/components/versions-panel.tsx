import type { CourseVersionView, CourseView } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  Dialog,
  formatDate,
  statusLabel,
  statusTone,
  useToast,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { Copy, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useVersionActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { unpublishedMajor, versionLabel } from '../lib/versions'

const learners = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/** "New major version", with what it means, for someone who may publish. */
export function NewMajorVersion({ course }: { course: CourseView }) {
  const { can, path } = useCurrentProfile()
  const { startMajorVersion } = useVersionActions()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const possible =
    course.publishedAt !== null && (course.status === 'live' || course.status === 'draft')
  if (!can('course.publish') || !possible || unpublishedMajor(course)) return null
  const { major } = course.version

  async function create() {
    setBusy(true)
    try {
      const next = await startMajorVersion(course)
      setAsking(false)
      navigate(path(`/courses/${next.id}`), { state: { edit: true } })
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not start the version',
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="ghost" icon={Copy} onClick={() => setAsking(true)}>
        New major version
      </Button>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={`Start v${major + 1} of this course?`}
        description="For a large change: new content, or lessons taken out."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void create()}>
              Create v{major + 1}
            </Button>
          </>
        }
      >
        <ul className="list-disc space-y-2 pl-5 text-small text-ink-secondary">
          <li>
            It starts as a full copy of {versionLabel(course.version)} as published, and is a draft
            until you publish it. Changes in an open draft of v{major} are not copied.
          </li>
          <li>
            When you publish it, new learners get v{major + 1}. Everyone who has v{major} will keep
            v{major}.
          </li>
          <li>v{major} can still get small corrections after that.</li>
        </ul>
      </Dialog>
    </>
  )
}

/** Every version of the course, with what was published when. */
export function VersionsPanel({ course }: { course: CourseView }) {
  return (
    <div className="grid grid-cols-1 gap-4">
      {course.versions.map((version) => (
        <VersionCard key={version.id} version={version} course={course} />
      ))}
    </div>
  )
}

function VersionCard({ version, course }: { version: CourseVersionView; course: CourseView }) {
  const { path, can } = useCurrentProfile()
  const { major } = version.version
  const here = version.id === course.id
  const facts = [
    version.publishedAt ? learners(version.enrolCount) : null,
    version.copiedFrom ? `copied from ${versionLabel(version.copiedFrom)}` : null,
    version.hasDraft
      ? `draft of ${versionLabel({ major, minor: version.version.minor + 1 })} open`
      : null,
  ].filter(Boolean)
  return (
    <Card as="section" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-h3 text-ink tabular-nums">{versionLabel(version.version)}</h2>
          <Badge tone={statusTone[version.status]}>{statusLabel(version.status)}</Badge>
          <span className="text-small text-ink-secondary">{facts.join(' · ')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {here ? (
            <span className="text-small text-ink-tertiary">You are looking at this version</span>
          ) : (
            <Button asChild size="sm" variant="secondary">
              <Link to={path(`/courses/${version.id}`)}>Open v{major}</Link>
            </Button>
          )}
          {!version.publishedAt && major > 1 && can('course.delete') ? (
            <DeleteVersion version={version} course={course} />
          ) : null}
        </div>
      </div>
      {version.releases.length > 0 ? (
        <ul>
          {version.releases.map((release) => (
            <li
              key={release.minor}
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-border py-2 text-small"
            >
              <span className="w-10 font-semibold text-ink tabular-nums">
                {major}.{release.minor}
              </span>
              <span className="w-28 text-ink-secondary tabular-nums">
                {formatDate(release.publishedAt)}
              </span>
              <span className="min-w-0 max-w-reading flex-1 basis-60 break-words text-ink">
                {release.note ?? (release.minor === 0 ? 'First published' : 'No note')}
              </span>
              {release.publishedBy ? (
                <span className="text-ink-tertiary">{release.publishedBy}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small text-ink-secondary">Not published yet.</p>
      )}
    </Card>
  )
}

/** A major version that was never published is deleted like any draft. */
function DeleteVersion({ version, course }: { version: CourseVersionView; course: CourseView }) {
  const { path } = useCurrentProfile()
  const { deleteVersion } = useVersionActions()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const label = `v${version.version.major}`
  const stays = course.versions.find((v) => v.id !== version.id)

  async function remove() {
    setBusy(true)
    try {
      if (version.id === course.id && stays) navigate(path(`/courses/${stays.id}?tab=versions`))
      await deleteVersion(version.id, course)
      toast({ tone: 'success', title: `${label} is deleted` })
      setAsking(false)
    } catch (error) {
      toast({
        tone: 'danger',
        title: `Could not delete ${label}`,
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setAsking(true)}>
        Delete {label}
      </Button>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title={`Delete ${label}?`}
        description="Everything written in it is deleted. This cannot be undone. The published versions stay as they are."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void remove()}>
              Delete {label}
            </Button>
          </>
        }
      />
    </>
  )
}
