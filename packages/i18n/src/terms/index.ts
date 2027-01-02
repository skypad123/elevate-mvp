import type { Locale, OrganisationTermsVersion } from '@elevate/core'
import { organisationTerms2027012En } from './organisation-2027-01.2.en'
import { organisationTerms2027012Zh } from './organisation-2027-01.2.zh'
import { organisationTerms202701En } from './organisation-2027-01.en'
import { organisationTerms202701Zh } from './organisation-2027-01.zh'
import type { TermsDocument } from './types'

export type { Term, TermsDocument, TermsSection } from './types'

/**
 * Every published version of the organisation terms. A version's text is never edited once it
 * is published: `ORGANISATION_TERMS_HASHES` in @elevate/core pins it, and a test checks the pin.
 */
export const organisationTerms: Record<OrganisationTermsVersion, Record<Locale, TermsDocument>> = {
  '2027-01': { en: organisationTerms202701En, zh: organisationTerms202701Zh },
  '2027-01.2': { en: organisationTerms2027012En, zh: organisationTerms2027012Zh },
}
