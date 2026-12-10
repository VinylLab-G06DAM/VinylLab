import {useEffect, useState} from 'react'
import type {PublicSession, SessionEndReason} from './contracts'
import {LoadingState} from './components/StateViews'
import {AdminShell} from './features/AdminShell'
import {LoginScreen} from './features/LoginScreen'
import './App.css'

type SessionState = PublicSession | null | undefined

<<<<<<< HEAD
const sections: Record<Section, {title: string, description: string}> = {
  home: {
    title: 'VINYLLAB.',
    description: 'Explora discos y descubre los servicios de nuestra tienda.'
  },
  services: {
    title: 'SERVICES.',
    description: 'Aquí podrás explorar los servicios disponibles.'
  },
  vinyls: {
    title: 'VINYLS.',
    description: 'Aquí podrás explorar el catálogo de discos.'
  },
  reservations: {
    title: 'RESERVATIONS',
    description: 'Aquí podrás consultar tus reservas.'
  }
}

type Vinyl = {
  id: number
  name: string
  author: string
  price: number
  stock: number
  description?: string | null
}

const [retryCount, setRetryCount] = useState(0)

function isVinyl(value: unknown): value is Vinyl {
  if (typeof value !== 'object' || value === null) return false

  const vinyl = value as Record<string, unknown>
  return (
    Number.isInteger(vinyl.id) &&
    typeof vinyl.name === 'string' &&
    typeof vinyl.author === 'string' &&
    typeof vinyl.price === 'number' &&
    Number.isFinite(vinyl.price) &&
    Number.isInteger(vinyl.stock)
  )
=======
function sessionEndMessage(reason: SessionEndReason): string {
  return reason === 'expired'
    ? 'La sesión ha caducado. Inicia sesión de nuevo para continuar.'
    : 'La API rechazó la sesión administrativa. Inicia sesión de nuevo.'
>>>>>>> a8b019408e71585c755ef224120eca1bb45a8bc0
}

function App() {
  const [session, setSession] = useState<SessionState>(undefined)
  const [sessionMessage, setSessionMessage] = useState('')

  useEffect(() => {
    let active = true
    void window.desktopApi.session.get().then((currentSession) => {
      if (active) setSession(currentSession)
    })

<<<<<<< HEAD
    async function loadVinyls() {
      try {
        setLoadingVinyls(true)
        setVinylError('')

        const data = await window.vinylApi.listVinyls()

        if (!Array.isArray(data) || !data.every(isVinyl)) {
          throw new Error('La API devolvió datos de discos con un formato inesperado.')
        }

        if (active) {
          setVinyls(data)
        }
      } catch (error: unknown) {
        if (active) {
          setVinylError(
            error instanceof Error ? error.message : 'No se pudieron cargar los discos.'
          )
        }
      } finally {
        if (active) {
          setLoadingVinyls(false)
        }
      }
    }

    void loadVinyls()
=======
    const unsubscribe = window.desktopApi.session.onEnded((reason) => {
      setSessionMessage(sessionEndMessage(reason))
      setSession(null)
    })
>>>>>>> a8b019408e71585c755ef224120eca1bb45a8bc0

    return () => {
      active = false
      unsubscribe()
    }
<<<<<<< HEAD
    }, [retryCount])
=======
  }, [])
>>>>>>> a8b019408e71585c755ef224120eca1bb45a8bc0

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

<<<<<<< HEAD
        <button 
          className={section === 'services' ? 'active' : ''}
          onClick={() => setSection('services')}>
          Servicios</button>

        <button 
        className={section === 'vinyls' ? 'active' : ''}
        onClick={() => setSection('vinyls')}>
        Discos</button>

        <button 
        className={section === 'reservations' ? 'active' : ''}
        onClick={() => setSection('reservations')}>
        Reservas</button>
      </nav>

      {section === 'vinyls' && (
        selectedVinyl ? (
          <section className="vinyl-detail">
            <button onClick={() => setSelectedVinyl(null)}>← Volver a discos</button>
            <h2>{selectedVinyl.name}</h2>
            <p>{selectedVinyl.author}</p>
            <p>{selectedVinyl.price.toFixed(2)} €</p>
            <p>{selectedVinyl.stock > 0 ? `${selectedVinyl.stock} disponibles` : 'Agotado'}</p>
            <p>{selectedVinyl.description}</p>
          </section>
        ) : (
          <section className="vinyl-list">
            {loadingVinyls ? (
              <p>Cargando discos...</p>
            ) : vinylError ? (
              <>
                <p role="alert">{vinylError}</p>
                <button onClick={() => setRetryCount((count) => count + 1)}>
                  Volver a intentar
                </button>
              </>
            ) : vinyls.length === 0 ? (
              <p>No hay discos disponibles.</p>
            ) : (
              vinyls.map((vinyl) => (
                <article className="vinyl-card" key={vinyl.id}>
                  <h2>{vinyl.name}</h2>
                  <p>{vinyl.author}</p>
                  <p>{vinyl.price.toFixed(2)} €</p>
                  <p>{vinyl.stock > 0 ? `${vinyl.stock} disponibles` : 'Agotado'}</p>
                  <button onClick={() => setSelectedVinyl(vinyl)}>Ver detalles</button>
                </article>
              ))
            )}
          </section>
        )
      )}
    </main>
  )
=======
  return <AdminShell session={session} onLogout={() => setSession(null)} />
>>>>>>> a8b019408e71585c755ef224120eca1bb45a8bc0
}

export default App
