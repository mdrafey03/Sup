/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Fit Track sync Worker, e.g. https://fittrack-sync.example.workers.dev */
  readonly VITE_SYNC_URL?: string
  /** Clerk publishable key (pk_live_… or pk_test_…). Public by design. */
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string
}
