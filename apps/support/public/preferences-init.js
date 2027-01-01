// Applies the stored theme before first paint, so there is no flash.
//
// This is a file, not an inline <script>: the deployed sites send `script-src 'self'`
// (infra/terraform/modules/environment/sites.tf), which blocks inline scripts. index.html loads it
// as a classic script in <head>, so it runs before the page is painted.
//
// The key and shape mirror PREFERENCES_STORAGE_KEY / preferencesSchema in @elevate/core, because a
// classic script can't import. Support is in English only, so the language stays what index.html
// says; Teach's copy of this file also applies that.
;(() => {
  try {
    const stored = JSON.parse(localStorage.getItem('elevate.preferences') || '{}')
    if (stored?.theme === 'light' || stored?.theme === 'dark')
      document.documentElement.setAttribute('data-theme', stored.theme)
  } catch {
    // No stored preferences, or storage is blocked: the theme default in index.html stands.
  }
})()
