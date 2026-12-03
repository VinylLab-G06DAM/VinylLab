import {useState, useEffect} from 'react'
import './App.css'

type Section = 'home' | 'services' | 'vinyls' | 'reservations'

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

const sampleVinyls: Vinyl[] = [
  { id: 1, name: 'Disco de ejemplo', author: 'Artista de ejemplo', price: 19.99, stock: 3, description: 'Este es un disco de ejemplo' },
  { id: 2, name: 'Otro disco', author: 'Otro artista', price: 24.5, stock: 0, description: 'Este es un segundo disco de ejemplo' },
]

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
}

function App() {
  const [section, setSection] = useState<Section>('home')
  const currentSection = sections[section]
  const [selectedVinyl, setSelectedVinyl] = useState<Vinyl | null>(null)
  const [vinyls, setVinyls] = useState<Vinyl[]>([])
  const [loadingVinyls, setLoadingVinyls] = useState(true)
  const [vinylError, setVinylError] = useState('')

  const vinylList = window.vinylApi.listVinyls();

  useEffect(() => {
    let active = true

    async function loadVinyls() {
      try {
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

    return () => {
      active = false
    }
    }, [])

  return (
    <main>
      <h1>{currentSection.title}</h1>
      <p>{currentSection.description}</p>

      <nav aria-label="Secciones">
        <button 
          className={section === 'home' ? 'active' : ''} 
          onClick={() => setSection('home')}>
          Inicio</button>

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
            {sampleVinyls.map((vinyl) => (
              <article className="vinyl-card" key={vinyl.id}>
                <h2>{vinyl.name}</h2>
                <p>{vinyl.author}</p>
                <p>{vinyl.price.toFixed(2)} €</p>
                <p>{vinyl.stock > 0 ? `${vinyl.stock} disponibles` : 'Agotado'}</p>
                <button onClick={() => setSelectedVinyl(vinyl)}>Ver detalles</button>
              </article>
            ))}
          </section>
        )
      )}
    </main>
  )
}

export default App