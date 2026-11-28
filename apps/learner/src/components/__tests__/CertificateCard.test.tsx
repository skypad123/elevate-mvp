import type { CertificateView } from '@elevate/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { render, screen } from '@testing-library/react-native'
import { CertificateCard } from '@/components/CertificateCard'
import { PreferencesProvider } from '@/lib/preferences'
import { certificateClass, certificateView } from '@/test-utils/class-fixtures'
import { ThemeProvider } from '@/theme/ThemeProvider'

type CertificateClass = NonNullable<CertificateView['class']>

const renderCard = (cls: CertificateClass | null) =>
  render(
    <PreferencesProvider>
      <ThemeProvider>
        <CertificateCard certificate={certificateView({ class: cls })} />
      </ThemeProvider>
    </PreferencesProvider>,
  )

const classText = () => screen.getByTestId('certificate-class').props.children as string

beforeEach(async () => {
  await AsyncStorage.clear()
})

describe('CertificateCard, for a class certificate', () => {
  it('names the class with its first and last days, and counts its sessions', async () => {
    await renderCard(certificateClass)
    const line = classText()
    expect(line).toContain('Saturday mornings')
    expect(line).toContain('19 Dec 2026')
    expect(line).toContain('26 Dec 2026')
    expect(screen.getByTestId('certificate-class-sessions').props.children).toBe('2 sessions')
  })

  it('reads the days in the class’s time zone, and gives one day once', async () => {
    // 1 am to 4 am on 19 Dec in Singapore is still 18 Dec in UTC.
    await renderCard({
      ...certificateClass,
      sessions: [{ startsAt: '2026-12-18T17:00:00.000Z', endsAt: '2026-12-18T20:00:00.000Z' }],
    })
    const line = classText()
    expect(line).toBe('Class: Saturday mornings, 19 Dec 2026')
    expect(line.match(/19 Dec 2026/g)).toHaveLength(1)
    expect(line).not.toContain('18 Dec')
    expect(screen.getByTestId('certificate-class-sessions').props.children).toBe('1 session')
  })

  it('takes the earliest start and the latest end when the sessions come out of order', async () => {
    await renderCard({
      ...certificateClass,
      sessions: [
        { startsAt: '2026-12-26T01:00:00.000Z', endsAt: '2026-12-26T04:00:00.000Z' },
        { startsAt: '2026-12-19T01:00:00.000Z', endsAt: '2026-12-19T04:00:00.000Z' },
        { startsAt: '2026-12-22T01:00:00.000Z', endsAt: '2026-12-22T04:00:00.000Z' },
      ],
    })
    expect(classText()).toBe('Class: Saturday mornings, 19 Dec 2026 – 26 Dec 2026')
    expect(screen.getByTestId('certificate-class-sessions').props.children).toBe('3 sessions')
  })
})

describe('CertificateCard, with no class line', () => {
  it('shows none for a self-paced certificate', async () => {
    await renderCard(null)
    expect(screen.queryByTestId('certificate-class')).toBeNull()
    expect(screen.queryByTestId('certificate-class-sessions')).toBeNull()
  })

  it('shows none for a class with no sessions', async () => {
    await renderCard({ ...certificateClass, sessions: [] })
    expect(screen.queryByTestId('certificate-class')).toBeNull()
    expect(screen.queryByTestId('certificate-class-sessions')).toBeNull()
  })
})
