import type { LearnerClassPage } from '@elevate/core'
import { translate } from '@elevate/i18n'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { renderRouter, screen as routerScreen } from 'expo-router/testing-library'
import { Linking, Text } from 'react-native'
import ClassScreen from '@/app/class/[enrollmentId]/index'
import { api } from '@/lib/api'
import { formatClassDay } from '@/lib/classes'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'
import {
  block,
  certificateView,
  classPage,
  classSet,
  ENROLLMENT_ID,
  errorResponse,
  materials,
  progress,
  seat,
  setFile,
  setLesson,
  user,
} from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

// Downloads open a browser; here the mock awaits the link it is given and records the url.
jest.mock('@/lib/download', () => ({
  openDownload: jest.fn(async (link: () => Promise<string>) => {
    mockOpened.push(await link())
  }),
}))
const mockOpened: string[] = []

const getMe = api.auth.me.$get as unknown as jest.Mock
const getPage = api.me.classes[':enrollmentId'].$get as unknown as jest.Mock
const getFile = api.me.classes[':enrollmentId'].files[':fileId'].$get as unknown as jest.Mock
const postDispute = api.me.classes.attendance[':eventId'].dispute.$post as unknown as jest.Mock

const FILE_URL = 'https://files.elevate.test/classes/worksheet.pdf?sig=1'

/** The class page route answers `response`; renders the page at `/class/<id><query>`. */
async function renderRoute(response: unknown, query = '') {
  await tokenStorage.set('token')
  getMe.mockResolvedValue(jsonResponse({ user }))
  getPage.mockResolvedValue(response)
  await renderRouter(
    {
      'class/[enrollmentId]/index': ClassScreen,
      'class/[enrollmentId]/lesson/[lessonId]': () => <Text>Lesson screen</Text>,
      'class/[enrollmentId]/certificate': () => <Text>Certificate screen</Text>,
      learning: () => <Text>My Learning</Text>,
      index: () => null,
    },
    { initialUrl: `/class/${ENROLLMENT_ID}${query}`, wrapper: TestProviders },
  )
}

async function renderPage(page: LearnerClassPage, query = '') {
  await renderRoute(jsonResponse({ class: page }), query)
  await screen.findByTestId('class-seat')
}

/** A page whose sets are these, with everything else as `classPage` has it. */
const withSets = (
  sets: LearnerClassPage['materials']['sets'],
  overrides: Partial<LearnerClassPage> = {},
) => classPage({ materials: materials({ sets }), ...overrides })

/** A page whose certificate part is this, with every set empty. */
const withCertificate = (
  certificate: Partial<LearnerClassPage['materials']['certificate']>,
  overrides: Partial<LearnerClassPage> = {},
  lessons = progress(0, 0),
) =>
  classPage({
    materials: materials({
      progress: lessons,
      certificate: { issued: null, needs: [], uncountedBlocks: [], ...certificate },
    }),
    ...overrides,
  })

/** The materials the API sends for a seat that is not active: every set closed, and the certificate with them. */
const inactiveMaterials = (
  issued: LearnerClassPage['materials']['certificate']['issued'],
): LearnerClassPage['materials'] =>
  materials({
    sets: [
      classSet({
        open: false,
        reason: 'seat_inactive',
        lessons: [setLesson({ open: false, reason: 'seat_inactive' })],
      }),
      classSet({
        blockId: 'b1',
        open: false,
        reason: 'seat_inactive',
        files: [setFile({ open: false, reason: 'seat_inactive' })],
      }),
    ],
    progress: progress(4, 13),
    certificate: { issued, needs: ['seat_inactive'], uncountedBlocks: [] },
  })

/** The certificate card's lines, by testID, in the order shown. */
const certificateLines = () =>
  within(screen.getByTestId('class-certificate'))
    .queryAllByTestId(/^class-certificate-(need|uncounted|preparing)/)
    .map((line) => line.props.testID as string)

