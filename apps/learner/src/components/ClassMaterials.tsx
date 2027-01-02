import type { LearnerClassFile, LearnerClassPage, LearnerClassSet } from '@elevate/core'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Trail, type TrailItem } from '@/components/Trail'
import { useErrorMessage } from '@/lib/api-error'
import { fetchClassFile, seatInactive } from '@/lib/classes'
import { openDownload } from '@/lib/download'
import { formatMinutes } from '@/lib/format'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, ProgressBar, Text } from '@/ui'

/**
 * The class materials on the class page (docs/designs/scheduled-classes-materials.md): every set
 * with what is open and why a closed one is closed, its files with a download, and progress over
 * the planned lessons. Nothing here reads attendance: a block's set is closed until its session
 * starts, whether or not the learner checked in. `classAccess` in core decides what is open; this
 * shows what the API answered.
 */

/** The heading card: a notice, and the progress over the planned lessons. */
export function ClassMaterialsSummary({ page }: { page: LearnerClassPage }) {
  const theme = useTheme()
  const { t } = usePreferences()
  const inactive = seatInactive(page)
  const { progress, sets } = page.materials
  const notice = inactive
    ? t('learnerClass.closed.seat_inactive')
    : page.classStatus === 'cancelled'
      ? t('learnerClass.materials.cancelled')
      : null
  const empty = sets.every((set) => set.lessons.length === 0 && set.files.length === 0)

  // A class need not have lessons or files (ADR 027), so an empty card would only look unfinished.
  if (notice === null && empty && progress.totalLessons === 0) return null

  return (
    <Card style={{ gap: theme.space[3] }} testID="class-materials">
      <Text variant="h2">{t('learnerClass.materials.title')}</Text>
      {notice !== null ? (
        <Text variant="small" tone="secondary" testID="class-materials-notice">
          {notice}
        </Text>
      ) : null}
      {!inactive && progress.totalLessons > 0 ? (
        <View style={{ gap: theme.space[2] }}>
          <ProgressBar percent={progress.percent} />
          <Text variant="small" tone="secondary" testID="class-progress">
            {t(
              progress.totalLessons === 1
                ? 'learnerLearn.overview.progress.one'
                : 'learnerLearn.overview.progress.other',
              {
                percent: progress.percent,
                completed: progress.completedLessons,
                total: progress.totalLessons,
              },
            )}
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

/** Whether the class plans lessons of more than one course. */
export const hasSeveralCourses = (page: LearnerClassPage): boolean =>
  new Set(page.materials.sets.flatMap((set) => set.lessons.map((lesson) => lesson.courseTitle)))
    .size > 1

/** One set: "before the class" or a session's. Nothing when it has no lessons and no files. */
export function ClassSet({
  enrollmentId,
  set,
  heading,
  nameCourses = false,
}: {
  enrollmentId: string
  set: LearnerClassSet
  heading: string
  /** The lessons of the class are from more than one course, so each says which. */
  nameCourses?: boolean
}) {
  const theme = useTheme()
  const { t } = usePreferences()
  if (set.lessons.length === 0 && set.files.length === 0) return null
  const suffix = set.blockId ?? 'before'

  // The fields are set one by one: a seat never shows `requires` (S2).
  const items: TrailItem[] = set.lessons.map((lesson, index) => ({
    id: lesson.id,
    title: lesson.title,
    summary: lesson.summary,
    // Its place in its course, or in the set when the class has lessons of several courses
    number: (nameCourses ? index : lesson.position) + 1,
    status: lesson.status,
    disabled: !lesson.open,
    meta: [
      nameCourses ? lesson.courseTitle : '',
      t(
        lesson.artefacts.length === 1
          ? 'learnerLearn.overview.items.one'
          : 'learnerLearn.overview.items.other',
        { count: lesson.artefacts.length },
      ),
      formatMinutes(
        lesson.artefacts.reduce((n, a) => n + (a.durationSeconds ?? 0), 0),
        t,
      ),
      lesson.status === 'in_progress' ? t('learnerLearn.percent', { percent: lesson.percent }) : '',
    ]
      .filter(Boolean)
      .join(t('learnerLearn.meta.separator')),
  }))

  return (
    <View style={{ gap: theme.space[3] }} testID={`class-set-${suffix}`}>
      <Text variant="h3">{heading}</Text>
      {!set.open && set.reason !== null ? (
        <Text variant="small" tone="secondary" testID={`class-set-closed-${suffix}`}>
          {t(`learnerClass.closed.${set.reason}`)}
        </Text>
      ) : null}
      {items.length > 0 ? (
        <Trail
          items={items}
          onPress={(item) =>
            router.push({
              pathname: '/class/[enrollmentId]/lesson/[lessonId]',
              params: { enrollmentId, lessonId: item.id },
            })
          }
        />
      ) : null}
      {set.files.length > 0 ? (
        <View style={{ gap: theme.space[2] }}>
          <Text variant="smallStrong" tone="secondary">
            {t('learnerClass.materials.files')}
          </Text>
          {set.files.map((file) => (
            <ClassFileRow key={file.id} enrollmentId={enrollmentId} file={file} />
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** One class file and its download. A component of its own, so each row holds its own state. */
export function ClassFileRow({
  enrollmentId,
  file,
}: {
  enrollmentId: string
  file: LearnerClassFile
}) {
  const theme = useTheme()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const [busy, setBusy] = useState(false)
  // The failed request itself, worded at render so a language switch rewords it.
  const [error, setError] = useState<{ error: unknown } | null>(null)

  async function download() {
    setError(null)
    setBusy(true)
    try {
      await openDownload(() => fetchClassFile(enrollmentId, file.id).then((d) => d.url))
    } catch (e) {
      setError({ error: e })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: theme.space[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
        <Text style={{ flex: 1 }}>{file.title}</Text>
        <Button
          testID={`class-file-${file.id}`}
          label={t('learnerClass.materials.download')}
          variant="secondary"
          size="sm"
          disabled={!file.open}
          loading={busy}
          onPress={download}
        />
      </View>
      {error !== null ? (
        <Text variant="small" tone="danger" testID={`class-file-error-${file.id}`}>
          {errorMessage(error.error)}
        </Text>
      ) : null}
    </View>
  )
}
