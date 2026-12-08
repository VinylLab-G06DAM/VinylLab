import {FormEvent, useEffect, useRef, useState} from 'react'
import type {PublicSession} from '../contracts'
import {BusyButton} from '../components/StateViews'
import logo from '../assets/figma/raw-3.png'

type LoginScreenProps = {
  onAuthenticated: (session: PublicSession) => void
  sessionMessage?: string
}

export function LoginScreen({onAuthenticated, sessionMessage}: LoginScreenProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(sessionMessage ?? '')
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sessionMessage) setError(sessionMessage)
  }, [sessionMessage])

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)

    const result = await window.desktopApi.session.login({username: username.trim(), password})
    setBusy(false)
    setPassword('')

    if (!result.ok) {
      setError(result.error.message)
      return
    }

    onAuthenticated(result.data)
  }

  return (
    <main className="login-screen">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-brand">
          <img src={logo} alt="" width="73" height="73" />
          <span>VINYL LAB</span>
        </div>
        <div className="login-copy">
          <p className="eyebrow">Administración</p>
          <h1 id="login-title">Acceso del personal</h1>
          <p>Inicia sesión con las credenciales administrativas de la tienda.</p>
        </div>

        {error && (
          <div className="form-alert" role="alert" tabIndex={-1} ref={errorRef}>
            <strong>No se pudo iniciar sesión</strong>
            <span>{error}</span>
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit} aria-busy={busy}>
          <label htmlFor="username">Usuario</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            maxLength={128}
            autoFocus
          />

          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            maxLength={256}
          />

          <BusyButton className="button button--primary login-form__submit" type="submit" busy={busy} busyLabel="Comprobando…">
            Entrar
          </BusyButton>
        </form>

        <p className="login-security">La sesión se conserva solo mientras esta aplicación permanece abierta.</p>
      </section>
      <aside className="login-art" aria-hidden="true">
        <div className="record record--large"><span /></div>
        <div className="record record--small"><span /></div>
        <p>La recepción,<br />a tu ritmo.</p>
      </aside>
    </main>
  )
}
