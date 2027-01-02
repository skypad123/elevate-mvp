import { fontFaces } from '@elevate/tokens'
import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
  usePathname,
} from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { RootError } from '@/components/RootError'
import { SIDE_NAV_WIDTH, SideNav } from '@/components/SideNav'
import { SiteNotFound } from '@/components/SiteNotFound'
import { VisitorHeader } from '@/components/VisitorHeader'
import { PreferencesProvider, usePreferences } from '@/lib/preferences'
import { queryClient } from '@/lib/query-client'
import { SideNavWidthContext, useIsWideWeb } from '@/lib/responsive'
import { SessionProvider, useSession } from '@/lib/session'
import { useSignInForOpenedLink } from '@/lib/sign-in-redirect'
import { SiteProvider, useSiteState } from '@/lib/site'
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider'

SplashScreen.preventAutoHideAsync().catch(() => {})

export const unstable_settings = { anchor: '(tabs)' }

export const ErrorBoundary = RootError

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    [fontFaces[400]]: require('../../assets/fonts/FamiljenGrotesk_400Regular.ttf'),
    [fontFaces[500]]: require('../../assets/fonts/FamiljenGrotesk_500Medium.ttf'),
    [fontFaces[600]]: require('../../assets/fonts/FamiljenGrotesk_600SemiBold.ttf'),
    [fontFaces[700]]: require('../../assets/fonts/FamiljenGrotesk_700Bold.ttf'),
  })

  if (!fontsLoaded) return null

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PreferencesProvider>
          <ThemeProvider>
            <QueryClientProvider client={queryClient}>
              <SiteProvider>
                <SessionProvider>
                  <RootNavigator />
                </SessionProvider>
              </SiteProvider>
            </QueryClientProvider>
          </ThemeProvider>
        </PreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

/** Pages that stand alone: signing in, and the public check of a certificate. */
const STANDS_ALONE = /^\/(?:sign-in|verify|c)(?:\/|$)/

function RootNavigator() {
  const theme = useTheme()
  const { isLoading, isSignedIn } = useSession()
  const { ready: preferencesReady } = usePreferences()
  const site = useSiteState()
  const pathname = usePathname()
  const isWideWeb = useIsWideWeb()
  const insets = useSafeAreaInsets()
  // Keep the splash up until the stored theme is known, so the app never flashes the wrong scheme.
  // The site's teacher is known by then too, so no page ever shows without a name.
  const booting = isLoading || !preferencesReady || site.status === 'loading'
  // A certificate is checked on the learner domain itself, which is nobody's site (ADR 016).
  const noSite = !booting && site.status !== 'ready' && !pathname.startsWith('/c/')

  useEffect(() => {
    if (!booting) SplashScreen.hideAsync().catch(() => {})
  }, [booting])

  // A signed-out visitor who opened a protected link goes to sign-in, then back to it.
  useSignInForOpenedLink({ ready: !booting && !noSite, isSignedIn })

  if (booting) return null
  if (noSite)
    return (
      <View style={{ flex: 1 }} testID={`app-root-${theme.scheme}`}>
        <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
        <SiteNotFound />
      </View>
    )

  // The menu is a signed-in learner's, as in Teach. A visitor gets the page with a way to sign in.
  const standsAlone = STANDS_ALONE.test(pathname)
  const sideNav = isSignedIn && isWideWeb && !standsAlone
  const visitorHeader = !isSignedIn && !standsAlone

  const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.brandFg,
      background: theme.colors.canvas,
      card: theme.colors.surface,
      text: theme.colors.ink,
      border: theme.colors.border,
      notification: theme.colors.accent,
    },
  }

  return (
    <NavigationThemeProvider value={navTheme}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      {/* testID exposes the resolved scheme to end-to-end tests (Maestro asserts it after relaunch). */}
      <View style={{ flex: 1, flexDirection: 'row' }} testID={`app-root-${theme.scheme}`}>
        {sideNav ? <SideNav /> : null}
        <SideNavWidthContext.Provider value={sideNav ? SIDE_NAV_WIDTH : 0}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {visitorHeader ? <VisitorHeader /> : null}
            {/* The header already clears the top of the screen, so the page under it does not again. */}
            <SafeAreaInsetsContext.Provider value={visitorHeader ? { ...insets, top: 0 } : insets}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: theme.colors.canvas },
                }}
              >
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="course/[slug]" />
                <Stack.Screen name="classes/index" />
                <Stack.Screen name="classes/[id]" />
                <Stack.Screen name="c/[token]" />
                {/* Open signed out too: a browser offers the app or sign-in; the app goes to sign-in. */}
                <Stack.Screen name="class/check-in/[blockId]" />
                <Stack.Protected guard={!isSignedIn}>
                  <Stack.Screen name="(auth)" />
                </Stack.Protected>
                {/* Keep lib/sign-in-redirect.ts's list of signed-in routes in step with this group. */}
                <Stack.Protected guard={isSignedIn}>
                  <Stack.Screen name="checkout/[courseId]" />
                  <Stack.Screen name="checkout/class/[classId]" />
                  <Stack.Screen name="checkout/success" />
                  <Stack.Screen name="learn/[enrollmentId]/index" />
                  <Stack.Screen name="learn/[enrollmentId]/lesson/[lessonId]" />
                  <Stack.Screen name="learn/[enrollmentId]/certificate" />
                  <Stack.Screen name="class/[enrollmentId]/index" />
                  <Stack.Screen name="class/[enrollmentId]/lesson/[lessonId]" />
                  <Stack.Screen name="class/[enrollmentId]/certificate" />
                </Stack.Protected>
                <Stack.Screen name="+not-found" />
              </Stack>
            </SafeAreaInsetsContext.Provider>
          </View>
        </SideNavWidthContext.Provider>
      </View>
    </NavigationThemeProvider>
  )
}
