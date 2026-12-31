import { logoMark, logoWords } from '@elevate/tokens'
import Svg, { G, Path } from 'react-native-svg'
import { useTheme } from '@/theme/ThemeProvider'

/**
 * An E whose top bar has been lifted clear, with the name beside it in outlines. On a `field`
 * ground the green gives way to the field's own ink; the lifted bar keeps its colour.
 */
export function Logo({
  size = 'md',
  onField = false,
}: {
  size?: 'sm' | 'md' | 'lg'
  onField?: boolean
}) {
  const { colors, sizes } = useTheme()
  const height = { sm: sizes.logoSm, md: sizes.logoMd, lg: sizes.logoLg }[size]
  const { elevate, height: box, markScale } = logoWords
  return (
    <Svg
      width={(height * elevate.width) / box}
      height={height}
      viewBox={`0 0 ${elevate.width} ${box}`}
      accessibilityRole="image"
      accessibilityLabel="Elevate"
    >
      <G scale={markScale}>
        <Path d={logoMark.body} fill={onField ? colors.fieldInk : colors.logoBody} />
        <Path d={logoMark.lift} fill={colors.logoLift} />
      </G>
      <G x={elevate.x} y={box}>
        <Path d={elevate.d} fill={onField ? colors.fieldInk : colors.ink} />
      </G>
    </Svg>
  )
}
