/**
 * 简体中文. Each area in `areas/<area>.zh.ts` is checked against its English file when it is
 * compiled (`satisfies`), so a missing or unknown key is a type error in that file. A key that is
 * missing here would fall back to English at runtime; the catalog test lists such keys.
 *
 * Terms, so that areas agree:
 *
 * - organisation 机构, 教学机构 where it would be unclear (never 档案) · company 公司
 * - subscription plan 方案 · seat 席位 · storage 存储空间 · publish 发布 · discontinue 停用
 * - owner 所有者 · superadmin 超级管理员 · admin 管理员 · standard member 普通成员 · member 成员 · invitation 邀请
 * - learner 学员 · teacher 教师 · Elevate staff Elevate 员工
 * - course 课程 · lesson 课时 · item (video, audio, text, quiz) 内容 · quiz 测验 · prerequisite 先修课时
 * - live 已上线 · draft 草稿 · archived 已归档 · on hold 暂停招生 · changes 更改
 * - application 申请 · review 审核 · payout account 收款账户 · earnings 收入 · commission 佣金
 * - legal name 法定名称 · legal-name check 法定名称核对 · sign in 登录 · sign out 退出登录
 * - business profile (the ACRA document a company uploads) 商业档案 · Stripe onboarding 开通
 * - on a Stripe account: charges 收款 · payouts 提现. Elsewhere "payouts" is the teacher's
 *   money matters as a whole, 收款; money on its way to the bank is 款项.
 * - leave an organisation 离开 (never 退出, which is half of "sign out")
 * - Elevate, Teach, Support, Stripe and UEN stay as they are.
 * - The learner app: enrol / enrolment 报名 (never 注册) · checkout 结账 · pay 支付 · payment 付款 ·
 *   promo code 优惠码 · receipt 收据 · refund 退款 · original payment method 原付款方式 ·
 *   sign-in code 登录验证码 · create an account 创建账户 · My Learning 我的学习 ·
 *   attempt 作答（次） · pass mark 及格线 · score 得分 · locked 未解锁 · certificate 证书 ·
 *   verify 验证 · Certificate of completion 结业证书 · item types 视频 / 音频 / 图文 / 测验.
 *   Counters: 门课程 · 个课时 · 项内容 · 道题 · 次.
 * - Scheduled classes: class 班级 · session (one block of a class) 课节, 这节课 · check in 签到 ·
 *   check-in code 签到码 · instructor 讲师 · venue 上课地点 · remote 线上 · mark present 标记为出席 ·
 *   overturn 撤销 · dispute 申诉 · upheld 维持 · voided 作废 · class materials 班级资料 · file 文件 ·
 *   open (a lesson or file) 开放 · joining details 加入方式 · class certificate 班级证书 ·
 *   counted as attended 计为出席.
 *
 * Style: address the reader as 您; a half-width space between Chinese and Latin letters or
 * digits; full-width punctuation (，。：；？！（）“”) in Chinese sentences.
 */
import type { Messages } from '../types'
import { apiErrorZh } from './areas/apiError.zh'
import { applicationZh } from './areas/application.zh'
import { chromeZh } from './areas/chrome.zh'
import { commonZh } from './areas/common.zh'
import { domainZh } from './areas/domain.zh'
import { emailZh } from './areas/email.zh'
import { invitationZh } from './areas/invitation.zh'
import { learnerAuthZh } from './areas/learnerAuth.zh'
import { learnerCertificateZh } from './areas/learnerCertificate.zh'
import { learnerCheckoutZh } from './areas/learnerCheckout.zh'
import { learnerClassZh } from './areas/learnerClass.zh'
import { learnerClassesZh } from './areas/learnerClasses.zh'
import { learnerCommonZh } from './areas/learnerCommon.zh'
import { learnerCourseZh } from './areas/learnerCourse.zh'
import { learnerExploreZh } from './areas/learnerExplore.zh'
import { learnerLearnZh } from './areas/learnerLearn.zh'
import { membersZh } from './areas/members.zh'
import { organisationFormZh } from './areas/organisationForm.zh'
import { payeeZh } from './areas/payee.zh'
import { paymentsZh } from './areas/payments.zh'
import { planZh } from './areas/plan.zh'
import { portalAuthZh } from './areas/portalAuth.zh'
import { siteAddressZh } from './areas/siteAddress.zh'
import { siteBrandingZh } from './areas/siteBranding.zh'
import { supportCompanyZh } from './areas/supportCompany.zh'
import { supportPlansZh } from './areas/supportPlans.zh'
import { supportProfileZh } from './areas/supportProfile.zh'
import { supportProfilesZh } from './areas/supportProfiles.zh'
import { supportRecoveryZh } from './areas/supportRecovery.zh'
import { supportStaffZh } from './areas/supportStaff.zh'
import { teachDashboardZh } from './areas/teachDashboard.zh'
import { teachSettingsZh } from './areas/teachSettings.zh'
import { teachShellZh } from './areas/teachShell.zh'
import { termsZh } from './areas/terms.zh'
import { uiZh } from './areas/ui.zh'
import { userSettingsZh } from './areas/userSettings.zh'

/** Every area, for the test that no key is defined twice. Keep in step with `zh`. */
export const zhAreas: readonly Readonly<Record<string, string>>[] = [
  chromeZh,
  commonZh,
  domainZh,
  uiZh,
  teachShellZh,
  teachDashboardZh,
  teachSettingsZh,
  termsZh,
  userSettingsZh,
  paymentsZh,
  membersZh,
  invitationZh,
  organisationFormZh,
  payeeZh,
  planZh,
  supportPlansZh,
  portalAuthZh,
  applicationZh,
  supportProfilesZh,
  supportStaffZh,
  supportProfileZh,
  siteAddressZh,
  siteBrandingZh,
  supportCompanyZh,
  supportRecoveryZh,
  apiErrorZh,
  learnerCommonZh,
  learnerExploreZh,
  learnerAuthZh,
  learnerCourseZh,
  learnerCheckoutZh,
  learnerLearnZh,
  learnerCertificateZh,
  learnerClassZh,
  learnerClassesZh,
  emailZh,
]

export const zh: Partial<Messages> = {
  ...chromeZh,
  ...commonZh,
  ...domainZh,
  ...uiZh,
  ...teachShellZh,
  ...teachDashboardZh,
  ...teachSettingsZh,
  ...termsZh,
  ...userSettingsZh,
  ...paymentsZh,
  ...membersZh,
  ...invitationZh,
  ...organisationFormZh,
  ...payeeZh,
  ...planZh,
  ...supportPlansZh,
  ...portalAuthZh,
  ...applicationZh,
  ...supportProfilesZh,
  ...supportStaffZh,
  ...supportProfileZh,
  ...siteAddressZh,
  ...siteBrandingZh,
  ...supportCompanyZh,
  ...supportRecoveryZh,
  ...apiErrorZh,
  ...learnerCommonZh,
  ...learnerExploreZh,
  ...learnerAuthZh,
  ...learnerCourseZh,
  ...learnerCheckoutZh,
  ...learnerLearnZh,
  ...learnerCertificateZh,
  ...learnerClassZh,
  ...learnerClassesZh,
  ...emailZh,
}
