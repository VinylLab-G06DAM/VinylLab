# Tareas: Aplicación móvil y pedidos

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)
- La spec y el plan están aprobados por el usuario. No habilitar operaciones personales ni compras reales hasta verificar su seguridad y consistencia.
- La primera entrega cubre cuenta, catálogos y reservas. La aprobación de las tareas por el equipo, los ajustes de despliegue y la revisión visual completa se mantienen abiertos.
- El alcance transversal del nuevo enunciado está en [006-frontend-sprint03](../006-frontend-sprint03/spec.md).

## Fase 1 — Clarificación y aprobación

- [ ] T001 Resolver las preguntas abiertas de la spec con el equipo.
- [ ] T002 Revisar las pantallas de la página 2 del Figma con suficiente detalle.
- [ ] T003 Aprobar la spec y el plan; actualizar las specs existentes afectadas.

## Fase 2 — Tests primero

- [x] T010 Definir pruebas de sesión, acceso propio y acceso no autorizado (CA-1, CA-2).
- [x] T011 Definir pruebas de catálogo y reservas (CA-3, CA-4).
- [x] T012 Definir pruebas de cesta, pedidos y tarifas (CA-5, CA-6, CA-10).
- [ ] T013 Definir pruebas de stock, concurrencia, idempotencia y pagos (CA-7, CA-8, CA-9).
- [x] T014 Definir comprobaciones visuales y pruebas de flujos principales (CA-11, CA-12).

## Fase 3 — Backend y persistencia

- [x] T020 Implementar JWT y proteger perfiles según la spec 001.
- [x] T021 Proteger reservas y datos compartidos frente a acceso no autorizado mediante JWT móvil y administrador.
- [x] T022 Implementar persistencia transaccional y contratos de pedidos y stock.
- [x] T023 Integrar pago en tienda y la pasarela online elegida, con verificación e idempotencia.
- [ ] T024 Documentar los contratos, migración y configuración necesarios.

Completado en la issue #36: esquema PostgreSQL de pedidos y líneas, migración
verificable de usuarios/vinilos, contratos móviles y administrativos, cálculo
de precios y envío, aislamiento por cliente, idempotencia, carreras de stock y
separación de preparación/pago. La verificación pasó 150 pruebas: 136 previas,
4 de contrato de pedidos y 10 contra PostgreSQL real, incluidas carreras de
confirmación y cancelación.

Completado en la fase de Stripe de pruebas: PaymentIntent por pedido sin datos
de tarjeta en VinylLab, validación de firma e importe en webhooks, deduplicación
de eventos, claves idempotentes en creación y devolución, caducidad atómica a
los 60 minutos y reembolso del pago tardío sin reactivar el pedido. Las pruebas
PostgreSQL distinguen `REFUND_PENDING` de `REFUNDED` y reproducen reintentos de
webhook, caducidad y restitución única de stock. La configuración, el job y los
flujos online/en tienda están en `docs/orders-api.md`; T024 permanece abierta
para consolidar la documentación global del resto de clientes.

## Fase 4 — Aplicación Android

- [x] T030 Crear y configurar el proyecto React Native con Expo.
- [ ] T031 Implementar navegación, estilos y estados accesibles conforme al Figma.
- [x] T032 Implementar sesión, registro y perfil.
- [x] T033 Implementar catálogos y detalles.
- [x] T034 Implementar creación, listado, detalle y cancelación de reservas propias.
- [x] T035 Implementar cesta, entrega, pago y consulta de pedidos. La app expone el historial propio, detalle, estados independientes de preparación y pago, confirmación de cancelación y estados de reembolso solicitado y confirmado.
- [x] T036 Implementar errores, carga, estados vacíos y configuración de la API.
- [x] T037 Implementar calendario mensual seleccionable y alquiler de vinilos con reserva transaccional de 48 horas, consulta, cancelación y restitución idempotente de stock.

## Fase 5 — Validación y documentación

La primera entrega pasó 136 pruebas de la API, 8 pruebas del cliente HTTP y
4 pruebas de interfaz. También se verificaron los clientes HTTP contra
las cuatro APIs locales con datos ficticios. El resultado visual está en
[design-review.md](./design-review.md).

- [ ] T040 Ejecutar pruebas de backend y app, incluidas concurrencia y pagos de prueba.
- [ ] T041 Comprobar pantallas frente al Figma y documentar diferencias acordadas.
- [x] T042 Documentar instalación y ejecución en Android y configuración de servicios.
- [ ] T043 Verificar todos los criterios y cambiar el estado de la spec a `Done`.

### Cierre de la issue #30

- [x] Verificar los flujos principales de la app y su integración con las cuatro APIs locales.
- [x] Comprobar el foco y la apertura del catálogo y una ficha con TalkBack en el emulador.
- [x] Verificar el paquete JavaScript Android en modo de producción y el rechazo de HTTP en ese modo.
- [x] Probar los cuatro prefijos detrás de un proxy HTTPS local con certificado temporal. Se verificaron catálogos, registro, sesión, perfil y creación, consulta y cancelación de reservas con datos ficticios.
- [ ] Completar el cotejo de las pantallas pendientes de la página 2 y revisar las diferencias con el equipo.
- [x] Separar los pasos de fecha, hora y confirmación; completar registro, perfil y catálogo de discos según el contraste recuperado.
- [x] Exponer carga, error y confirmación como regiones anunciables y devolver el foco a un control útil al cerrar la cancelación.
- [ ] Completar el recorrido continuo y comprobar el audio de TalkBack en español en un Android físico. El 3 de diciembre de 2026 ADB no detectó ningún dispositivo conectado.
- [ ] Confirmar plataforma, distribución y entorno de pruebas con el equipo según el [plan](./plan.md). Ejecutar allí la app con las URL HTTPS asignadas.
- [x] Definir Android 7.0+, APK interna por GitHub Actions, responsabilidades, validación de cuatro URL HTTPS y pasos de instalación.
- [x] Automatizar con datos ficticios la comprobación del entorno y adjuntar al APK el manifiesto de URL y el informe sin credenciales.
- [ ] Configurar las cuatro variables del entorno del equipo, ejecutar la acción e instalar la APK para completar el recorrido E2E ficticio.
