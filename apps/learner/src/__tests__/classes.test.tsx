import type { ClassForSale, ClassPublicView } from '@elevate/core'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { Dimensions, Platform, Text } from 'react-native'
import Courses from '@/app/(tabs)/index'
import ClassDetail from '@/app/classes/[id]'
import Classes from '@/app/classes/index'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'
import { ENROLLMENT_ID, user } from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

/** Classes on the course site before a seat is booked (ADR 027). */

const getList = api.catalog.classes.$get as unknown as jest.Mock
const getClass = api.catalog.classes[':id'].$get as unknown as jest.Mock
const getCourses = api.catalog.courses.$get as unknown as jest.Mock
const getCategories = api.catalog.categories.$get as unknown as jest.Mock
const getMe = api.auth.me.$get as unknown as jest.Mock

const raku: ClassForSale = {
  id: 'raku',
  name: 'Raku Firing Night',
  description: 'Glaze your own pot, and watch the smoke do its work.',
  category: 'craft-making',
  thumbnailUrl: null,
  delivery: 'in_person',
  venueAddress: 'Jalan Bahar, Singapore 649734',
  timeZone: 'Asia/Singapore',
  blocks: [
    { name: 'Glazing', startsAt: '2027-01-15T10:30:00.000Z', endsAt: '2027-01-15T13:30:00.000Z' },
    { name: null, startsAt: '2027-01-16T02:00:00.000Z', endsAt: '2027-01-16T05:00:00.000Z' },
  ],
  seats: 12,
  seatsLeft: 3,
  instructorName: 'Arif Rahman',
  plannedLessons: 0,
  files: 0,
  priceCents: 12_000,
  courses: [],
}
const clinic: ClassForSale = {
  ...raku,
  id: 'clinic',
  name: 'Glaze Mixing Clinic',
  delivery: 'remote',
  venueAddress: null,
  blocks: [
    { name: null, startsAt: '2027-01-20T11:00:00.000Z', endsAt: '2027-01-20T13:00:00.000Z' },
  ],
  seatsLeft: 1,
  instructorName: 'Mei Lin Tan',
}
const page = (overrides: Partial<ClassPublicView> = {}): ClassPublicView => ({
  ...raku,
  notOnSaleReason: null,
  teacher: {
    id: 'p1',
    displayName: 'Kiln & Clay Studio',
    headline: null,
    bio: null,
    avatarUrl: null,
  },
  viewerSeat: null,
  ...overrides,
})
const course = {
  id: 'course-1',
  slug: 'glazing',
  title: 'Glazing and Colour',
  summary: null,
  category: 'craft-making',
  priceCents: 24_000,
  thumbnailUrl: null,
  previewUrl: null,
  teacherName: 'Kiln & Clay Studio',
  enrolCount: 0,
  lessonCount: 9,
  publishedAt: null,
}

/** Answers the list as the API does: the classes whose name holds `q`. */
const listOf = (...items: ClassForSale[]) =>
  getList.mockImplementation(async ({ query }: { query: { q?: string } }) =>
    jsonResponse({
      items: items.filter((c) => c.name.toLowerCase().includes((query.q ?? '').toLowerCase())),
    }),
  )

const open = (path: string) =>
  renderRouter(
    {
      index: Courses,
      'classes/index': Classes,
      'classes/[id]': ClassDetail,
      'class/[enrollmentId]': () => <Text>Class screen</Text>,
      'course/[slug]': () => <Text>Course page</Text>,
      'checkout/class/[classId]': () => <Text>Class checkout</Text>,
      'sign-in': () => <Text>Sign in</Text>,
    },
    { initialUrl: path, wrapper: TestProviders },
  )

const restore: (() => void)[] = []
/** Jest runs as iOS, where a seat is booked on the web; here the page is the web's. */
const onWeb = () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web')
  restore.push(() => os.restore())
}
beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  await tokenStorage.clear()
  getMe.mockResolvedValue(jsonResponse({ error: { code: 'unauthorized', message: '' } }, 401))
  getCourses.mockResolvedValue(jsonResponse({ items: [course], nextCursor: null }))
  getCategories.mockResolvedValue(jsonResponse({ items: [] }))
  listOf(raku, clinic)
  getClass.mockResolvedValue(jsonResponse({ class: page() }))
})
afterEach(() => {
  for (const undo of restore.splice(0)) undo()
})