const lineText = (testID: string) => screen.getByTestId(testID).props.children as string

const dayOf = (iso: string) => formatClassDay(iso, { timeZone: 'Asia/Singapore', locale: 'en' })

let openURL: jest.SpyInstance
beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  await AsyncStorage.clear()
  await tokenStorage.clear()
  mockOpened.length = 0
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
})
afterEach(() => {
  // Only this spy: restoreAllMocks would also wipe the AsyncStorage mock.
  openURL.mockRestore()
})

describe('the class page header', () => {
  it('names the instructor', async () => {
    await renderPage(classPage())
    expect(screen.getByText('Taught by Mei Tan')).toBeTruthy()
  })

  it('says "your instructor" when the page has no name', async () => {
    await renderPage(classPage({ instructorName: null }))
    expect(screen.getByText('Taught by your instructor')).toBeTruthy()
  })
})

describe('the class materials', () => {
  it('lists the "before the class" lessons, numbered by their place in the course, and opens one', async () => {
    await renderPage(
      withSets([
        classSet({
          lessons: [setLesson(), setLesson({ id: 'l5', title: 'Trimming', position: 4 })],
        }),
      ]),
    )
    const before = within(screen.getByTestId('class-set-before'))
    expect(before.getByText('Before the class')).toBeTruthy()
    expect(before.getByText('Centering')).toBeTruthy()
    expect(before.getByText('Trimming')).toBeTruthy()
    expect(before.getByText('5')).toBeTruthy()
    await fireEvent.press(before.getByText('Centering'))
    expect(await screen.findByText('Lesson screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}/lesson/l1`)
  })

  it.each(['not_arrived', 'present'] as const)(
    'says a session’s set opens when the session starts, with the block %s',
    async (state) => {
      await renderPage(
        withSets(
          [
            classSet({
              blockId: 'b1',
              open: false,
              reason: 'not_started',
              lessons: [setLesson({ open: false, reason: 'not_started' })],
            }),
          ],
          { blocks: [block({ state })] },
        ),
      )
      const card = within(screen.getByTestId('class-block-b1'))
      expect(card.getByText('Opens when this session starts.')).toBeTruthy()
    },
  )

  it.each(['present', 'overturned'] as const)(
    'shows an open session set inside its card, with the block %s',
    async (state) => {
      await renderPage(
        withSets([classSet({ blockId: 'b1', lessons: [setLesson()] })], {
          blocks: [block({ state })],
        }),
      )
      const card = within(screen.getByTestId('class-block-b1'))
      expect(card.getByText('Materials for this session')).toBeTruthy()
      expect(card.getByText('Centering')).toBeTruthy()
    },
  )

  it('shows a completed lesson of a closed set, and does not open it', async () => {
    await renderPage(
      withSets([
        classSet({
          blockId: 'b1',
          open: false,
          reason: 'not_started',
          lessons: [
            setLesson({ status: 'completed', percent: 100, open: false, reason: 'not_started' }),
          ],
        }),
      ]),
    )
    const card = within(screen.getByTestId('class-block-b1'))
    // userEvent presses the way a finger does; fireEvent would call the Trail's own onPress prop.
    await userEvent.setup().press(card.getByText('Centering'))
    expect(screen.queryByText('Lesson screen')).toBeNull()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}`)
  })

  it('renders nothing for a set with no lessons and no files', async () => {
    await renderPage(classPage())
    expect(screen.queryAllByTestId(/^class-set-/)).toHaveLength(0)
  })

  it('shows the progress over the planned lessons', async () => {
    await renderPage(classPage({ materials: materials({ progress: progress(4, 13) }) }))
    expect(lineText('class-progress')).toBe('31% · 4 of 13 lessons complete')
  })

  it('shows no materials for a class without any, and a certificate for attendance alone', async () => {
    await renderPage(
      classPage({
        materials: materials({
          certificate: { issued: null, needs: ['class_not_ended'], uncountedBlocks: [] },
        }),
      }),
    )
    expect(screen.queryByTestId('class-materials')).toBeNull()
    expect(screen.queryByTestId('class-progress')).toBeNull()
    expect(
      within(screen.getByTestId('class-certificate')).getByText(
        'You earn it when the class has ended and you are counted as attending every session.',
      ),
    ).toBeTruthy()
  })

  it('says which course a lesson is from when the class has lessons of several', async () => {
    await renderPage(
      withSets([
        classSet({
          lessons: [
            setLesson({ id: 'l1', position: 4 }),
            setLesson({
              id: 'l2',
              title: 'Mixing',
              position: 7,
              courseTitle: 'Glazing and Colour',
            }),
          ],
        }),
      ]),
    )
    const set = within(screen.getByTestId('class-set-before'))
    expect(set.getByText(/^Wheel throwing/)).toBeTruthy()
    expect(set.getByText(/^Glazing and Colour/)).toBeTruthy()
    // numbered by their place in the set: two courses each have a lesson 1
    expect(set.getByText('1')).toBeTruthy()
    expect(set.getByText('2')).toBeTruthy()
  })

  it('names the linked courses and the sessions', async () => {
    await renderPage(
      classPage({
        courses: [
          { id: 'c-1', slug: 'wheel', title: 'Wheel throwing' },
          { id: 'c-2', slug: 'glaze', title: 'Glazing and Colour' },
        ],
        blocks: [block({ name: 'Centring' }), block({ id: 'b2', name: null })],
      }),
    )
    expect(screen.getByText('Courses: Wheel throwing, Glazing and Colour')).toBeTruthy()
    expect(screen.getByText('Centring')).toBeTruthy()
    expect(screen.getByText('Session 2')).toBeTruthy()
  })

  it('names no course for a class that has none', async () => {
    await renderPage(classPage({ courses: [] }))
    expect(screen.queryByTestId('class-courses')).toBeNull()
  })
})

describe('the class files', () => {
  it('downloads a file through the file route', async () => {
    getFile.mockResolvedValue(
      jsonResponse({
        download: {
          url: FILE_URL,
          filename: 'worksheet.pdf',
          expiresAt: '2026-12-19T02:05:00.000Z',
        },
      }),
    )
    await renderPage(withSets([classSet({ files: [setFile()] })]))
    await fireEvent.press(screen.getByTestId('class-file-f1'))
    await waitFor(() => expect(mockOpened).toEqual([FILE_URL]))
    expect(getFile).toHaveBeenCalledWith({
      param: { enrollmentId: ENROLLMENT_ID, fileId: 'f1' },
    })
  })

  it('disables the download of a file that is not open', async () => {
    await renderPage(
      withSets([
        classSet({
          blockId: 'b1',
          open: false,
          reason: 'not_started',
          files: [setFile({ open: false, reason: 'not_started' })],
        }),
      ]),
    )
    expect(screen.getByTestId('class-file-f1')).toBeDisabled()
  })

  it('words a refused download from its code', async () => {
    getFile.mockResolvedValue(
      errorResponse(403, 'file_not_open', { reason: 'not_started', blockId: 'b1' }),
    )
    await renderPage(withSets([classSet({ files: [setFile()] })]))
    await fireEvent.press(screen.getByTestId('class-file-f1'))
    expect(await screen.findByTestId('class-file-error-f1')).toBeTruthy()
    expect(lineText('class-file-error-f1')).toBe(
      translate('en', 'apiError.file_not_open.not_started'),
    )
    expect(screen.queryByText('English from the API')).toBeNull()
  })
})

describe('a cancelled class, and a seat that is not active', () => {
  it('says a cancelled class keeps what was open, and why a set is closed', async () => {
    await renderPage(
      withSets(
        [
          classSet({
            blockId: 'b1',
            open: false,
            reason: 'class_cancelled',
            lessons: [setLesson({ open: false, reason: 'class_cancelled' })],
          }),
        ],
        { classStatus: 'cancelled' },
      ),
    )
    expect(
      screen.getByText(
        'This class was cancelled. You keep what was open to you. Nothing new will open.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('This class was cancelled, so nothing new opens.')).toBeTruthy()
  })

  const inactivePage = (issued: LearnerClassPage['materials']['certificate']['issued']) =>
    classPage({ materials: inactiveMaterials(issued) })

  it('closes every set of a seat that is not active, and the certificate with it', async () => {
    await renderPage(inactivePage(null))
    expect(
      screen.getByText(
        'You no longer have a seat in this class, so its materials are closed to you.',
      ),
    ).toBeTruthy()
    expect(screen.queryAllByTestId(/^class-set-/)).toHaveLength(0)
    expect(screen.queryByTestId('class-progress')).toBeNull()
    expect(certificateLines()).toEqual(['class-certificate-need-seat_inactive'])
    expect(lineText('class-certificate-need-seat_inactive')).toBe(
      'You no longer have a seat in this class, so you cannot earn the certificate.',
    )
  })

  it('still offers a certificate the seat earned before', async () => {
    await renderPage(inactivePage(certificateView()))
    expect(screen.getByText('View certificate')).toBeTruthy()
  })
})

describe('the class certificate card', () => {
  const twoBlocks = [block(), block({ id: 'b2', startsAt: '2026-12-26T01:00:00.000Z' })]

  it('names a session the learner was not marked present at', async () => {
    await renderPage(
      withCertificate(
        { needs: ['attendance'], uncountedBlocks: [{ blockId: 'b2', reason: 'not_present' }] },
        { blocks: twoBlocks },
      ),
    )
    expect(
      screen.getByText(
        'You were not marked present at session 2, so you cannot earn the certificate.',
      ),
    ).toBeTruthy()
  })

  it('dates an open mark from the seat’s open marks', async () => {
    const until = '2026-12-26T01:00:00.000Z'
    await renderPage(
      withCertificate(
        { needs: ['attendance'], uncountedBlocks: [{ blockId: 'b1', reason: 'mark_open' }] },
        { seat: seat({ openMarks: [{ blockId: 'b1', disputeUntil: until }] }) },
      ),
    )
    expect(lineText('class-certificate-uncounted-b1')).toBe(
      translate('en', 'learnerClass.certificate.uncounted.mark_open', {
        number: 1,
        date: dayOf(until),
      }),
    )
  })

  it('dates an open mark from the block’s mark when the seat lists none', async () => {
    const until = '2026-12-27T01:00:00.000Z'
    await renderPage(
      withCertificate(
        { needs: ['attendance'], uncountedBlocks: [{ blockId: 'b1', reason: 'mark_open' }] },
        {
          blocks: [
            block({
              state: 'marked_by_hand',
              manualMark: {
                eventId: 'm1',
                reasonCode: 'no_phone',
                reason: null,
                markedAt: '2026-12-19T02:00:00.000Z',
                subState: 'open',
                disputeUntil: until,
              },
            }),
          ],
        },
      ),
    )
    expect(lineText('class-certificate-uncounted-b1')).toBe(
      translate('en', 'learnerClass.certificate.uncounted.mark_open', {
        number: 1,
        date: dayOf(until),
      }),
    )
  })

  it('leaves out an open mark it cannot date, and keeps the attendance line', async () => {
    await renderPage(
      withCertificate({
        needs: ['attendance'],
        uncountedBlocks: [{ blockId: 'b1', reason: 'mark_open' }],
      }),
    )
    expect(certificateLines()).toEqual(['class-certificate-need-attendance'])
  })

  it('words a disputed mark, an overturned check-in and a voided mark with the session’s number', async () => {
    await renderPage(
      withCertificate(
        {
          needs: ['attendance'],
          uncountedBlocks: [
            { blockId: 'b1', reason: 'mark_disputed' },
            { blockId: 'b2', reason: 'check_in_overturned' },
            { blockId: 'b3', reason: 'mark_voided' },
          ],
        },
        { blocks: [...twoBlocks, block({ id: 'b3', startsAt: '2027-01-02T01:00:00.000Z' })] },
      ),
    )
    expect(lineText('class-certificate-uncounted-b1')).toBe(
      'You disputed the mark for session 1, so that session does not count and you cannot earn the certificate.',
    )
    expect(lineText('class-certificate-uncounted-b2')).toBe(
      'Your check-in at session 2 was overturned, so you cannot earn the certificate.',
    )
    expect(lineText('class-certificate-uncounted-b3')).toBe(
      'The mark that you were present at session 3 was voided, so you cannot earn the certificate.',
    )
  })

  it('has no line for a session the page does not have', async () => {
    await renderPage(
      withCertificate({
        needs: ['attendance'],
        uncountedBlocks: [{ blockId: 'b9', reason: 'not_present' }],
      }),
    )
    expect(certificateLines()).toEqual(['class-certificate-need-attendance'])
  })

  it('lists what it needs in order, with the sessions after the attendance line', async () => {
    await renderPage(
      withCertificate(
        {
          needs: ['class_not_ended', 'attendance', 'lessons'],
          uncountedBlocks: [{ blockId: 'b2', reason: 'not_present' }],
        },
        { blocks: twoBlocks },
        progress(4, 13),
      ),
    )
    expect(certificateLines()).toEqual([
      'class-certificate-need-class_not_ended',
      'class-certificate-need-attendance',
      'class-certificate-uncounted-b2',
      'class-certificate-need-lessons',
    ])
    expect(lineText('class-certificate-need-lessons')).toBe(
      'Finish every lesson: 4 of 13 lessons done.',
    )
  })

  it('says only that a cancelled class earns no certificate', async () => {
    await renderPage(
      withCertificate({ needs: ['class_cancelled', 'attendance', 'lessons'] }, {}, progress(4, 13)),
    )
    expect(certificateLines()).toEqual(['class-certificate-need-class_cancelled'])
    expect(
      screen.getByText('This class was cancelled, so no certificate can be earned.'),
    ).toBeTruthy()
  })

  it('offers an issued certificate', async () => {
    await renderPage(withCertificate({ issued: certificateView() }))
    expect(screen.getByText('Your certificate is ready to download and share.')).toBeTruthy()
    await fireEvent.press(screen.getByText('View certificate'))
    expect(await screen.findByText('Certificate screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}/certificate`)
  })

  it('says an earned certificate is being prepared', async () => {
    await renderPage(withCertificate({ needs: [] }))
    expect(
      screen.getByText(
        'You have earned the certificate. It is being prepared and will appear here.',
      ),
    ).toBeTruthy()
  })
})

