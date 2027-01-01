import {
  type AccountTab,
  accountTabs,
  openAccountTab,
  openSection,
  type PreferenceKey,
  type Preferences,
  preferenceKeys,
  type RolePreferences,
  SETTING_ROLES,
  type SettingRole,
  supportedLocales,
  themePreferenceSchema,
  type UpdateMe,
} from '@elevate/core'
import { localeNames, type Translator } from '@elevate/i18n'
import { router, useLocalSearchParams } from 'expo-router'
import {
  ArrowUpRight,
  Building2,
  GraduationCap,
  IdCard,
  KeyRound,
  LogOut,
  type LucideIcon,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react-native'
import { type ReactNode, useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { PoweredBy } from '@/components/PoweredBy'
import { useTabBarInset } from '@/components/TabBar'
import { useAccountRoles } from '@/lib/account'
import { useErrorMessage } from '@/lib/api-error'
import { usePreferences, useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, Chip, Input, Screen, SectionNav, Skeleton, Tabs, Text } from '@/ui'

const staffRole = (roles: readonly string[] | undefined) =>
  !!roles?.some((r) => r === 'support_agent' || r === 'super_admin')

type Section = { id: string; label: string; icon: LucideIcon; content: ReactNode }

/**
 * A learner's own settings, and the same page as in Teach and Support: a tab for Global, which holds
 * everywhere, and one for each role they have. Each tab has a menu of its own. Student and Teaching
 * have a name and preferences, which follow Global until they are given their own (ADR 020). What an
 * organisation or Support holds is in those portals, which have a sign-in of their own, so their tabs
 * here lead there. `?tab=` and `&section=` name what is open, so a link can open it.
 */
export default function Settings() {
  const theme = useTheme()
  const tabBarInset = useTabBarInset()
  const { user } = useSession()
  const t = useT()
  const params = useLocalSearchParams<{ tab?: string; section?: string }>()
  const tabs = accountTabs({
    student: true,
    teaching: !!user?.profiles.length,
    support: staffRole(user?.roles),
  })
  const tab = openAccountTab(params.tab, tabs)

  const own = (role: SettingRole | null): Section[] => [
    {
      id: 'name',
      label: t('userSettings.section.name'),
      icon: IdCard,
      content: role ? <RoleName key={role} role={role} /> : <GlobalName />,
    },
    {
      id: 'preferences',
      label: t('userSettings.section.preferences'),
      icon: SlidersHorizontal,
      content: <PreferencesCard key={role} of={role} tabs={tabs} />,
    },
  ]
  const all: Record<AccountTab, Section[]> = {
    global: [
      ...own(null),
      {
        id: 'sign-in',
        label: t('userSettings.section.signIn'),
        icon: KeyRound,
        content: <SignInCard />,
      },
    ],
    student: [
      ...own('student'),
      {
        id: 'courses',
        label: t('userSettings.section.courses'),
        icon: GraduationCap,
        content: <CoursesCard />,
      },
    ],
    teaching: [
      ...own('teaching'),
      {
        id: 'organisations',
        label: t('userSettings.section.organisations'),
        icon: Building2,
        content: <Elsewhere of="teaching" />,
      },
    ],
    support: [
      {
        id: 'access',
        label: t('userSettings.section.access'),
        icon: ShieldCheck,
        content: <Elsewhere of="support" />,
      },
    ],
  }
  const sections = all[tab]
  const section = openSection(
    params.section,
    sections.map((s) => s.id),
  )

  return (
    <Screen bottomInset={tabBarInset}>
      <View style={{ gap: theme.space[6] }}>
        <View style={{ gap: theme.space[1] }}>
          <Text variant="h1">{t('userSettings.title')}</Text>
          <Text tone="secondary">{t('userSettings.description')}</Text>
        </View>
        <Tabs
          testID="settings-tab"
          label={t('userSettings.tabs')}
          tabs={tabs.map((value) => ({ value, label: t(`userSettings.tab.${value}`) }))}
          value={tab}
          onChange={(next) => router.setParams({ tab: next, section: undefined })}
        />
        <SectionNav
          testID="settings-section"
          label={t('userSettings.sections', { tab: t(`userSettings.tab.${tab}`) })}
          items={sections}
          open={section}
          onOpen={(id) => router.setParams({ tab, section: id })}
        >
          {sections.find((s) => s.id === section)?.content}
        </SectionNav>
        <PoweredBy />
      </View>
    </Screen>
  )
}

/** A card's title and what it is about. */
function CardTitle({ title, description }: { title: string; description: string }) {
  const theme = useTheme()
  return (
    <View style={{ gap: theme.space[1] }}>
      <Text variant="h3">{title}</Text>
      <Text tone="secondary" variant="small">
        {description}
      </Text>
    </View>
  )
}

/** Saves a change, and keeps its outcome; a failure keeps the error and is worded when shown. */
function useSave() {
  const { updateMe } = useSession()
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<{ ok: true } | { ok: false; error: unknown } | null>(null)
  async function save(change: UpdateMe): Promise<boolean> {
    setSaving(true)
    setResult(null)
    try {
      await updateMe(change)
      setResult({ ok: true })
      return true
    } catch (error) {
      setResult({ ok: false, error })
      return false
    } finally {
      setSaving(false)
    }
  }
  return { saving, result, save }
}

function SaveRow({
  disabled,
  onSave,
  saving,
  result,
}: {
  disabled: boolean
  onSave: () => void
} & Pick<ReturnType<typeof useSave>, 'saving' | 'result'>) {
  const theme = useTheme()
  const t = useT()
  const errorMessage = useErrorMessage()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
      <Button label={t('profile.save')} onPress={onSave} loading={saving} disabled={disabled} />
      {result ? (
        <Text variant="small" tone={result.ok ? 'success' : 'danger'} style={{ flexShrink: 1 }}>
          {result.ok ? t('profile.saved') : errorMessage(result.error)}
        </Text>
      ) : null}
    </View>
  )
}

function NameInput({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const t = useT()
  return (
    <Input
      testID="settings-name"
      accessibilityLabel={t('userSettings.section.name')}
      value={value}
      onChangeText={onChange}
      placeholder={t('profile.name.placeholder')}
      autoCapitalize="words"
      // The API's limit, so a long name can't fail validation
      maxLength={120}
    />
  )
}

/** The name that every role goes by until it has its own. */
function GlobalName() {
  const theme = useTheme()
  const t = useT()
  const { user } = useSession()
  const { save, ...outcome } = useSave()
  const [name, setName] = useState(user?.name ?? '')
  const typed = name.trim()
  return (
    <Card style={{ gap: theme.space[4] }}>
      <CardTitle
        title={t('userSettings.name.global')}
        description={t('userSettings.name.global.description')}
      />
      <NameInput value={name} onChange={setName} />
      <SaveRow
        {...outcome}
        disabled={!typed || typed === (user?.name ?? '')}
        onSave={() => void save({ name: typed })}
      />
    </Card>
  )
}

/** One of a few choices, side by side. */
function Choices<T extends string>({
  label,
  options,
  value,
  onChoose,
}: {
  label: string
  options: { value: T; label: string; testID: string; lang?: string }[]
  value: T
  onChoose: (value: T) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', gap: theme.space[2], flexWrap: 'wrap' }}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          role="radio"
          testID={option.testID}
          lang={option.lang}
          label={option.label}
          selected={value === option.value}
          onPress={() => onChoose(option.value)}
        />
      ))}
    </View>
  )
}

