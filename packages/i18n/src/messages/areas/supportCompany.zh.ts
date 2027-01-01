import type { supportCompanyEn } from './supportCompany.en'

// A match is 一致 and a mismatch 不一致. "Charges" (Stripe letting the account take payments) is
// 收款功能, the 收款 row of the payout account on the same page; a company "being paid" is 收款.
// A {date} reads like 2026年11月12日: a space before it after a Chinese character, none after it.
export const supportCompanyZh = {
  'companyCard.title': '公司',
  'companyCard.description': '信息由其所有者提供，Elevate 不会与公司注册记录核对。',
  'companyCard.checked': '核对日期',
  'companyCard.checked.by': '{date}，由 {name} 核对',
  'companyCard.rejectionReason': '拒绝原因',
  'companyCard.registryDocument': '商业档案',

  'nameCheck.title': '法定名称核对',
  'nameCheck.description':
    '请核对该公司 Stripe 账户上的法定名称与此公司是否一致。收款无需等待核对，但记录为不一致后会停止收款。',
  'nameCheck.state.match': '名称一致',
  'nameCheck.state.mismatch': '名称不一致',
  'nameCheck.state.waiting': '未核对',
  'nameCheck.state.notStarted': '未开始',
  'nameCheck.notStarted': '该公司尚未开始 Stripe 开通流程，因此暂无可供核对的 Stripe 名称。',

  'nameCheck.stripeName': 'Stripe 账户上的名称',
  'nameCheck.stripeName.notReturned': 'Stripe 未返回法定名称',
  'nameCheck.stripeName.none': '尚无法定名称',
  'nameCheck.openInStripe': '在 Stripe 中打开',
  'nameCheck.companyName': '此档案中的公司',

  'nameCheck.dashboardName': 'Stripe 控制台中显示的法定名称',
  'nameCheck.dashboardName.hint':
    'Stripe 的 API 未返回此账户的法定名称。请在 Stripe 中打开该账户，并照原样输入其中显示的法定名称。该名称会随审计记录一并保存。',

  'nameCheck.mismatch.recorded': '已于 {date}记录为不一致',
  'nameCheck.mismatch.recordedBy': '已于 {date}由 {name} 记录为不一致',
  'nameCheck.mismatch.stripeShowed': '当时 Stripe 显示的名称为“{name}”。已向所有者发送以下说明：',
  'nameCheck.mismatch.stripeShowedNothing': '当时 Stripe 未显示法定名称。已向所有者发送以下说明：',

  'nameCheck.record.match': '已于 {date}记录为一致。',
  'nameCheck.record.matchBy': '已于 {date}由 {name} 记录为一致。',
  'nameCheck.record.checkAgain': '所有者告知 Stripe 账户已更正后，请再次核对。',
  'nameCheck.record.none': '尚无核对记录。',
  'nameCheck.account.active': '账户已启用，因此该公司的课程可供购买。',
  'nameCheck.account.chargesOff': 'Stripe 尚未为此账户启用收款功能，因此该公司暂时无法收款。',
  'nameCheck.account.chargesOn': '在记录名称一致之前，该公司的收款会一直停止。',
  'nameCheck.sentences': '{first}{second}',

  'nameCheck.action.match': '名称一致',
  'nameCheck.action.mismatch': '名称不一致',
  'nameCheck.action.noLongerMatch': '名称已不再一致',

  'nameCheck.matchDialog.title': '要记录名称一致吗？',
  'nameCheck.matchDialog.description':
    '此次核对将记录在您的名下。如果此前记录为不一致，收款将不再因此停止。',
  'nameCheck.matchDialog.company': '公司',
  'nameCheck.matchDialog.confirm': '记录为一致',

  'nameCheck.mismatchDialog.title': '记录名称不一致',
  'nameCheck.mismatchDialog.description':
    '在记录名称一致之前，该公司无法收款。您的说明会通过邮件发送给所有者，因此请写明需要在 Stripe 中更改的内容。',
  'nameCheck.mismatchDialog.note': '不一致之处（将发送给所有者）',
  'nameCheck.mismatchDialog.confirm': '记录为不一致',

  'nameCheck.toast.match': '已记录名称一致',
  'nameCheck.toast.match.active': '该公司可以收款。',
  'nameCheck.toast.match.waiting': 'Stripe 启用收款功能后，该公司即可开始收款。',
  'nameCheck.toast.mismatch': '已记录名称不一致',
  'nameCheck.toast.mismatch.emailed': '已将您的说明通过邮件发送给所有者。',
  'nameCheck.toast.failed': '无法记录核对结果',

  'nameCheck.mismatchDialog.note.hint':
    '至少 10 个字符（已输入 {count} 个）。说明会通过邮件发送给所有者，请写明需要在 Stripe 中修改的内容。',
  'nameCheck.needName': '请先输入 Stripe 中显示的名称。',
  'nameCheck.noLongerDialog.title': '要记录名称已不再一致吗？',
  'nameCheck.noLongerDialog.description':
    '在重新记录名称一致之前，该公司将无法收款。您的说明会通过邮件发送给所有者，请写明需要在 Stripe 中修改的内容。',
} satisfies Record<keyof typeof supportCompanyEn, string>