describe('classes on the home page', () => {
  it('stand above the courses, each with its first date, its place and its seats', async () => {
    await open('/')
    expect(await screen.findByText('Upcoming classes')).toBeTruthy()
    const first = within(screen.getByTestId('class-card-raku'))
    expect(first.getByText('Fri, 15 Jan, 6:30 pm · 2 sessions')).toBeTruthy()
    expect(first.getByText('With Arif Rahman at Jalan Bahar')).toBeTruthy()
    expect(first.getByText('S$120.00')).toBeTruthy()
    expect(first.getByText('3 seats left')).toBeTruthy()
    const second = within(screen.getByTestId('class-card-clinic'))
    expect(second.getByText('Wed, 20 Jan, 7:00 pm')).toBeTruthy()
    expect(second.getByText('With Mei Lin Tan, online')).toBeTruthy()
    expect(second.getByText('1 seat left')).toBeTruthy()
    expect(await screen.findByText('Glazing and Colour')).toBeTruthy()
    expect(screen.getByText('Courses')).toBeTruthy()
    expect(screen.queryByText('See all')).toBeNull()
    await fireEvent.press(screen.getByTestId('class-card-raku'))
    expect(await screen.findByTestId('class-sessions')).toBeTruthy()
  })

  it('show one row, and lead to the page with all of them', async () => {
    listOf(...['a', 'b', 'c', 'd'].map((id) => ({ ...raku, id, name: `Class ${id}` })))
    await open('/')
    await fireEvent.press(await screen.findByText('See all'))
    expect(await screen.findByText('Class d')).toBeTruthy()
  })

  it('are searched together with the courses', async () => {
    await open('/')
    const search = await screen.findByLabelText('Search classes and courses')
    getCourses.mockResolvedValue(jsonResponse({ items: [], nextCursor: null }))
    await fireEvent.changeText(search, 'raku')
    expect(await screen.findByText('Classes')).toBeTruthy()
    expect(screen.getByTestId('class-card-raku')).toBeTruthy()
    expect(screen.queryByTestId('class-card-clinic')).toBeNull()
    expect(screen.queryByText('Courses')).toBeNull()
    await fireEvent.changeText(search, 'sourdough')
    expect(await screen.findByText('Nothing matches')).toBeTruthy()
  })

  it('leave a site without classes as it was', async () => {
    listOf()
    await open('/')
    expect(await screen.findByText('Glazing and Colour')).toBeTruthy()
    expect(screen.getByLabelText('Search courses')).toBeTruthy()
    expect(screen.queryByTestId('home-classes')).toBeNull()
    expect(screen.queryByText('Courses')).toBeNull()
  })

  it('are all there is for a teacher with no course', async () => {
    getCourses.mockResolvedValue(jsonResponse({ items: [], nextCursor: null }))
    await open('/')
    expect(await screen.findByText('Raku Firing Night')).toBeTruthy()
    expect(screen.queryByText('No courses yet')).toBeNull()
  })
})

describe('the page with every class', () => {
  it('says so when there is none', async () => {
    listOf()
    await open('/classes')
    expect(await screen.findByText('No classes coming up')).toBeTruthy()
  })
})

