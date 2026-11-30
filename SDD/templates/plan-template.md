# Plan técnico: [NOMBRE DE LA FEATURE]

- **Spec:** [spec.md](./spec.md)
- **Responsable:** [nombre]
- **Estado:** Draft

## 1. Resumen
[Cómo se va a implementar la spec en una o dos frases.]

## 2. Contexto técnico
- **Lenguaje / framework:** Python 3 + FastAPI + Pydantic v2
- **Persistencia:** `ddbb/*.json` (fase actual) → PostgreSQL (fase futura)
- **Tests:** pytest + `fastapi.testclient`

## 3. Constitution Check
- [ ] I. Existe spec aprobada
- [ ] II. Lógica compartida en `models/`, routers finos
- [ ] III. Una entidad por archivo
- [ ] IV. Acceso a datos solo vía funciones de `models/`
- [ ] V. Convenciones HTTP/JSON y códigos de estado
- [ ] VI. Sin datos sensibles expuestos
- [ ] VII. (si aplica) Regla de solape de reservas
- [ ] VIII. Cada CA tiene test
- [ ] IX. Sin dependencias innecesarias

## 4. Modelo de datos
```python
class Entidad(BaseModel):
    id: int
    ...
```

## 5. Contrato de API
| Cliente | Método | Ruta | Body | Respuesta | Errores |
|---------|--------|------|------|-----------|---------|
|         |        |      |      |           |         |

## 6. Archivos afectados
- `models/...`
- `movil/...`
- `desktop/...`
- `tests/...`

## 7. Decisiones y alternativas
| Decisión | Motivo | Alternativas descartadas |
|----------|--------|--------------------------|
|          |        |                          |

## 8. Migración a PostgreSQL (borrador)
```sql
-- CREATE TABLE ...
```

## 9. Riesgos
- ...
