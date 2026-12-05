import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { AuthGate } from './components/auth/AuthGate'
import { keepAppUpdated } from './lib/pwa-update'
import { saveNow } from './store/hub'

keepAppUpdated(saveNow)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>,
)
