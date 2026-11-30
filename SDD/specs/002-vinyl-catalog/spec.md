# Feature Spec: Catálogo de Vinilos

- **ID:** 002-vinyl-catalog
- **Responsable:** Victor
- **Estado:** In Progress
- **Clientes afectados:** Móvil (consulta) / Desktop (administración)

## 1. Contexto y objetivo
Los clientes quieren explorar los vinilos disponibles en VinylLab, y el administrador necesita mantener el catálogo actualizado.

## 2. Historias de usuario
- **HU-1** — Como usuario, quiero ver la lista de vinilos disponibles.
- **HU-2** — Como usuario, quiero ver el detalle de un vinilo.
- **HU-3** — Como administrador, quiero crear, modificar, desactivar y eliminar vinilos.

## 3. Requisitos funcionales
- **RF-1:** El sistema DEBE listar los vinilos (móvil: solo activos; desktop: todos).
- **RF-2:** El sistema DEBE devolver el detalle de un vinilo por ID.
- **RF-3:** El administrador DEBE poder crear, actualizar y eliminar vinilos.
- **RF-4:** El administrador DEBE poder desactivar un vinilo sin borrarlo.
- **RF-5:** Un vinilo DEBE poder incluir, de forma opcional, `genre`, `release_year`, `cover_url`, `stock`, `description` y `label`. Estos campos DEBEN devolverse tanto en móvil como en desktop.

## 4. Reglas de negocio
- **RN-1:** El ID es único y lo asigna el sistema.
- **RN-2:** El precio es mayor o igual que 0.
- **RN-3:** `name` y `author` son obligatorios y no vacíos.
- **RN-4:** Los campos de RF-5 son opcionales: `stock` vale `0` por defecto y el resto `null`.
- **RN-5:** `stock` es un entero ≥ 0. Un vinilo con `stock = 0` **sigue apareciendo** en el listado móvil (la app lo muestra como "agotado"); solo `is_active` controla la visibilidad.
- **RN-6:** `release_year`, si se indica, está entre 1948 (primer LP) y el año actual.
- **RN-7:** `cover_url`, si se indica, empieza por `http://` o `https://`.
- **RN-8:** `genre` y `label` tienen como máximo 100 caracteres; `description`, 2000.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Vinyl | id, name, author, price, is_active, genre?, release_year?, cover_url?, stock, description?, label? | `?` = opcional (RF-5) |

## 6. Criterios de aceptación
- [ ] **CA-1:** Listado móvil → `200` solo con vinilos activos.
- [ ] **CA-2:** Detalle de ID existente → `200`; inexistente → `404`.
- [ ] **CA-3:** Crear vinilo válido (body JSON) → `201` con ID asignado.
- [ ] **CA-4:** Precio negativo o campos vacíos → `422`.
- [ ] **CA-5:** Actualizar/eliminar ID inexistente → `404`.
- [ ] **CA-6:** Desactivar vinilo → deja de aparecer en el listado móvil.
- [ ] **CA-7:** Crear un vinilo solo con `name`, `author` y `price` → `201` con `stock = 0` y los demás campos de RF-5 a `null`.
- [ ] **CA-8:** `stock` negativo, `release_year` fuera de rango o `cover_url` sin `http(s)://` → `422`.
- [ ] **CA-9:** Un vinilo activo con `stock = 0` aparece en el listado móvil con `stock: 0`.

## 7. Casos límite y errores
- Fichero de datos vacío o inexistente → lista vacía, no error 500.
- IDs duplicados en el fichero → error controlado.
- Registros antiguos sin los campos de RF-5 → se leen con los valores por defecto de RN-4.

## 8. Fuera de alcance
- Compra/pago de vinilos, carrito, imágenes subidas por el usuario.
- Descontar stock automáticamente (no hay ventas en esta fase).
- Catálogos normalizados de géneros o sellos (son texto libre).

## 9. Preguntas abiertas
- [x] RF-5 → `genre`, `release_year`, `cover_url`, `stock`, `description`, `label`, todos opcionales; `stock = 0` se sigue mostrando en móvil.
