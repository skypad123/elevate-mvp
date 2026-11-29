import type { LearnerClassPage } from '@elevate/core'
import { Linking, View } from 'react-native'
import { seatInactive } from '@/lib/classes'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, Text } from '@/ui'

/**
 * The joining details of a remote class on the class page
 * (docs/designs/scheduled-classes-materials.md, S10): the link and the teacher's note, or "not
 * provided yet". The API decides who gets the link; `joining` is null both when the learner may
 * not see it and when no details are saved, so "not provided yet" is told apart from the three
 * facts the API uses: a remote class, not cancelled, and a seat that is active.
 */
export function ClassJoining({ page }: { page: LearnerClassPage }) {
  const theme = useTheme()
  const { t } = usePreferences()
  const { joining } = page

  if (joining) {
    return (
      <Card style={{ gap: theme.space[3] }} testID="class-joining">
        <Text variant="h3">{t('learnerClass.joining.title')}</Text>
        {joining.note !== null ? <Text>{joining.note}</Text> : null}
        <Text variant="small" tone="secondary" selectable>
          {joining.url}
        </Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button
            testID="class-joining-open"
            label={t('learnerClass.joining.open')}
            variant="secondary"
            onPress={() => {
              Linking.openURL(joining.url).catch(() => {})
            }}
          />
        </View>
      </Card>
    )
  }

  if (page.class.delivery === 'remote' && page.classStatus !== 'cancelled' && !seatInactive(page)) {
    return (
      <Card style={{ gap: theme.space[2] }} testID="class-joining">
        <Text variant="h3">{t('learnerClass.joining.title')}</Text>
        <Text>{t('learnerClass.joining.notProvided')}</Text>
        <Text tone="secondary">{t('learnerClass.joining.notProvidedBody')}</Text>
      </Card>
    )
  }

  return null
}