/** A role's name: the global one, or one of its own. */
function RoleName({ role }: { role: SettingRole }) {
  const theme = useTheme()
  const t = useT()
  const { user } = useSession()
  const { save, ...outcome } = useSave()
  const saved = user?.settings[role].name ?? null
  const [own, setOwn] = useState(saved !== null)
  const [name, setName] = useState(saved ?? '')
  const next = own ? name.trim() : null
  return (
    <Card style={{ gap: theme.space[4] }}>
      <CardTitle
        title={t(`userSettings.name.${role}`)}
        description={t(`userSettings.name.${role}.description`)}
      />
      <Choices
        label={t('userSettings.name.choice')}
        value={own ? 'own' : 'follow'}
        onChoose={(choice) => setOwn(choice === 'own')}
        options={[
          { value: 'follow', label: t('userSettings.follow'), testID: 'name-follow' },
          { value: 'own', label: t('userSettings.name.own'), testID: 'name-own' },
        ]}
      />
      {own ? (
        <NameInput value={name} onChange={setName} />
      ) : (
        <Text>
          {user?.name
            ? t('userSettings.name.now', { name: user.name })
            : t('userSettings.name.none')}
        </Text>
      )}
      <SaveRow
        {...outcome}
        disabled={next === saved || next === ''}
        onSave={() => void save({ [role]: { name: next } })}
      />
    </Card>
  )
}

