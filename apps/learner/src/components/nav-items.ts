import { Compass, GraduationCap, LogIn, type LucideIcon, UserRound } from 'lucide-react-native'
import { useT } from '@/lib/preferences'
import { useSession } from '@/lib/session'

export type NavItem = {
  href: '/' | '/learning' | '/profile' | '/sign-in'
  label: string
  icon: LucideIcon
  match: (pathname: string) => boolean
  testID?: string
}

/** The site's pages, for the side menu and the tab bar alike. */
export function useNavItems(): NavItem[] {
  const { isSignedIn } = useSession()
  const t = useT()
  const courses: NavItem = {
    href: '/',
    label: t('nav.courses'),
    icon: Compass,
    match: (p) => p === '/' || p.startsWith('/course') || p.startsWith('/checkout'),
  }
  if (!isSignedIn) {
    return [
      courses,
      {
        href: '/sign-in',
        label: t('nav.signIn'),
        icon: LogIn,
        testID: 'nav-sign-in',
        match: (p) => p.startsWith('/sign-in'),
      },
    ]
  }
  return [
    courses,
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
