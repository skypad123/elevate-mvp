import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { Dimensions, Platform, Text } from 'react-native'
import RootLayout from '@/app/_layout'
import TabsLayout from '@/app/(tabs)/_layout'
import Courses from '@/app/(tabs)/index'
import VerifyCertificate from '@/app/c/[token]'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse, offline } from '@/test-utils/api'
import { user as signedInUser } from '@/test-utils/class-fixtures'

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}))

const site = api.catalog.site.$get as unknown as jest.Mock
const list = api.catalog.courses.$get as unknown as jest.Mock
const categories = api.catalog.categories.$get as unknown as jest.Mock
const me = api.auth.me.$get as unknown as jest.Mock
const verify = api.certificates.verify[':token'].$get as unknown as jest.Mock

const FERN = {
  slug: 'fern-tan',
  displayName: 'Fern Tan',
  headline: 'Bread, slowly',
  bio: 'Fern bakes and teaches in Tiong Bahru.',
  avatarUrl: null,
  logoUrl: null,
}
const card = (n: number, category = 'food-drink') => ({
  id: `course-${n}`,
  slug: `course-${n}`,
  title: `Loaf number ${n}`,
  summary: null,
  category,
  priceCents: 5000,
  thumbnailUrl: null,
  previewUrl: null,
  teacherName: 'Fern Tan',
  enrolCount: 0,
  lessonCount: 2,
  publishedAt: '2026-11-08T04:00:00.000Z',
})

const open = (path: string) =>
  renderRouter(
    {
      _layout: RootLayout,
      '(tabs)/_layout': TabsLayout,
      '(tabs)/index': Courses,
      '(tabs)/learning': () => <Text>my learning</Text>,
      '(auth)/sign-in': () => <Text>the sign-in page</Text>,
      'c/[token]': VerifyCertificate,
      'course/[slug]': () => <Text>a course page</Text>,
    },
    { initialUrl: path },
  )

const saved = process.env.EXPO_PUBLIC_SITE
beforeEach(() => {
  jest.clearAllMocks()
  queryClient.clear()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  process.env.EXPO_PUBLIC_SITE = 'fern-tan'
  site.mockResolvedValue(jsonResponse({ site: FERN }))
  list.mockResolvedValue(jsonResponse({ items: [card(1), card(2)], nextCursor: null }))
  categories.mockResolvedValue(
    jsonResponse({ items: [{ slug: 'food-drink', label: 'Food', count: 2 }] }),
  )
})
afterEach(() => {
  if (saved === undefined) delete process.env.EXPO_PUBLIC_SITE
  else process.env.EXPO_PUBLIC_SITE = saved
})

describe("a teacher's site", () => {
  it('opens on who they are and their courses, and names Elevate once', async () => {
    await open('/')
    expect(await screen.findByText('Bread, slowly')).toBeTruthy()
    expect(screen.getByText('Fern bakes and teaches in Tiong Bahru.')).toBeTruthy()
    expect(await screen.findByText('Loaf number 1')).toBeTruthy()
    expect(screen.getByText('Loaf number 2')).toBeTruthy()
    expect(screen.getAllByText(/Elevate/)).toHaveLength(1)
    expect(screen.getByText('Powered by Elevate')).toBeTruthy()
    // one kind of course needs no category filter
    expect(screen.queryByText('All')).toBeNull()
  })

  it('offers the categories once there are two', async () => {
    categories.mockResolvedValue(
      jsonResponse({
        items: [
          { slug: 'food-drink', label: 'Food', count: 1 },
          { slug: 'design', label: 'Design', count: 1 },
        ],
      }),
    )
    await open('/')
    expect(await screen.findByText('All')).toBeTruthy()
  })

  it('says so when the teacher has no course yet', async () => {
    list.mockResolvedValue(jsonResponse({ items: [], nextCursor: null }))
    await open('/')
    expect(await screen.findByText('No courses yet')).toBeTruthy()
    expect(screen.queryByText('Clear filters')).toBeNull()
  })

  it('folds a long introduction', async () => {
    site.mockResolvedValue(jsonResponse({ site: { ...FERN, bio: 'Flour and water. '.repeat(30) } }))
    await open('/')
    await fireEvent.press(await screen.findByText('Read more'))
    expect(await screen.findByText('Show less')).toBeTruthy()
  })
})

describe('an address with no site', () => {
  it.each(['/', '/course/loaf', '/learning', '/sign-in'])(
    'shows the plain page and no course at %s: unknown name',
    async (path) => {
      site.mockResolvedValue(jsonResponse({ error: { code: 'site_not_found', message: 'x' } }, 404))
      await open(path)
      expect(await screen.findByText('There is no course site at this address')).toBeTruthy()
      expect(screen.queryByText('a course page')).toBeNull()
      expect(screen.queryByText('my learning')).toBeNull()
      expect(screen.queryByText('the sign-in page')).toBeNull()
      expect(list).not.toHaveBeenCalled()
    },
  )

  it('asks nothing of the API on the learner domain itself', async () => {
    delete process.env.EXPO_PUBLIC_SITE
    await open('/')
    expect(await screen.findByText('There is no course site at this address')).toBeTruthy()
    expect(site).not.toHaveBeenCalled()
    expect(list).not.toHaveBeenCalled()
  })

  it('still checks a certificate there', async () => {
    delete process.env.EXPO_PUBLIC_SITE
    verify.mockResolvedValue(jsonResponse({ valid: false, reason: 'not_found' }))
    await open('/c/0123456789ABCDEFGHJK')
    await waitFor(() => expect(verify).toHaveBeenCalled())
    expect(screen.queryByText('There is no course site at this address')).toBeNull()
  })

  it('offers to try again when the API could not be reached', async () => {
    site.mockImplementationOnce(offline)
    await open('/')
    expect(await screen.findByText('Could not open this site')).toBeTruthy()
    await fireEvent.press(screen.getByText('Try again'))
    expect(await screen.findByText('Bread, slowly')).toBeTruthy()
  })
})

