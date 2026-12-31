import { type LogoSuffix, logoMark, logoWords } from '@elevate/tokens'
import { cn } from '../lib/cn'

/**
 * An E whose top bar has been lifted clear, with the name beside it in outlines. Both parts
 * of the mark take the portal's own hue: blue for Teach, yellow-orange for Support.
 */
export function Logo({
  suffix,
  size = 'md',
  className,
}: {
  /** The portal's own name, set in regular weight after Elevate. */
  suffix?: LogoSuffix
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}) {
  const { elevate, height, markScale, suffixes } = logoWords
  const portal = suffix ? suffixes[suffix] : null
  const label = suffix ? `Elevate ${suffix}` : 'Elevate'
  return (
    <svg
      viewBox={`0 0 ${portal?.width ?? elevate.width} ${height}`}
      className={cn(
        // "Support" has a descender below the baseline the box ends on.
        'w-auto shrink-0 overflow-visible',
        {
          xs: 'h-logo-xs',
          sm: 'h-logo-sm',
          md: 'h-logo-md',
          lg: 'h-logo-lg',
        }[size],
        className,
      )}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <g transform={`scale(${markScale})`}>
        <path className="fill-logo-body" d={logoMark.body} />
        <path className="fill-logo-lift" d={logoMark.lift} />
      </g>
      <path className="fill-ink" transform={`translate(${elevate.x} ${height})`} d={elevate.d} />
      {portal ? (
        <path className="fill-ink" transform={`translate(${portal.x} ${height})`} d={portal.d} />
      ) : null}
    </svg>
  )
}
