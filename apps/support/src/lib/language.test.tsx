import { PreferenceRows, PreferencesProvider, useT } from '@elevate/web-ui/preferences'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

const values = { theme: 'system', locale: 'zh' } as const
const Title = () => <h1>{useT()('prefs.title')}</h1>
const page = (only?: 'en') =>
  renderToStaticMarkup(
    <PreferencesProvider
      onlyLocale={only}
      store={{
        key: 'test',
        read: () => ({ preferences: values, unsent: [] }),
        write: () => {},
        linkLocale: () => 'zh',
        forgetLinkLocale: () => {},
      }}
    >
      <Title />
      <PreferenceRows values={values} onChange={() => {}} />
    </PreferencesProvider>,
  )

describe('the language of Support', () => {
  it('is English whatever was chosen or linked before, with no language to choose', () => {
    expect(page('en')).toContain('<h1>Preferences</h1>')
    expect(page('en')).toContain('Appearance')
    expect(page('en')).not.toContain('<select')
  })

  it('is still a choice in a portal with more than one', () => {
    expect(page()).toContain('<h1>偏好设置</h1>')
    expect(page()).toContain('<select')
  })
})
