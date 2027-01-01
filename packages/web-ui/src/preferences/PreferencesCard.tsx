import {
  type LocalePreference,
  type PreferenceKey,
  type Preferences,
  type RolePreferences,
  supportedLocales,
  type ThemePreference,
  themePreferenceSchema,
} from '@elevate/core'
import { localeNames, type MessageKey, type Translator } from '@elevate/i18n'
import type { LucideIcon } from 'lucide-react'
import { Globe, Monitor, Moon, Settings2, Sun } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { NativeSelect } from '../components/Input'
import { SegmentedControl } from '../components/SegmentedControl'
import { cn } from '../lib/cn'
import { usePreferences, useT } from './PreferencesProvider'

/** One labelled preference: text on the left, control on the right (stacked when narrow). */
export function PreferenceRow({
  label,
  description,
  control,
  className,
}: {
  label: string
  description?: string
  /** Receives the id to use for `aria-labelledby` so the control is announced with its label. */
  control: (labelId: string) => ReactNode
  className?: string
}) {
  const labelId = useId()
  return (
    // Stacks in a narrow card (e.g. a sidebar column) and goes side by side when the card is wide.
    <div
      className={cn(
        'flex flex-col gap-3 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0 @md:flex-row @md:items-center @md:justify-between @md:gap-6',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p id={labelId} className="text-small-strong text-ink">
          {label}
        </p>
        {description ? <p className="mt-0.5 text-small text-ink-secondary">{description}</p> : null}
      </div>
      <div className="shrink-0">{control(labelId)}</div>
    </div>
  )
}

/** The option that stands for null: a role's setting that is the same as Global. */
const FOLLOW = 'follow'
const themeIcons: Record<ThemePreference, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

/** What a row shows for a value, in words. */
function preferenceLabel(t: Translator, preferences: Preferences, key: PreferenceKey): string {
  if (key === 'theme') return t(`prefs.theme.${preferences.theme}`)
  return preferences.locale === 'system'
    ? t('prefs.language.system')
    : localeNames[preferences.locale]
}

/**
 * The preference rows on their own. Add a `PreferenceRow` here when a new field joins
 * `preferencesSchema`; the options below are derived from the schema so a new enum member only
 * needs an i18n key. The rows lay themselves out by container width, so render them inside an
 * `@container` element.
 *
 * With `follows`, the rows are a role's own: null is one more choice in each, "Same as Global", and
 * the row then says what Global is. A portal in one language has no language row.
 */
export function PreferenceRows({
  values,
  onChange,
  follows,
}: {
  values: RolePreferences
  onChange: (chosen: Partial<RolePreferences>) => void
  follows?: Preferences
}) {
  const { t, hasLanguages } = usePreferences()
  const describe = (key: PreferenceKey, otherwise: MessageKey) =>
    follows && values[key] === null
      ? t('userSettings.follow.now', { value: preferenceLabel(t, follows, key) })
      : t(otherwise)
  return (
    <>
      <PreferenceRow
        label={t('prefs.appearance')}
        description={describe('theme', 'prefs.appearance.description')}
        control={(labelId) => (
          <SegmentedControl<ThemePreference | typeof FOLLOW>
            aria-labelledby={labelId}
            className="flex-wrap"
            value={values.theme ?? FOLLOW}
            onValueChange={(theme) => onChange({ theme: theme === FOLLOW ? null : theme })}
            options={[
              ...(follows
                ? [{ value: FOLLOW, label: t('userSettings.follow.short'), icon: Globe } as const]
                : []),
              ...themePreferenceSchema.options.map((value) => ({
                value,
                label: t(`prefs.theme.${value}`),
                icon: themeIcons[value],
              })),
            ]}
          />
        )}
      />
      {hasLanguages ? (
        <PreferenceRow
          label={t('prefs.language')}
          description={describe('locale', 'prefs.language.description')}
          control={(labelId) => (
            <NativeSelect
              aria-labelledby={labelId}
              wrapperClassName="sm:w-48"
              value={values.locale ?? FOLLOW}
              onChange={(e) =>
                onChange({
                  locale: e.target.value === FOLLOW ? null : (e.target.value as LocalePreference),
                })
              }
            >
              {follows ? <option value={FOLLOW}>{t('userSettings.follow')}</option> : null}
              <option value="system">{t('prefs.language.system')}</option>
              {supportedLocales.map((locale) => (
                <option key={locale} value={locale} lang={locale}>
                  {localeNames[locale]}
                </option>
              ))}
            </NativeSelect>
          )}
        />
      ) : null}
    </>
  )
}

/** The preferences in force on this page, for a page that is not the settings. */
function PreferencesHere() {
  const { preferences, setPreference } = usePreferences()
  return (
    <PreferenceRows
      values={preferences}
      onChange={({ theme, locale }) => {
        if (theme) setPreference('theme', theme)
        if (locale) setPreference('locale', locale)
      }}
    />
  )
}

/** The rows in a dialog, for a page that has no Settings page to hold them. */
export function PreferencesDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t, hasLanguages } = usePreferences()
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('prefs.title')}
      description={t(hasLanguages ? 'prefs.description' : 'prefs.description.look')}
    >
      <div className="@container">
        <PreferencesHere />
      </div>
    </Dialog>
  )
}

/**
 * A header button that opens the preferences dialog. It is for pages shown before someone can
 * reach Settings (the sign-in page, Teach's application and set-up pages, an invitation link), so
 * they can still pick a language and a theme. The icon is the usual sign for "language", for a reader who cannot
 * read the label.
 */
export function PreferencesButton({ className }: { className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('prefs.title')}
        title={t('prefs.title')}
        className={className}
        onClick={() => setOpen(true)}
      >
        <Settings2 className="size-4" />
        <span className="hidden sm:inline">{t('prefs.title')}</span>
      </Button>
      <PreferencesDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