describe('the menu and its branding', () => {
  const restore: (() => void)[] = []
  const wideWeb = () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web')
    const size = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 })
    restore.push(() => {
      os.restore()
      size.mockRestore()
    })
  }
  afterEach(async () => {
    for (const undo of restore.splice(0)) undo()
    await tokenStorage.clear()
  })

  const signedIn = async () => {
    await tokenStorage.set('session-token')
    me.mockResolvedValue(
      jsonResponse({
        user: {
          id: 'u1',
          email: 'ada@example.com',
          name: 'Ada Lim',
          settings: signedInUser.settings,
          avatarUrl: null,
          roles: [],
          locale: 'en',
        },
      }),
    )
  }

  it('stands beside the courses for a signed-in learner on a wide screen', async () => {
    wideWeb()
    await signedIn()
    await open('/')
    const menu = within(await screen.findByTestId('side-nav'))
    expect(menu.getByLabelText('Elevate')).toBeTruthy()
    expect(menu.getByText('Fern Tan')).toBeTruthy()
    expect(menu.getByText('Courses')).toBeTruthy()
    expect(menu.getByText('My Learning')).toBeTruthy()
    // the name is the way to the settings, and no item of the menu is
    const account = within(menu.getByTestId('nav-profile'))
    expect(account.getByText('Ada Lim')).toBeTruthy()
    expect(account.getByText('Settings')).toBeTruthy()
    expect(menu.getAllByText('Settings')).toHaveLength(1)
    expect(screen.queryByTestId('site-header')).toBeNull()
    expect(screen.queryByTestId('visitor-header')).toBeNull()
    expect(screen.queryByTestId('nav-sign-in')).toBeNull()
  })

  it('stays beside a course page', async () => {
    wideWeb()
    await signedIn()
    await open('/course/loaf')
    expect(await screen.findByText('a course page')).toBeTruthy()
    expect(screen.getByTestId('side-nav')).toBeTruthy()
  })

  it('shows the teacher’s own logo in place of Elevate’s', async () => {
    wideWeb()
    await signedIn()
    site.mockResolvedValue(jsonResponse({ site: { ...FERN, logoUrl: 'https://x.test/fern.png' } }))
    await open('/')
    const menu = within(await screen.findByTestId('side-nav'))
    expect(menu.getByLabelText('Fern Tan')).toBeTruthy()
    expect(menu.queryByLabelText('Elevate')).toBeNull()
  })

  it('is the tabs on a phone, with the branding across the top', async () => {
    await signedIn()
    await open('/')
    const header = within(await screen.findByTestId('site-header'))
    expect(header.getByLabelText('Elevate')).toBeTruthy()
    expect(screen.queryByTestId('side-nav')).toBeNull()
    expect(screen.queryByTestId('visitor-header')).toBeNull()
    expect(screen.getByTestId('tab-bar')).toBeTruthy()
    // the learner's picture leads to their settings; the tabs are only the two pages
    expect(header.getByLabelText('Your settings')).toBeTruthy()
    const tabs = within(screen.getByTestId('tab-bar'))
    expect(tabs.getByText('My Learning')).toBeTruthy()
    expect(tabs.queryByText('Settings')).toBeNull()
    expect(tabs.queryByTestId('nav-profile')).toBeNull()
  })

  describe.each([
    ['a wide screen', wideWeb],
    ['a phone', () => {}],
  ])('for a signed-out visitor on %s', (_name, setScreen) => {
    it.each(['/', '/course/loaf'])(
      'is only the branding and a way to sign in, at %s',
      async (path) => {
        setScreen()
        await open(path)
        const header = within(await screen.findByTestId('visitor-header'))
        expect(header.getByLabelText('Elevate')).toBeTruthy()
        expect(header.getByText('Fern Tan')).toBeTruthy()
        expect(header.getByText('Sign in')).toBeTruthy()
        expect(screen.queryByTestId('side-nav')).toBeNull()
        expect(screen.queryByTestId('site-header')).toBeNull()
        expect(screen.queryByTestId('tab-bar')).toBeNull()
        expect(screen.queryByText('Courses')).toBeNull()
      },
    )

    it('leaves the sign-in page alone', async () => {
      setScreen()
      await open('/sign-in')
      expect(await screen.findByText('the sign-in page')).toBeTruthy()
      expect(screen.queryByTestId('visitor-header')).toBeNull()
      expect(screen.queryByTestId('side-nav')).toBeNull()
    })
  })

  it('leads from a course page to the courses, and through sign-in back to the page', async () => {
    const app = await open('/course/loaf')
    await fireEvent.press(await screen.findByTestId('nav-sign-in'))
    expect(await screen.findByText('the sign-in page')).toBeTruthy()
    expect(app.getPathnameWithParams()).toBe('/sign-in?redirect=%2Fcourse%2Floaf')
    await open('/course/loaf')
    await fireEvent.press(
      within(await screen.findByTestId('visitor-header')).getByLabelText('Elevate'),
    )
    expect(await screen.findByText('Bread, slowly')).toBeTruthy()
  })
})
