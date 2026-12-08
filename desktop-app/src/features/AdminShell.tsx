import {useEffect, useMemo, useRef, useState} from 'react'
import type {PublicSession} from '../contracts'
import {BusyButton} from '../components/StateViews'
import {DomainPage} from './DomainPage'
import logo from '../assets/figma/raw-3.png'
import homeIcon from '../assets/figma/icon-0.svg'
import servicesIcon from '../assets/figma/icon-1.svg'
import vinylsIcon from '../assets/figma/icon-3.svg'
import reservationsIcon from '../assets/figma/icon-14.svg'
import clientsIcon from '../assets/figma/icon-8.svg'
import settingsIcon from '../assets/figma/icon-12.svg'
import searchIcon from '../assets/figma/icon-6.svg'
import notificationIcon from '../assets/figma/icon-15.svg'
import chevronIcon from '../assets/figma/icon-10.svg'

type Route = 'inicio' | 'servicios' | 'discos' | 'reservas' | 'clientes' | 'configuracion'

type AdminShellProps = {
  session: PublicSession
  onLogout: () => void
}

const navigation: Array<{route: Route; label: string; icon: string}> = [
  {route: 'inicio', label: 'Inicio', icon: homeIcon},
  {route: 'servicios', label: 'Servicios', icon: servicesIcon},
  {route: 'discos', label: 'Discos', icon: vinylsIcon},
  {route: 'reservas', label: 'Reservas', icon: reservationsIcon},
  {route: 'clientes', label: 'Clientes', icon: clientsIcon},
  {route: 'configuracion', label: 'Configuración', icon: settingsIcon},
]

const validRoutes = new Set<Route>(navigation.map(({route}) => route))
const loadClients = () => window.desktopApi.clients.list()
const loadVinyls = () => window.desktopApi.vinyls.list()
const loadServices = () => window.desktopApi.services.list()
const loadReservations = () => window.desktopApi.reservations.list()

