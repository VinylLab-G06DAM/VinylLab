# Feature Spec: Aplicación móvil y pedidos

- **ID:** 005-mobile-app
- **Estado:** In Progress
- **Revisión:** spec y plan aprobados por el usuario; diseño provisional pendiente de contraste detallado.
- **Creada:** 2026-11-30
- **Clientes afectados:** Android / API compartida
- **Issue:** [#30](https://github.com/VinylLab-G06DAM/VinylLab/issues/30)

## 1. Contexto y objetivo

Crear una aplicación Android para que los clientes consulten el catálogo,
gestionen sus reservas y compren vinilos. La interfaz tomará como referencia
la página 2 del [Figma de VinylLab](https://www.figma.com/design/w4pDWJzOAFTZbUZoLuRzCV/VinylLab?node-id=0-1).
La captura facilitada muestra la composición general, pero no permite leer
todos los textos ni comprobar todos los detalles visuales.

Esta feature amplía el alcance anterior de compras de la spec 002, que
permanecerá vigente hasta que este cambio se apruebe.

## 2. Historias de usuario

- **HU-1:** Como cliente, quiero registrarme e iniciar sesión para gestionar mi cuenta.
- **HU-2:** Como cliente, quiero explorar vinilos y servicios y consultar sus detalles.
- **HU-3:** Como cliente, quiero crear, consultar y cancelar mis reservas.
- **HU-4:** Como cliente, quiero comprar vinilos y consultar mis pedidos.
- **HU-5:** Como cliente, quiero elegir entre recogida o envío nacional y entre pago en tienda u online.
- **HU-6:** Como cliente, quiero reservar el alquiler de un vinilo y consultar o cancelar la recogida pendiente.

## 3. Requisitos funcionales

La primera entrega para revisión cubre la cuenta, los catálogos y las reservas
con las APIs móviles. Los pedidos y pagos mantienen sus criterios separados en
esta spec. La navegación parte de Inicio y ofrece Servicios, Discos, Reservas
y Perfil. Reservas distingue las activas futuras del historial y conserva el
servicio elegido si el cliente debe iniciar sesión. Una sesión rechazada por
caducidad o revocación solicita volver a entrar.

- **RF-1:** La app DEBE ofrecer registro, inicio y cierre de sesión, consulta y edición del perfil y cambio de contraseña.
- **RF-2:** La app DEBE mostrar los vinilos y servicios activos y sus detalles.
- **RF-3:** El cliente autenticado DEBE poder crear, consultar y cancelar sus propias reservas, y abrir un detalle con servicio, fecha, horario, duración, precio orientativo, estado y notas.
- **RF-4:** El cliente DEBE poder añadir vinilos a una cesta, modificar cantidades y confirmar un pedido.
- **RF-5:** El pedido DEBE permitir recogida en tienda o envío a España; para recogida se puede pagar en tienda o por internet, y para envío el pago es online.
- **RF-6:** El cliente autenticado DEBE poder consultar sus propios pedidos y cancelar los que sean cancelables según las reglas aprobadas.
- **RF-7:** La interfaz DEBE adaptarse al Figma y mostrar estados de carga, vacío y error, incluidos errores de validación y conflictos.
- **RF-8:** Los datos personales, reservas y pedidos DEBEN estar protegidos contra accesos no autorizados.
- **RF-9:** Desde la ficha de un vinilo alquilable, el cliente autenticado DEBE poder reservar una copia, consultar sus alquileres y cancelar una recogida pendiente.

## 4. Reglas de negocio

- **RN-1:** Se mantienen las reglas de cuentas de 001 y de reservas de 004. La identidad del cliente para operaciones personales debe derivarse de su sesión autenticada.
- **RN-2:** Un vinilo activo sin existencias sigue visible como agotado; no puede comprarse si no tiene stock informado o suficiente.
- **RN-3:** Al confirmar un pedido se descuenta su stock. Al cancelar un pedido se devuelve el stock descontado, una sola vez.
- **RN-4:** El envío a España cuesta 5 EUR por pedido. El importe de los productos y el envío se calculan y validan en el servidor.
- **RN-5:** El pago en tienda y el pago online son opciones de pago distintas; un pedido no debe figurar como pagado online antes de la confirmación verificable de la pasarela.
- **RN-6:** Una confirmación repetida o solicitudes simultáneas no deben duplicar pedidos, cobros o descuentos de stock ni permitir stock negativo.
- **RN-7:** La aplicación y la API no deben almacenar datos de tarjeta; el pago se delegará a la pasarela elegida.
- **RN-8:** El stock de un pago online pendiente se reserva durante 60 minutos. Si el pago caduca, se libera; un pago confirmado después de la caducidad no reactiva el pedido y se reembolsa.
- **RN-9:** Antes de la entrega se puede cancelar un pedido pagado; el sistema debe tramitar el reembolso online sin confundir su solicitud con un reembolso confirmado.
- **RN-10:** La administración debe autenticarse con una cuenta de administrador, contraseña y sesión JWT.
- **RN-11:** El estado de preparación es independiente del estado de pago: un pedido de recogida puede prepararse antes de cobrarse en tienda. Un pedido solo se entrega después del pago.
- **RN-12:** El envío requiere nombre, dirección, código postal, población, provincia y teléfono.
- **RN-13:** Una reserva de alquiler inmoviliza una copia durante 48 horas, usa el precio y la duración fijados por el servidor y solo se puede recoger y pagar en tienda.
- **RN-14:** Crear o cancelar repetidamente un alquiler no debe descontar ni restituir stock más de una vez. Al caducar la recogida, la copia vuelve a estar disponible una sola vez.

## 5. Entidades clave

| Entidad | Atributos relevantes | Notas |
|---------|----------------------|-------|
| Cesta | vinilos y cantidades | Su persistencia está pendiente de definir. |
| Pedido | cliente, líneas, totales, entrega, pago, estado | Los precios se fijan en el servidor. |
| Línea de pedido | vinilo, cantidad, precio unitario | Conserva los datos necesarios para el historial. |
| Pago | pedido, proveedor, estado, referencia | Sin datos de tarjeta. |
| Alquiler | cliente, vinilo, precio, duración, estado, límite de recogida | El precio queda fijado al reservar; la devolución se confirma al recoger en tienda. |

## 6. Criterios de aceptación

- [x] **CA-1:** Un cliente puede registrarse, iniciar sesión, cerrar sesión, consultar y editar su perfil y cambiar su contraseña.
- [x] **CA-2:** Un usuario sin sesión válida no puede acceder a datos personales; un cliente no puede consultar ni modificar los de otro.
- [x] **CA-3:** El catálogo muestra solo elementos activos, permite ver detalles y señala los vinilos sin stock como agotados.
- [x] **CA-4:** Un cliente puede crear y consultar sus reservas, abrir sus datos completos y cancelar las permitidas; los errores y conflictos se muestran claramente.
- [x] **CA-5:** La cesta permite añadir y quitar productos y modificar cantidades; impide confirmar cantidades inválidas o sin stock.
- [x] **CA-6:** Un pedido de recogida o envío nacional muestra los importes correctos, incluidos 5 EUR por envío nacional.
- [x] **CA-7:** Confirmar un pedido válido descuenta stock; cancelarlo lo restituye una sola vez.
- [x] **CA-8:** Las confirmaciones repetidas o simultáneas no duplican pedidos, cobros ni descuentos y no generan stock negativo.
- [x] **CA-9:** El pago en tienda y el pago online reflejan su estado real; el online solo se marca pagado tras la confirmación verificable de la pasarela.
- [x] **CA-10:** El cliente puede consultar únicamente sus pedidos y cancelar los permitidos.
- [ ] **CA-11:** Las pantallas acordadas se comprueban frente al Figma y se documentan las diferencias aprobadas.
- [ ] **CA-12:** Los flujos principales tienen pruebas y existe documentación para ejecutar la aplicación y sus dependencias.
- [x] **CA-13:** Un pedido de recogida con pago en tienda puede prepararse antes del cobro; no se marca entregado hasta que esté pagado.
- [x] **CA-14:** Un pago online pendiente caduca a los 60 minutos y libera stock; un pago tardío se reembolsa sin reactivar el pedido.
- [ ] **CA-15:** La administración requiere credenciales propias y sus endpoints rechazan sesiones de clientes.
- [x] **CA-16:** Un cliente puede elegir alquiler en una ficha compatible, reservar una copia durante 48 horas y consultar o cancelar únicamente sus alquileres; reintentos, cancelación y caducidad mantienen el stock consistente.
- [x] **CA-17:** La fecha de una reserva de servicio se elige en un calendario mensual accesible que impide fechas pasadas y domingos.

## 7. Casos límite y errores

- Sesión caducada o revocada, conexión fallida y respuestas inválidas.
- Producto desactivado o stock/precio modificado entre la cesta y la confirmación.
- Reintentos, cancelaciones repetidas, pago fallido o tardío y notificaciones duplicadas de la pasarela.
- Alquiler no disponible, copia sin stock, reserva repetida y recogida caducada.
- Las APIs desktop actuales también acceden a datos compartidos; proteger solo las rutas móviles no basta para garantizar privacidad.

## 8. Fuera de alcance

- iOS y la interfaz de administración de escritorio.
- Envíos internacionales, salvo que se acuerden posteriormente.

## 9. Preguntas abiertas

- [x] Integrar Stripe; la reserva del stock para el pago online dura 60 minutos y un pago tardío se reembolsa.
- [x] Separar estados de pedido y pago; permitir preparar un pedido antes del cobro en tienda.
- [x] Envíos solo a España; recoger nombre, dirección, código postal, población, provincia y teléfono.
- [x] Proteger las APIs desktop mediante una cuenta de administrador con contraseña y JWT.
- [x] Continuar provisionalmente con la captura general y revisar después la fidelidad al Figma.
- [x] Aprobar esta spec y su plan antes de implementar.
