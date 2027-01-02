/**
 * English is the source of truth: its keys define `MessageKey`, so a typo in `t('…')` is a type
 * error, and every other catalog is checked against these keys.
 *
 * The catalog is written one area at a time in `areas/<area>.en.ts` (and `<area>.zh.ts`) and put
 * together here. Keys are flat, dot-separated and start with their area. `{name}` placeholders
 * are interpolated by `translate`.
 *
 * Translated today: the whole learner app; navigation, the Settings/Preferences/Profile screens,
 * and the organisation screens of Teach and Support (the Teach dashboard and start page,
 * members, invitations, the form that opens an organisation, its plan, Support's
 * organisation and plan screens), the sign-in and verify pages of Teach and Support, and the learner emails. Other
 * pages are still English. The `apiError` area words the API's
 * error codes (ADR 010).
 *
 * To add an area: write the two files, then add it to `enAreas` and to `en` below, and to the
 * same two places in `zh.ts`. `test/catalog.test.ts` fails if the two lists disagree or if two
 * areas define the same key.
 */
import { apiErrorEn } from './areas/apiError.en'
import { applicationEn } from './areas/application.en'
import { chromeEn } from './areas/chrome.en'
import { commonEn } from './areas/common.en'
import { domainEn } from './areas/domain.en'
import { emailEn } from './areas/email.en'
import { invitationEn } from './areas/invitation.en'
import { learnerAuthEn } from './areas/learnerAuth.en'
import { learnerCertificateEn } from './areas/learnerCertificate.en'
import { learnerCheckoutEn } from './areas/learnerCheckout.en'
import { learnerClassEn } from './areas/learnerClass.en'
import { learnerClassesEn } from './areas/learnerClasses.en'
import { learnerCommonEn } from './areas/learnerCommon.en'
import { learnerCourseEn } from './areas/learnerCourse.en'
import { learnerExploreEn } from './areas/learnerExplore.en'
import { learnerLearnEn } from './areas/learnerLearn.en'
import { membersEn } from './areas/members.en'
import { organisationFormEn } from './areas/organisationForm.en'
import { payeeEn } from './areas/payee.en'
import { paymentsEn } from './areas/payments.en'
import { planEn } from './areas/plan.en'
import { portalAuthEn } from './areas/portalAuth.en'
import { siteAddressEn } from './areas/siteAddress.en'
import { siteBrandingEn } from './areas/siteBranding.en'
import { supportCompanyEn } from './areas/supportCompany.en'
import { supportPlansEn } from './areas/supportPlans.en'
import { supportProfileEn } from './areas/supportProfile.en'
import { supportProfilesEn } from './areas/supportProfiles.en'
import { supportRecoveryEn } from './areas/supportRecovery.en'
import { supportStaffEn } from './areas/supportStaff.en'
import { teachDashboardEn } from './areas/teachDashboard.en'
import { teachSettingsEn } from './areas/teachSettings.en'
import { teachShellEn } from './areas/teachShell.en'
import { termsEn } from './areas/terms.en'
import { uiEn } from './areas/ui.en'
import { userSettingsEn } from './areas/userSettings.en'

/** Every area, for the test that no key is defined twice. Keep in step with `en`. */
export const enAreas: readonly Readonly<Record<string, string>>[] = [
  chromeEn,
  commonEn,
  domainEn,
  uiEn,
  teachShellEn,
  teachDashboardEn,
  teachSettingsEn,
  termsEn,
  userSettingsEn,
  paymentsEn,
  membersEn,
  invitationEn,
  organisationFormEn,
  payeeEn,
  planEn,
  supportPlansEn,
  portalAuthEn,
  applicationEn,
  supportProfilesEn,
  supportStaffEn,
  supportProfileEn,
  siteAddressEn,
  siteBrandingEn,
  supportCompanyEn,
  supportRecoveryEn,
  apiErrorEn,
  learnerCommonEn,
  learnerExploreEn,
  learnerAuthEn,
  learnerCourseEn,
  learnerCheckoutEn,
  learnerLearnEn,
  learnerCertificateEn,
  learnerClassEn,
  learnerClassesEn,
  emailEn,
]

export const en = {
  ...chromeEn,
  ...commonEn,
  ...domainEn,
  ...uiEn,
  ...teachShellEn,
  ...teachDashboardEn,
  ...teachSettingsEn,
  ...termsEn,
  ...userSettingsEn,
  ...paymentsEn,
  ...membersEn,
  ...invitationEn,
  ...organisationFormEn,
  ...payeeEn,
  ...planEn,
  ...supportPlansEn,
  ...portalAuthEn,
  ...applicationEn,
  ...supportProfilesEn,
  ...supportStaffEn,
  ...supportProfileEn,
  ...siteAddressEn,
  ...siteBrandingEn,
  ...supportCompanyEn,
  ...supportRecoveryEn,
  ...apiErrorEn,
  ...learnerCommonEn,
  ...learnerExploreEn,
  ...learnerAuthEn,
  ...learnerCourseEn,
  ...learnerCheckoutEn,
  ...learnerLearnEn,
  ...learnerCertificateEn,
  ...learnerClassEn,
  ...learnerClassesEn,
  ...emailEn,
} as const
