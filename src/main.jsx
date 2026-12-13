import 'leaflet/dist/leaflet.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import './index.css'
import { initAppearance } from './lib/appearance.js'

initAppearance()

// After a new version goes live, a page that is still open asks for lazy files that no longer exist.
// Reload once to pick up the new version (not again within 10 seconds, so it can never loop).
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  if (Date.now() - Number(sessionStorage.getItem('agrivista.reloaded') ?? 0) < 10000) return
  sessionStorage.setItem('agrivista.reloaded', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
