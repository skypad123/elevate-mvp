import type { Locale } from '../contracts/preferences'

/**
 * The organisation terms (docs/terms/organisation-terms.md), which an organisation's owner accepts
 * before anyone can use the organisation in Teach (ADR 024). A change to what a term means is a
 * new version, with new text in `packages/i18n/src/terms` and new hashes here.
 */
export const ORGANISATION_TERMS_VERSION = '2027-01'
export type OrganisationTermsVersion = typeof ORGANISATION_TERMS_VERSION

/**
 * SHA-256 of each language's text, as `JSON.stringify` writes the `TermsDocument`. Recorded on
 * each acceptance, so that the words a person agreed to can be checked later.
 */
export const ORGANISATION_TERMS_HASHES: Record<OrganisationTermsVersion, Record<Locale, string>> = {
  '2027-01': {
    en: '767937f84810dab04d600a54f1c90598114df8608c1595a6f992938ef15d2dc0',
    zh: 'b63eee7d2776cf96e00732c8c8a2cfe541c9f1940e3e5a6f84341099852587c7',
  },
}
