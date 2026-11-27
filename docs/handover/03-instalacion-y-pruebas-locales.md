# 3. Guía de Instalación y Pruebas Locales (Paso a Paso desde Cero)

Esta guía permite a cualquier desarrollador clonar el repositorio, instalar dependencias, ejecutar la suite automatizada de pruebas, levantar los frontends locales en Vite y desplegar un entorno aislado de Google Apps Script en modo `DEMO` sin tocar producción.

---

## 3.1 Prerrequisitos y Versiones Requeridas

| Herramienta | Versión Mínima | Uso en el Proyecto | Verificación |
|---|---|---|---|
| **Node.js** | `>= 22.0.0` (probado en `v26.13.0`) | Runner nativo `node:test`, Vite y TypeScript | `node -v` |
| **npm** | `>= 10.0.0` | Instalación de dependencias en `frontend-react/` y `landing-site/` | `npm -v` |
| **Git** | `>= 2.40` | Control de versiones | `git --version` |
| **PowerShell** | `5.1+` o `7+` (Windows) | Script de aprovisionamiento `scripts/provision-preview.ps1` | `$PSVersionTable.PSVersion` |
| **@google/clasp** | `>= 2.4.2` | Vinculación y despliegue de entornos aislados GAS | `clasp -v` |
| **Navegador** | Chrome / Edge / Firefox actual | Pruebas locales de React/Vite y WebApp GAS | — |

> [!TIP]
> **Nota para Windows con ExecutionPolicy restringida:** Si PowerShell bloquea `npm.ps1` por firma digital, utiliza `npm.cmd` (por ejemplo, `npm.cmd install`) o habilita ejecución para el usuario actual con `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

---

## 3.2 Paso 1 — Clonar el Repositorio y Configurar Variables Locales

```powershell
git clone <URL_DEL_REPOSITORIO> esd-control-saas
cd esd-control-saas

# Copiar plantillas de entorno (NUNCA editar ni commitear secretos reales)
Copy-Item .env.example .env
Copy-Item frontend-react\.env.example frontend-react\.env
Copy-Item landing-site\.env.example landing-site\.env
```

---

## 3.3 Paso 2 — Ejecutar la Suite Automatizada de Pruebas (51 Pruebas)

Antes de levantar servidores o modificar código, valida que todo el núcleo funcione en tu máquina:

```powershell
# Ejecuta las 7 suites: Core TS (19) + Frontend React Core (8) + Backend GAS en VM (24)
npm test
```

Si prefieres ejecutarlas por separado:

```powershell
npm run test:core      # AuthService, ZeroPiiPrivacyFunnel (CRAP<10), PostgresAiPipeline, B2BGateway, AgenticCopilot
npm run test:frontend  # IdentityBrokerService (Fail-Closed), Pareto CICLO, Adapter Policy, WorkspaceContextHelpers
npm run test:gas       # doPost JWT, RBAC, Multi-Tenant RLS, Kiosco, CAPA idempotente, ETL, Dashboard, Branding, IA y Locks
```

> **Resultado esperado:** `51 pass, 0 fail` en ~2 segundos. No requiere conexión a internet ni credenciales externas.

---

## 3.4 Paso 3 — Levantar los Frontends Locales (React + Vite)

### A) Landing Page Comercial (`landing-site/` — Puerto `5175`)

```powershell
cd landing-site
npm install
npm run typecheck
npm run dev
```
Abre `http://localhost:5175` en tu navegador. Edita `landing-site/.env` para apuntar los botones de *Login* y *Prueba Gratis* a tu WebApp local o Preview GAS.

### B) Workspace Enterprise React (`frontend-react/` — Puerto `5173`)

```powershell
cd frontend-react
npm install
npm run typecheck
npm run dev
```

Configura `frontend-react/.env` según el backend con el que quieras probar:
- **Modo Beta (Google Apps Script Bridge):**
  ```env
  VITE_API_PROVIDER=GAS_BRIDGE
  VITE_GAS_WEBAPP_URL=https://script.google.com/macros/s/<TU_DEPLOYMENT_DEMO>/exec
  ```
- **Modo Cloud Target (cuando exista API Gateway / Node.js local):**
  ```env
  VITE_API_PROVIDER=AWS_POSTGRES_REST
  VITE_AWS_API_BASE_URL=http://localhost:3000/v1
  ```

> [!NOTE]
> `frontend-react/` ya incluye `package.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, todos los adaptadores (`src/core/`) y módulos (`src/features/`). En la versión Beta actual, la aplicación montada en vivo corre desde `Index.html` en GAS; al iniciar el desarrollo del cutover a Cloud SPA, el primer paso en `frontend-react/` será conectar el punto de entrada `index.html` + `src/main.tsx` montando `EnterpriseRootProvider` → `EnterpriseRouter` → `EnterpriseAppShell`.

---

## 3.5 Paso 4 — Aprovisionar un Entorno Aislado en Google Apps Script (`DEMO`)

> [!CAUTION]
> **Regla de Oro:** Nunca apuntes `.clasp.json` a producción durante desarrollo. Usa siempre `scripts/provision-preview.ps1 -Mode DEMO`, que crea un proyecto GAS completamente nuevo, respalda tu `.clasp.json` original y lo restaura automáticamente en el bloque `finally`.

1. **Instala e inicia sesión en `clasp`:**
   ```powershell
   npm install -g @google/clasp
   clasp login
   ```
   Asegúrate de tener habilitada la **Google Apps Script API** en `https://script.google.com/home/usersettings`.

2. **Crea tu `.clasp.json` base local (si aún no existe):**
   ```powershell
   Copy-Item clasp.example.json .clasp.json
   ```

3. **Ejecuta el aprovisionador en modo `DEMO`:**
   ```powershell
   .\scripts\provision-preview.ps1 `
     -Mode DEMO `
     -EnvName "DEMO-DEV-LOCAL" `
     -OrgName "ACME Electronics Sandbox"
   ```

4. **Qué hace automáticamente el script:**
   - Respalda `.clasp.json` en `.clasp.prod.backup.json` (excluido por `.gitignore`).
   - Crea un proyecto Google Apps Script aislado (`clasp create --type webapp`).
   - Sube únicamente los archivos GAS definidos en `.claspignore` (`clasp push --force`).
   - Intenta ejecutar `provisionFreshEnvironment` en modo `DEMO` (genera una Google Sheet aislada con plantas, activos, auditorías y tickets de ejemplo).
   - Publica una WebApp Preview (`clasp deploy`) y guarda el manifiesto local en `previews/DEMO-DEV-LOCAL.env.json` (también ignorado por Git).
   - Restaura tu `.clasp.json` original al finalizar.

5. **Si `clasp run` reporta falta de proyecto GCP vinculado (normal en cuentas estándar):**
   - Abre la URL `https://script.google.com/d/<NUEVO_SCRIPT_ID>/edit` impresa en consola.
   - Selecciona la función `provisionDemoSandbox` en la barra superior y haz clic en **Ejecutar** una sola vez.
   - Copia la URL `/exec` de **Implementar → Administrar implementaciones** y pégala en `frontend-react/.env` (`VITE_GAS_WEBAPP_URL`) o `landing-site/.env`.
