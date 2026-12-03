# VinylLab — Spec-Driven Development (SDD)

Esta carpeta contiene todo lo necesario para desarrollar VinylLab siguiendo **Spec-Driven Development**: primero se define *qué* y *por qué* (especificación), después *cómo* (plan técnico) y por último *los pasos concretos* (tareas). El código se escribe **solo** a partir de una especificación aprobada.

## Estructura

```text
SDD/
├── README.md                 # Esta guía
├── constitution.md           # Principios no negociables del proyecto
├── templates/                # Plantillas para nuevas features
│   ├── spec-template.md
│   ├── plan-template.md
│   └── tasks-template.md
└── specs/                    # Una carpeta por feature, numerada
    ├── 001-users-clients/    # Usuarios (móvil) y clientes (desktop) — Qingfei
    ├── 002-vinyl-catalog/    # Catálogo de vinilos — Victor
    ├── 003-services/         # Catálogo de servicios — Victor
    ├── 004-reservations/     # Reservas y agenda — Eric
    ├── 005-mobile-app/       # Aplicación Android y pedidos
    └── 006-frontend-sprint03/ # Integración Android, desktop y entregables
```

Cada carpeta de `specs/` contiene:

| Archivo    | Pregunta que responde | Contenido |
|------------|-----------------------|-----------|
| `spec.md`  | ¿Qué y por qué?       | Historias de usuario, requisitos funcionales, criterios de aceptación. Sin detalles de implementación. |
| `plan.md`  | ¿Cómo?                | Modelos, endpoints, almacenamiento, validaciones, decisiones técnicas. |
| `tasks.md` | ¿En qué orden?        | Lista de tareas pequeñas, verificables y ordenadas. |

## Flujo de trabajo

1. **Especificar** — Copia `templates/spec-template.md` a `specs/NNN-nombre/spec.md` y rellénalo. Marca dudas como `[NEEDS CLARIFICATION: ...]`.
2. **Clarificar** — Resuelve todas las marcas `[NEEDS CLARIFICATION]` con el equipo antes de continuar.
3. **Planificar** — Crea `plan.md` desde la plantilla. Comprueba que respeta [constitution.md](./constitution.md).
4. **Desglosar** — Crea `tasks.md`. Cada tarea debe poder completarse y verificarse de forma independiente.
5. **Implementar** — Implementa tarea a tarea, marcando `[x]` al terminar. Los tests se escriben a partir de los criterios de aceptación.
6. **Validar** — Verifica cada criterio de aceptación (tests `pytest` + `/docs`). Si la implementación cambia el comportamiento, **actualiza primero la spec**.

> Regla de oro: la especificación es la fuente de verdad. Si el código y la spec no coinciden, uno de los dos está mal y se corrige explícitamente.

## Estados de una spec

`Draft` → `Clarified` → `Planned` → `In Progress` → `Done`

Indica el estado en la cabecera de cada `spec.md`.

## Referencias del proyecto

- [../SCOPE.md](../SCOPE.md) — alcance (PostgreSQL, FastAPI, documentación).
- [../STRUCTURE.md](../STRUCTURE.md) — estructura de carpetas.
- [../TASK.md](../TASK.md) — reparto de responsables.
- [../notes.txt](../notes.txt) — borrador inicial de endpoints.
