import { cva, type VariantProps } from 'class-variance-authority'
import type { LucideIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { Spinner } from './Spinner'

const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-control border font-semibold transition duration-200 ease-elevate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary:
          'border-brand bg-brand text-brand-ink hover:bg-brand-hover hover:border-brand-hover',
        accent:
          'border-accent bg-accent text-accent-ink hover:bg-accent-hover hover:border-accent-hover motion-safe:hover:-translate-y-0.5',
        secondary: 'border-border-strong bg-surface text-ink hover:bg-surface-muted',
        ghost: 'border-transparent bg-transparent text-brand-fg hover:bg-brand-tint',
        danger:
          'border-danger bg-danger text-danger-ink hover:bg-danger-hover hover:border-danger-hover',
        subtle: 'border-transparent bg-surface-muted text-ink hover:bg-surface-sunken',
      },
      size: {
        sm: 'h-control-sm px-3.5 text-small',
        md: 'h-control-md px-4.5 text-body',
        lg: 'h-control-lg px-5.5 text-body-lg',
        icon: 'size-control-md p-0',
      },
      // A disabled button turns grey rather than faint, so its label still reads. One that is only
      // busy keeps its colour under the spinner.
      loading: {
        true: '',
        false: 'disabled:border-transparent disabled:bg-surface-sunken disabled:text-ink-tertiary',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md', loading: false },
  },
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  Omit<VariantProps<typeof button>, 'loading'> & {
    loading?: boolean
    icon?: LucideIcon
    iconRight?: LucideIcon
    /**
     * Render the single child (a `Link`, an `<a>`) with the button's look, instead of a `<button>`.
     * Use it rather than wrapping a `Button` in a link, which gives two tab stops and is invalid HTML.
     */
    asChild?: boolean
  }

export function Button({
  className,
  variant,
  size,
  loading,
  icon: Icon,
  iconRight: IconRight,
  children,
  disabled,
  type = 'button',
  asChild,
  ...rest
}: ButtonProps) {
  if (asChild)
    return (
      <Slot.Root className={cn(button({ variant, size }), className)} {...rest}>
        {Icon ? <Icon className="size-[18px]" strokeWidth={2.2} /> : null}
        <Slot.Slottable>{children}</Slot.Slottable>
        {IconRight ? <IconRight className="size-[18px]" strokeWidth={2.2} /> : null}
      </Slot.Root>
    )
  return (
    <button
      type={type}
      className={cn(button({ variant, size, loading: !!loading }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Spinner className="size-4" />
      ) : Icon ? (
        <Icon className="size-[18px]" strokeWidth={2.2} />
      ) : null}
      {children}
      {!loading && IconRight ? <IconRight className="size-[18px]" strokeWidth={2.2} /> : null}
    </button>
  )
}

export { button as buttonVariants }
