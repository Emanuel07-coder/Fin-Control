import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App.tsx'
import { initTheme } from './store/themeStore'
import { initFrontendErrorCapture } from './lib/sentry'
import './index.css'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'

const queryClient = new QueryClient()

// Aplica o tema salvo antes do primeiro render (a CSP bloqueia script
// inline no index.html, então este é o ponto mais cedo possível).
initTheme()
// Captura de erros opcional: só liga se VITE_SENTRY_DSN existir no build.
initFrontendErrorCapture()

// Analytics/Speed Insights só carregam após consentimento explícito no banner.
const ConsentedAnalytics: React.FC = () => {
  const [consented, setConsented] = useState(() => localStorage.getItem('cookie_consent') === 'true')
  useEffect(() => {
    const onConsent = () => setConsented(localStorage.getItem('cookie_consent') === 'true')
    window.addEventListener('fincontrol-consent', onConsent)
    return () => window.removeEventListener('fincontrol-consent', onConsent)
  }, [])
  if (!consented) return null
  return (<><Analytics /><SpeedInsights /></>)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <ConsentedAnalytics />
    </QueryClientProvider>
  </React.StrictMode>,
)
