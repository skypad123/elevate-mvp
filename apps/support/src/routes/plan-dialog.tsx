import {
  CLASS_TIME_ZONE,
  instantToZoned,
  type PlanAction,
  type PlanWhen,
  type SupportPlan,
  zonedToInstant,
} from '@elevate/core'
import { Button, cn, Dialog, Input, useToast } from '@elevate/web-ui'
import { unwrap } from '@elevate/web-ui/portal'
import { type MessageKey, useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { type FormEvent, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'
import { usePlansChanged } from '../lib/queries'

const CONFIRM: Record<PlanAction, MessageKey> = {
  publish: 'planDetail.publish',
  discontinue: 'planDetail.discontinue',
  withdraw: 'planDetail.withdraw',
  resume: 'planDetail.republish',
  makeDefault: 'planDetail.makeDefault',
  delete: 'planDetail.delete',
}

/** Asks before anything that changes a plan's status; publishing and discontinuing take a time. */
export function PlanDialog({
  action,
  plan,
  onClose,
}: {
  action: PlanAction
  plan: SupportPlan
  onClose: () => void
}) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const navigate = useNavigate()
  const changed = usePlansChanged()
  const { toast } = useToast()
  const form = useId()
  const timed = action === 'publish' || action === 'discontinue'
  const planned = action === 'publish' ? plan.publishAt : plan.discontinueAt
  const start = instantToZoned(planned ?? Date.now() + 24 * 60 * 60 * 1000, CLASS_TIME_ZONE)
  const [later, setLater] = useState(timed && planned !== null)
  const [date, setDate] = useState(start.date)
  const [time, setTime] = useState(planned ? start.time : '09:00')
  const [passed, setPassed] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = plan.name

  const title = {
    publish: t('planDialog.publish.title', { name }),
    discontinue: t('planDialog.discontinue.title', { name }),
    withdraw: t('planDialog.withdraw.title', { name }),
    resume: t('planDialog.resume.title', { name }),
    makeDefault: t('planDialog.default.title', { name }),
    delete: t('planDialog.delete.title', { name }),
  }[action]
  const description = {
    publish: plan.organisation
      ? t('planDialog.publish.one', { organisation: plan.organisation.displayName })
      : t('planDialog.publish.all'),
    discontinue: t('planDialog.discontinue.description', { count: plan.organisationCount }),
    withdraw: t('planDialog.withdraw.description'),
    resume: t('planDialog.resume.description'),
    makeDefault: t('planDialog.default.description'),
    delete: t('planDialog.delete.description'),
  }[action]

  async function call(json: PlanWhen) {
    const param = { id: plan.id }
    const one = api.support.plans[':id']
    switch (action) {
      case 'publish':
        return unwrap(await one.publish.$post({ param, json }))
      case 'discontinue':
        return unwrap(await one.discontinue.$post({ param, json }))
      case 'withdraw':
        return unwrap(await one.withdraw.$post({ param }))
      case 'resume':
        return unwrap(await one.resume.$post({ param }))
      case 'makeDefault':
        return unwrap(await one.default.$post({ param }))
      case 'delete':
        return unwrap(await one.$delete({ param }))
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const at = timed && later ? zonedToInstant(date, time, CLASS_TIME_ZONE) : null
    if (at && at.getTime() <= Date.now()) {
      setPassed(true)
      return
    }
    setBusy(true)
    try {
      await call(at ? { at: at.toISOString() } : {})
      // The page of a deleted plan would only answer that there is none.
      if (action === 'delete') navigate('/plans', { replace: true })
      await changed()
      toast({
        tone: 'success',
        title: action === 'delete' ? t('planDialog.deleted') : t('planDialog.done'),
      })
      onClose()
    } catch (error) {
      toast({ tone: 'danger', title: t('common.actionFailed'), description: errorMessage(error) })
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form={form}
            variant={action === 'delete' ? 'danger' : 'primary'}
            loading={busy}
          >
            {timed && later
              ? t('planDialog.schedule')
              : action === 'resume' && plan.status === 'ending'
                ? t('planDetail.keep')
                : t(CONFIRM[action])}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit}>
        {timed ? (
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-small font-semibold text-ink">
                {t('planDialog.when')}
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([false, true] as const).map((value) => (
                  <label
                    key={String(value)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-card border p-3 text-small-strong text-ink',
                      later === value ? 'border-brand bg-brand-tint/40' : 'border-border-strong',
                    )}
                  >
                    <input
                      type="radio"
                      name="when"
                      checked={later === value}
                      onChange={() => setLater(value)}
                      className="size-4 shrink-0 accent-[var(--brand)]"
                    />
                    {value ? t('planDialog.later') : t('planDialog.now')}
                  </label>
                ))}
              </div>
            </fieldset>
            {later ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="date"
                  label={t('planDialog.date')}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setPassed(false)
                  }}
                  error={passed ? t('planDialog.timePassed') : undefined}
                  required
                />
                <Input
                  type="time"
                  label={t('planDialog.time')}
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value)
                    setPassed(false)
                  }}
                  required
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </Dialog>
  )
}
