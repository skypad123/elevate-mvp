/**
 * The tabs of a person's own settings, in order: themselves, then one for each role they have. The
 * same page is in the learner app, Teach and Support, because each of those has its own sign-in.
 */
export const ACCOUNT_TABS = ['you', 'student', 'teaching', 'support'] as const
export type AccountTab = (typeof ACCOUNT_TABS)[number]

/** The tabs to show. A role that the person does not have gets none. */
export function accountTabs(has: {
  student: boolean
  teaching: boolean
  support: boolean
}): AccountTab[] {
  return ACCOUNT_TABS.filter((tab) => tab === 'you' || has[tab])
}

/** The tab an address asks for, or the person's own when it asks for one they do not have. */
export function openAccountTab(asked: string | null | undefined, tabs: AccountTab[]): AccountTab {
  return tabs.find((tab) => tab === asked) ?? 'you'
}
