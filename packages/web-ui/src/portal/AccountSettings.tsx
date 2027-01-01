import {
  type AccountTab,
  accountTabs,
  type MediaAssetView,
  openAccountTab,
  openSection,
  preferenceKeys,
  preferencesIn,
  type RolePreferences,
  SETTING_ROLES,
  type SettingRole,
  type SettingScope,
} from '@elevate/core'
import {
  IdCard,
  ImageIcon,
  KeyRound,
  LogOut,
  type LucideIcon,
  SlidersHorizontal,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Card, CardHeader } from '../components/Card'
import { Input } from '../components/Input'
import { MediaUploader } from '../components/MediaUploader'
import { PageHeader } from '../components/PageHeader'
import { SectionNav } from '../components/SectionNav'
import { SegmentedControl } from '../components/SegmentedControl'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/Tabs'
import { useToast } from '../components/Toast'
import { useErrorMessage } from '../preferences/errors'
import { PreferenceRows } from '../preferences/PreferencesCard'
import { usePreferences, useT } from '../preferences/PreferencesProvider'
import type { PortalApi } from './api'
import { usePortalAuth } from './auth'

/** Whose settings a section changes. */
type SettingsOf = 'global' | SettingScope

/** One kind of setting on a page: an entry in the menu beside it, and what it opens. */
export type SettingsSection = {
  /** In the address as `?section=`, so a link can open it. */
  id: string
  label: string
  icon: LucideIcon
  content: ReactNode
}

/**
 * A person's own settings in Teach: a tab for Global, which holds for both roles, then Teach, then
 * Student. Each tab has a menu of its own down the side. `?tab=` and `&section=` name what is open,
 * so a link can open it. The two roles have a name and preferences, which follow Global until they
 * are given their own. Everything here is about the person: an organisation's settings are a page of
 * their own (ADR 019). A course site has the same page, with Student first.
 */
