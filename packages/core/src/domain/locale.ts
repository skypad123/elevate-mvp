import { type Locale, type LocalePreference, localeSchema } from '../contracts/preferences'

/**
 * The one language rule (ADR 010, ADR 020). In order:
 * 1. `chosen`, when a person chose `en` or `zh`: on this device before signing in, or on their
 *    account (`preferencesIn`), which a device repeats while they are signed in;
 * 2. `param`, a `?lang` value, when it is a supported locale;
 * 3. `zh`, when the first device language's primary subtag is `zh` (Traditional tags included);
 * 4. `en`.
 *
 * The pre-paint scripts (`public/preferences-init.js` in the learner app, Teach and Support) copy
 * it, because a classic script can't import. Change them together.
 */
export function resolveLocale(input: {
  chosen: LocalePreference
  param?: string | null
  deviceLanguages: readonly string[]
}): Locale {
  if (input.chosen !== 'system') return input.chosen
  const param = localeSchema.safeParse(input.param)
  if (param.success) return param.data
  return primarySubtag(input.deviceLanguages[0]) === 'zh' ? 'zh' : 'en'
}

function primarySubtag(tag: string | undefined): string {
  return (tag ?? '').split('-')[0]?.toLowerCase() ?? ''
}
