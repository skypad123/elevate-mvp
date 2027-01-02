import { Link } from 'expo-router'
import { ArrowLeft, CalendarDays } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { ClassCard } from '@/components/ClassCard'
import { PoweredBy } from '@/components/PoweredBy'
import { useTabBarInset } from '@/components/TabBar'
import { useErrorMessage } from '@/lib/api-error'
import { useClassList } from '@/lib/catalog'
import { usePreferences } from '@/lib/preferences'
import { columnsFor, useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Card, EmptyState, Grid, Screen, Skeleton, Text } from '@/ui'

/** Every class of the teacher's that can be booked, the next to start first (ADR 027). */
export default function Classes() {
  const theme = useTheme()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const { inner } = useBreakpoint()
  const tabBarInset = useTabBarInset()
  const classes = useClassList()
  const items = classes.data ?? []
  const columns = columnsFor(
    inner,
    260,
    theme.space[5],
    classes.isSuccess ? Math.max(3, items.length) : undefined,
  )
  return (
    <Screen bottomInset={tabBarInset}>
      <View style={{ gap: theme.space[6] }}>
        <Link href="/" asChild>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={theme.colors.inkSecondary} />
            <Text variant="small" tone="secondary">
              {t('learnerClasses.list.back')}
            </Text>
          </Pressable>
        </Link>
        <View style={{ gap: theme.space[2] }}>
          <Text variant="h1">{t('learnerClasses.list.title')}</Text>
          <Text tone="secondary">{t('learnerClasses.list.intro')}</Text>
        </View>
        {classes.isPending ? (
          <Grid columns={columns} gap={theme.space[5]}>
            {['a', 'b', 'c'].map((k) => (
              <Card key={k} padded={false}>
                <Skeleton height={180} radius={0} />
                <View style={{ padding: theme.space[4], gap: theme.space[2] }}>
                  <Skeleton width="60%" height={12} />
                  <Skeleton width="85%" height={20} />
                </View>
              </Card>
            ))}
          </Grid>
        ) : classes.isError ? (
          <EmptyState
            tone="danger"
            title={t('learnerClasses.list.error')}
            body={errorMessage(classes.error)}
            action={{ label: t('learnerCommon.error.retry'), onPress: () => classes.refetch() }}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={t('learnerClasses.list.none.title')}
            body={t('learnerClasses.list.none.body')}
          />
        ) : (
          <Grid columns={columns} gap={theme.space[5]}>
            {items.map((item) => (
              <ClassCard key={item.id} item={item} />
            ))}
          </Grid>
        )}
        <PoweredBy />
      </View>
    </Screen>
  )
}
