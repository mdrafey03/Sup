import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { AuthGate } from './components/auth/AuthGate'
import { keepAppUpdated } from './lib/pwa-update'
import { saveNow } from './store/hub'

keepAppUpdated(saveNow)

// The KAIRIX launch screen (in index.html) shows on every start for about 0.8 s, never longer.
;(function dismissLaunchScreen() {
  const el = document.getElementById('boot-splash')
  if (!el) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fadeAt = Math.max(0, 620 - performance.now())
  window.setTimeout(() => {
    if (reduced) return el.remove()
    el.classList.add('kx-out')
    window.setTimeout(() => el.remove(), 200)
  }, fadeAt)
})()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>,
)
