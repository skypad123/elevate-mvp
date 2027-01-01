import { Link, useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, Award } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { CertificateActions, CertificateCard } from '@/components/CertificateCard'
import { ApiError, useErrorMessage } from '@/lib/api-error'
import { useClassCertificate } from '@/lib/class-learning'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, EmptyState, Screen, Skeleton, Split, Text } from '@/ui'

/**
 * The certificate of a class seat, beside the class page
 * (docs/designs/scheduled-classes-materials.md, D3). The route issues it when it is now earned
 * and answers 404 while there is none; an issued one shows whatever the seat's state.
 */
export default function ClassCertificate() {
  const { enrollmentId = '' } = useLocalSearchParams<{ enrollmentId: string }>()
  const theme = useTheme()
  const router = useRouter()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const query = useClassCertificate(enrollmentId)

  let body: React.ReactNode
  if (query.isPending) {
    body = (
      <View style={{ gap: theme.space[4] }}>
        <Skeleton width="60%" height={32} />
        <Skeleton height={360} radius={theme.radii.card} />
      </View>
    )
  } else if (query.isError) {
    const notYet = query.error instanceof ApiError && query.error.status === 404
    body = notYet ? (
      <EmptyState
        icon={Award}
        tone="neutral"
        title={t('learnerCertificate.ownClass.notYet.title')}
        body={t('learnerCertificate.ownClass.notYet.body')}
        action={{
          label: t('learnerCertificate.ownClass.back'),
          onPress: () => router.replace(`/class/${enrollmentId}`),
        }}
      />
    ) : (
      <EmptyState
        icon={Award}
        tone="danger"
        title={t('learnerCertificate.own.loadFailed.title')}
        body={errorMessage(query.error)}
        action={{ label: t('learnerCommon.error.retry'), onPress: () => query.refetch() }}
      />
    )
  } else {
    const c = query.data
    body = (
      <View style={{ gap: theme.space[5] }}>
        <View style={{ gap: theme.space[2] }}>
          <Text variant="eyebrow" tone="secondary">
            {t('learnerCertificate.own.eyebrow')}
          </Text>
          <Text variant="h1">{t('learnerCertificate.own.title')}</Text>
          <Text tone="secondary">{t('learnerCertificate.own.intro')}</Text>
        </View>
        <Split
          aside={
            <>
              {c.learnerName.includes('@') ? (
                <Card style={{ gap: theme.space[3], borderColor: theme.colors.warning }}>
                  <Text variant="bodyStrong">{t('learnerCertificate.own.noName.title')}</Text>
                  <Text variant="small" tone="secondary">
                    {t('learnerCertificate.own.noName.body')}
                  </Text>
                  <Button
                    label={t('learnerCertificate.own.noName.action')}
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push('/profile')}
                  />
                </Card>
              ) : null}
              <CertificateActions certificate={c} />
              <Card muted style={{ gap: 4 }}>
                <Text variant="note" tone="tertiary">
                  {t('learnerCertificate.own.verifyLink')}
                </Text>
                <Text variant="small" selectable>
                  {c.verifyUrl}
                </Text>
              </Card>
            </>
          }
        >
          <CertificateCard certificate={c} />
        </Split>
      </View>
    )
  }

  return (
    <Screen>
      <View style={{ gap: theme.space[6] }}>
        <Link href={`/class/${enrollmentId}`} asChild>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={theme.colors.inkSecondary} />
            <Text variant="small" tone="secondary">
              {t('learnerCertificate.ownClass.back')}
            </Text>
          </Pressable>
        </Link>
        {body}
      </View>
    </Screen>
  )
}
