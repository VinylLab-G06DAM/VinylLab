# Pedidos y stock transaccional

Implementación de la fase de compras de la spec 005 y de la issue #36. Los
pedidos, sus líneas y el stock que se puede vender usan PostgreSQL. Las cuentas
y el catálogo del prototipo siguen disponibles en JSON; la migración copia sus
registros actuales y, al confirmar, la API sincroniza también cualquier cuenta
registrada después de esa migración.

## Configuración y migración

Se necesita PostgreSQL 10 o posterior y una URL privada del servidor:

```powershell
$env:VINYLLAB_DATABASE_URL = Read-Host "URL PostgreSQL"
psql $env:VINYLLAB_DATABASE_URL -v ON_ERROR_STOP=1 -f sql/ddl/01_users.sql
psql $env:VINYLLAB_DATABASE_URL -v ON_ERROR_STOP=1 -f sql/ddl/02_vinyls.sql
psql $env:VINYLLAB_DATABASE_URL -v ON_ERROR_STOP=1 -f sql/ddl/05_orders.sql
psql $env:VINYLLAB_DATABASE_URL -v ON_ERROR_STOP=1 -f sql/ddl/06_stripe_payments.sql
psql $env:VINYLLAB_DATABASE_URL -v ON_ERROR_STOP=1 -f sql/ddl/07_rentals.sql
.\.venv\Scripts\python.exe scripts/migrate_purchases.py --apply
.\.venv\Scripts\python.exe scripts/migrate_purchases.py
```

La primera ejecución inserta o actualiza por ID los usuarios y vinilos de
`ddbb/`, ajusta sus secuencias y verifica todos los campos. La segunda es de
solo lectura y demuestra, antes de abrir compras, que PostgreSQL coincide con el
origen. Una diferencia devuelve código de salida distinto de cero. No se
eliminan registros adicionales de PostgreSQL. `--apply` se bloquea en cuanto
existe un pedido o alquiler, para no restablecer por accidente el stock ya descontado;
después de abrir compras el stock PostgreSQL es la fuente de verdad y no debe
compararse de nuevo con el JSON original.

No se debe habilitar la compra si la verificación falla. La URL de base de datos,
`VINYLLAB_JWT_SECRET`, la clave secreta de Stripe y el secreto del webhook son
configuración del servidor y nunca variables `EXPO_PUBLIC_*` ni contenido de la
app Android.

## Stripe en modo de pruebas

La fase T023 rechaza deliberadamente claves live. Configurar en el servidor:

```powershell
$env:VINYLLAB_STRIPE_SECRET_KEY = Read-Host "sk_test_..."
$env:VINYLLAB_STRIPE_PUBLISHABLE_KEY = "pk_test_..."
$env:VINYLLAB_STRIPE_WEBHOOK_SECRET = Read-Host "whsec_..."
```

Solo la clave publicable llega a Android, junto al `client_secret` efímero del
PaymentIntent. La app recoge la tarjeta mediante el SDK de Stripe y la envía
directamente a Stripe. Ni la petición de pedido, ni la API ni las tablas de
VinylLab aceptan o guardan número, CVC o caducidad de tarjeta.

Registrar como destino de eventos de prueba la URL HTTPS
`/payments/stripe/webhook` y seleccionar `payment_intent.succeeded`,
`refund.created` y `refund.updated`. El endpoint lee el cuerpo sin modificar y
verifica `Stripe-Signature` con su `whsec_`; un callback de Android jamás marca
un pedido como pagado. También comprueba pedido, importe, moneda EUR y modo test.

## Arranque

La API móvil usa JWT de cliente y la administrativa el JWT de administrador ya
documentado. Ambas necesitan la misma URL PostgreSQL:

```powershell
.\.venv\Scripts\python.exe -m uvicorn movil.order_movil_api:app --host 127.0.0.1 --port 8004
```

```powershell
.\.venv\Scripts\python.exe -m uvicorn desktop.order_desktop_api:app --host 127.0.0.1 --port 9004
```

## Contrato móvil

Todas las rutas requieren `Authorization: Bearer <JWT de cliente>`. La identidad
se obtiene del token: el cuerpo nunca elige `client_id`.