const FOLLOW = 'follow'

/** What a preference is called on its chips. */
function preferenceLabel(t: Translator, preferences: Preferences, key: PreferenceKey): string {
  if (key === 'theme') return t(`prefs.theme.${preferences.theme}`)
  return preferences.locale === 'system'
    ? t('prefs.language.system')
    : localeNames[preferences.locale]
}

/**
 * Preferences that save as soon as one is chosen: the global ones, or a role's own, where "Same as
 * Global" is one more choice. Add a row here when a field joins preferencesSchema in @elevate/core.
 */
function PreferencesCard({ of: role, tabs }: { of: SettingRole | null; tabs: AccountTab[] }) {
  const theme = useTheme()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const { user } = useSession()
  const { save, result } = useSave()
  // What was just chosen, until the account has it
  const [chosen, setChosen] = useState<Partial<RolePreferences>>({})
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new `user` is the account's answer
  useEffect(() => setChosen({}), [user])
  if (!user) return <Skeleton height={160} />

  const { settings } = user
  const values: RolePreferences = {
    ...(role ? settings[role].preferences : settings.global),
    ...chosen,
  }
  // Where a change made here has no effect, which would otherwise look like a fault
  const apart = role
    ? []
    : SETTING_ROLES.filter(
        (r) => tabs.includes(r) && preferenceKeys.some((k) => settings[r].preferences[k] !== null),
      )
  const choose = async (change: Partial<RolePreferences>) => {
    setChosen((prev) => ({ ...prev, ...change }))
    if (!(await save({ [role ?? 'global']: change }))) setChosen({})
  }
  const follow = (testID: string) =>
    role ? [{ value: FOLLOW as typeof FOLLOW, label: t('userSettings.follow'), testID }] : []
  const note = (key: PreferenceKey, otherwise: string) =>
    role && values[key] === null
      ? t('userSettings.follow.now', { value: preferenceLabel(t, settings.global, key) })
      : otherwise

  return (
    <Card style={{ gap: theme.space[5] }}>
      <CardTitle
        title={t(`userSettings.prefs.${role ?? 'global'}`)}
        description={t(`userSettings.prefs.${role ?? 'global'}.description`)}
      />
      <View style={{ gap: theme.space[2] }}>
        <Text variant="smallStrong">{t('prefs.appearance')}</Text>
        <Text tone="secondary" variant="small">
          {note('theme', t('prefs.appearance.description'))}
        </Text>
        <Choices
          label={t('prefs.appearance')}
          value={values.theme ?? FOLLOW}
          onChoose={(theme) => void choose({ theme: theme === FOLLOW ? null : theme })}
          options={[
            ...follow('theme-follow'),
            ...themePreferenceSchema.options.map((value) => ({
              value,
              label: t(`prefs.theme.${value}`),
              testID: `theme-${value}`,
            })),
          ]}
        />
      </View>
      <View style={{ gap: theme.space[2] }}>
        <Text variant="smallStrong">{t('prefs.language')}</Text>
        <Text tone="secondary" variant="small">
          {note('locale', t('prefs.language.description'))}
        </Text>
        <Choices
          label={t('prefs.language')}
          value={values.locale ?? FOLLOW}
          onChoose={(locale) => void choose({ locale: locale === FOLLOW ? null : locale })}
          options={[
            ...follow('profile-lang-follow'),
            ...([...supportedLocales, 'system'] as const).map((value) => ({
              value,
              label: value === 'system' ? t('prefs.language.system') : localeNames[value],
              testID: `profile-lang-${value}`,
              // A language's own name is in that language
              lang: value === 'system' ? undefined : value,
            })),
          ]}
        />
      </View>
      {result && !result.ok ? (
        <Text variant="small" tone="danger">
          {t('userSettings.prefs.saveFailed')}: {errorMessage(result.error)}
        </Text>
      ) : null}
      {apart.map((r) => (
        <Text key={r} variant="small" tone="secondary">
          {t(`userSettings.prefs.${r}.own`)}
        </Text>
      ))}
    </Card>
  )
}

