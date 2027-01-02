/** A numbered term. A `lead` is shown in bold before its text; `after` follows its bullets. */
export type Term = {
  n: number
  lead?: string
  text: string
  bullets?: readonly string[]
  after?: string
}

export type TermsSection = {
  heading: string
  blocks: readonly (Term | { note: string })[]
}

/** One version of a set of terms in one language, as a person reads it before accepting. */
export type TermsDocument = {
  title: string
  intro: string
  sections: readonly TermsSection[]
}
