import { Image } from 'expo-image'
import { Link, useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, ArrowRight, Award } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { Trail } from '@/components/Trail'
import { useErrorMessage } from '@/lib/api-error'
import { formatMinutes } from '@/lib/format'
import { useEnrollment } from '@/lib/learning'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, EmptyState, ProgressBar, Screen, Skeleton, Split, Text } from '@/ui'

export default function EnrollmentTrail() {
  const { enrollmentId = '' } = useLocalSearchParams<{ enrollmentId: string }>()
  const theme = useTheme()
  const router = useRouter()
  const { isLg } = useBreakpoint()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const enrollment = useEnrollment(enrollmentId)

  if (enrollment.isPending) {
    return (
      <Screen>
        <View style={{ gap: theme.space[4] }}>
          <Skeleton width="40%" height={14} />
          <Skeleton width="80%" height={32} />
          <Skeleton height={8} />
          <Skeleton height={160} radius={theme.radii.card} />
        </View>
      </Screen>
    )
  }
  if (enrollment.isError) {
    return (
      <Screen>
        <EmptyState
          tone="danger"
          title={t('learnerLearn.overview.loadError')}
          body={errorMessage(enrollment.error)}
          action={{
            label: t('learnerLearn.overview.backToLearning'),
            onPress: () => router.replace('/learning'),
          }}
        />
      </Screen>
    )
  }
  const e = enrollment.data
  const resume = e.progress.resume
  const goTo = (lessonId: string, artefactId?: string) =>
    router.push({
      pathname: '/learn/[enrollmentId]/lesson/[lessonId]',
      params: { enrollmentId, lessonId, ...(artefactId ? { artefact: artefactId } : {}) },
    })

  // What to do next: beside the lessons on a wide page, over them on a narrow one.
  const next = e.progress.isComplete ? (
    <Card style={{ gap: theme.space[3], borderColor: theme.colors.brandFg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
        <Award size={22} color={theme.colors.brandFg} />
        <Text variant="h2">{t('learnerLearn.overview.complete.title')}</Text>
      </View>
      <Text tone="secondary">
        {e.certificateId
          ? t('learnerLearn.overview.complete.ready')
          : t('learnerLearn.overview.complete.preparing')}
      </Text>
      {e.certificateId ? (
        <Button
          label={t('learnerLearn.overview.viewCertificate')}
          variant="primary"
          onPress={() => router.push(`/learn/${enrollmentId}/certificate`)}
        />
      ) : null}
    </Card>
  ) : resume ? (
    <Card
      style={{
        flexDirection: isLg ? 'column' : 'row',
        alignItems: isLg ? 'stretch' : 'center',
        gap: theme.space[4],
        borderColor: theme.colors.accentLine,
      }}
    >
      <View style={{ flex: isLg ? undefined : 1, gap: 2 }}>
        <Text variant="eyebrow" tone="accent">
          {t('learnerLearn.overview.upNext')}
        </Text>
        <Text variant="h3">{e.lessons.find((l) => l.id === resume.lessonId)?.title}</Text>
        <Text variant="small" tone="secondary" numberOfLines={1}>
          {
            e.lessons
              .find((l) => l.id === resume.lessonId)
              ?.artefacts.find((a) => a.id === resume.artefactId)?.title
          }
        </Text>
      </View>
      <Button
        label={e.progress.percent > 0 ? t('learnerLearn.resume') : t('learnerLearn.overview.start')}
        variant="accent"
        iconRight={ArrowRight}
        onPress={() => goTo(resume.lessonId, resume.artefactId)}
      />
    </Card>
  ) : null

  return (
    <Screen>
      <View style={{ gap: theme.space[6] }}>
        <Link href="/learning" asChild>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={theme.colors.inkSecondary} />
            <Text variant="small" tone="secondary">
              {t('learnerLearn.overview.backToLearning')}
            </Text>
          </Pressable>
        </Link>

        <View
          style={{
            flexDirection: isLg ? 'row' : 'column',
            gap: theme.space[5],
            alignItems: isLg ? 'center' : 'stretch',
          }}
        >
          <View
            style={{
              width: isLg ? 280 : '100%',
              aspectRatio: 16 / 9,
              borderRadius: theme.radii.card,
              overflow: 'hidden',
              backgroundColor: theme.colors.surfaceSunken,
            }}
          >
            {e.course.thumbnailUrl ? (
              <Image
                source={{ uri: e.course.thumbnailUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View style={{ flex: 1, gap: theme.space[2] }}>
            <Text variant="eyebrow" tone="secondary">
              {e.course.teacherName}
            </Text>
            <Text variant="h1">{e.course.title}</Text>
            <ProgressBar percent={e.progress.percent} />
            <Text variant="small" tone="secondary">
              {t(
                e.progress.totalLessons === 1
                  ? 'learnerLearn.overview.progress.one'
                  : 'learnerLearn.overview.progress.other',
                {
                  percent: e.progress.percent,
                  completed: e.progress.completedLessons,
                  total: e.progress.totalLessons,
                },
              )}
            </Text>
          </View>
        </View>

        <Split asideFirst aside={next}>
          <View style={{ gap: theme.space[4] }}>
            <Text variant="h2">{t('learnerLearn.overview.lessons')}</Text>
            <Trail
              wide={isLg}
              items={e.lessons.map((l) => ({
                id: l.id,
                title: l.title,
                summary: l.summary,
                status: l.status,
                meta: [
                  t(
                    l.artefacts.length === 1
                      ? 'learnerLearn.overview.items.one'
                      : 'learnerLearn.overview.items.other',
                    { count: l.artefacts.length },
                  ),
                  formatMinutes(
                    l.artefacts.reduce((n, a) => n + (a.durationSeconds ?? 0), 0),
                    t,
                  ),
                  l.status === 'in_progress'
                    ? t('learnerLearn.percent', { percent: l.percent })
                    : '',
                ]
                  .filter(Boolean)
                  .join(t('learnerLearn.meta.separator')),
                requires: l.status === 'locked' ? l.blockedBy : [],
              }))}
              onPress={(item) => goTo(item.id)}
            />
          </View>
        </Split>
      </View>
    </Screen>
  )
}