describe('a class’s own page', () => {
  it('says what it is, when it meets and who teaches it, and needs no course', async () => {
    await open('/classes/raku')
    expect(await screen.findByText('Raku Firing Night')).toBeTruthy()
    expect(screen.getByText('Class in person')).toBeTruthy()
    const sessions = within(screen.getByTestId('class-sessions'))
    expect(sessions.getByText('Glazing')).toBeTruthy()
    expect(sessions.getByText('Session 2')).toBeTruthy()
    expect(screen.getByText('Arif Rahman')).toBeTruthy()
    expect(screen.getByText('Kiln & Clay Studio')).toBeTruthy()
    expect(screen.getByText('Certificate for attending both sessions')).toBeTruthy()
    expect(screen.queryByTestId('class-courses')).toBeNull()
  })

  it('keeps the price and the button at the foot of a phone, and beside the page when wide', async () => {
    await open('/classes/raku')
    const bar = within(await screen.findByTestId('class-booking'))
    expect(bar.getByText('S$120.00')).toBeTruthy()
    expect(bar.getByText('3 seats left')).toBeTruthy()
    expect(bar.queryByText('One seat, both sessions')).toBeNull()

    const size = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 })
    restore.push(() => size.mockRestore())
    await open('/classes/raku')
    const card = within(await screen.findByTestId('class-booking'))
    expect(card.getByText('One seat, both sessions')).toBeTruthy()
    expect(card.getByText('Jalan Bahar, Singapore 649734')).toBeTruthy()
  })

  it('books through the checkout, and through sign-in first for a visitor', async () => {
    onWeb()
    const app = await open('/classes/raku')
    await fireEvent.press(await screen.findByTestId('class-book'))
    expect(await screen.findByText('Sign in')).toBeTruthy()
    expect(app.getPathnameWithParams()).toBe('/sign-in?redirect=%2Fcheckout%2Fclass%2Fraku')

    await tokenStorage.set('token')
    getMe.mockResolvedValue(jsonResponse({ user }))
    queryClient.clear()
    await open('/classes/raku')
    await fireEvent.press(await screen.findByTestId('class-book'))
    expect(await screen.findByText('Class checkout')).toBeTruthy()
  })

  it('says when a payment was left unfinished', async () => {
    await open('/classes/raku?checkout=cancelled')
    expect(await screen.findByText(/^Payment was cancelled and no seat was booked/)).toBeTruthy()
  })

  it('leads someone with a seat to their class', async () => {
    getClass.mockResolvedValue(
      jsonResponse({
        class: page({
          viewerSeat: { classId: 'raku', enrollmentId: ENROLLMENT_ID, status: 'active' },
        }),
      }),
    )
    await open('/classes/raku')
    await fireEvent.press(await screen.findByTestId('class-view-seat'))
    expect(await screen.findByText('Class screen')).toBeTruthy()
  })

  it.each([
    ['full', { seatsLeft: 0 }, 'This class is full.'],
    [
      'started',
      { notOnSaleReason: 'started' },
      'This class has started, so it can no longer be booked.',
    ],
    ['cancelled', { notOnSaleReason: 'cancelled' }, 'This class was cancelled.'],
    ['closed', { notOnSaleReason: 'account_not_payable' }, 'This class is not open for booking.'],
  ] as const)('has no button for a class that is %s', async (_, overrides, message) => {
    getClass.mockResolvedValue(jsonResponse({ class: page(overrides) }))
    await open('/classes/raku')
    expect(await screen.findByText(message)).toBeTruthy()
    expect(screen.queryByTestId('class-book')).toBeNull()
  })

  it('names its material and its courses, and tells many sessions in one line', async () => {
    const blocks = [1, 8, 15, 22, 29].map((day) => ({
      name: null,
      startsAt: new Date(Date.UTC(2027, 1, day, 11)).toISOString(),
      endsAt: new Date(Date.UTC(2027, 1, day, 14)).toISOString(),
    }))
    getClass.mockResolvedValue(
      jsonResponse({
        class: page({
          blocks,
          plannedLessons: 5,
          files: 1,
          courses: [{ id: 'course-1', slug: 'glazing', title: 'Glazing and Colour' }],
        }),
      }),
    )
    await open('/classes/raku')
    expect(await screen.findByText(/^5 sessions, Mon, 1 Feb, 7:00 pm to/)).toBeTruthy()
    expect(screen.getByText('5 lessons to go with it')).toBeTruthy()
    expect(screen.getByText('1 file to download')).toBeTruthy()
    expect(
      screen.getByText('Certificate for attending every session and finishing the lessons'),
    ).toBeTruthy()
    await fireEvent.press(screen.getByText('Glazing and Colour'))
    expect(await screen.findByText('Course page')).toBeTruthy()
  })

  it('says a class that is not on the site is not there', async () => {
    getClass.mockResolvedValue(
      jsonResponse({ error: { code: 'not_found', message: 'English from the API' } }, 404),
    )
    await open('/classes/gone')
    expect(await screen.findByText('Class not found')).toBeTruthy()
    expect(screen.queryByText('English from the API')).toBeNull()
  })
})
