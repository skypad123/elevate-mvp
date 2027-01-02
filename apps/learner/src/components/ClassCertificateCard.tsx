import type { ClassCertificateNeed, ClassUncountedReason, LearnerClassPage } from '@elevate/core'
import type { MessageKey } from '@elevate/i18n'
import { router } from 'expo-router'
import { View } from 'react-native'
import { formatClassDay } from '@/lib/classes'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, Text } from '@/ui'

/** The lines of the needs other than `lessons`, whose line carries the counts. */
const NEED_LINE: Record<Exclude<ClassCertificateNeed, 'lessons'>, MessageKey> = {
  seat_inactive: 'learnerClass.certificate.needs.seat_inactive',
  class_cancelled: 'learnerClass.certificate.needs.class_cancelled',
  class_not_ended: 'learnerClass.certificate.needs.class_not_ended',
  attendance: 'learnerClass.certificate.needs.attendance',
}

const uncountedKey = (reason: ClassUncountedReason): MessageKey =>
  `learnerClass.certificate.uncounted.${reason}`

type Line = { testID: string; text: string }

/**
 * The class certificate on the class page (docs/designs/scheduled-classes-materials.md, D3): the
 * certificate once issued, or the rule and what it still needs, naming each session the learner
 * is not counted in. A session's number and an open mark's date come from the page's own blocks
 * and open marks; no field carries them.
 */
export function ClassCertificateCard({ page }: { page: LearnerClassPage }) {
  const theme = useTheme()
  const { t, locale } = usePreferences()
  const { issued, needs, uncountedBlocks } = page.materials.certificate
  const { progress } = page.materials
  const zoned = { timeZone: page.class.timeZone, locale }

  const needLine = (need: Exclude<ClassCertificateNeed, 'lessons'>): Line => ({
    testID: `class-certificate-need-${need}`,
    text: t(NEED_LINE[need]),
  })

  const lessonsLine = (): Line => ({
    testID: 'class-certificate-need-lessons',
    text: t(
      progress.totalLessons === 1
        ? 'learnerClass.certificate.needs.lessons.one'
        : 'learnerClass.certificate.needs.lessons.other',
      { completed: progress.completedLessons, total: progress.totalLessons },
    ),
  })

  /** A session not counted as attended; null when the page cannot say which, or until when. */
  const uncountedLine = (entry: (typeof uncountedBlocks)[number]): Line | null => {
    const index = page.blocks.findIndex((b) => b.id === entry.blockId)
    if (index < 0) return null
    const vars: Record<string, string | number> = { number: index + 1 }
    if (entry.reason === 'mark_open') {
      const until =
        page.seat.openMarks.find((m) => m.blockId === entry.blockId)?.disputeUntil ??
        page.blocks[index]?.manualMark?.disputeUntil
      if (!until) return null
      vars.date = formatClassDay(until, zoned)
    }
    return {
      testID: `class-certificate-uncounted-${entry.blockId}`,
      text: t(uncountedKey(entry.reason), vars),
    }
  }

  let lines: Line[] = []
  if (!issued) {
    if (needs.includes('class_cancelled')) lines = [needLine('class_cancelled')]
    else if (needs.includes('seat_inactive')) lines = [needLine('seat_inactive')]
    else if (needs.length === 0) {
      lines = [
        { testID: 'class-certificate-preparing', text: t('learnerClass.certificate.preparing') },
      ]
    } else {
      if (needs.includes('class_not_ended')) lines.push(needLine('class_not_ended'))
      if (needs.includes('attendance')) {
        lines.push(needLine('attendance'))
        for (const entry of uncountedBlocks) {
          const line = uncountedLine(entry)
          if (line) lines.push(line)
        }
      }
      if (needs.includes('lessons')) lines.push(lessonsLine())
    }
  }

  return (
    <Card style={{ gap: theme.space[3] }} testID="class-certificate">
      <Text variant="h2">{t('learnerClass.certificate.title')}</Text>
      {issued ? (
        <>
          <Text>{t('learnerClass.certificate.ready')}</Text>
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              testID="class-certificate-view"
              label={t('learnerLearn.overview.viewCertificate')}
              onPress={() => router.push(`/class/${page.enrollmentId}/certificate`)}
            />
          </View>
        </>
      ) : (
        <>
          <Text tone="secondary">
            {t(
              progress.totalLessons === 0
                ? 'learnerClass.certificate.ruleNoLessons'
                : 'learnerClass.certificate.rule',
            )}
          </Text>
          <View style={{ gap: theme.space[2] }}>
            {lines.map((line) => (
              <Text key={line.testID} variant="small" testID={line.testID}>
                {line.text}
              </Text>
            ))}
          </View>
        </>
      )}
    </Card>
  )
}
