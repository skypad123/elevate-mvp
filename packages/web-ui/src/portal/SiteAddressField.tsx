import { normaliseSiteSlug, siteSlugProblem, siteUrl } from '@elevate/core'
import type { MessageKey } from '@elevate/i18n'
import { Input } from '../components/Input'
import { useT } from '../preferences'

/** What is wrong with a typed address, as a message, or null. Whether it is taken is the API's. */
export function siteAddressProblem(typed: string): MessageKey | null {
  const problem = siteSlugProblem(normaliseSiteSlug(typed))
  return problem && `siteAddress.problem.${problem}`
}

/**
 * The name of a profile's course site, as Teach asks for it and Support settles it. Under the box
 * is the whole address it makes, on `learnerUrl`, the learner domain.
 */
export function SiteAddressField({
  value,
  onChange,
  learnerUrl,
  error,
  required,
}: {
  value: string
  onChange: (value: string) => void
  learnerUrl: string
  error?: string
  required?: boolean
}) {
  const t = useT()
  const slug = normaliseSiteSlug(value)
  const problem = slug ? siteAddressProblem(slug) : null
  return (
    <Input
      label={t('siteAddress.label')}
      hint={
        slug && !problem
          ? t('siteAddress.hint.address', {
              address: siteUrl(learnerUrl, slug).replace(/^https?:\/\//, ''),
            })
          : t('siteAddress.hint.rules')
      }
      error={error ?? (problem ? t(problem) : undefined)}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      maxLength={60}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
    />
  )
}