export function AccountSettings({ api }: { api: PortalApi }) {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const own = useOwnSections()
  const tabs = accountTabs('teaching', true)
  const openTab = openAccountTab(params.get('tab'), tabs)

  return (
    <>
      <PageHeader title={t('userSettings.title')} description={t('userSettings.description')} />
      <Tabs
        value={openTab}
        onValueChange={(tab) => setParams(tab === 'global' ? {} : { tab }, { replace: true })}
      >
        <TabsList aria-label={t('userSettings.tabs')}>
          {tabs.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {t(`userSettings.tab.${tab}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((tab) => (
          <TabsContent key={tab} value={tab}>
            <Sections
              label={t('userSettings.sections', { tab: t(`userSettings.tab.${tab}`) })}
              sections={own(tab, tabs, api)}
              asked={params.get('section')}
              addressOf={(section) => `?tab=${tab}&section=${section}`}
            />
          </TabsContent>
        ))}
      </Tabs>
    </>
  )
}

/**
 * A person's own settings in Support: one page with no tabs, because Support is apart from Teach and
 * the course sites. Nothing here follows Global, and nothing there follows this (ADR 020). `sections`
 * are what else Support says about the person. What belongs to Support itself is a page of its own.
 */
export function SupportAccountSettings({
  api,
  sections,
}: {
  api: PortalApi
  sections: SettingsSection[]
}) {
  const t = useT()
  const own = useOwnSections()
  return (
    <SettingsSections
      title={t('userSettings.title')}
      description={t('userSettings.support.page.description')}
      sections={[...own('support', [], api), ...sections]}
    />
  )
}

/** A settings page with no tabs: a menu of its sections, and the one that `?section=` names. */
export function SettingsSections({
  title,
  description,
  sections,
}: {
  title: string
  description: string
  sections: SettingsSection[]
}) {
  const [params] = useSearchParams()
  return (
    <>
      <PageHeader title={title} description={description} />
      <Sections
        label={title}
        sections={sections}
        asked={params.get('section')}
        addressOf={(section) => `?section=${section}`}
      />
    </>
  )
}

/** The sections that are the person's own. A role shares the picture and the sign-in with Global. */
function useOwnSections() {
  const t = useT()
  return (scope: SettingsOf, tabs: AccountTab[], api: PortalApi): SettingsSection[] => {
    const follows = scope === 'student' || scope === 'teaching'
    return [
      {
        id: 'name',
        label: t('userSettings.section.name'),
        icon: IdCard,
        content: follows ? <RoleName role={scope} /> : <PlainName of={scope} />,
      },
      {
        id: 'preferences',
        label: t('userSettings.section.preferences'),
        icon: SlidersHorizontal,
        content: <Preferences of={scope} tabs={tabs} />,
      },
      ...(follows
        ? []
        : [
            {
              id: 'picture',
              label: t('userSettings.section.picture'),
              icon: ImageIcon,
              content: <PictureCard api={api} of={scope} />,
            },
            {
              id: 'sign-in',
              label: t('userSettings.section.signIn'),
              icon: KeyRound,
              content: <SignInCard />,
            },
          ]),
    ]
  }
}

/** A menu down the side, and the section of it that is open. */
function Sections({
  label,
  sections,
  asked,
  addressOf,
}: {
  label: string
  sections: SettingsSection[]
  asked: string | null
  addressOf: (section: string) => string
}) {
  const open = openSection(
    asked,
    sections.map((section) => section.id),
  )
  return (
    <SectionNav
      label={label}
      open={open}
      items={sections.map(({ id, label, icon }) => ({ id, label, icon, to: addressOf(id) }))}
    >
      {sections.find((section) => section.id === open)?.content}
    </SectionNav>
  )
}

/** Saves a name and says how it went. */
function useSaveName() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { updateMe } = usePortalAuth()
  const [busy, setBusy] = useState(false)
  async function save(change: Parameters<typeof updateMe>[0]) {
    setBusy(true)
    try {
      await updateMe(change)
      toast({ tone: 'success', title: t('userSettings.name.saved') })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('userSettings.name.saveFailed'),
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }
  return { busy, save }
}

function NameField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const t = useT()
  return (
    <Input
      label={t('userSettings.section.name')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="name"
      maxLength={120}
      required
      wrapperClassName="max-w-reading"
    />
  )
}

/** A name that follows no other: the global one, or the one in Support. */
function PlainName({ of }: { of: 'global' | 'support' }) {
  const t = useT()
  const { user } = usePortalAuth()
  const { busy, save } = useSaveName()
  const saved = (of === 'global' ? user?.name : user?.settings.support.name) ?? ''
  const [name, setName] = useState(saved)
  const typed = name.trim()
  return (
    <Card as="section">
      <CardHeader
        title={t(`userSettings.name.${of}`)}
        description={t(`userSettings.name.${of}.description`)}
      />
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void save(of === 'global' ? { name: typed } : { support: { name: typed } })
        }}
      >
        <NameField value={name} onChange={setName} />
        <Button type="submit" loading={busy} disabled={!typed || typed === saved}>
          {t('common.save')}
        </Button>
      </form>
    </Card>
  )
}

/** A role's name: the global one, or one of its own. */
function RoleName({ role }: { role: SettingRole }) {
  const t = useT()
  const { user } = usePortalAuth()
  const { busy, save } = useSaveName()
  const saved = user?.settings[role].name ?? null
  const [own, setOwn] = useState(saved !== null)
  const [name, setName] = useState(saved ?? '')
  const typed = name.trim()
  const next = own ? typed : null
  return (
    <Card as="section">
      <CardHeader
        title={t(`userSettings.name.${role}`)}
        description={t(`userSettings.name.${role}.description`)}
      />
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void save({ [role]: { name: next } })
        }}
      >
        <SegmentedControl
          aria-label={t('userSettings.name.choice')}
          value={own ? 'own' : 'follow'}
          onValueChange={(choice) => setOwn(choice === 'own')}
          options={[
            { value: 'follow', label: t('userSettings.follow') },
            { value: 'own', label: t('userSettings.name.own') },
          ]}
        />
        {own ? (
          <NameField value={name} onChange={setName} />
        ) : (
          <p className="text-body text-ink [overflow-wrap:anywhere]">
            {user?.name
              ? t('userSettings.name.now', { name: user.name })
              : t('userSettings.name.none')}
          </p>
        )}
        <Button type="submit" loading={busy} disabled={next === saved || next === ''}>
          {t('common.save')}
        </Button>
      </form>
    </Card>
  )
}

/** Preferences that save as soon as a choice is made. */
function Preferences({ of, tabs }: { of: SettingsOf; tabs: AccountTab[] }) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { user, updateMe } = usePortalAuth()
  const { account } = usePreferences()
  // What was just chosen, until the account has it
  const [chosen, setChosen] = useState<Partial<RolePreferences>>({})

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new `user` is the account's answer
  useEffect(() => setChosen({}), [user])

  async function choose(change: Partial<RolePreferences>) {
    setChosen((prev) => ({ ...prev, ...change }))
    if (change.locale !== undefined) account.forgetLink()
    try {
      await updateMe({ [of]: change })
    } catch (error) {
      setChosen({})
      toast({
        tone: 'danger',
        title: t('userSettings.prefs.saveFailed'),
        description: errorMessage(error),
      })
    }
  }

  if (!user) return null
  const { settings } = user
  const values =
    of === 'global'
      ? settings.global
      : of === 'support'
        ? preferencesIn(settings, of)
        : settings[of].preferences
  // Where a change to Global has no effect, which would otherwise look like a fault
  const apart = SETTING_ROLES.filter(
    (role) =>
      of === 'global' &&
      tabs.includes(role) &&
      preferenceKeys.some((key) => settings[role].preferences[key] !== null),
  )
  return (
    <Card as="section">
      <CardHeader
        title={t(`userSettings.prefs.${of}`)}
        description={t(`userSettings.prefs.${of}.description`)}
      />
      <div className="@container">
        <PreferenceRows
          values={{ ...values, ...chosen }}
          onChange={(change) => void choose(change)}
          follows={of === 'student' || of === 'teaching' ? settings.global : undefined}
        />
      </div>
      {apart.map((role) => (
        <p
          key={role}
          className="mt-4 rounded-control bg-surface-muted px-3 py-2 text-small text-ink-secondary"
        >
          {t(`userSettings.prefs.${role}.own`)}
        </p>
      ))}
    </Card>
  )
}

/** One picture for both roles, and one of its own in Support. */
function PictureCard({ api, of }: { api: PortalApi; of: 'global' | 'support' }) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { user, updateMe } = usePortalAuth()
  const picture = of === 'global' ? user?.avatarUrl : user?.settings.support.avatarUrl
  const name = of === 'global' ? user?.name : user?.settings.support.name
  const [upload, setUpload] = useState<MediaAssetView | null>(null)

  async function setPicture(asset: MediaAssetView | null) {
    setUpload(asset)
    // An upload that is still processing calls back again when it is ready.
    if (asset && asset.status !== 'ready') return
    try {
      const change = { avatarMediaId: asset?.id ?? null }
      await updateMe(of === 'global' ? change : { support: change })
      setUpload(null)
      toast({
        tone: 'success',
        title: asset ? t('settings.teach.picture.saved') : t('settings.teach.picture.removed'),
      })
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('settings.teach.picture.saveFailed'),
        description: errorMessage(error),
      })
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title={t('userSettings.picture.title')}
        description={t('userSettings.picture.description')}
      />
      <div className="flex items-center gap-4">
        <Avatar name={name ?? user?.email} url={picture} size="lg" />
        {picture ? (
          <Button variant="ghost" size="sm" onClick={() => void setPicture(null)}>
            {t('settings.teach.picture.remove')}
          </Button>
        ) : null}
      </div>
      <MediaUploader
        api={api}
        kind="image"
        value={upload}
        onChange={setPicture}
        label={picture ? t('settings.teach.picture.replace') : t('settings.teach.picture.upload')}
      />
    </Card>
  )
}

function SignInCard() {
  const t = useT()
  const { user, signOut } = usePortalAuth()
  return (
    <Card as="section">
      <CardHeader
        title={t('userSettings.signIn.title')}
        description={t('userSettings.signIn.description', { email: user?.email ?? '' })}
      />
      <Button variant="secondary" size="sm" icon={LogOut} onClick={() => void signOut()}>
        {t('nav.signOut')}
      </Button>
    </Card>
  )
}
