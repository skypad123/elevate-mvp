import {
  type AccountRolesView,
  type AccountTab,
  accountTabs,
  type MediaAssetView,
  openAccountTab,
} from '@elevate/core'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, LogOut } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Card, CardHeader } from '../components/Card'
import { Input } from '../components/Input'
import { Columns } from '../components/Layout'
import { MediaUploader } from '../components/MediaUploader'
import { PageHeader } from '../components/PageHeader'
import { Skeleton } from '../components/Skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/Tabs'
import { useToast } from '../components/Toast'
import { useErrorMessage } from '../preferences/errors'
import { PreferencesCard } from '../preferences/PreferencesCard'
import { useT } from '../preferences/PreferencesProvider'
import { type PortalApi, unwrap } from './api'
import { usePortalAuth } from './auth'

function useAccountRoles(api: PortalApi) {
  const { user } = usePortalAuth()
  return useQuery({
    queryKey: ['me', 'roles', user?.id],
    enabled: !!user,
    queryFn: async () => (await unwrap(await api.me.roles.$get())).roles as AccountRolesView,
  })
}

/**
 * A person's own settings, the same page in Teach and in Support: a tab for themselves and one for
 * each role they have. `?tab=` names the tab, so a link can open one. A portal passes, in `panels`,
 * the settings that it holds itself; a role whose settings are in another portal gets the way there.
 */
