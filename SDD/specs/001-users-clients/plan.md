# Plan técnico: Usuarios y Clientes

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Qingfei
- **Estado:** In Progress

## 1. Resumen
Modelos y lógica en `models/user.py` (hash PBKDF2, unicidad de email, CRUD sobre `ddbb/users_ddbb.json`). Routers finos en `movil/user_movil_api.py` y `desktop/client_desktop_api.py`. Autenticación JWT para los endpoints móviles de usuario (RF-7) y cancelación de reservas activas al borrar un cliente (RN-4).

## 2. Contexto técnico
- FastAPI + Pydantic v2 · persistencia `ddbb/users_ddbb.json` · hash `hashlib.pbkdf2_hmac`.
- JWT con **PyJWT** (`HS256`), nueva dependencia en `requirements.txt` (justificada por RF-7, principio IX).
- Clave de firma de al menos 32 bytes en `VINYLLAB_JWT_SECRET` (nunca en el código; `.env` ya está en `.gitignore`). Caducidad: 60 minutos.

## 3. Constitution Check
- [x] II. Lógica en `models/user.py`; la cancelación de reservas vive en `models/reservation.py`
- [x] IV. Acceso a datos vía funciones del modelo
- [x] V. `401` sin token/token inválido, `403` token de otro usuario
- [x] VI. `UserPublic` sin campos sensibles; `UserRecord` solo interno; secreto JWT fuera del repositorio
- [x] IX. Única dependencia nueva: PyJWT
- [ ] VIII. Tests: CA-1, CA-2, CA-4..CA-8 cubiertos en `tests/test_users.py`; pendientes CA-3 (token), CA-9..CA-11

## 4. Modelo de datos
```python
class UserPublic(BaseModel):   id, name, email, phone?, avatar?, is_active=True
class UserRecord(UserPublic):  password_hash
class UserRegister(BaseModel): name, email, password(min 4), phone?, avatar?
class UserLogin(BaseModel):    email, password
class UserProfileUpdate:       name?, email?, phone?, avatar?
class LoginResponse(BaseModel): access_token: str, token_type: str = "bearer", expires_in: int, user: UserPublic
```

Payload del JWT: `sub`, `role`, `iat`, `exp` y una versión derivada mediante HMAC de las credenciales para invalidar tokens tras cambiar la contraseña o reutilizar un ID.

## 5. Contrato de API
| Cliente | Método | Ruta | Auth | Body | Respuesta | Errores |
|---------|--------|------|------|------|-----------|---------|
| Móvil | POST | `/users/register` | — | UserRegister | 201 UserPublic | 409, 422 |
| Móvil | POST | `/users/login` | — | UserLogin | 200 LoginResponse | 401 |
| Móvil | GET | `/users/{user_id}` | Bearer | — | 200 UserPublic | 401, 403 |
| Móvil | PUT | `/users/{user_id}` | Bearer | UserProfileUpdate | 200 UserPublic | 401, 403, 409 |
| Móvil | PUT | `/users/{user_id}/password` | Bearer | {current, new} | 200 | 401, 403 |
| Desktop | GET | `/clients` | — | — | 200 list[UserPublic] | — |
| Desktop | GET | `/clients/{client_id}` | — | — | 200 UserPublic | 404 |
| Desktop | POST | `/clients` | — | UserRegister | 201 UserPublic | 409 |
| Desktop | PUT | `/clients/{client_id}` | — | update | 200 UserPublic | 404, 409 |
| Desktop | DELETE | `/clients/{client_id}` | — | — | 200 (+ reservas activas → CANCELLED) | 404 |

Autenticación: cabecera `Authorization: Bearer <token>` mediante una dependencia FastAPI (`get_current_user`) que valida firma y caducidad, comprueba que el usuario sigue existiendo y activo, y compara `sub` con `user_id`.

## 6. Archivos afectados
- `models/user.py` — creación/validación de JWT y `get_current_user`; borrado que invoca la cancelación de reservas
- `models/reservation.py` — `cancelActiveReservationsByClient(client_id)`
- `movil/user_movil_api.py` · `desktop/client_desktop_api.py`
- `requirements.txt` — `PyJWT`
- `tests/test_users.py`

## 7. Decisiones
| Decisión | Motivo |
|----------|--------|
| PBKDF2 de la librería estándar | Seguridad sin añadir dependencias (principio IX) |
| Misma entidad para usuario y cliente | Evita duplicar datos |
| JWT HS256 con PyJWT | Login sin estado para la app móvil (RF-7); librería ligera |
| Borrar cliente cancela sus reservas activas | Libera las franjas y conserva el historial (RN-4) |
| Desktop con JWT de administrador | Ampliación aprobada en la spec 005; la sesión de cliente no sirve para administración |

## 8. Migración a PostgreSQL (borrador)
```sql
CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    phone         VARCHAR(30),
    avatar        TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    password_hash TEXT NOT NULL
);
```

Borrado de cliente (RN-4) en una sola transacción. `reservations.client_id` debe admitir `NULL` con `ON DELETE SET NULL` para conservar el historial (ver plan de 004):
```sql
BEGIN;
UPDATE reservations SET status = 'CANCELLED'
 WHERE client_id = $1 AND status IN ('PENDING', 'CONFIRMED');
DELETE FROM users WHERE id = $1;
COMMIT;
```

## 9. Riesgos
- Si `VINYLLAB_JWT_SECRET` no está definida, la API no debe arrancar con una clave por defecto insegura.
- Sin revocación de tokens, un token robado es válido hasta que caduca (mitigado con 60 min).
- Con JSON, borrar el cliente y cancelar sus reservas son dos escrituras separadas (no atómicas) hasta migrar a PostgreSQL.
