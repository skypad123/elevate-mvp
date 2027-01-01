import type { PersonDetail } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  DescriptionList,
  Dialog,
  EmptyState,
  formatDate,
  PageHeader,
  Skeleton,
  StatCard,
  StatGrid,
  statusLabel,
  Textarea,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { errorMessage, usePortalAuth } from '@elevate/web-ui/portal'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { eraseCoordinates, usePerson } from '../lib/queries'

const ROLE_ON_PROFILE = { owner: 'Owner', manager: 'Manager', writer: 'Writer' } as const

export function Person() {
  const { id = '' } = useParams()
  const query = usePerson(id)
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.isError)
    return (
      <EmptyState
        tone="danger"
        title="Could not load this person"
        body={errorMessage(query.error)}
      />
    )
  return <PersonView person={query.data} />
}

/**
 * Someone with an account. Teaching is not on this page: a person owns or belongs to organisations,
 * and each has its own page with its courses and payouts. Staff access is in Settings.
 */
function PersonView({ person }: { person: PersonDetail }) {
  const { hasRole } = usePortalAuth()
  const isSuperAdmin = hasRole('super_admin')
  const staff = person.roles.length > 0

  return (
    <>
      <Link
        to="/people"
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> People
      </Link>
      <PageHeader
        eyebrow={staff ? 'Staff' : 'Person'}
        title={person.name ?? person.email}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{person.email}</span>
            {person.roles.map((r) => (
              <Badge key={r} tone="info">
                {statusLabel(r)}
              </Badge>
            ))}
          </span>
        }
      />

      <StatGrid>
        <StatCard label="Active enrolments" value={person.stats.enrollments} />
        <StatCard label="Organisations" value={person.profiles.length} />
        <StatCard label="Joined" value={formatDate(person.createdAt)} />
      </StatGrid>

      <WithAside
        className="mt-6"
        aside={
          <>
            <Card as="section">
              <CardHeader title="Account" />
              <DescriptionList
                items={[
                  { label: 'Name', value: person.name ?? '—' },
                  { label: 'Email', value: person.email },
                ]}
              />
            </Card>
            {staff ? (
              <Card as="section">
                <CardHeader title="Staff access" description="Given and taken away in Settings." />
                <Button asChild variant="secondary" size="sm">
                  <Link to="/settings">Open Settings</Link>
                </Button>
              </Card>
            ) : null}
            {isSuperAdmin ? <EraseLocationCard person={person} /> : null}
          </>
        }
      >
        <Card as="section">
          <CardHeader
            title="Organisations"
            description="The organisations this person owns or belongs to. Courses and payouts are on each one’s page."
          />
          {person.profiles.length === 0 ? (
            <p className="text-small text-ink-tertiary">
              This person is not part of any organisation.
            </p>
          ) : (
            <ul
              className={cn(
                'grid grid-cols-1 gap-x-8',
                person.profiles.length > 1 && '2xl:grid-cols-2',
              )}
            >
              {person.profiles.map((profile) => (
                <li key={profile.id} className="border-t border-border">
                  <Link
                    to={`/organisations/${profile.id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:text-brand-fg"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{profile.displayName}</span>
                      <span className="text-note text-ink-tertiary">
                        {profile.type === 'corporate' ? 'Corporate' : 'Personal'} ·{' '}
                        {ROLE_ON_PROFILE[profile.role]}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {profile.status === 'approved' ? null : <Badge tone="warning">Closed</Badge>}
                      <ArrowRight className="size-4 text-ink-tertiary" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </WithAside>
    </>
  )
}

/**
 * A privacy request: deletes the coordinates of every check-in and attempt this person made in a
 * class. Their attendance is kept, with its distance and accuracy. Super admin only; the reason
 * and the count go into the audit log. See docs/runbooks/erase-coordinates.md.
 */
function EraseLocationCard({ person }: { person: PersonDetail }) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [erased, setErased] = useState<number | null>(null)
  const readings = (n: number) => (n === 1 ? '1 location reading' : `${n} location readings`)

  async function erase() {
    setBusy(true)
    try {
      const result = await eraseCoordinates(person.id, reason.trim())
      setErased(result.erased)
      toast({
        tone: 'success',
        title: 'Location data erased',
        description: readings(result.erased),
      })
      setOpen(false)
      setReason('')
    } catch (error) {
      toast({ tone: 'danger', title: 'Erasing failed', description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section">
      <CardHeader
        title="Location data"
        description="The coordinates sent with this person’s class check-ins. Erase them when they ask for their location data to be deleted."
      />
      {erased !== null ? (
        <p className="mb-3 text-small text-ink-secondary">
          Erased {readings(erased)}. The erasure is in the audit log.
        </p>
      ) : null}
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        Erase location data
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => !o && setOpen(false)}
        title={`Erase the location data of ${person.name ?? person.email}?`}
        description="Every coordinate this person sent when checking in to a class is deleted, in every class. Their attendance stays as it is, with its distance and accuracy. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={reason.trim().length < 3}
              onClick={erase}
            >
              Erase location data
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          hint="Kept in the audit log with the number of readings erased."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Privacy request by email on…"
        />
      </Dialog>
    </Card>
  )
}
