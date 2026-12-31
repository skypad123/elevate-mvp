import { Tabs } from 'expo-router'
import { View } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { SiteHeader } from '@/components/SiteHeader'
import { TabBar } from '@/components/TabBar'
import { useT } from '@/lib/preferences'
import { useIsWideWeb } from '@/lib/responsive'
import { useSession } from '@/lib/session'

export default function TabsLayout() {
  const isWideWeb = useIsWideWeb()
  const insets = useSafeAreaInsets()
  const { isSignedIn } = useSession()
  const t = useT()
  return (
    <View style={{ flex: 1 }}>
      {isWideWeb ? null : <SiteHeader />}
      {/* The header already clears the top of the screen, so the pages under it do not again. */}
      <SafeAreaInsetsContext.Provider value={isWideWeb ? insets : { ...insets, top: 0 }}>
        <Tabs
          tabBar={() => (isWideWeb ? null : <TabBar />)}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
        >
          <Tabs.Screen name="index" options={{ title: t('nav.courses') }} />
          <Tabs.Protected guard={isSignedIn}>
            <Tabs.Screen name="learning" options={{ title: t('nav.myLearning') }} />
            <Tabs.Screen name="profile" options={{ title: t('nav.profile') }} />
          </Tabs.Protected>
        </Tabs>
      </SafeAreaInsetsContext.Provider>
    </View>
  )
}
