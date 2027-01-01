import {
  type AccountTab,
  accountTabs,
  openAccountTab,
  supportedLocales,
  themePreferenceSchema,
} from '@elevate/core'
import { localeNames } from '@elevate/i18n'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowUpRight, LogOut } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { PoweredBy } from '@/components/PoweredBy'
import { useTabBarInset } from '@/components/TabBar'
import { useAccountRoles } from '@/lib/account'
import { api } from '@/lib/api'
import { unwrap, useErrorMessage } from '@/lib/api-error'
import { usePreferences, useT } from '@/lib/preferences'
import { columnsFor, useBreakpoint } from '@/lib/responsive'
import { useSession } from '@/lib/session'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, Chip, Grid, Input, Screen, Skeleton, Tabs, Text } from '@/ui'

const staffRole = (roles: readonly string[] | undefined) =>
  !!roles?.some((r) => r === 'support_agent' || r === 'super_admin')

/**
 * A learner's own settings, and the same page as in Teach and Support: a tab for themselves and one
 * for each role they have. Teaching and staff settings are in those portals, which have a sign-in of
 * their own, so their tabs here lead there. `?tab=` names the tab, so a link can open one.
 */
export default function Settings() {
  const theme = useTheme()
  const tabBarInset = useTabBarInset()
  const { user } = useSession()
  const t = useT()
  const params = useLocalSearchParams<{ tab?: string }>()
  const tabs = accountTabs({
    student: true,
    teaching: !!user?.profiles.length,
    support: staffRole(user?.roles),
  })
  const open = openAccountTab(params.tab, tabs)
  const show = (tab: AccountTab) => router.setParams({ tab })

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
          tabs={tabs.map((tab) => ({ value: tab, label: t(`userSettings.tab.${tab}`) }))}
          value={open}
          onChange={show}
        />
        {open === 'you' ? <You /> : null}
        {open === 'student' ? <Student onChangeName={() => show('you')} /> : null}
        {open === 'teaching' || open === 'support' ? <Elsewhere role={open} /> : null}
        <PoweredBy />
      </View>
    </Screen>
  )
}

/** What belongs to the person and not to a role: name, this device, and signing out. */
function You() {
  const theme = useTheme()
  const { inner } = useBreakpoint()
  const { user, signOut, refreshUser, chooseLocale } = useSession()
  const { preferences, setPreference, t } = usePreferences()
  const errorMessage = useErrorMessage()
  const [name, setName] = useState(user?.name ?? '')
  const [saving, setSaving] = useState(false)
  // The save's outcome; a failure keeps the error and is worded when shown
  const [result, setResult] = useState<{ ok: true } | { ok: false; error: unknown } | null>(null)

  async function save() {
    setSaving(true)
    setResult(null)
    try {
      await unwrap(await api.me.$patch({ json: { name: name.trim() } }))
      await refreshUser()
      setResult({ ok: true })
    } catch (e) {
      setResult({ ok: false, error: e })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Grid columns={columnsFor(inner, 360, theme.space[6], 3)} gap={theme.space[6]}>
      <Card style={{ gap: theme.space[4] }}>
        <Text variant="h3">{t('profile.displayName')}</Text>
        <Text tone="secondary" variant="small">
          {t('profile.displayName.hint')}
        </Text>
        <Input
          value={name}
          onChangeText={setName}
          placeholder={t('profile.name.placeholder')}
          autoCapitalize="words"
          // The API's limit, so a long name can't fail validation
          maxLength={120}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
          <Button
            label={t('profile.save')}
            onPress={save}
            loading={saving}
            disabled={!name.trim() || name.trim() === (user?.name ?? '')}
          />
          {result ? (
            <Text variant="small" tone={result.ok ? 'success' : 'danger'}>
              {result.ok ? t('profile.saved') : errorMessage(result.error)}
            </Text>
          ) : null}
        </View>
      </Card>

      {/* Preferences: add a row here when a field joins preferencesSchema in @elevate/core. */}
      <Card style={{ gap: theme.space[4] }}>
        <View style={{ gap: 4 }}>
          <Text variant="h3">{t('prefs.title')}</Text>
          <Text tone="secondary" variant="small">
            {t('prefs.description')}
          </Text>
        </View>
        <View style={{ gap: theme.space[2] }}>
          <Text variant="smallStrong">{t('prefs.appearance')}</Text>
          <Text tone="secondary" variant="small">
            {t('prefs.appearance.description')}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('prefs.appearance')}
            style={{ flexDirection: 'row', gap: theme.space[2], flexWrap: 'wrap' }}
          >
            {themePreferenceSchema.options.map((option) => (
              <Chip
                key={option}
                role="radio"
                testID={`theme-${option}`}
                label={t(`prefs.theme.${option}`)}
                selected={preferences.theme === option}
                onPress={() => setPreference('theme', option)}
              />
            ))}
          </View>
        </View>
        <View style={{ gap: theme.space[2] }}>
          <Text variant="smallStrong">{t('prefs.language')}</Text>
          <Text tone="secondary" variant="small">
            {t('prefs.language.description')}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('prefs.language')}
            style={{ flexDirection: 'row', gap: theme.space[2], flexWrap: 'wrap' }}
          >
            {([...supportedLocales, 'system'] as const).map((option) => (
              <Chip
                key={option}
                role="radio"
                testID={`profile-lang-${option}`}
                // A language's own name is in that language
                lang={option === 'system' ? undefined : option}
                label={option === 'system' ? t('prefs.language.system') : localeNames[option]}
                selected={preferences.locale === option}
                onPress={() => chooseLocale(option)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Card style={{ gap: theme.space[3] }}>
        <Text variant="h3">{t('userSettings.signIn.title')}</Text>
        <Text tone="secondary" variant="small">
          {t('userSettings.signIn.description', { email: user?.email ?? '' })}
        </Text>
        <Button label={t('nav.signOut')} variant="secondary" icon={LogOut} onPress={signOut} />
      </Card>
    </Grid>
  )
}

/** What the person is here as a learner. Nothing on a site says that others exist (ADR 016). */
function Student({ onChangeName }: { onChangeName: () => void }) {
  const theme = useTheme()
  const { inner } = useBreakpoint()
  const { user } = useSession()
  const t = useT()
  return (
    <Grid columns={columnsFor(inner, 360, theme.space[6], 3)} gap={theme.space[6]}>
      <Card style={{ gap: theme.space[4] }}>
        <Text variant="h3">{t('userSettings.certificate.title')}</Text>
        <Text tone="secondary" variant="small">
          {user?.name
            ? t('userSettings.certificate.body', { name: user.name })
            : t('userSettings.certificate.none')}
        </Text>
        <Button
          label={t('userSettings.certificate.change')}
          variant="secondary"
          size="sm"
          onPress={onChangeName}
        />
      </Card>
      <Card style={{ gap: theme.space[4] }}>
        <Text variant="h3">{t('userSettings.learning.title')}</Text>
        <Text tone="secondary" variant="small">
          {t('userSettings.learning.description')}
        </Text>
        <Button
          label={t('userSettings.learning.open')}
          variant="secondary"
          size="sm"
          onPress={() => router.push('/learning')}
        />
      </Card>
    </Grid>
  )
}

/** A role whose settings are in another portal: what the person is there, and the way to it. */
function Elsewhere({ role }: { role: 'teaching' | 'support' }) {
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
