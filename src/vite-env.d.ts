/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** When this copy of the app was built, set by vite.config.ts. */
declare const __BUILD_TIME__: string

interface ImportMetaEnv {
  /** The Fit Track sync Worker, e.g. https://fittrack-sync.example.workers.dev */
  readonly VITE_SYNC_URL?: string
  /** Clerk publishable key (pk_live_… or pk_test_…). Public by design. */
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string
  /** "1" skips sign-in, in local development only. */
  readonly VITE_AUTH_BYPASS?: string
  /** "1" builds the coaching version: roles from the coaching server, client sign-up by invite. */
  readonly VITE_COACHING?: string
  /** The coaching server, e.g. http://127.0.0.1:8788 locally. */
  readonly VITE_COACHING_API?: string
}
