import { Compass, GraduationCap, type LucideIcon, UserRound } from 'lucide-react-native'
import { useT } from '@/lib/preferences'

export type NavItem = {
  href: '/' | '/learning' | '/profile'
  label: string
  icon: LucideIcon
  match: (pathname: string) => boolean
  testID?: string
}

/** A signed-in learner's pages, for the side menu and the tab bar alike. */
export function useNavItems(): NavItem[] {
  const t = useT()
  return [
    {
      href: '/',
      label: t('nav.courses'),
      icon: Compass,
      match: (p) => p === '/' || p.startsWith('/course') || p.startsWith('/checkout'),
    },
    {
      href: '/learning',
      label: t('nav.myLearning'),
      icon: GraduationCap,
      match: (p) => p.startsWith('/learn') || p.startsWith('/class'),
    },
    {
      href: '/profile',
      label: t('nav.profile'),
      icon: UserRound,
      testID: 'nav-profile',
      match: (p) => p.startsWith('/profile'),
    },
  ]
}
