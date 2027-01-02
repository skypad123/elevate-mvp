import { useLocalSearchParams } from 'expo-router'
import { ShieldCheck, ShieldX } from 'lucide-react-native'
import { Linking, Platform, View } from 'react-native'
import { CertificateActions, CertificateCard } from '@/components/CertificateCard'
import { useErrorMessage } from '@/lib/api-error'
import { formatDate } from '@/lib/format'
import { useCertificateVerification } from '@/lib/learning'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, EmptyState, Logo, Screen, Skeleton, Split, Text } from '@/ui'

/** The course or class is on its teacher's own site, another address than this page's. */
function openPage(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url)
  else Linking.openURL(url).catch(() => {})
}

/**
 * Public verify page: /c/{token}. No session needed, works on a clean logged-out device. It is
 * Elevate's own page, on the learner domain, and opens where there is no course site.
 */
export default function VerifyCertificate() {
  const { token = '' } = useLocalSearchParams<{ token: string }>()
  const theme = useTheme()
  const { t, locale } = usePreferences()
  const errorMessage = useErrorMessage()
  const query = useCertificateVerification(token)

  let body: React.ReactNode
  if (query.isPending) {
    body = (
      <View style={{ gap: theme.space[4] }}>
        <Skeleton width="50%" height={28} />
        <Skeleton height={360} radius={theme.radii.card} />
      </View>
    )
  } else if (query.isError) {
    body = (
      <EmptyState
        tone="danger"
        title={t('learnerCertificate.verify.loadFailed.title')}
        body={errorMessage(query.error)}
        action={{ label: t('learnerCommon.error.retry'), onPress: () => query.refetch() }}
      />
    )
  } else if (!query.data.valid) {
    const invalid = query.data
    body = (
      <EmptyState
        icon={ShieldX}
        tone="danger"
        title={t(
          invalid.reason === 'revoked'
            ? 'learnerCertificate.verify.revoked.title'
            : 'learnerCertificate.verify.notFound.title',
        )}
        body={
          invalid.reason === 'revoked'
            ? t('learnerCertificate.verify.revoked.body', {
                date: formatDate(invalid.revokedAt, locale),
              })
            : t('learnerCertificate.verify.notFound.body')
        }
      />
    )
  } else {
    const { certificate, pageUrl } = query.data
    body = (
      <View style={{ gap: theme.space[5] }}>
        <View style={{ gap: theme.space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <ShieldCheck size={24} color={theme.colors.success} />
            <Text variant="h1">{t('learnerCertificate.verify.title')}</Text>
          </View>
          <Text tone="secondary">
            {t(
              certificate.class
                ? 'learnerCertificate.verify.classBody'
                : 'learnerCertificate.verify.body',
              { name: certificate.learnerName },
            )}
          </Text>
        </View>
        <Split
          aside={
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[3] }}>
              <CertificateActions certificate={certificate} share={false} />
              {/* A class that was cancelled or is on hold has no page to open. */}
              {pageUrl ? (
                <Button
                  label={t(
                    certificate.class
                      ? 'learnerCertificate.verify.viewClass'
                      : 'learnerCertificate.verify.viewCourse',
                  )}
                  variant="ghost"
                  onPress={() => openPage(`${pageUrl}?lang=${locale}`)}
                />
              ) : null}
            </View>
          }
        >
          <CertificateCard certificate={certificate} />
        </Split>
      </View>
    )
  }

  return (
    <Screen>
      <View style={{ gap: theme.space[6] }}>
        <Logo size="sm" />
        {body}
      </View>
    </Screen>
  )
}