| Método y ruta | Resultado |
|---|---|
| `POST /orders` | Confirma de forma atómica y devuelve `201`; un reintento idéntico devuelve el mismo pedido con `200`. |
| `GET /orders` | Lista únicamente los pedidos del cliente autenticado. |
| `GET /orders/{id}` | Devuelve un pedido propio; un ID ajeno responde como no encontrado. |
| `POST /orders/{id}/cancel` | Cancela un pedido propio no entregado y restituye el stock una sola vez. |
| `POST /orders/{id}/payment-session` | Para un pedido `ONLINE`, crea o recupera un PaymentIntent de test y devuelve `publishable_key`, `client_secret` y `expires_at`. |
| `POST /rentals` | Reserva una copia durante 48 horas; un reintento idéntico devuelve el mismo alquiler. |
| `GET /rentals` y `GET /rentals/{id}` | Consulta únicamente alquileres del cliente autenticado. |
| `POST /rentals/{id}/cancel` | Cancela una recogida pendiente y restituye la copia una sola vez. |

`POST /payments/stripe/webhook` es la única ruta pública de este contrato: no
usa JWT porque la autentica la firma de Stripe. Rechaza firmas inválidas y
eventos live con `400`.

Ejemplo de recogida y pago en tienda:

```json
{
  "idempotency_key": "checkout-7f833c1a",
  "items": [
    {"vinyl_id": 1, "quantity": 2}
  ],
  "delivery_method": "PICKUP",
  "payment_method": "IN_STORE"
}
```

Para envío, `payment_method` debe ser `ONLINE` y se añade:

```json
{
  "name": "Ana López",
  "address": "Calle Mayor 1",
  "postal_code": "28001",
  "city": "Madrid",
  "province": "Madrid",
  "phone": "600000000",
  "country": "ES"
}
```

como `shipping_address`. El servidor ignora cualquier precio calculado por el
cliente: bloquea los vinilos, valida que estén activos y tengan existencias,
toma su precio vigente y calcula `line_total`, `subtotal`, `shipping_cost` y
`total`. El envío nacional cuesta exactamente `5.00`; la recogida, `0.00`.
Los importes JSON son números con dos decimales y PostgreSQL los guarda como
`NUMERIC`.

`idempotency_key` tiene entre 8 y 128 caracteres y se genera una vez por intento
de checkout. Repetir clave y cuerpo devuelve el pedido original. Reutilizar la
clave con otro cuerpo devuelve `409`.

## Estados administrativos

Los estados de preparación y pago son columnas independientes:

- preparación: `PENDING`, `PREPARING`, `READY`, `DELIVERED`, `CANCELLED`;
- pago: `PENDING`, `PAID`, `REFUND_PENDING`, `REFUNDED`, `CANCELLED`.

La API administrativa ofrece:

| Método y ruta | Uso |
|---|---|
| `GET /orders` y `GET /orders/{id}` | Consulta operativa protegida por JWT de administrador. |
| `PUT /orders/{id}/fulfillment` | Avanza a `PREPARING`, `READY` o `DELIVERED`. |
| `PUT /orders/{id}/payment` | Registra `PAID` o `REFUNDED` para pagos en tienda. |

Un pedido de recogida puede pasar a `PREPARING` y `READY` mientras el pago siga
`PENDING`. Tanto la API como una restricción de PostgreSQL impiden `DELIVERED`
si el pago no es `PAID`. Los pagos online no se pueden marcar manualmente.
Permanecen `PENDING` hasta un evento firmado `payment_intent.succeeded`; entonces
pasan a `PAID`. Los pagos en tienda conservan el flujo administrativo manual e
independiente de preparación.

## Caducidad y reembolsos

Un pedido online reserva stock hasta `payment_expires_at`, exactamente 60
minutos desde su creación. La caducidad pone preparación y pago en `CANCELLED`
y devuelve cada línea al stock una sola vez. Las lecturas de pedidos ejecutan
la comprobación oportunista, pero el entorno debe ejecutar cada minuto el job:

```powershell
.\.venv\Scripts\python.exe scripts/expire_online_orders.py
```

Si un `payment_intent.succeeded` firmado llega después del límite, el pedido no
se reactiva: permanece `CANCELLED`, cambia el pago a `REFUND_PENDING` y solicita
la devolución. La devolución usa una clave Stripe fija por pedido, por lo que
reintentar el webhook o la cancelación no crea otra. `REFUND_PENDING` indica que
la devolución está requerida; `refund_requested_at` confirma que Stripe aceptó
la solicitud. Solo un evento firmado `refund.created` o `refund.updated` con
estado `succeeded` la convierte en `REFUNDED`.

