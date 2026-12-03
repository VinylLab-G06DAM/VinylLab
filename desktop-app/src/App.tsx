import {useState} from 'react'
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

function App() {
  const [section, setSection] = useState<Section>('home')
  const currentSection = sections[section]

  return (
    <main>
      <h1>{currentSection.title}</h1>
      <p>{currentSection.description}</p>

      <nav aria-label="Secciones">
        <button onClick={() => setSection('home')}>Inicio</button>
        <button onClick={() => setSection('services')}>Servicios</button>
        <button onClick={() => setSection('vinyls')}>Discos</button>
        <button onClick={() => setSection('reservations')}>Reservas</button>
      </nav>
    </main>
  )
}

export default App