function SignInCard() {
  const theme = useTheme()
  const t = useT()
  const { user, signOut } = useSession()
  return (
    <Card style={{ gap: theme.space[4], alignItems: 'flex-start' }}>
      <CardTitle
        title={t('userSettings.signIn.title')}
        description={t('userSettings.signIn.description', { email: user?.email ?? '' })}
      />
      <Button
        label={t('nav.signOut')}
        variant="secondary"
        size="sm"
        icon={LogOut}
        onPress={signOut}
      />
    </Card>
  )
}

/** The way to what the person learns. Nothing on a site says that others exist (ADR 016). */
function CoursesCard() {
  const theme = useTheme()
  const t = useT()
  return (
    <Card style={{ gap: theme.space[4], alignItems: 'flex-start' }}>
      <CardTitle
        title={t('userSettings.learning.title')}
        description={t('userSettings.learning.description')}
      />
      <Button
        label={t('userSettings.learning.open')}
        variant="secondary"
        size="sm"
        onPress={() => router.push('/learning')}
      />
    </Card>
  )
}

/** A role whose settings are in another portal: what the person is there, and the way to it. */
function Elsewhere({ of: role }: { of: 'teaching' | 'support' }) {
  const theme = useTheme()
  const t = useT()
  const errorMessage = useErrorMessage()
  const roles = useAccountRoles()
  const openUrl = (url: string) => void Linking.openURL(url).catch(() => {})
  if (roles.isError)
    return (
      <Text tone="danger" variant="small">
        {t('userSettings.loadFailed')}: {errorMessage(roles.error)}
      </Text>
    )
  if (!roles.data) return <Skeleton height={160} />
  const { teaching, support } = roles.data
  if (role === 'support')
    return support ? (
      <Card style={{ gap: theme.space[4] }}>
        <Text variant="h3">{t('userSettings.support.title')}</Text>
        <Text>
          {t('userSettings.support.body', {
            role: t(support.role === 'super_admin' ? 'role.superAdmin' : 'role.supportAgent'),
          })}
        </Text>
        <Text tone="secondary" variant="small">
          {t('userSettings.support.description')}
        </Text>
        <Button
          label={t('userSettings.support.open')}
          variant="secondary"
          size="sm"
          iconRight={ArrowUpRight}
          onPress={() => openUrl(support.settingsUrl)}
        />
      </Card>
    ) : null
  return (
    <Card style={{ gap: theme.space[4] }}>
      <View style={{ gap: theme.space[1] }}>
        <Text variant="h3">{t('userSettings.teaching.title')}</Text>
        <Text tone="secondary" variant="small">
          {t('userSettings.teaching.description')}
        </Text>
      </View>
      {teaching.map((o) => (
        <View
          key={o.id}
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: theme.space[3],
            paddingTop: theme.space[4],
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text variant="bodyStrong">{o.displayName}</Text>
            <Text tone="secondary" variant="note">
              {t(`switcher.detail.${o.status}`, { role: t(`profileRole.${o.role}`) })}
            </Text>
          </View>
          <Button
            label={t('userSettings.teaching.open')}
            accessibilityLabel={t('userSettings.teaching.open.label', { name: o.displayName })}
            variant="secondary"
            size="sm"
            iconRight={ArrowUpRight}
            onPress={() => openUrl(o.settingsUrl)}
          />
        </View>
      ))}
    </Card>
  )
}
