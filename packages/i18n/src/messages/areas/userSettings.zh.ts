import type { userSettingsEn } from './userSettings.en'

export const userSettingsZh = {
  'userSettings.title': '您的设置',
  'userSettings.description': '全局设置适用于每个角色。每个角色可以沿用全局设置，也可以单独设置。',
  'userSettings.tabs': '按角色分类的设置',
  'userSettings.tab.global': '全局',
  'userSettings.tab.student': '学员',
  'userSettings.tab.teaching': 'Teach',

  'userSettings.sections': '{tab}设置',
  'userSettings.section.name': '显示名称',
  'userSettings.section.picture': '头像',
  'userSettings.section.preferences': '偏好设置',
  'userSettings.section.signIn': '登录',
  'userSettings.section.courses': '我的课程',
  'userSettings.section.sites': '课程网站',
  'userSettings.section.organisations': '机构',
  'userSettings.section.details': '详细信息',
  'userSettings.section.branding': '图片和标志',
  'userSettings.section.site': '课程网站',
  'userSettings.section.payments': '收款',
  'userSettings.section.membership': '账户',
  'userSettings.section.access': '您的权限',
  'userSettings.section.staff': '员工',

  'userSettings.name.global': '全局显示名称',
  'userSettings.name.global.description': '用于没有单独名称的每个角色。',
  'userSettings.name.student': '学员显示名称',
  'userSettings.name.student.description': '您的老师会看到此名称，它也会印在您获得的证书上。',
  'userSettings.name.teaching': 'Teach 显示名称',
  'userSettings.name.teaching.description':
    '学员会在您授课的班级中看到此名称，您的团队会在 Teach 中看到它。',
  'userSettings.name.support': 'Support 显示名称',
  'userSettings.name.support.description':
    '其他员工会在 Support 中看到此名称。您在 Teach 和课程网站上的名称与此无关。',
  'userSettings.name.choice': '使用哪个名称',
  'userSettings.name.own': '使用其他名称',
  'userSettings.name.now': '当前：{name}',
  'userSettings.name.none': '您还没有全局名称。',
  'userSettings.name.saved': '名称已保存',
  'userSettings.name.saveFailed': '名称保存失败',

  'userSettings.prefs.global': '全局偏好设置',
  'userSettings.prefs.global.description':
    '设置 Elevate 的外观和语言，适用于沿用全局设置的每个角色。',
  'userSettings.prefs.student': '学员偏好设置',
  'userSettings.prefs.student.description': '设置课程网站的外观，以及其页面和邮件的语言。',
  'userSettings.prefs.teaching': 'Teach 偏好设置',
  'userSettings.prefs.teaching.description': '设置 Teach 的外观及其页面的语言。',
  'userSettings.prefs.support': 'Support 偏好设置',
  'userSettings.prefs.support.description': '设置 Support 的外观及其页面的语言，仅在此处生效。',
  'userSettings.prefs.student.own': '课程网站使用您在“学员”中选择的偏好设置。',
  'userSettings.prefs.teaching.own': 'Teach 使用您在“Teach”中选择的偏好设置。',
  'userSettings.prefs.saveFailed': '偏好设置保存失败',

  'userSettings.follow': '与全局相同',
  'userSettings.follow.short': '全局',
  'userSettings.follow.now': '与全局相同，当前为：{value}。',

  'userSettings.picture.title': '您的头像',
  'userSettings.picture.description':
    '显示在您的姓名旁边。建议使用正方形的 JPG、PNG 或 WebP 图片。',
  'userSettings.signIn.title': '登录',
  'userSettings.signIn.description': '您使用 {email} 登录。',

  'userSettings.learning.title': '您在此处的课程',
  'userSettings.learning.description': '您在本网站上的课时、班级和证书。',
  'userSettings.learning.open': '前往我的学习',
  'userSettings.student.title': '您学习的地方',
  'userSettings.student.description':
    '您的课时、班级和证书都在各个课程网站上。打开时可能需要重新登录。',
  'userSettings.student.open': '打开课程网站',

  'userSettings.teaching.title': '您的机构',
  'userSettings.teaching.description':
    '每个机构在 Teach 中都有自己的设置。打开时可能需要重新登录。',
  'userSettings.teaching.others': '您的其他机构',
  'userSettings.teaching.others.description': '每个机构都有自己的设置。',
  'userSettings.teaching.open': '打开设置',
  'userSettings.teaching.open.label': '打开 {name} 的设置',
  'userSettings.student.open.label': '打开 {name} 的课程网站',

  'userSettings.support.page.description':
    '这些设置仅在 Support 中生效。您在 Teach 和课程网站上的设置与此无关。',
  'userSettings.support.title': '您的 Support 权限',
  'userSettings.support.body': '您在 Elevate Support 中的角色：{role}。',

  'userSettings.loadFailed': '无法加载您的角色',
} satisfies Record<keyof typeof userSettingsEn, string>
