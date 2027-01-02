import type { Locale } from '../contracts/preferences'

/**
 * The organisation terms (docs/terms/organisation-terms.md), which an organisation's owner accepts
 * before anyone can use the organisation in Teach (ADR 024). A change to what a term means is a
 * new version, with new text in `packages/i18n/src/terms` and new hashes here.
 */
export const ORGANISATION_TERMS_VERSIONS = [
  '2027-01',
  // The roles of ADR 029 in terms 24 and 28, and a move between classes of the same price (ADR 027).
  '2027-01.2',
] as const
export type OrganisationTermsVersion = (typeof ORGANISATION_TERMS_VERSIONS)[number]

/** The one that is asked for now. */
export const ORGANISATION_TERMS_VERSION = '2027-01.2' satisfies OrganisationTermsVersion

/**
 * SHA-256 of each language's text, as `JSON.stringify` writes the `TermsDocument`. Recorded on
 * each acceptance, so that the words a person agreed to can be checked later.
 */
export const ORGANISATION_TERMS_HASHES: Record<OrganisationTermsVersion, Record<Locale, string>> = {
  '2027-01': {
    en: '767937f84810dab04d600a54f1c90598114df8608c1595a6f992938ef15d2dc0',
    zh: 'b63eee7d2776cf96e00732c8c8a2cfe541c9f1940e3e5a6f84341099852587c7',
  },
  '2027-01.2': {
    en: '7538b14a133009dbe3554ce1f86c3980cdbdbf327cd5f82c145a2918bbeb9ad2',
    zh: 'b19eed579e6b4d0d9ca789bb155791869e5bad79a138eb99d55d60400bab2a38',
  },
}
