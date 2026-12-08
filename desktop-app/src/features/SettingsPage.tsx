import type {PublicSession} from '../contracts'

type AuditStatus = 'read-only' | 'elsewhere' | 'unavailable'

type AuditRow = {
  area: string
  figma: string
  status: AuditStatus
  current: string
  reason: string
  next: string
  link?: {href: string; label: string}
}

const statusCopy: Record<AuditStatus, {label: string; className: string}> = {
  'read-only': {label: 'Solo lectura', className: 'status-badge--neutral'},
  elsewhere: {label: 'Se gestiona en otra sección', className: 'status-badge--active'},
  unavailable: {label: 'Sin contrato', className: 'status-badge--inactive'},
}

// Audit of the Figma settings frame (250:4327) against the published OpenAPI contracts.
const settingsAudit: AuditRow[] = [
  {
    area: 'Tienda',
    figma: 'Nombre, dirección, contacto y redes',
    status: 'unavailable',
    current: 'Ninguna API publica datos de la tienda.',
    reason: 'No existe endpoint ni modelo de persistencia para el perfil de la tienda.',
    next: 'Especificar y publicar GET/PUT de configuración de tienda antes de habilitar el formulario.',
  },
  {
    area: 'Horario de apertura',
    figma: 'Horario semanal editable',
    status: 'read-only',
    current: 'De lunes a sábado, de 10:00 a 20:00; domingos cerrado (spec 004, RN-7). El servidor lo aplica en cada reserva.',
    reason: 'El horario está fijado en el backend; ninguna operación permite leerlo ni cambiarlo.',
    next: 'Publicar un contrato de horario (T015 de la spec 006) y que la API de reservas lo use.',
  },
  {
    area: 'Festivos y cierres',
    figma: 'Calendario de cierres',
    status: 'unavailable',
    current: 'No hay festivos ni cierres puntuales (fuera de alcance de la spec 004).',
    reason: 'Sin modelo ni endpoint.',
    next: 'Aprobar el contrato de festivos junto al de horarios (T015).',
  },
  {
    area: 'Reservas de servicios',
    figma: 'Duración, antelación y capacidad',
    status: 'elsewhere',
    current: 'La duración de cada reserva es la del servicio. El solape es global: un único estudio.',
    reason: 'La duración se persiste en la API de servicios; antelación y capacidad no tienen contrato.',
    next: 'Editar la duración en Servicios. Especificar antelación y capacidad si se necesitan.',
    link: {href: '#/servicios', label: 'Ir a Servicios'},
  },
  {
    area: 'Alquiler de discos',
    figma: 'Condiciones de alquiler',
    status: 'elsewhere',
    current: 'Precio, días y disponibilidad se guardan en cada disco; la retención para recoger es de 48 horas.',
    reason: 'Los campos por disco están en la API de vinilos; la retención es fija en el servidor.',
    next: 'Editar las condiciones en cada disco. Publicar la retención si debe ser configurable.',
    link: {href: '#/discos', label: 'Ir a Discos'},
  },
  {
    area: 'Apariencia',
    figma: 'Tema y densidad',
    status: 'unavailable',
    current: 'Se usa el tema de la aplicación.',
    reason: 'No hay decisión aprobada sobre preferencias visuales locales ni persistencia remota.',
    next: 'Decidir si se guardan en el equipo; solo entonces añadir el control.',
  },
  {
    area: 'Notificaciones',
    figma: 'Avisos por correo y en la app',
    status: 'unavailable',
    current: 'La app no envía notificaciones (fuera de alcance de la spec 004).',
    reason: 'No hay servicio de notificaciones ni contrato de preferencias.',
    next: 'Especificar canales y eventos antes de mostrar interruptores.',
  },
  {
    area: 'Equipo',
    figma: 'Usuarios administradores y permisos',
    status: 'unavailable',
    current: 'El acceso administrativo se configura en el servidor.',
    reason: 'No existe API para gestionar administradores.',
    next: 'Especificar la gestión de administradores con su modelo de permisos.',
  },
]

export function SettingsPage({session}: {session: PublicSession}) {
  const expiry = new Intl.DateTimeFormat('es-ES', {hour: '2-digit', minute: '2-digit'}).format(session.expiresAt)

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Administración</p>
          <h1 tabIndex={-1}>Configuración</h1>
          <p>Estado de cada ajuste del diseño frente a los contratos publicados. Nada de esta pantalla se guarda.</p>
        </div>
      </header>

      <section className="content-card settings-session" aria-labelledby="settings-session-title">
        <h2 id="settings-session-title">Sesión actual</h2>
        <dl className="client-detail__data">
          <div><dt>Administrador</dt><dd>{session.username}</dd></div>
          <div><dt>Válida hasta</dt><dd>{expiry}</dd></div>
        </dl>
      </section>

      <section className="content-card clients-card" aria-labelledby="settings-audit-title">
        <div className="clients-toolbar">
          <div>
            <h2 id="settings-audit-title">Auditoría de ajustes</h2>
            <p>Solo se habilitarán controles cuando exista un contrato de persistencia aprobado.</p>
          </div>
        </div>
        <div className="data-table-wrap">
          <table className="data-table settings-audit">
            <thead><tr><th scope="col">Ajuste</th><th scope="col">Estado</th><th scope="col">Situación actual</th><th scope="col">Motivo</th><th scope="col">Siguiente acción</th></tr></thead>
            <tbody>
              {settingsAudit.map((row) => (
                <tr key={row.area}>
                  <th scope="row">{row.area}<span className="table-secondary">Figma: {row.figma}</span></th>
                  <td><span className={`status-badge ${statusCopy[row.status].className}`}>{statusCopy[row.status].label}</span></td>
                  <td>{row.current}</td>
                  <td>{row.reason}</td>
                  <td>{row.next}{row.link && <> <a href={row.link.href}>{row.link.label}</a></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
