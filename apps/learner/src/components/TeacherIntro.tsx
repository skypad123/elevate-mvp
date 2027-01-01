import { useState } from 'react'
import { View } from 'react-native'
import { usePreferences } from '@/lib/preferences'
import { useBreakpoint } from '@/lib/responsive'
import { useSite } from '@/lib/site'
import { useTheme } from '@/theme/ThemeProvider'
import { Avatar, Button, Text } from '@/ui'

/** An introduction longer than this is folded, so that the courses stay in sight. */
const LONG_BIO = 280

/** The top of a teacher's site: their picture, name, headline and what they say of themselves. */
export function TeacherIntro() {
  const theme = useTheme()
  const { t } = usePreferences()
  const { isMd } = useBreakpoint()
  const site = useSite()
  const [open, setOpen] = useState(false)
  if (!site) return null
  const long = (site.bio?.length ?? 0) > LONG_BIO
  return (
    <View style={{ gap: theme.space[4], maxWidth: 720 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[4] }}>
        <Avatar name={site.displayName} url={site.avatarUrl} size="lg" />
        <Text variant={isMd ? 'display' : 'h1'} style={{ flex: 1 }}>
          {site.displayName}
        </Text>
      </View>
      {site.headline ? <Text variant="bodyLg">{site.headline}</Text> : null}
      {site.bio ? (
        <View style={{ gap: theme.space[2], alignItems: 'flex-start' }}>
          <Text tone="secondary" numberOfLines={long && !open ? 4 : undefined}>
            {site.bio}
          </Text>
          {long ? (
            <Button
              label={t(open ? 'learnerExplore.about.less' : 'learnerExplore.about.more')}
              variant="ghost"
              size="sm"
              onPress={() => setOpen(!open)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
