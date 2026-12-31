import { useT } from '@/lib/preferences'
import { Text } from '@/ui/Text'

/** The one mention of Elevate on a teacher's site, at the foot of the page. */
export function PoweredBy() {
  const t = useT()
  return (
    <Text variant="note" tone="tertiary" align="center" testID="powered-by">
      {t('learnerCommon.poweredBy')}
    </Text>
  )
}
