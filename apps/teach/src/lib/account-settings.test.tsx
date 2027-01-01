import { AccountFooter, SectionNav } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { IdCard } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

const footer = (at: string, name: string | null) =>
  renderToStaticMarkup(
    <PreferencesProvider>
      <MemoryRouter initialEntries={[at]}>
        <AccountFooter to="/settings" name={name} email="ada@example.com" onSignOut={() => {}} />
      </MemoryRouter>
    </PreferencesProvider>,
  )
const link = (html: string) => html.slice(html.indexOf('<a '), html.indexOf('</a>'))

// No menu item leads to the settings, so the name has to say that it does.
describe('the name at the foot of the menu', () => {
  it('is a link to the settings and says so', () => {
    const a = link(footer('/courses', 'Ada Lim'))
    expect(a).toContain('href="/settings"')
    expect(a).toContain('Ada Lim')
    expect(a).toContain('Settings')
    expect(a).not.toContain('aria-current')
  })

  it('marks the page that is open, and falls back to the email', () => {
    const a = link(footer('/settings?tab=student', null))
    expect(a).toContain('aria-current="page"')
    expect(a).toContain('ada@example.com')
  })

  it('keeps signing out a button of its own, outside the link', () => {
    const html = footer('/', 'Ada Lim')
    expect(link(html)).not.toContain('<button')
    expect(html).toContain('aria-label="Sign out"')
  })
})

describe('the menu beside a page’s settings', () => {
  it('links to each part and marks the open one', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SectionNav
          label="Organisation settings"
          open="payments"
          items={['details', 'payments'].map((id) => ({
            id,
            label: id,
            icon: IdCard,
            to: `?section=${id}`,
          }))}
        >
          The payments
        </SectionNav>
      </MemoryRouter>,
    )
    expect(html).toContain('aria-label="Organisation settings"')
    expect(html.match(/<a /g)).toHaveLength(2)
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    const open = (html.match(/<a [^>]*>/g) ?? []).find((a) => a.includes('aria-current'))
    expect(open).toContain('section=payments')
  })
})
