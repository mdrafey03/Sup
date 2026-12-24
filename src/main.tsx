import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { AuthGate } from './components/auth/AuthGate'
import { keepAppUpdated } from './lib/pwa-update'
import { saveNow } from './store/hub'

keepAppUpdated(saveNow)

// The KAIRIX opening (in index.html): about 3.7 s the first time each day, about 0.6 s after that. A tap skips it.
;(function dismissLaunchScreen() {
  const el = document.getElementById('boot-splash')
  if (!el) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const length = el.classList.contains('kx-full') && !reduced ? 3750 : 620
  const left = Number(el.dataset.start ?? 0) + length - performance.now()
  let timer = 0
  const leave = () => {
    window.clearTimeout(timer)
    if (reduced) return el.remove()
    el.classList.add('kx-out')
    window.setTimeout(() => el.remove(), 200)
  }
  timer = window.setTimeout(leave, el.dataset.skip ? 0 : Math.max(0, left))
  el.addEventListener('click', leave, { once: true })
})()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>,
)
