import { type LogoSuffix, logoMark } from '@elevate/tokens'
import type { ReactNode } from 'react'
import { Logo } from '../components/Logo'
import { PreferencesButton } from '../preferences/PreferencesCard'

/**
 * A page that holds one short form or message and no menu: signing in, a sign-in link that did
 * not work, an invitation. One card is no reason for a wide page, so from `lg` the portal's own
 * colour and mark fill the other half of the window. Below that the card stands alone under the
 * logo.
 */
export function SplitPage({
  portal,
  tagline,
  account,
  children,
}: {
  portal: LogoSuffix
  /** What the portal is for, in the coloured half. */
  tagline?: string
  /** Who is signed in, beside the preferences button. */
  account?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid min-h-full bg-canvas lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between gap-16 overflow-hidden bg-accent-tint p-10 lg:flex 2xl:p-14">
        <Logo size="md" suffix={portal} className="self-start" />
        {tagline ? (
          <p className="relative z-10 max-w-reading text-balance text-h1 text-ink 2xl:text-display">
            {tagline}
          </p>
        ) : null}
        {/* The mark alone, set off the edge of the panel. */}
        <svg
          viewBox={`0 0 ${logoMark.width} ${logoMark.height}`}
          aria-hidden="true"
          className="absolute -right-[6%] top-[14%] h-[52%] w-auto opacity-20"
        >
          <path className="fill-logo-body" d={logoMark.body} />
          <path className="fill-logo-lift" d={logoMark.lift} />
        </svg>
      </div>
      <div className="flex min-w-0 flex-col px-4 py-5 md:px-10 lg:py-8">
        <header className="flex items-center justify-between gap-3">
          <Logo size="sm" suffix={portal} className="lg:invisible" />
          <div className="flex min-w-0 items-center gap-3">
            {account}
            {/* Nobody here can reach Settings, so language and theme are picked from this button. */}
            <PreferencesButton />
          </div>
        </header>
        <main className="flex flex-1 flex-col justify-center py-8">
          <div className="mx-auto w-full max-w-[32rem] animate-rise">{children}</div>
        </main>
      </div>
    </div>
  )
}
