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
.\.venv\Scripts\python.exe scripts/migrate_purchases.py --apply
.\.venv\Scripts\python.exe scripts/migrate_purchases.py
```

La primera ejecución inserta o actualiza por ID los usuarios y vinilos de
`ddbb/`, ajusta sus secuencias y verifica todos los campos. La segunda es de
solo lectura y demuestra, antes de abrir compras, que PostgreSQL coincide con el
origen. Una diferencia devuelve código de salida distinto de cero. No se
eliminan registros adicionales de PostgreSQL. `--apply` se bloquea en cuanto
existe un pedido, para no restablecer por accidente el stock ya descontado;
después de abrir compras el stock PostgreSQL es la fuente de verdad y no debe
compararse de nuevo con el JSON original.

No se debe habilitar la compra si la verificación falla. La URL de base de datos,
`VINYLLAB_JWT_SECRET` y las credenciales administrativas son configuración del
servidor y nunca variables `EXPO_PUBLIC_*` ni contenido de la app Android.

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
si el pago no es `PAID`. Los pagos online no se pueden marcar manualmente:
quedan pendientes para la integración verificable de la pasarela de T023.

## Errores

| Código | Situación |
|---|---|
| `401` | Falta JWT, es inválido, ha caducado o tiene el rol incorrecto. |
| `404` | No existe un vinilo o el pedido no pertenece al cliente. |
| `409` | Stock insuficiente, vinilo inactivo, clave reutilizada con otro cuerpo, pedido entregado o transición de estado inválida. |
| `422` | Cantidad fuera de `1..99`, vinilo duplicado, cesta vacía, dirección incompleta o combinación de entrega/pago inválida. |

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
- Las pruebas usan conexiones PostgreSQL independientes y carreras con varios
  hilos; no sustituyen la transacción por un mock.
