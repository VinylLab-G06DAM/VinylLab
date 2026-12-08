import {useEffect, useState} from 'react'
import type {PublicSession, SessionEndReason} from './contracts'
import {LoadingState} from './components/StateViews'
import {AdminShell} from './features/AdminShell'
import {LoginScreen} from './features/LoginScreen'
import './App.css'

type SessionState = PublicSession | null | undefined

function sessionEndMessage(reason: SessionEndReason): string {
  return reason === 'expired'
    ? 'La sesión ha caducado. Inicia sesión de nuevo para continuar.'
    : 'La API rechazó la sesión administrativa. Inicia sesión de nuevo.'
}

function App() {
  const [session, setSession] = useState<SessionState>(undefined)
  const [sessionMessage, setSessionMessage] = useState('')

  useEffect(() => {
    let active = true
    void window.desktopApi.session.get().then((currentSession) => {
      if (active) setSession(currentSession)
    })

    const unsubscribe = window.desktopApi.session.onEnded((reason) => {
      setSessionMessage(sessionEndMessage(reason))
      setSession(null)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  if (session === undefined) {
    return (
      <main className="session-loading">
        <LoadingState title="Comprobando la sesión" description="Preparando el acceso administrativo." compact />
      </main>
    )
  }

  if (session === null) {
    return (
      <LoginScreen
        sessionMessage={sessionMessage}
        onAuthenticated={(authenticatedSession) => {
          setSessionMessage('')
          setSession(authenticatedSession)
        }}
      />
    )
  }

  return <AdminShell session={session} onLogout={() => setSession(null)} />
}

export default App
