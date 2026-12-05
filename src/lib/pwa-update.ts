import { registerSW } from 'virtual:pwa-register'

/** How often an app left open looks for a new version. */
const CHECK_EVERY_MS = 30 * 60 * 1000

/**
 * Keeps the installed app (phone home screen, desktop app) on the latest published
 * version. A phone usually resumes the app from memory instead of reloading it, so
 * nothing would ever ask the server for a new version. This checks when the app comes
 * back to the screen, when the connection returns, and every half hour; once a new
 * version has installed, pending edits are saved and the page reloads onto it.
 */
export function keepAppUpdated(saveNow: () => Promise<void>) {
  registerSW({
    immediate: true,
    async onNeedReload() {
      try {
        await saveNow()
      } finally {
        window.location.reload()
      }
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      window.addEventListener('online', check)
      setInterval(check, CHECK_EVERY_MS)
    },
  })
}
