import type { CertificateView } from '@elevate/core'
import { intlLocale, type Locale, type Translator } from '@elevate/i18n'
import { fillSlots } from '@elevate/i18n/react'
import * as WebBrowser from 'expo-web-browser'
import { Check, Download, Share2 } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Share, View } from 'react-native'
import { formatDate } from '@/lib/format'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Logo, Text } from '@/ui'

export type CertificateCardData = Pick<
  CertificateView,
  'learnerName' | 'courseTitle' | 'teacherName' | 'issuedAt' | 'token' | 'class'
>

type CertificateClass = NonNullable<CertificateView['class']>

/** The name and the course in the statement, each laid out as its own large line. */
const STATEMENT_LINE = /(\{name\}|\{course\})/

/**
 * A class certificate's class line: its name and its first and last days, in its own time zone. Only
 * the days when the certificate is for the class itself, whose name is then the large line; one
 * issued before classes stood on their own names the course there (ADR 027).
 */
function classLine(
  { class: cls, courseTitle }: CertificateCardData & { class: CertificateClass },
  locale: Locale,
  t: Translator,
): string {
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(intlLocale(locale), {
      timeZone: cls.timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  let first = cls.sessions[0]?.startsAt ?? ''
  let last = cls.sessions[0]?.endsAt ?? ''
  for (const s of cls.sessions) {
    if (Date.parse(s.startsAt) < Date.parse(first)) first = s.startsAt
    if (Date.parse(s.endsAt) > Date.parse(last)) last = s.endsAt
  }
  const start = day(first)
  const end = day(last)
  if (cls.name === courseTitle) {
    return start === end ? start : t('learnerCertificate.card.classDates', { start, end })
  }
  return start === end
    ? t('learnerCertificate.card.classOneDay', { name: cls.name, date: start })
    : t('learnerCertificate.card.class', { name: cls.name, start, end })
}

/**
 * The certificate on screen: the wording of the PDF on the deep green field, which stays the same in
 * dark mode, with one bar lifted clear of the page.
 */
export function CertificateCard({ certificate: c }: { certificate: CertificateCardData }) {
  const theme = useTheme()
  const { t, locale } = usePreferences()
  // One sentence, in the language's own order, split into the card's lines around the name and
  // the course; the text between them is the small lines. A translation can repeat a small
  // fragment, so each part's key counts the earlier parts with the same text.
  const seen = new Map<string, number>()
  const statement = t(
    c.class?.name === c.courseTitle
      ? 'learnerCertificate.card.classStatement'
      : 'learnerCertificate.card.statement',
  )
    .split(STATEMENT_LINE)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const n = seen.get(part) ?? 0
      seen.set(part, n + 1)
      return { part, key: `${part}#${n}` }
    })
  const quiet = { color: theme.colors.fieldInk, opacity: 0.86 }
  const ink = { color: theme.colors.fieldInk }
  return (
    <View>
      {/* The lifted bar: clear of the page, over its right half, as on the logo. */}
      <View
        style={{
          alignSelf: 'flex-end',
          width: '50%',
          height: theme.space[3],
          marginBottom: theme.space[3],
          backgroundColor: theme.colors.accent,
        }}
      />
      <View
        style={{
          borderRadius: theme.radii.sm,
          backgroundColor: theme.colors.field,
          paddingVertical: theme.space[8],
          paddingHorizontal: theme.space[6],
          gap: theme.space[3],
        }}
      >
        <Logo size="sm" onField />
        <Text variant="eyebrow" style={[quiet, { marginTop: theme.space[6] }]}>
          {t('learnerCertificate.card.eyebrow')}
        </Text>
        {statement.map(({ part, key }) =>
          part === '{name}' ? (
            <Text key={key} variant="display" style={ink}>
              {c.learnerName}
            </Text>
          ) : part === '{course}' ? (
            <Text key={key} variant="h2" style={ink}>
              {c.courseTitle}
            </Text>
          ) : (
            <Text key={key} style={quiet}>
              {fillSlots(part, { teacher: c.teacherName })}
            </Text>
          ),
        )}
        {c.class && c.class.sessions.length > 0 ? (
          <>
            <Text variant="small" style={quiet} testID="certificate-class">
              {classLine({ ...c, class: c.class }, locale, t)}
            </Text>
            <Text variant="small" style={quiet} testID="certificate-class-sessions">
              {t(
                c.class.sessions.length === 1
                  ? 'learnerCertificate.card.sessions.one'
                  : 'learnerCertificate.card.sessions.other',
                { count: c.class.sessions.length },
              )}
            </Text>
          </>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: theme.space[2],
            marginTop: theme.space[5],
          }}
        >
          <Text variant="smallStrong" style={ink}>
            {formatDate(c.issuedAt, locale)}
          </Text>
          <Text variant="small" style={quiet}>
            {t('learnerCertificate.card.id', { token: c.token })}
          </Text>
        </View>
      </View>
    </View>
  )
}

export function CertificateActions({
  certificate: c,
  share = true,
}: {
  certificate: Pick<CertificateView, 'pdfUrl' | 'verifyUrl' | 'courseTitle'>
  share?: boolean
}) {
  const theme = useTheme()
  const { t } = usePreferences()
  const [copied, setCopied] = useState(false)

  async function openPdf() {
    if (Platform.OS === 'web') {
      window.open(c.pdfUrl, '_blank', 'noopener')
      return
    }
    await WebBrowser.openBrowserAsync(c.pdfUrl)
  }

  async function shareLink() {
    const message = t('learnerCertificate.card.shareMessage', {
      course: c.courseTitle,
      url: c.verifyUrl,
    })
    if (Platform.OS !== 'web') {
      await Share.share({ message, url: c.verifyUrl })
      return
    }
    const nav = typeof navigator === 'undefined' ? null : navigator
    if (nav?.share) {
      try {
        await nav.share({
          title: t('learnerCertificate.card.shareTitle'),
          text: message,
          url: c.verifyUrl,
        })
        return
      } catch {
        // user dismissed the share sheet; fall through to copying
      }
    }
    await nav?.clipboard?.writeText(c.verifyUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[3] }}>
      <Button
        label={t('learnerCertificate.card.download')}
        variant="primary"
        icon={Download}
        onPress={openPdf}
      />
      {share ? (
        <Button
          label={t(copied ? 'learnerCertificate.card.copied' : 'learnerCertificate.card.share')}
          variant="secondary"
          icon={copied ? Check : Share2}
          onPress={shareLink}
        />
      ) : null}
    </View>
  )
}
