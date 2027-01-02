import {
  type Locale,
  ORGANISATION_TERMS_VERSION,
  type OrganisationTermsVersion,
} from '@elevate/core'
import { organisationTerms, type Term } from '@elevate/i18n'
import { Button, cn, Dialog } from '@elevate/web-ui'
import { usePreferences, useT } from '@elevate/web-ui/preferences'
import { useState } from 'react'

function TermItem({ term }: { term: Term }) {
  return (
    <li value={term.n}>
      {term.lead ? <strong className="font-semibold">{term.lead} </strong> : null}
      {term.text}
      {term.bullets ? (
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {term.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      ) : null}
      {term.after ? <p className="mt-1">{term.after}</p> : null}
    </li>
  )
}

/**
 * The organisation terms, in the language on screen. The text and its version come from the same
 * build, so what is read is what an acceptance names.
 */
export function TermsText({
  version = ORGANISATION_TERMS_VERSION,
  locale: chosen,
  className,
}: {
  version?: OrganisationTermsVersion
  locale?: Locale
  className?: string
}) {
  const { locale, t } = usePreferences()
  const terms = organisationTerms[version][chosen ?? locale]
  return (
    <div className={cn('max-w-reading space-y-4 text-small text-ink', className)}>
      <div>
        <h3 className="font-semibold text-ink">{terms.title}</h3>
        <p className="text-note text-ink-tertiary">{t('terms.version', { version })}</p>
      </div>
      <p>{terms.intro}</p>
      {terms.sections.map((section) => (
        <section key={section.heading} className="space-y-2">
          <h4 className="font-semibold text-ink">{section.heading}</h4>
          {section.blocks.map((block) =>
            'note' in block ? (
              <p key={block.note}>{block.note}</p>
            ) : (
              <ol key={block.n} start={block.n} className="list-decimal pl-6">
                <TermItem term={block} />
              </ol>
            ),
          )}
        </section>
      ))}
    </div>
  )
}

/** The box a person ticks to accept, with the way to read the terms where they are not on screen. */
export function TermsAgreement({
  checked,
  onChange,
  error,
  readable = true,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
  /** False where the page already shows the terms in full. */
  readable?: boolean
}) {
  const t = useT()
  const [reading, setReading] = useState(false)
  return (
    <div className="space-y-1">
      <label className="flex cursor-pointer items-start gap-2 text-small text-ink">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
          checked={checked}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.checked)}
        />
        {t('terms.agree')}
      </label>
      {readable ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setReading(true)}>
          {t('terms.read')}
        </Button>
      ) : null}
      {error ? <p className="text-note text-danger">{error}</p> : null}
      <Dialog
        open={reading}
        onOpenChange={setReading}
        title={t('organisationSettings.section.terms')}
        className="max-h-[calc(100vh-32px)] max-w-2xl overflow-y-auto"
      >
        <TermsText />
      </Dialog>
    </div>
  )
}
