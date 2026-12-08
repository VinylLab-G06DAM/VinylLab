import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'

async function bootstrap() {
  // `vite --mode mock` serves the UI in a browser with fictitious data; Electron builds never include the mock.
  if (import.meta.env.MODE === 'mock' && !window.desktopApi) {
    const {createFakeDesktopApi, scenarioFromQuery} = await import('./mocks/fakeDesktopApi')
    window.desktopApi = createFakeDesktopApi(scenarioFromQuery(window.location.search))
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

void bootstrap()
