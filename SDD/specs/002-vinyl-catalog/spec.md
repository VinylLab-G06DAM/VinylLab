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
- **RF-5:** [NEEDS CLARIFICATION: ¿se necesitan campos de stock, género, año o portada?]

## 4. Reglas de negocio
- **RN-1:** El ID es único y lo asigna el sistema.
- **RN-2:** El precio es mayor o igual que 0.
- **RN-3:** `name` y `author` son obligatorios y no vacíos.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Vinyl | id, name, author, price, is_active | Ampliable según RF-5 |

## 6. Criterios de aceptación
- [ ] **CA-1:** Listado móvil → `200` solo con vinilos activos.
- [ ] **CA-2:** Detalle de ID existente → `200`; inexistente → `404`.
- [ ] **CA-3:** Crear vinilo válido (body JSON) → `201` con ID asignado.
- [ ] **CA-4:** Precio negativo o campos vacíos → `422`.
- [ ] **CA-5:** Actualizar/eliminar ID inexistente → `404`.
- [ ] **CA-6:** Desactivar vinilo → deja de aparecer en el listado móvil.

## 7. Casos límite y errores
- Fichero de datos vacío o inexistente → lista vacía, no error 500.
- IDs duplicados en el fichero → error controlado.

## 8. Fuera de alcance
- Compra/pago de vinilos, carrito, imágenes subidas por el usuario.

## 9. Preguntas abiertas
- [ ] RF-5 (campos adicionales).
