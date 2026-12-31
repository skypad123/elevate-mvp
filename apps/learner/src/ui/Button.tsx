import { sizes as controls } from '@elevate/tokens'
import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, View } from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { Text } from './Text'

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: LucideIcon
  iconRight?: LucideIcon
  fullWidth?: boolean
  /** In a centred column. Without it a button keeps to the start of its column. */
  centered?: boolean
}

const sizes: Record<
  ButtonSize,
  { height: number; paddingHorizontal: number; font: 'small' | 'bodyStrong' | 'bodyLg' }
> = {
  sm: { height: controls.controlSm, paddingHorizontal: 14, font: 'small' },
  md: { height: controls.controlMd, paddingHorizontal: 18, font: 'bodyStrong' },
  lg: { height: controls.controlLg, paddingHorizontal: 22, font: 'bodyLg' },
}

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  iconRight: IconRight,
  fullWidth,
  centered,
  disabled,
  ...rest
}: ButtonProps) {
  const theme = useTheme()
  const { colors } = theme
  const palette = {
    primary: { bg: colors.brand, pressed: colors.brandHover, fg: colors.brandInk },
    accent: { bg: colors.accent, pressed: colors.accentHover, fg: colors.accentInk },
    secondary: { bg: colors.surface, pressed: colors.surfaceMuted, fg: colors.ink },
    ghost: { bg: 'transparent', pressed: colors.brandTint, fg: colors.brandFg },
    danger: { bg: colors.danger, pressed: colors.dangerHover, fg: colors.dangerInk },
  }[variant]
  const s = sizes[size]
  const isDisabled = disabled || loading
  // A disabled button turns grey rather than faint, so its label still reads. One that is only busy
  // keeps its colour under the spinner.
  const off = !!disabled && !loading
  const fg = off ? colors.inkTertiary : palette.fg

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={size === 'sm' ? 4 : undefined}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        {
          height: s.height,
          paddingHorizontal: s.paddingHorizontal,
          backgroundColor: off ? colors.surfaceSunken : pressed ? palette.pressed : palette.bg,
          borderColor: variant === 'secondary' && !off ? colors.borderStrong : 'transparent',
          borderRadius: theme.radii.control,
          alignSelf: fullWidth ? 'stretch' : centered ? 'center' : 'flex-start',
        },
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {Icon ? <Icon size={size === 'sm' ? 16 : 18} color={fg} strokeWidth={2.2} /> : null}
            <Text variant={s.font} style={{ color: fg, fontFamily: theme.fonts[600] }}>
              {label}
            </Text>
            {IconRight ? (
              <IconRight size={size === 'sm' ? 16 : 18} color={fg} strokeWidth={2.2} />
            ) : null}
          </>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})
