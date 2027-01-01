import {
  ENTITY_TYPES,
  type EntityType,
  isValidUen,
  normaliseUen,
  type PayeeInput,
  UEN_EXAMPLE,
} from '@elevate/core'
import { Button, cn, Dialog, Input, NativeSelect } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import { type FormEvent, useId, useState } from 'react'
import { useCurrentProfile } from '../lib/profile'

const KINDS = ['individual', 'company'] as const

/**
 * Asked once, before the organisation's Stripe account is made: whether a person or a company is
 * paid. The organisation itself is not one or the other (ADR 018); Stripe's account is, for good.
 * Details given before organisations had plans are filled in.
 */
export function PayeeDialog({
  open,
  onClose,
  busy,
  onContinue,
}: {
  open: boolean
  onClose: () => void
  busy: boolean
  onContinue: (payee: PayeeInput) => void
}) {
  const t = useT()
  const form = useId()
  const entity = useCurrentProfile().profile?.legalEntity ?? null
  const [kind, setKind] = useState<PayeeInput['kind'] | null>(entity ? 'company' : null)
  const [uen, setUen] = useState(entity?.uen ?? '')
  const [legalName, setLegalName] = useState(entity?.legalName ?? '')
  const [entityType, setEntityType] = useState<EntityType>(entity?.entityType ?? 'private_limited')
  // The UEN is checked once the field is left or the form is sent, not from the first keystroke.
  const [checked, setChecked] = useState(false)
  const wrongUen = !!uen.trim() && !isValidUen(normaliseUen(uen), entityType)

  function submit(e: FormEvent) {
    e.preventDefault()
    setChecked(true)
    if (kind === 'individual') onContinue({ kind })
    if (kind === 'company' && !wrongUen) onContinue({ kind, uen, legalName, entityType })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      className="max-h-[calc(100vh-32px)] overflow-y-auto"
      title={t('payee.title')}
      description={t('payee.description')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={form} loading={busy} disabled={!kind}>
            {t('payee.continue')}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="sr-only">{t('payee.choice')}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {KINDS.map((option) => (
              <label
                key={option}
                className={cn(
                  'flex cursor-pointer items-start gap-2 rounded-card border p-3',
                  kind === option ? 'border-brand bg-brand-tint/40' : 'border-border-strong',
                )}
              >
                <input
                  type="radio"
                  name="payee"
                  value={option}
                  checked={kind === option}
                  onChange={() => setKind(option)}
                  className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
                />
                <span>
                  <span className="block text-small-strong text-ink">{t(`payee.${option}`)}</span>
                  <span className="block text-note text-ink-secondary">
                    {t(`payee.${option}.hint`)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {kind === 'company' ? (
          <div className="space-y-4">
            <NativeSelect
              label={t('company.legalForm')}
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as EntityType)}
            >
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`entityType.${type}`)}
                </option>
              ))}
            </NativeSelect>
            <Input
              label={t('company.uen')}
              hint={t('payee.uen.hint', { example: UEN_EXAMPLE[entityType] })}
              error={
                checked && wrongUen
                  ? t('payee.uen.invalid', { example: UEN_EXAMPLE[entityType] })
                  : undefined
              }
              value={uen}
              onChange={(e) => setUen(e.target.value)}
              onBlur={() => setChecked(true)}
              required
              maxLength={40}
              autoCapitalize="characters"
            />
            <Input
              label={t('company.legalName')}
              hint={t('payee.legalName.hint')}
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              required
              minLength={2}
              maxLength={200}
            />
          </div>
        ) : null}
      </form>
    </Dialog>
  )
}
