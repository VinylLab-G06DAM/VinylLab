# Tareas: Aplicación móvil y pedidos

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)
- La spec y el plan están aprobados por el usuario. No habilitar operaciones personales ni compras reales hasta verificar su seguridad y consistencia.

## Fase 1 — Clarificación y aprobación

- [ ] T001 Resolver las preguntas abiertas de la spec con el equipo.
- [ ] T002 Revisar las pantallas de la página 2 del Figma con suficiente detalle.
- [ ] T003 Aprobar la spec y el plan; actualizar las specs existentes afectadas.

## Fase 2 — Tests primero

- [ ] T010 Definir pruebas de sesión, acceso propio y acceso no autorizado (CA-1, CA-2).
- [ ] T011 Definir pruebas de catálogo y reservas (CA-3, CA-4).
- [ ] T012 Definir pruebas de cesta, pedidos y tarifas (CA-5, CA-6, CA-10).
- [ ] T013 Definir pruebas de stock, concurrencia, idempotencia y pagos (CA-7, CA-8, CA-9).
- [ ] T014 Definir comprobaciones visuales y pruebas de flujos principales (CA-11, CA-12).

## Fase 3 — Backend y persistencia

- [x] T020 Implementar JWT y proteger perfiles según la spec 001.
- [x] T021 Proteger reservas y datos compartidos frente a acceso no autorizado mediante JWT móvil y administrador.
- [ ] T022 Implementar persistencia transaccional y contratos de pedidos y stock.
- [ ] T023 Integrar pago en tienda y la pasarela online elegida, con verificación e idempotencia.
- [ ] T024 Documentar los contratos, migración y configuración necesarios.

## Fase 4 — Aplicación Android

- [ ] T030 Crear y configurar el proyecto React Native con Expo.
- [ ] T031 Implementar navegación, estilos y estados accesibles conforme al Figma.
- [ ] T032 Implementar sesión, registro y perfil.
- [ ] T033 Implementar catálogos y detalles.
- [ ] T034 Implementar creación, consulta y cancelación de reservas propias.
- [ ] T035 Implementar cesta, entrega, pago y consulta de pedidos.
- [ ] T036 Implementar errores, carga, estados vacíos y configuración de la API.

## Fase 5 — Validación y documentación

- [ ] T040 Ejecutar pruebas de backend y app, incluidas concurrencia y pagos de prueba.
- [ ] T041 Comprobar pantallas frente al Figma y documentar diferencias acordadas.
- [ ] T042 Documentar instalación y ejecución en Android y configuración de servicios.
- [ ] T043 Verificar todos los criterios y cambiar el estado de la spec a `Done`.
