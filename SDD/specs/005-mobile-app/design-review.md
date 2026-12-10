# Revisión visual Android frente a la página `Screens`

Referencia: [página 2, Screens](https://www.figma.com/design/w4pDWJzOAFTZbUZoLuRzCV/VinylLab?node-id=0-1).

Seguimiento: [issues #33](https://github.com/VinylLab-G06DAM/VinylLab/issues/33) y [#34](https://github.com/VinylLab-G06DAM/VinylLab/issues/34), relacionadas con [#30](https://github.com/VinylLab-G06DAM/VinylLab/issues/30) y la [PR #32](https://github.com/VinylLab-G06DAM/VinylLab/pull/32).

Estado: ajustes implementados; validación visual final pendiente de nuevas capturas y aceptación del equipo.

## 1. Evidencia y cambio respecto a la revisión inicial

La primera revisión cubrió Inicio (`76:986`), Acceso (`101:2878`), Ficha de
disco (`101:1874`), Ficha de servicio (`47:1096`) y Reservas (`101:2227`,
`101:2428`). La revisión de seguimiento recuperó además la estructura de:

- Perfil (`75:3370`).
- Crear cuenta (`101:3072`).
- Discos — Rock (`184:7188`) y Discos — Jazz (`184:7228`).

El conector de Figma alcanzó de nuevo la cuota del plan antes de devolver los
fotogramas detallados de Servicios y de los tres pasos de reserva. No se dan
por verificados sus tamaños, espaciados ni textos exactos. La comparación de
esos fotogramas se mantiene reproducible con los pasos de la sección 3, pero
requiere repetir la captura cuando se restablezca la cuota.

## 2. Pantallas pendientes y decisiones aplicadas

| Pantalla | Contraste aplicado | Diferencia de alcance o accesibilidad | Estado |
|---|---|---|---|
| Discos | Cabecera de catálogo, búsqueda, géneros, total de resultados, orden local y rejilla adaptable de dos columnas. Las tarjetas conservan portada, título, artista, precio y agotado. | El diseño muestra bolsa y un control de filtros independiente. No se incluyen porque la API entregada no ofrece cesta ni un contrato de filtros; los géneros disponibles se exponen como controles de 44 px y la rejilla pasa a una columna con ancho o texto ampliado. | Implementado; contrastado con `184:7188` y `184:7228`. |
| Servicios | Lista de servicios activos con nombre, duración, precio y acceso a la ficha; carga, vacío y reintento comparten el patrón del catálogo. | La API no contiene categoría ni disponibilidad de franjas. No se inventan categorías o huecos libres. | Implementado; captura detallada pendiente por cuota. |
| Registro | Pestañas de acceso, nombre, correo, teléfono, contraseña, aceptación obligatoria, validación visible y exploración sin cuenta. | El teléfono sigue siendo opcional porque así lo define el contrato. Recuperar contraseña y las páginas legales no tienen endpoint ni contenido aprobado. La casilla tiene rol y estado accesibles. | Implementado; contrastado con `101:3072`. |
| Perfil | Bloque de identidad con iniciales, nombre, correo y estado; debajo quedan los datos personales editables, cambio de contraseña y cierre de sesión. | No se muestran estadísticas, favoritos, pedidos, notificaciones ni tienda: el contrato de perfil no los expone. Se evita presentar cifras o acciones ficticias. | Implementado; contrastado con `75:3370`. |
| Elegir fecha | Paso propio con servicio seleccionado, horario de Madrid y fecha validada antes de continuar. | Figma representa una selección visual de calendario. La API solo acepta `AAAA-MM-DD` y no publica festivos ni disponibilidad; se mantiene un campo accesible y se rechazan fechas inválidas, pasadas y domingos. | Implementado; captura detallada pendiente por cuota. |
| Elegir hora | Paso propio con resumen de servicio y fecha, campo `HH:MM` y validación de duración y horario. | No se muestran franjas como si estuvieran libres: el único contrato disponible valida la franja al crear la reserva. | Implementado; captura detallada pendiente por cuota. |
| Confirmación | Resumen previo de servicio, fecha, inicio, fin y precio orientativo. La escritura se realiza solo al pulsar «Confirmar reserva» y el conflicto `409` permite volver a la hora. | La referencia pública, la política de cobro y la consulta de disponibilidad no existen en la API. El estado inicial real es «Pendiente». | Implementado; captura detallada pendiente por cuota. |

## 3. Comparación reproducible en Android

Preparación común:

1. Arrancar las cuatro APIs móviles con datos ficticios y la misma clave JWT.
2. Configurar `EXPO_PUBLIC_*_API_URL` según `mobile-app/.env.example`.
3. Ejecutar `npm start` desde `mobile-app/` y abrir la compilación Android.
4. Usar un emulador de 390 px de ancho o registrar sus dimensiones y escala de fuente.
5. Capturar cada pantalla completa, incluyendo las barras seguras de Android, y colocarla junto al fotograma de Figma indicado.

Recorridos:

1. **Discos:** abrir Discos, buscar un título, cambiar un género y pulsar Orden hasta «Precio». Repetir con cero coincidencias.
2. **Servicios:** abrir Servicios, comprobar la lista y una ficha; detener la API y usar «Volver a intentar» para el estado de error.
3. **Registro:** Perfil, Crear una cuenta; rellenar los campos, intentar enviar sin aceptar y después marcar la casilla.
4. **Perfil:** iniciar sesión, abrir Perfil, editar un dato y guardar; repetir con la API detenida y usar «Volver a cargar el perfil».
5. **Reserva:** desde una ficha de servicio pulsar «Elegir día y hora»; completar Fecha, Hora y Confirmación. Crear antes otra reserva solapada para reproducir el `409`, volver con «Cambiar hora» y confirmar una franja válida. Desde Próximas o Historial, abrir «Ver detalle» y comprobar servicio, fecha, horario, duración, precio, estado y notas.

Para cada captura se anotarán dispositivo o emulador, versión de Android,
densidad, escala de fuente, commit y resultado. TalkBack debe anunciar los
campos, la casilla, el paso actual, los errores y la confirmación.

## 4. Matriz de estados comprobables

| Flujo | Carga | Vacío | Error | Validación |
|---|---:|---:|---:|---:|
| Discos | Indicador y texto | Catálogo sin elementos y búsqueda sin resultados | Mensaje y reintento | Filtros y orden no envían datos inválidos |
| Servicios | Indicador y texto | «Todavía no hay servicios disponibles» | Mensaje y reintento | Solo se puede reservar un servicio devuelto por la API |
| Registro | Indicador durante escritura | No aplica | Error HTTP o de red | Campos de API y aceptación obligatoria |
| Perfil | Indicador al cargar o guardar | Reintento cuando no hay perfil válido | Sesión caducada, red y respuesta inesperada | Validación del servidor visible |
| Fecha y hora | Servicios en carga | Sin servicios disponibles | Error de catálogo o conflicto `409` | Formato, fecha real, pasado, domingo, horario y duración |
| Confirmación | Indicador durante escritura | No aplica | Conflicto o error de red sin inventar éxito | Revalidación antes de llamar a la API |

Las pruebas automatizadas cubren registro, sesión, perfil, carga de catálogos,
conflicto de franja, creación y cancelación. La prueba manual anterior confirmó
en Expo Go la persistencia de la reserva y su estado cancelado. El audio y el
recorrido continuo de TalkBack siguen pendientes en un dispositivo real.

## 5. Diferencias que debe aceptar el equipo

- Usar el calendario mensual del Figma para elegir fecha. La hora continúa como
  campo validado porque todavía no existe un contrato de disponibilidad y festivos.
- Omitir estadísticas, favoritos, compras y notificaciones del perfil hasta
  que las APIs los expongan.
- La cesta y la compra ya usan los contratos de pedidos. El alquiler se ofrece
  solo cuando el catálogo publica precio y disponibilidad; reserva una copia
  48 horas para recogida y pago en tienda, sin simular la entrega física.
- Conservar objetivos táctiles mínimos, etiquetas explícitas, adaptación a
  texto ampliado y áreas seguras aunque cambien espaciados respecto al lienzo.
- Mantener el teléfono opcional y el estado inicial de reserva «Pendiente» por
  ser los valores del contrato vigente.

## 6. Impacto del enunciado de Sprint 03

El enunciado nuevo no sustituye la issue visual: amplía el alcance a la app de
escritorio, DTOs derivados de OpenAPI, mocks, tratamiento uniforme de HTTP,
estados de interfaz, memoria técnica, demostración E2E y defensa. Ese trabajo
transversal queda trazado en `SDD/specs/006-frontend-sprint03/`. La app móvil ya
aporta mocks, validación de respuestas y los cuatro estados, pero la consulta
de franjas libres necesita un contrato nuevo. La app desktop y los entregables
finales no se consideran completados por esta revisión Android.

## 7. Seguimiento de TalkBack en Android físico

La issue #34 pide completar el audio y el recorrido continuo que solo se habían
comprobado parcialmente en emulador. Antes de repetir la prueba se reforzaron
estos puntos:

- los estados de carga son controles accesibles con región viva y estado
  `busy`, además de texto visible;
- los errores usan anuncio asertivo y las confirmaciones anuncio cortés;
- la aceptación de términos tiene una etiqueta explícita;
- al elegir «Volver» o cerrar el diálogo de cancelación, el foco regresa al
  botón que lo abrió; después de cancelar, pasa a «Nueva reserva».

### Registro de ejecución — 3 de diciembre de 2026

| Campo | Resultado |
|---|---|
| Dispositivo | No disponible. `adb devices -l` no devolvió ningún dispositivo conectado. |
| Versión de Android | No disponible hasta conectar el teléfono. |
| Rama y base | `yangpeng_dev`; cambios locales posteriores a `c9198c1`. |
| Cuenta | Debe usarse una cuenta ficticia; no se guardan credenciales en este registro. |
| Resultado | La validación física no se da por superada. El código y las pruebas automatizadas quedan preparados, pero falta comprobar la locución real y anotar teléfono y versión. |

### Recorrido reproducible pendiente en el teléfono

1. Conectar el teléfono con depuración USB, aceptar la huella del equipo y
   registrar fabricante, modelo, `ro.build.version.release` y nivel SDK.
2. Abrir la compilación Android con TalkBack en español y una cuenta ficticia.
3. Recorrer Inicio, Discos, una ficha de disco, Servicios y una ficha de
   servicio; confirmar que cada pestaña activa, tarjeta y acción se identifica.
4. Abrir Perfil, recorrer acceso o registro y después los campos de la cuenta;
   provocar una validación y un error de red y comprobar sus locuciones.
5. Abrir Reservas, escuchar carga y vacío, crear una reserva y comprobar la
   confirmación. Abrir «Cancelar reserva», elegir «Volver» y verificar el foco;
   abrir de nuevo, cancelar y comprobar el mensaje y el foco en «Nueva reserva».
6. Hacer un barrido continuo de principio a fin sin exploración táctil. Anotar
   en la tabla siguiente el texto oído, los saltos de foco y el resultado.

| Flujo | Resultado físico | Incidencia o evidencia |
|---|---|---|
| Catálogo y fichas | Pendiente | Sin teléfono conectado. |
| Acceso, registro y perfil | Pendiente | Sin teléfono conectado. |
| Reservas y cancelación | Pendiente | Sin teléfono conectado. |
| Carga, error y confirmación | Pendiente | Sin teléfono conectado. |
| Barrido continuo | Pendiente | Sin teléfono conectado. |

Un fallo físico se registrará con pantalla, foco anterior, gesto, locución
obtenida, locución esperada y si se reproduce tras reiniciar TalkBack.
