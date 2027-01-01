import { Tabs } from 'expo-router'
import { View } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { SiteHeader } from '@/components/SiteHeader'
import { TabBar, useHasTabBar } from '@/components/TabBar'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'

export default function TabsLayout() {
  const hasTabBar = useHasTabBar()
  const insets = useSafeAreaInsets()
  const { isSignedIn } = useSession()
  const t = useT()
  return (
    <View style={{ flex: 1 }}>
      {hasTabBar ? <SiteHeader /> : null}
      {/* The header already clears the top of the screen, so the pages under it do not again. */}
      <SafeAreaInsetsContext.Provider value={hasTabBar ? { ...insets, top: 0 } : insets}>
        <Tabs
          tabBar={() => (hasTabBar ? <TabBar /> : null)}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
        >
          <Tabs.Screen name="index" options={{ title: t('nav.courses') }} />
          <Tabs.Protected guard={isSignedIn}>
            <Tabs.Screen name="learning" options={{ title: t('nav.myLearning') }} />
            <Tabs.Screen name="profile" options={{ title: t('userSettings.title') }} />
          </Tabs.Protected>
        </Tabs>
      </SafeAreaInsetsContext.Provider>
    </View>
  )
}