function routeFromHash(): Route {
  const candidate = window.location.hash.replace(/^#\/?/, '') as Route
  return validRoutes.has(candidate) ? candidate : 'inicio'
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(routeFromHash)

  useEffect(() => {
    if (!window.location.hash || !validRoutes.has(window.location.hash.replace(/^#\/?/, '') as Route)) {
      window.history.replaceState(null, '', '#/inicio')
    }
    const handleHashChange = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  return route
}

function HomePage({username}: {username: string}) {
  const formattedDate = useMemo(() => new Intl.DateTimeFormat('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date()), [])

  const shortcuts = navigation.filter(({route}) => !['inicio', 'configuracion'].includes(route))

  return (
    <>
      <header className="page-heading page-heading--home">
        <div>
          <p className="eyebrow">Panel operativo</p>
          <h1 tabIndex={-1}>Buenos días, {username}</h1>
          <p>Resumen de la tienda · Hoy, {formattedDate}</p>
        </div>
      </header>

      <section className="shortcut-grid" aria-labelledby="shortcut-title">
        <div className="section-heading">
          <div>
            <h2 id="shortcut-title">Accesos rápidos</h2>
            <p>Consulta los datos vigentes de cada API administrativa.</p>
          </div>
        </div>
        <div className="shortcut-grid__items">
          {shortcuts.map((item) => (
            <a className="shortcut-card" href={`#/${item.route}`} key={item.route}>
              <span className="shortcut-card__icon"><img src={item.icon} alt="" /></span>
              <span><strong>{item.label}</strong><small>Abrir sección</small></span>
              <span aria-hidden="true">→</span>
            </a>
          ))}
        </div>
      </section>

      <section className="scope-note" aria-labelledby="scope-title">
        <span className="scope-note__mark" aria-hidden="true">i</span>
        <div>
          <h2 id="scope-title">Información basada en los contratos</h2>
          <p>El inicio no muestra métricas ni alertas inventadas. Cada sección consulta únicamente las operaciones publicadas por sus APIs.</p>
        </div>
      </section>
    </>
  )
}

function SettingsPage() {
  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Administración</p>
          <h1 tabIndex={-1}>Configuración</h1>
          <p>Preferencias y datos generales de Vinyl Lab.</p>
        </div>
      </header>
      <section className="content-card settings-card" aria-labelledby="settings-title">
        <div className="settings-card__icon"><img src={settingsIcon} alt="" /></div>
        <div>
          <h2 id="settings-title">Configuración no disponible</h2>
          <p>Las APIs actuales no publican un contrato para horarios, tienda, equipo o notificaciones. Estos controles se habilitarán cuando exista persistencia administrativa aprobada.</p>
        </div>
      </section>
    </>
  )
}

export function AdminShell({session, onLogout}: AdminShellProps) {
  const route = useRoute()
  const [query, setQuery] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const contentRef = useRef<HTMLElement>(null)
  const initial = session.username.trim().charAt(0).toLocaleUpperCase('es') || 'A'

  useEffect(() => {
    setQuery('')
    setProfileOpen(false)
    requestAnimationFrame(() => contentRef.current?.querySelector<HTMLElement>('h1')?.focus())
  }, [route])

  async function handleLogout() {
    setLogoutBusy(true)
    await window.desktopApi.session.logout()
    onLogout()
  }

  const expiry = new Intl.DateTimeFormat('es-ES', {hour: '2-digit', minute: '2-digit'}).format(session.expiresAt)

  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <a className="sidebar__brand" href="#/inicio" aria-label="Vinyl Lab, ir a Inicio">
          <img src={logo} alt="" width="73" height="73" />
          <span>VINYL LAB</span>
        </a>
        <nav className="sidebar__nav" aria-label="Secciones principales">
          {navigation.map((item) => (
            <a
              key={item.route}
              href={`#/${item.route}`}
              className={`sidebar__link${route === item.route ? ' sidebar__link--active' : ''}`}
              aria-current={route === item.route ? 'page' : undefined}
            >
              <img src={item.icon} alt="" width="22" height="22" />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <p className="sidebar__footer">Administración segura</p>
      </aside>

      <div className="admin-shell__body">
        <header className="topbar">
          <label className="topbar__search" htmlFor="global-search">
            <img src={searchIcon} alt="" width="18" height="18" />
            <span className="sr-only">Buscar en la sección actual</span>
            <input
              id="global-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar en la sección actual…"
            />
          </label>
          <div className="topbar__spacer" />
          <button className="icon-button" type="button" aria-label="Avisos no disponibles" disabled title="Sin contrato de avisos">
            <img src={notificationIcon} alt="" width="22" height="22" />
          </button>
          <div className="profile-menu">
            <button
              className="profile-menu__trigger"
              type="button"
              aria-expanded={profileOpen}
              aria-controls="profile-actions"
              onClick={() => setProfileOpen((open) => !open)}
            >
              <span className="profile-menu__avatar" aria-hidden="true">{initial}</span>
              <span className="profile-menu__identity"><strong>{session.username}</strong><small>Administrador</small></span>
              <img className={profileOpen ? 'profile-menu__chevron profile-menu__chevron--open' : 'profile-menu__chevron'} src={chevronIcon} alt="" width="16" height="16" />
            </button>
            {profileOpen && (
              <div className="profile-menu__popover" id="profile-actions">
                <p>Sesión válida hasta las {expiry}</p>
                <BusyButton className="button button--danger" type="button" busy={logoutBusy} busyLabel="Cerrando…" onClick={() => void handleLogout()}>
                  Cerrar sesión
                </BusyButton>
              </div>
            )}
          </div>
        </header>

        <main className="page-content" ref={contentRef}>
          {route === 'inicio' && <HomePage username={session.username} />}
          {route === 'servicios' && <DomainPage kind="services" title="Servicios" description="Catálogo de servicios ofrecidos por la tienda." query={query} load={loadServices} />}
          {route === 'discos' && <DomainPage kind="vinyls" title="Discos" description="Inventario de vinilos y disponibilidad actual." query={query} load={loadVinyls} />}
          {route === 'reservas' && <DomainPage kind="reservations" title="Reservas" description="Agenda de servicios contratados por los clientes." query={query} load={loadReservations} />}
          {route === 'clientes' && <DomainPage kind="clients" title="Clientes" description="Directorio de clientes de Vinyl Lab." query={query} load={loadClients} />}
          {route === 'configuracion' && <SettingsPage />}
        </main>
      </div>
    </div>
  )
}
