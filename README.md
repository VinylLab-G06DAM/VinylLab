# VinylLab

Repositorio de VinylLab — a FastAPI-based API for managing vinyl records.

## Setup Guide: Python Virtual Environment & Dependencies

Using a virtual environment (`venv`) isolates project dependencies from your global Python installation and avoids version conflicts.

### 1. Prerequisites

Make sure Python 3 is installed:

```bash
python3 --version
```

*(On Windows, you can also use `python --version` or `py --version`.)*

### 2. Create a Virtual Environment

Run this command from the project root directory (`VinylLab`):

- **Linux / macOS:**
  ```bash
  python3 -m venv .venv
  ```
- **Windows:**
  ```bash
  python -m venv .venv
  ```

> `.venv` is listed in `.gitignore`, so it will not be committed to Git.

### 3. Activate the Virtual Environment

- **Linux / macOS (bash/zsh):**
  ```bash
  source .venv/bin/activate
  ```
- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
  *(If PowerShell blocks script execution, run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` once.)*
- **Windows (Command Prompt / CMD):**
  ```cmd
  .venv\Scripts\activate.bat
  ```

Once activated, your terminal prompt will show `(.venv)` at the beginning. You can verify you are using the virtual environment's Python with:

```bash
which python   # Linux / macOS
where python   # Windows
```

### 4. Upgrade `pip` and Install Requirements

With the virtual environment activated, upgrade `pip` and install the packages from `requirements.txt`:

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 5. Run the Application

No hay una aplicación `main:app` única: cada dominio es una aplicación FastAPI
independiente en `movil/` (app Android) o `desktop/` (administración). Por
ejemplo, la API móvil del catálogo de vinilos:

```bash
python -m uvicorn movil.vinyl_movil_api:app --host 127.0.0.1 --port 8000 --reload
```

Then open in your browser:
- API root: http://127.0.0.1:8000/
- Interactive API docs (Swagger UI): http://127.0.0.1:8000/docs

Para el flujo completo de la app Android (las cinco APIs móviles, sus puertos
8000–8004, variables de entorno y Expo), sigue
[mobile-app/README.md](mobile-app/README.md).

Para preparar y arrancar desde cero un emulador o teléfono USB, PostgreSQL, las
cinco APIs y Expo con un único comando, sigue
[docs/android-startup.md](docs/android-startup.md).

La fase de pedidos usa PostgreSQL y aplicaciones FastAPI separadas para móvil
y administración. Consulta [docs/orders-api.md](docs/orders-api.md) para crear
el esquema, migrar y verificar los datos actuales, arrancar las APIs y consumir
sus contratos.

### 6. Run the Tests

From the project root, with the virtual environment activated:

```bash
python -m pytest
```

Las pruebas históricas usan JSON temporal, por lo que `ddbb/` no se modifica.
Las pruebas transaccionales de pedidos requieren una base PostgreSQL desechable:

```powershell
$env:VINYLLAB_TEST_DATABASE_URL = "postgresql://postgres:password@127.0.0.1:5432/vinyllab_test"
python -m pytest
```

La suite crea las tablas que falten y vacía las tablas de esa base; nunca se
debe apuntar `VINYLLAB_TEST_DATABASE_URL` a un entorno compartido o real.

### 7. Deactivate the Virtual Environment

When you finish working on the project, exit the virtual environment by running:

```bash
deactivate
```
