import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter, screen as routerScreen } from 'expo-router/testing-library'
import { Text } from 'react-native'
import VerifyCertificate from '@/app/c/[token]'
import ClassCertificate from '@/app/class/[enrollmentId]/certificate'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { tokenStorage } from '@/lib/token-storage'
import { jsonResponse } from '@/test-utils/api'
import {
  certificateClass,
  certificateView,
  ENROLLMENT_ID,
  errorResponse,
  user,
} from '@/test-utils/class-fixtures'
import { TestProviders } from '@/test-utils/providers'

const getMe = api.auth.me.$get as unknown as jest.Mock
const getCertificate = api.me.classes[':enrollmentId'].certificate.$get as unknown as jest.Mock
const getVerify = api.certificates.verify[':token'].$get as unknown as jest.Mock

async function renderCertificate() {
  await tokenStorage.set('token')
  getMe.mockResolvedValue(jsonResponse({ user }))
  await renderRouter(
    {
      'class/[enrollmentId]/certificate': ClassCertificate,
      'class/[enrollmentId]/index': () => <Text>Class screen</Text>,
      index: () => null,
    },
    { initialUrl: `/class/${ENROLLMENT_ID}/certificate`, wrapper: TestProviders },
  )
}

async function renderVerify() {
  await renderRouter(
    { 'c/[token]': VerifyCertificate, index: () => null },
    { initialUrl: '/c/tok123', wrapper: TestProviders },
  )
}

const classText = () => screen.getByTestId('certificate-class').props.children as string

beforeEach(async () => {
  jest.clearAllMocks()
  queryClient.clear()
  await AsyncStorage.clear()
  await tokenStorage.clear()
})

describe('the certificate of a class seat', () => {
  it('shows the class certificate with its class line and its actions', async () => {
    getCertificate.mockResolvedValue(
      jsonResponse({ certificate: certificateView({ class: certificateClass }) }),
    )
    await renderCertificate()
    expect(await screen.findByTestId('certificate-class')).toBeTruthy()
    expect(getCertificate).toHaveBeenCalledWith({ param: { enrollmentId: ENROLLMENT_ID } })
    const line = classText()
    expect(line).toContain('Saturday mornings')
    expect(line).toContain('19 Dec 2026')
    expect(line).toContain('26 Dec 2026')
    expect(screen.getByText('2 sessions')).toBeTruthy()
    expect(screen.getByText('Download PDF')).toBeTruthy()
    expect(screen.getByText('Share verify link')).toBeTruthy()
  })

  it('says the certificate is not earned yet, and goes back to the class', async () => {
    getCertificate.mockResolvedValue(errorResponse(404, 'not_found'))
    await renderCertificate()
    expect(await screen.findByText('You have not earned this certificate yet')).toBeTruthy()
    // The top link and the empty state's action read the same; the action comes second.
    const [, action] = screen.getAllByText('Back to your class')
    if (!action) throw new Error('no action')
    await fireEvent.press(action)
    expect(await screen.findByText('Class screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}`)
  })

  it('offers to try again when the certificate cannot be loaded', async () => {
    getCertificate.mockResolvedValue(errorResponse(500, 'internal'))
    await renderCertificate()
    expect(await screen.findByText('Could not load your certificate')).toBeTruthy()
    expect(getCertificate).toHaveBeenCalledTimes(1)
    await fireEvent.press(screen.getByText('Try again'))
    await waitFor(() => expect(getCertificate).toHaveBeenCalledTimes(2))
  })

  it('links back to the class', async () => {
    getCertificate.mockResolvedValue(
      jsonResponse({ certificate: certificateView({ class: certificateClass }) }),
    )
    await renderCertificate()
    await screen.findByTestId('certificate-class')
    await fireEvent.press(screen.getByText('Back to your class'))
    expect(await screen.findByText('Class screen')).toBeTruthy()
    expect(routerScreen).toHavePathname(`/class/${ENROLLMENT_ID}`)
  })
})

describe('the public verify page', () => {
  it('shows the class line of a class certificate', async () => {
    getVerify.mockResolvedValue(
      jsonResponse({
        valid: true,
        certificate: certificateView({ class: certificateClass }),
        courseSlug: 'wheel-throwing',
      }),
    )
    await renderVerify()
    expect(await screen.findByTestId('certificate-class')).toBeTruthy()
    expect(classText()).toContain('Saturday mornings')
    expect(screen.getByText('2 sessions')).toBeTruthy()
    expect(screen.getByText(/recorded as present at every session of this class/)).toBeTruthy()
    expect(screen.queryByText(/passed every quiz in this course/)).toBeNull()
  })

  it('shows no class line for a self-paced certificate', async () => {
    getVerify.mockResolvedValue(
      jsonResponse({
        valid: true,
        certificate: certificateView({ class: null }),
        courseSlug: 'wheel-throwing',
      }),
    )
    await renderVerify()
    expect(await screen.findByText('Ada Learner')).toBeTruthy()
    expect(screen.queryByTestId('certificate-class')).toBeNull()
    expect(screen.queryByTestId('certificate-class-sessions')).toBeNull()
    expect(screen.getByText(/passed every quiz in this course/)).toBeTruthy()
    expect(screen.queryByText(/recorded as present/)).toBeNull()
  })
})
