import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { Linking, Text } from 'react-native'
import RootLayout from '@/app/_layout'
import TabsLayout from '@/app/(tabs)/_layout'
import Settings from '@/app/(tabs)/profile'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}))

const site = api.catalog.site.$get as unknown as jest.Mock
const me = api.auth.me.$get as unknown as jest.Mock
const patchMe = api.me.$patch as unknown as jest.Mock
const roles = api.me.roles.$get as unknown as jest.Mock

const ADA = {
  id: 'user-1',
  email: 'ada@example.com',
  name: 'Ada Lim',
  avatarUrl: null,
  roles: [] as string[],
  profiles: [] as object[],
  locale: 'en',
  localeChosen: true,
  settings: {
    global: { theme: 'system', locale: 'en' },
    student: { name: null, preferences: { theme: null, locale: null } },
    teaching: { name: null, preferences: { theme: null, locale: null } },
    support: { name: null, avatarUrl: null, preferences: { theme: 'system', locale: 'system' } },
  },
  createdAt: '2026-11-08T04:00:00.000Z',
}
const KILN = { id: 'org-1', displayName: 'Kiln & Co', status: 'approved', role: 'manager' }
const teachUrl = 'https://teach.test/p/org-1/settings?tab=teaching'

async function open(path: string, user: Partial<typeof ADA> = {}) {
  await tokenStorage.set('token')
  me.mockResolvedValue(jsonResponse({ user: { ...ADA, ...user } }))
  return renderRouter(
    {
      _layout: RootLayout,
      '(tabs)/_layout': TabsLayout,
      '(tabs)/index': () => <Text>courses</Text>,
      '(tabs)/learning': () => <Text>my learning</Text>,
      '(tabs)/profile': Settings,
    },
    { initialUrl: path },
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  queryClient.clear()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  process.env.EXPO_PUBLIC_SITE = 'fern-tan'
  site.mockResolvedValue(
    jsonResponse({
      site: {
        slug: 'fern-tan',
        displayName: 'Fern Tan',
        headline: null,
        bio: null,
        avatarUrl: null,
        logoUrl: null,
      },
    }),
  )
  roles.mockResolvedValue(
    jsonResponse({
      roles: {
        student: [],
        teaching: [{ ...KILN, settingsUrl: teachUrl }],
      },
    }),
  )
})
afterEach(async () => {
  delete process.env.EXPO_PUBLIC_SITE
  await tokenStorage.clear()
})

it('gives someone who only learns the tabs Global and Student, each with a menu', async () => {
  await open('/profile')
  expect(await screen.findByText('Global display name')).toBeTruthy()
  expect(screen.getByTestId('settings-tab-global')).toBeTruthy()
  expect(screen.getByTestId('settings-tab-student')).toBeTruthy()
  expect(screen.queryByTestId('settings-tab-teaching')).toBeNull()
  expect(screen.queryByTestId('settings-tab-support')).toBeNull()
  for (const id of ['name', 'preferences', 'sign-in'])
    expect(screen.getByTestId(`settings-section-${id}`)).toBeTruthy()

  // One part at a time
  await fireEvent.press(screen.getByTestId('settings-section-sign-in'))
  expect(await screen.findByText('You sign in with ada@example.com.')).toBeTruthy()
  expect(screen.queryByText('Global display name')).toBeNull()

  await fireEvent.press(screen.getByTestId('settings-tab-student'))
  expect(await screen.findByText('Display name as a student')).toBeTruthy()
  expect(screen.getByTestId('settings-section-courses')).toBeTruthy()
})

it('follows the global name as a student until it is given its own', async () => {
  patchMe.mockResolvedValue(
    jsonResponse({
      user: {
        ...ADA,
        settings: { ...ADA.settings, student: { ...ADA.settings.student, name: 'Lim Mei Ada' } },
      },
    }),
  )
  await open('/profile?tab=student&section=name')
  expect(await screen.findByText('Now: Ada Lim')).toBeTruthy()
  await fireEvent.press(screen.getByTestId('name-own'))
  await fireEvent.changeText(screen.getByTestId('settings-name'), 'Lim Mei Ada')
  await fireEvent.press(screen.getByText('Save'))
  expect(patchMe).toHaveBeenCalledWith({ json: { student: { name: 'Lim Mei Ada' } } })
  expect(await screen.findByText('Saved')).toBeTruthy()

  await fireEvent.press(screen.getByTestId('name-follow'))
  await fireEvent.press(screen.getByText('Save'))
  expect(patchMe).toHaveBeenLastCalledWith({ json: { student: { name: null } } })
})

it('says what Global is while a role follows it, and sends the role’s own choice', async () => {
  const own = {
    ...ADA.settings,
    student: { name: null, preferences: { theme: 'dark', locale: null } },
  }
  patchMe.mockResolvedValue(jsonResponse({ user: { ...ADA, settings: own } }))
  await open('/profile?tab=student&section=preferences')
  expect(await screen.findByText('Same as Global, which is now: System.')).toBeTruthy()
  expect(screen.getByText('Same as Global, which is now: English.')).toBeTruthy()
  await fireEvent.press(screen.getByTestId('theme-dark'))
  expect(patchMe).toHaveBeenCalledWith({ json: { student: { theme: 'dark' } } })
  await waitFor(() =>
    expect(screen.queryByText('Same as Global, which is now: System.')).toBeNull(),
  )

  // Global then says that it does not hold here.
  await fireEvent.press(screen.getByTestId('settings-tab-global'))
  await fireEvent.press(screen.getByTestId('settings-section-preferences'))
  expect(
    await screen.findByText('Course sites use the preferences you chose under Student instead.'),
  ).toBeTruthy()
})

it('has Teach last for someone who teaches, and nothing of Support', async () => {
  const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  await open('/profile?tab=teaching&section=organisations', {
    profiles: [KILN],
    roles: ['support_agent'],
  })
  expect(await screen.findByText('Kiln & Co')).toBeTruthy()
  expect(screen.getAllByTestId(/^settings-tab-/).map((tab) => tab.props.testID)).toEqual([
    'settings-tab-global',
    'settings-tab-student',
    'settings-tab-teaching',
  ])
  await fireEvent.press(screen.getByLabelText('Open the settings of Kiln & Co'))
  expect(openUrl).toHaveBeenCalledWith(teachUrl)
})

it('opens Global when the address asks for a role the person does not have', async () => {
  await open('/profile?tab=support')
  expect(await screen.findByText('Global display name')).toBeTruthy()
})
