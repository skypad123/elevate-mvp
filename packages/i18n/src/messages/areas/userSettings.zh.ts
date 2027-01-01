import type { userSettingsEn } from './userSettings.en'

export const userSettingsZh = {
  'userSettings.title': '您的设置',
  'userSettings.description': '适用于您本人，以及您在 Elevate 上的每个角色。',
  'userSettings.tabs': '按角色分类的设置',
  'userSettings.tab.you': '您本人',
  'userSettings.tab.student': '学员',
  'userSettings.tab.teaching': '教学',
  'userSettings.tab.support': 'Support 员工',

  'userSettings.name.title': '您的姓名',
  'userSettings.name.description': '与您共事的人会看到此姓名，它也会印在您获得的证书上。',
  'userSettings.name.saved': '姓名已保存',
  'userSettings.name.saveFailed': '姓名保存失败',
  'userSettings.picture.title': '您的头像',
  'userSettings.picture.description':
    '显示在您的姓名旁边。建议使用正方形的 JPG、PNG 或 WebP 图片。',
  'userSettings.signIn.title': '登录',
  'userSettings.signIn.description': '您使用 {email} 登录。',

  'userSettings.certificate.title': '证书上的姓名',
  'userSettings.certificate.body': '您获得的证书会印上姓名“{name}”。',
  'userSettings.certificate.none': '您还没有填写姓名。请在获得证书之前填写。',
  'userSettings.certificate.change': '修改姓名',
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

  'userSettings.support.title': '您的 Support 权限',
  'userSettings.support.body': '您在 Elevate Support 中的角色：{role}。',
  'userSettings.support.description':
    'Support 的员工设置在其自己的门户中。打开时可能需要重新登录。',
  'userSettings.support.open': '打开 Support 设置',

  'userSettings.loadFailed': '无法加载您的角色',
} satisfies Record<keyof typeof userSettingsEn, string>
