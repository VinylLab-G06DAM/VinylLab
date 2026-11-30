# Plan técnico: Usuarios y Clientes

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Qingfei
- **Estado:** In Progress

## 1. Resumen
Modelos y lógica en `models/user.py` (hash PBKDF2, unicidad de email, CRUD sobre `ddbb/users_ddbb.json`). Routers finos en `movil/user_movil_api.py` y `desktop/client_desktop_api.py`.

## 2. Contexto técnico
- FastAPI + Pydantic v2 · persistencia `ddbb/users_ddbb.json` · hash `hashlib.pbkdf2_hmac` (sin dependencias nuevas).

## 3. Constitution Check
- [x] II. Lógica en `models/user.py`
- [x] IV. Acceso a datos vía funciones del modelo
- [x] VI. `UserPublic` sin campos sensibles; `UserRecord` solo interno
- [ ] VIII. Tests pendientes

## 4. Modelo de datos
```python
class UserPublic(BaseModel):   id, name, email, phone?, avatar?, is_active=True
class UserRecord(UserPublic):  password_hash
class UserRegister(BaseModel): name, email, password(min 4), phone?, avatar?
class UserLogin(BaseModel):    email, password
class UserProfileUpdate:       name?, email?, phone?, avatar?
```

## 5. Contrato de API
| Cliente | Método | Ruta | Body | Respuesta | Errores |
|---------|--------|------|------|-----------|---------|
| Móvil | POST | `/users/register` | UserRegister | 201 UserPublic | 409, 422 |
| Móvil | POST | `/users/login` | UserLogin | 200 | 401 |
| Móvil | GET | `/users/{user_id}` | — | 200 UserPublic | 404 |
| Móvil | PUT | `/users/{user_id}` | UserProfileUpdate | 200 UserPublic | 404, 409 |
| Móvil | PUT | `/users/{user_id}/password` | {current, new} | 200 | 401, 404 |
| Desktop | GET | `/clients` | — | 200 list[UserPublic] | — |
| Desktop | GET | `/clients/{client_id}` | — | 200 UserPublic | 404 |
| Desktop | POST | `/clients` | UserRegister | 201 UserPublic | 409 |
| Desktop | PUT | `/clients/{client_id}` | update | 200 UserPublic | 404, 409 |
| Desktop | DELETE | `/clients/{client_id}` | — | 200 | 404 |

## 6. Archivos afectados
- `models/user.py` · `movil/user_movil_api.py` · `desktop/client_desktop_api.py` · `tests/test_users.py`

## 7. Decisiones
| Decisión | Motivo |
|----------|--------|
| PBKDF2 de la librería estándar | Seguridad sin añadir dependencias (principio IX) |
| Misma entidad para usuario y cliente | Evita duplicar datos |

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

## 9. Riesgos
- Sin token de sesión, los endpoints `/users/{id}` no están protegidos (ver RF-7).
