import { fireEvent, screen } from '@testing-library/react-native'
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
        support: { role: 'support_agent', settingsUrl: 'https://support.test/settings' },
      },
    }),
  )
})
afterEach(async () => {
  delete process.env.EXPO_PUBLIC_SITE
  await tokenStorage.clear()
})

it('gives someone who only learns the tabs You and Student', async () => {
  await open('/profile')
  expect(await screen.findByText('Display name')).toBeTruthy()
  expect(screen.getByTestId('settings-tab-you')).toBeTruthy()
  expect(screen.getByTestId('settings-tab-student')).toBeTruthy()
  expect(screen.queryByTestId('settings-tab-teaching')).toBeNull()
  expect(screen.queryByTestId('settings-tab-support')).toBeNull()

  await fireEvent.press(screen.getByTestId('settings-tab-student'))
  expect(await screen.findByText(/printed with the name Ada Lim/)).toBeTruthy()
  expect(screen.queryByText('Display name')).toBeNull()
})

it('has a tab for each other role, which leads to its own portal', async () => {
  const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  await open('/profile?tab=teaching', { profiles: [KILN], roles: ['support_agent'] })
  expect(await screen.findByText('Kiln & Co')).toBeTruthy()
  await fireEvent.press(screen.getByLabelText('Open the settings of Kiln & Co'))
  expect(openUrl).toHaveBeenCalledWith(teachUrl)

  await fireEvent.press(screen.getByTestId('settings-tab-support'))
  expect(await screen.findByText(/You work in Elevate Support as: Support agent/)).toBeTruthy()
})

it('opens You when the address asks for a role the person does not have', async () => {
  await open('/profile?tab=support')
  expect(await screen.findByText('Display name')).toBeTruthy()
})