describe('the joining details', () => {
  const remote = (overrides: Partial<LearnerClassPage> = {}) => {
    const base = classPage()
    return classPage({
      class: { ...base.class, delivery: 'remote', venueAddress: null },
      ...overrides,
    })
  }

  it('shows the note and the link, and opens the link', async () => {
    const url = 'https://meet.example.com/saturday'
    await renderPage(remote({ joining: { url, note: 'Join five minutes early.' } }))
    const card = within(screen.getByTestId('class-joining'))
    expect(card.getByText('Join five minutes early.')).toBeTruthy()
    expect(card.getByText(url)).toBeTruthy()
    await fireEvent.press(screen.getByTestId('class-joining-open'))
    expect(openURL).toHaveBeenCalledWith(url)
  })

  it('says the details have not been provided yet for a remote class', async () => {
    await renderPage(remote())
    expect(screen.getByText('Joining details have not been provided yet.')).toBeTruthy()
    expect(screen.getByText('We email you when the teacher adds them.')).toBeTruthy()
  })

  it('shows nothing for an in-person class', async () => {
    await renderPage(classPage())
    expect(screen.queryByTestId('class-joining')).toBeNull()
  })

  it('shows nothing for a cancelled class', async () => {
    await renderPage(remote({ classStatus: 'cancelled' }))
    expect(screen.queryByTestId('class-joining')).toBeNull()
  })

  it('shows nothing for a seat that is not active', async () => {
    await renderPage(remote({ materials: inactiveMaterials(null) }))
    expect(screen.queryByTestId('class-joining')).toBeNull()
  })
})

