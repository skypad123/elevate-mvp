import { PortalShell } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { BookOpen } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

const html = renderToStaticMarkup(
  <PreferencesProvider>
    <MemoryRouter>
      <PortalShell
        portal="Teach"
        items={[{ to: '/courses', label: 'Courses', icon: BookOpen }]}
        footer={<button type="button">Sign out</button>}
      >
        A page
      </PortalShell>
    </MemoryRouter>
  </PreferencesProvider>,
)
const aside = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'))
const classesOf = (tag: string) =>
  aside.match(new RegExp(`<${tag} class="([^"]*)"`))?.[1]?.split(' ')

// The sign-out button once ended up below the screen: first because the menu was as tall as the
// page, then because the whole menu scrolled in a short window.
describe('the side menu', () => {
  it('is as tall as the window and stays put while the page scrolls', () => {
    expect(classesOf('aside')).toEqual(
      expect.arrayContaining(['sticky', 'top-0', 'h-dvh', 'self-start', 'overflow-hidden']),
    )
  })

  it('scrolls only its links, so the footer is always in view', () => {
    expect(classesOf('nav')).toEqual(
      expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']),
    )
    expect(aside.indexOf('Sign out')).toBeGreaterThan(aside.indexOf('</nav>'))
    expect(aside).toMatch(/<div class="shrink-0 [^"]*"><button type="button">Sign out/)
  })
})