`stripe_events` conserva únicamente ID, tipo, ID del objeto y marcas de tiempo.
Su clave primaria descarta notificaciones repetidas sin almacenar el payload ni
datos del medio de pago.

### Prueba reproducible

1. Aplicar `01`, `02`, `05` y `06`; arrancar PostgreSQL y la API móvil con las
   tres variables Stripe de test.
2. Ejecutar `stripe listen --forward-to localhost:8004/payments/stripe/webhook`
   y copiar su `whsec_` a `VINYLLAB_STRIPE_WEBHOOK_SECRET`.
3. Crear un pedido `IN_STORE`: puede prepararse en `PENDING`, se marca `PAID`
   por la API administrativa y solo entonces puede entregarse.
4. Crear un pedido `ONLINE`, abrir `payment-session` y confirmar en Android con
   una tarjeta de prueba de Stripe. Comprobar que solo pasa a `PAID` al llegar
   el webhook.
5. Para la caducidad, adelantar el reloj de prueba o fijar
   `payment_expires_at` en el pasado y ejecutar el job. Enviar después el evento
   de éxito: debe quedar `REFUND_PENDING`, conservar el pedido cancelado y pasar
   a `REFUNDED` únicamente tras el evento de devolución.

## Alquiler en tienda

Un vinilo con `rental_available=true`, `rental_price` informado y stock puede
reservarse desde su ficha. El cuerpo solo acepta `vinyl_id` e
`idempotency_key`; la API toma del catálogo el nombre, precio y duración y
descuenta una unidad en la misma transacción. El cliente no puede mantener dos
reservas activas del mismo disco.

El estado inicial es `RESERVED` y `hold_expires_at` fija 48 horas para recoger
y pagar en tienda. `CANCELLED` y `EXPIRED` son terminales y ambos registran
`stock_restored_at`; repetir la cancelación o la caducidad no suma otra unidad.
La duración habitual es siete días. La fecha real de devolución se confirma al
recoger el ejemplar y queda fuera de la operación móvil de reserva.

Además de la comprobación oportunista en las lecturas y escrituras de alquiler,
el servidor debe ejecutar cada minuto:

```powershell
.\.venv\Scripts\python.exe scripts/expire_rentals.py
```

## Errores

| Código | Situación |
|---|---|
| `401` | Falta JWT, es inválido, ha caducado o tiene el rol incorrecto. |
| `404` | No existe un vinilo, pedido o alquiler, o no pertenece al cliente. |
| `409` | Stock insuficiente, vinilo inactivo/no alquilable, alquiler ya reservado, clave reutilizada con otro cuerpo, pedido entregado o transición de estado inválida. |
| `422` | Cantidad fuera de `1..99`, vinilo duplicado, cesta vacía, dirección incompleta o combinación de entrega/pago inválida. |
| `503` | Stripe no está configurado o una operación del proveedor no pudo completarse; se puede reintentar con seguridad. |

El detalle `Insufficient stock` incluye `vinyl_id` y `available`. La app debe
conservar la cesta, actualizar el catálogo y permitir corregir la cantidad; no
debe reintentar con una nueva clave después de una respuesta cuyo resultado sea
incierto hasta consultar `GET /orders`.

Los OpenAPI reproducibles están en `docs/openapi/movil_orders.openapi.json` y
`docs/openapi/desktop_orders.openapi.json`.

## Garantías verificadas

- `SELECT ... FOR UPDATE` serializa compras que compiten por el mismo vinilo.
- Un bloqueo transaccional por cliente y clave serializa reintentos idénticos.
- Pedido, líneas y descuento de stock se confirman o revierten juntos.
- La fila del pedido se bloquea al cancelar; `stock_restored_at` prueba que la
  restitución ocurrió y la restricción de estado impide una segunda restitución.
- Las llamadas de creación de PaymentIntent y reembolso llevan claves
  idempotentes derivadas del pedido; los webhooks se deduplican por `event_id`.
- Un pago tardío nunca borra `cancelled_at`, `payment_expired_at` ni
  `stock_restored_at`, de modo que no puede reactivar ni volver a descontar stock.
- Las reservas de alquiler bloquean la fila del vinilo; caducidad y cancelación
  bloquean el alquiler antes de restituir stock y son seguras ante reintentos.
- Las pruebas usan conexiones PostgreSQL independientes y carreras con varios
  hilos; no sustituyen la transacción por un mock.