describe('landing from a check-in', () => {
  it('says the learner is checked in', async () => {
    await renderPage(classPage({ blocks: [block({ state: 'present' })] }), '?checkedIn=b1')
    expect(
      within(screen.getByTestId('class-checked-in')).getByText('You are checked in'),
    ).toBeTruthy()
  })

  it('says why a flagged check-in was flagged', async () => {
    await renderPage(
      classPage({ blocks: [block({ state: 'present_flagged', flagReason: 'denied' })] }),
      '?checkedIn=b1',
    )
    const banner = within(screen.getByTestId('class-checked-in'))
    expect(banner.getByText('You are checked in')).toBeTruthy()
    expect(banner.getByText('You did not share your location.')).toBeTruthy()
  })

  it('shows no banner for a session not checked in', async () => {
    await renderPage(classPage(), '?checkedIn=b1')
    expect(screen.queryByTestId('class-checked-in')).toBeNull()
  })

  it('shows no banner for a session the page does not have', async () => {
    await renderPage(classPage({ blocks: [block({ state: 'present' })] }), '?checkedIn=b9')
    expect(screen.queryByTestId('class-checked-in')).toBeNull()
  })
})

describe('disputing a manual mark', () => {
  it('warns about the certificate, and reloads the page after the dispute', async () => {
    const marked = block({
      state: 'marked_by_hand',
      manualMark: {
        eventId: 'm1',
        reasonCode: 'no_phone',
        reason: null,
        markedAt: '2026-12-19T02:00:00.000Z',
        subState: 'open',
        disputeUntil: '2026-12-26T01:00:00.000Z',
      },
    })
    const page = classPage({
      blocks: [marked],
      seat: seat({ openMarks: [{ blockId: 'b1', disputeUntil: '2026-12-26T01:00:00.000Z' }] }),
    })
    await renderPage(page)
    await fireEvent.press(screen.getByTestId('class-dispute-m1'))
    expect(
      screen.getByText(
        'If you dispute this mark, the session does not count towards your class certificate, whatever is decided.',
      ),
    ).toBeTruthy()

    const { courses, classStatus, instructorName, joining, materials: _m, ...learnerClass } = page
    postDispute.mockResolvedValue(
      jsonResponse({
        class: {
          ...learnerClass,
          blocks: [{ ...marked, manualMark: { ...marked.manualMark, subState: 'disputed' } }],
          seat: seat(),
        },
      }),
    )
    await fireEvent.changeText(
      screen.getByTestId(`class-dispute-note-${ENROLLMENT_ID}`),
      'I was not there.',
    )
    await fireEvent.press(screen.getByText('Send dispute'))
    await waitFor(() => expect(postDispute).toHaveBeenCalledTimes(1))
    expect(postDispute).toHaveBeenCalledWith({
      param: { eventId: 'm1' },
      json: { reason: 'I was not there.' },
    })
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2))
  })
})

describe('a page that cannot be shown', () => {
  it('says the class is not the learner’s', async () => {
    await renderRoute(errorResponse(404, 'not_found'))
    expect(await screen.findByText('This class is not in your classes.')).toBeTruthy()
  })

  it('gives an error the app does not know the generic sentence', async () => {
    await renderRoute(errorResponse(500, 'internal'))
    expect(await screen.findByText(translate('en', 'learnerCommon.error.generic'))).toBeTruthy()
    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(screen.queryByText('English from the API')).toBeNull()
  })
})
