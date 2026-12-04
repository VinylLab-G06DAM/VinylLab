# Plan técnico: Aplicación móvil y pedidos

- **Spec:** [spec.md](./spec.md)
- **Estado:** In Progress; aprobado por el usuario. Canal Android definido; despliegue pendiente de las URL del entorno y de la prueba E2E.

## 1. Resumen

Crear una aplicación Android con React Native y Expo que consuma las APIs
existentes, ampliando el backend para autenticación, autorización y pedidos.
El diseño y las decisiones de compra se validarán antes de implementar.

## 2. Contexto técnico

- **Cliente:** React Native y Expo; Android como plataforma objetivo.
- **Proyecto:** `mobile-app/`. Expo SecureStore conserva el JWT en Android, Safe Area Context adapta la interfaz a las barras del sistema y Expo Font carga Archivo, Archivo Black y Space Mono del Figma. Las imágenes se incluyen localmente y la app consulta los datos vigentes en las API.
- **Backend:** Python, FastAPI y Pydantic; actualmente hay una aplicación por entidad.
- **Persistencia actual:** cuenta, catálogo y reservas conservan el prototipo JSON; pedidos, líneas y el stock de compra usan PostgreSQL y transacciones. La migración verificable mantiene los datos actuales necesarios para comprar.
- **Tests:** pytest para el backend y pruebas de los flujos principales de la app.
- **Despliegue:** configurar las direcciones de API para emulador, dispositivo y entorno de despliegue; no usar `localhost` del dispositivo como si fuera el ordenador.

## 3. Constitution Check

- [ ] I. Spec y cambios de comportamiento aprobados antes de implementar.
- [ ] II–IV. Lógica de negocio compartida y acceso a datos fuera de los routers.
- [ ] V. Contratos y errores HTTP/JSON documentados.
- [ ] VI. Autenticación y autorización de extremo a extremo; sin exponer contraseñas, tokens ni datos de pago.
- [ ] VII. Preservar las reglas de reservas.
- [ ] VIII. Asociar pruebas verificables a todos los criterios.
- [ ] IX. Justificar las dependencias de cliente, autenticación, persistencia y pago.

## 4. Modelo y consistencia

- Incorporar pedidos, líneas y estados independientes de preparación y pago, con precios calculados por el servidor. Implementado para la issue #36.
- Confirmar, descontar y restituir stock de forma atómica e idempotente, incluso con procesos concurrentes y reintentos. Implementado mediante bloqueos de fila y clave idempotente por cliente.
- La persistencia JSON actual no garantiza esa atomicidad; PostgreSQL guarda pedidos, líneas y stock de compra. `scripts/migrate_purchases.py` copia y verifica usuarios y vinilos actuales sin habilitar ventas si difieren.
- Proteger perfiles, reservas y pedidos usando la identidad autenticada. Revisar también el acceso a los mismos datos a través de desktop.

## 5. Contratos e integración

- Reutilizar los contratos actuales de usuarios, vinilos, servicios y reservas cuando sean seguros.
- Definir contratos versionados o documentados para cambios incompatibles, pedidos, pagos y notificaciones de la pasarela después de resolver las preguntas abiertas.
- Implementar JWT según la spec 001 y ampliar la autorización a reservas y pedidos.
- Guardar la sesión en almacenamiento seguro del dispositivo; usar transporte seguro en despliegue.
- Stripe debe confirmar pagos mediante notificaciones autenticadas y verificables; no confiar en el resultado comunicado solo por el cliente. La caducidad, los reintentos y los reembolsos deben ser duraderos e idempotentes.
- Crear la cuenta administrativa mediante un comando local sin credenciales predeterminadas. Las cuatro APIs desktop comparten el archivo de credenciales protegido y la clave JWT; documentar la configuración y las adaptaciones necesarias para sus clientes.
- Publicar los contratos de pedidos móviles y administrativos, incluidos estados, errores, importes e idempotencia, en `docs/orders-api.md` y OpenAPI.

## 6. Archivos afectados previstos

- Proyecto Android en `mobile-app/`.
- `models/`, `movil/`, `desktop/` y `tests/` según los contratos aprobados.
- Scripts y documentación de persistencia, OpenAPI y ejecución.
- Specs existentes afectadas por cambios de comportamiento.

## 7. Decisiones y alternativas

| Decisión | Estado |
|----------|--------|
| Android con React Native y Expo | Elegida por el usuario. |
| Recogida con pago en tienda u online; envío solo con pago online | Elegida por el usuario. |
| Envío a España de 5 EUR | Elegida por el usuario. |
| Descuento de stock al confirmar y devolución al cancelar | Elegida por el usuario. |
| Stock pendiente de pago durante 60 minutos; reembolso de pagos posteriores a la caducidad | Elegida por el usuario. |
| Cancelación antes de la entrega con tramitación de reembolso online | Elegida por el usuario. |
| Administrador con contraseña y JWT | Elegida por el usuario; los clientes desktop deberán adaptarse. |
| Cuenta administrativa inicial | Comando local seguro, sin credenciales predeterminadas. |
| Estado de preparación separado del estado de pago | Elegida por el usuario. |
| Stripe para el pago online | Elegida a petición del usuario; requiere configuración y credenciales de prueba. |
| Diseño provisional | Aceptado por el usuario hasta completar el contraste de la página 2. El [registro visual](./design-review.md) recoge las adaptaciones para la primera entrega. |
| PostgreSQL para los datos necesarios y las operaciones transaccionales | Elegido por el usuario; diseñar y verificar la migración sin pérdida de datos. |

Para cerrar la [issue #30](https://github.com/VinylLab-G06DAM/VinylLab/issues/30),
la validación Android usa React Native y Expo en un entorno de pruebas, con las
cuatro APIs tras un proxy HTTPS y datos ficticios. El mínimo documentado es
Android 7.0 (API 24) por Expo SDK 58. El canal es una APK interna generada por
GitHub Actions y conservada 14 días. El mantenedor móvil entrega la APK,
infraestructura mantiene URL, proxy y certificado, backend mantiene el secreto
JWT y el revisor de la issue firma el recorrido. Los valores exactos y el
resultado se registran en `mobile-app/ANDROID_RELEASE.md`. La ejecución manual
valida las URL, prueba las cuatro APIs con datos ficticios y adjunta un
manifiesto y un informe sin credenciales junto al APK; hasta configurar los
valores reales y recorrer esa APK en Android, la validación E2E permanece abierta.

## 8. Riesgos

- El login administrativo necesita HTTPS, control de acceso de red y limitación de intentos en despliegue; no se debe exponer directamente a Internet.
- Las operaciones sobre JSON compartido pueden perder actualizaciones concurrentes; no habilitar ventas reales sin una solución transaccional verificada.
- La captura disponible es una vista general de baja resolución; hacen falta vistas detalladas para verificar fidelidad.
- La integración de pagos y su entorno de pruebas dependen del proveedor elegido.
