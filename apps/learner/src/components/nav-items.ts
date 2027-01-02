import { Compass, GraduationCap, type LucideIcon } from 'lucide-react-native'
import { useT } from '@/lib/preferences'

export type NavItem = {
  href: '/' | '/learning'
  label: string
  icon: LucideIcon
  match: (pathname: string) => boolean
}

/**
 * A signed-in learner's pages, for the side menu and the tab bar alike. Their own settings are not
 * here: their name (`SideNav`) or picture (`SiteHeader`) leads there.
 */
export function useNavItems(): NavItem[] {
  const t = useT()
  return [
    {
      href: '/',
      label: t('nav.courses'),
      icon: Compass,
      match: (p) =>
        p === '/' ||
        p.startsWith('/course') ||
        p.startsWith('/checkout') ||
        // the classes of the site; a class the learner has a seat in is at /class/<id>
        /^\/classes(\/|$)/.test(p),
    },
    {
      href: '/learning',
      label: t('nav.myLearning'),
      icon: GraduationCap,
      match: (p) => p.startsWith('/learn') || p.startsWith('/class/'),
    },
  ]
}
