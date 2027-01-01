import { breakpoints, space } from '@elevate/tokens'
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
  const gutter = width >= breakpoints.xl ? space[10] : width >= breakpoints.md ? space[8] : space[4]
  return {
    width,
    /** The space at each side of the page. */
    gutter,
    /** What is left for the page between its gutters. */
    inner: width - 2 * gutter,
    isSm: width >= breakpoints.sm,
    isMd: width >= breakpoints.md,
    isLg: width >= breakpoints.lg,
    isXl: width >= breakpoints.xl,
    is2xl: width >= breakpoints['2xl'],
    isWideWeb: useIsWideWeb(),
  }
}

/** How many cells of at least `min` fit side by side in `inner`, `gap` apart; never none. */
export function columnsFor(inner: number, min: number, gap: number, max = 8): number {
  return Math.max(1, Math.min(max, Math.floor((inner + gap) / (min + gap))))
}