export function AccountSettings({
  api,
  panels = {},
}: {
  api: PortalApi
  panels?: Partial<Record<Exclude<AccountTab, 'you'>, ReactNode>>
}) {
  const t = useT()
  const { user, hasRole } = usePortalAuth()
  const [params, setParams] = useSearchParams()
  const roles = useAccountRoles(api)
  const tabs = accountTabs({
    student: !!panels.student || !!roles.data?.student.length,
    teaching: !!panels.teaching || !!user?.profiles.length,
    support: !!panels.support || hasRole('support_agent'),
  })
  const open = openAccountTab(params.get('tab'), tabs)
  const elsewhere = (show: (view: AccountRolesView) => ReactNode) =>
    roles.data ? show(roles.data) : <RolesPending failed={roles.error} />

  return (
    <>
      <PageHeader title={t('userSettings.title')} description={t('userSettings.description')} />
      <Tabs
        value={open}
        onValueChange={(tab) => setParams(tab === 'you' ? {} : { tab }, { replace: true })}
      >
        <TabsList aria-label={t('userSettings.tabs')}>
          {tabs.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {t(`userSettings.tab.${tab}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="you">
          <YouPanel api={api} />
        </TabsContent>
        <TabsContent value="student">
          {panels.student ?? elsewhere((view) => <StudentElsewhere sites={view.student} />)}
        </TabsContent>
        <TabsContent value="teaching">
          {panels.teaching ??
            elsewhere((view) => <OrganisationLinks organisations={view.teaching} />)}
        </TabsContent>
        <TabsContent value="support">
          {panels.support ?? elsewhere((view) => <SupportElsewhere support={view.support} />)}
        </TabsContent>
      </Tabs>
    </>
  )
}

function RolesPending({ failed }: { failed: unknown }) {
  const t = useT()
  const errorMessage = useErrorMessage()
  if (!failed) return <Skeleton className="h-40 w-full" />
  return (
    <p role="alert" className="text-small text-danger">
      {t('userSettings.loadFailed')}: {errorMessage(failed)}
    </p>
  )
}

/** What belongs to the person and not to a role: name, picture, this device, and signing in. */
function YouPanel({ api }: { api: PortalApi }) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { user, refreshUser, signOut } = usePortalAuth()
  const [name, setName] = useState(user?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState<MediaAssetView | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await unwrap(await api.me.$patch({ json: { name: name.trim() } }))
      await refreshUser()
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

  async function setPicture(asset: MediaAssetView | null) {
    setUpload(asset)
    // An upload that is still processing calls back again when it is ready.
    if (asset && asset.status !== 'ready') return
    try {
      await unwrap(await api.me.$patch({ json: { avatarMediaId: asset?.id ?? null } }))
      await refreshUser()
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
    <Columns>
      <Card as="section">
        <CardHeader
          title={t('userSettings.name.title')}
          description={t('userSettings.name.description')}
        />
        <form onSubmit={save} className="space-y-4">
          <Input
            label={t('common.name')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={120}
            required
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={busy}
              disabled={!name.trim() || name.trim() === (user?.name ?? '')}
            >
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Card>
      <PreferencesCard />
      <Card as="section" className="space-y-4">
        <CardHeader
          title={t('userSettings.picture.title')}
          description={t('userSettings.picture.description')}
        />
        <div className="flex items-center gap-4">
          <Avatar name={user?.name ?? user?.email} url={user?.avatarUrl} size="lg" />
          {user?.avatarUrl ? (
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
          label={
            user?.avatarUrl
              ? t('settings.teach.picture.replace')
              : t('settings.teach.picture.upload')
          }
        />
      </Card>
      <Card as="section">
        <CardHeader
          title={t('userSettings.signIn.title')}
          description={t('userSettings.signIn.description', { email: user?.email ?? '' })}
        />
        <Button variant="secondary" size="sm" icon={LogOut} onClick={() => void signOut()}>
          {t('nav.signOut')}
        </Button>
      </Card>
    </Columns>
  )
}

/** One line of a list of places: its name, what the person is there, and the way to it. */
function Place({
  name,
  detail,
  href,
  action,
  label,
}: {
  name: string
  detail?: string
  href: string
  action: string
  label: string
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="font-semibold text-ink [overflow-wrap:anywhere]">{name}</p>
        {detail ? <p className="text-note text-ink-tertiary">{detail}</p> : null}
      </div>
      <Button asChild variant="secondary" size="sm" icon={ArrowUpRight}>
        <a href={href} aria-label={label}>
          {action}
        </a>
      </Button>
    </li>
  )
}

/** The person's organisations, each with the way to its settings. `others`: beside an open one. */
export function OrganisationLinks({
  organisations,
  others = false,
}: {
  organisations: AccountRolesView['teaching']
  others?: boolean
}) {
  const t = useT()
  return (
    <Card as="section">
      <CardHeader
        title={t(others ? 'userSettings.teaching.others' : 'userSettings.teaching.title')}
        description={t(
          others ? 'userSettings.teaching.others.description' : 'userSettings.teaching.description',
        )}
      />
      <ul>
        {organisations.map((o) => (
          <Place
            key={o.id}
            name={o.displayName}
            detail={t(`switcher.detail.${o.status}`, { role: t(`profileRole.${o.role}`) })}
            href={o.settingsUrl}
            action={t('userSettings.teaching.open')}
            label={t('userSettings.teaching.open.label', { name: o.displayName })}
          />
        ))}
      </ul>
    </Card>
  )
}

function StudentElsewhere({ sites }: { sites: AccountRolesView['student'] }) {
  const t = useT()
  return (
    <Card as="section">
      <CardHeader
        title={t('userSettings.student.title')}
        description={t('userSettings.student.description')}
      />
      <ul>
        {sites.map((site) => (
          <Place
            key={site.profileId}
            name={site.displayName}
            href={site.settingsUrl}
            action={t('userSettings.student.open')}
            label={t('userSettings.student.open.label', { name: site.displayName })}
          />
        ))}
      </ul>
    </Card>
  )
}

function SupportElsewhere({ support }: { support: AccountRolesView['support'] }) {
  const t = useT()
  if (!support) return null
  const role = t(support.role === 'super_admin' ? 'role.superAdmin' : 'role.supportAgent')
  return (
    <Card as="section">
      <CardHeader
        title={t('userSettings.support.title')}
        description={t('userSettings.support.body', { role })}
      />
      <p className="mb-4 max-w-reading text-small text-ink-secondary">
        {t('userSettings.support.description')}
      </p>
      <Button asChild variant="secondary" size="sm" icon={ArrowUpRight}>
        <a href={support.settingsUrl}>{t('userSettings.support.open')}</a>
      </Button>
    </Card>
  )
}
