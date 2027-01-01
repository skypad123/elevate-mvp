import { breakpoints } from '@elevate/tokens'
import { createContext, useContext } from 'react'
import { Platform, useWindowDimensions } from 'react-native'

/** The width the side menu takes from the page beside it; 0 where there is none. */
export const SideNavWidthContext = createContext(0)

/** Wide web gets the side menu; everything else gets the tab bar at the bottom. */
export function useIsWideWeb(): boolean {
  const { width } = useWindowDimensions()
  return Platform.OS === 'web' && width >= breakpoints.md
}

/** How wide the page is, which is the window less the side menu. */
export function useBreakpoint() {
  const { width: windowWidth } = useWindowDimensions()
  const width = windowWidth - useContext(SideNavWidthContext)
  return {
    width,
    isSm: width >= breakpoints.sm,
    isMd: width >= breakpoints.md,
    isLg: width >= breakpoints.lg,
    isXl: width >= breakpoints.xl,
    isWideWeb: useIsWideWeb(),
  }
}
