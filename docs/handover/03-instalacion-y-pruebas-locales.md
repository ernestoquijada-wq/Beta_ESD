# 3. Guía de Instalación y Pruebas Locales (100% Local & Cloud-Native)

Esta guía permite a cualquier desarrollador clonar el repositorio, instalar dependencias, ejecutar todos los gates de calidad y levantar el entorno local completo (**API REST `:4000` + App Enterprise `:5174` + Landing Comercial `:5175`**) en menos de 3 minutos.

---

## 3.1 Prerrequisitos y Versiones Requeridas

| Herramienta | Versión Mínima | Uso en el Proyecto | Verificación |
|---|---|---|---|
| **Node.js** | `>= 22.0.0` (probado en `v26.13.0`) | Runner nativo `node:test`, API REST local, Vite y TypeScript | `node -v` |
| **npm** | `>= 10.0.0` | Instalación de dependencias en `frontend-react/` y `landing-site/` | `npm -v` |
| **Git** | `>= 2.40` | Control de versiones y cambio entre `main` / `legacy/gas-edition` | `git --version` |
| **Navegador** | Chrome / Edge / Firefox actual | Pruebas locales de React/Vite, cámara/video en vivo y visor Lightbox | — |

> [!TIP]
> **Nota para Windows con ExecutionPolicy restringida:** Si PowerShell bloquea `npm.ps1` por firma digital, utiliza `npm.cmd` (por ejemplo, `npm.cmd install`) o habilita ejecución para el usuario actual con `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

---

## 3.2 Paso 1 — Clonar el Repositorio y Configurar Variables Locales

```powershell
git clone https://github.com/ernestoquijada-wq/Beta_ESD.git esd-control-saas
cd esd-control-saas

# Copiar plantillas de entorno (NUNCA commitear archivos .env con secretos reales)
Copy-Item .env.example .env
Copy-Item frontend-react\.env.example frontend-react\.env
Copy-Item landing-site\.env.example landing-site\.env

# Instalar dependencias de ambos frontends
npm run install:frontend
npm run install:landing
```

El archivo `frontend-react/.env.example` ya viene listo para desarrollo local Cloud-Native:
```env
VITE_API_PROVIDER=AWS_POSTGRES_REST
VITE_AWS_API_BASE_URL=http://localhost:4000/v1
VITE_IDENTITY_BROKER_ISSUER=http://localhost:4000/oauth2
VITE_OIDC_CLIENT_ID=esd-control-react-spa-client
VITE_OIDC_REDIRECT_URI=http://localhost:5174/auth/callback
VITE_DEFAULT_TENANT_ID=TNT-ELECTRO-01
VITE_ENABLE_LOCAL_PERSONA_SWITCHER=true
VITE_LANDING_URL=http://localhost:5175/
```

---

## 3.3 Paso 2 — Ejecutar Todos los Gates de Calidad Locales

Antes de levantar servidores o abrir un Pull Request, valida que todas las compuertas estén en verde:

```powershell
# 1. Compilación estricta TypeScript en los 3 paquetes (core, frontend, landing)
npm run typecheck:core
npm run typecheck:frontend
npm run typecheck:landing

# 2. Suite automatizada completa Cloud-Native (87 pruebas: unit1..unit12)
npm test

# 3. Auditoría ub-mode (Crapper & DRYer: exige 0 duplicados >= 0.80)
npm run audit:ub

# 4. Mutation Testing de seguridad y matemáticas críticas (exige >= 90%, actual: 100%)
npm run test:mutate

# 5. Builds productivos Vite
npm run build:frontend
npm run build:landing
```

Si prefieres ejecutar subconjuntos de pruebas:
```powershell
npm run test:core      # AuthService, ZeroPiiPrivacyFunnel, PostgresAiPipeline, B2BGateway, AgenticCopilot, Domain/Zero-any, Mutation Killers
npm run test:frontend  # IdentityBrokerService, Pareto CICLO, Adapter Policy, WorkspaceContext, Zonas/Turnos/Recurrencia, QR/Code128, Evidencia Multimedia
npm run test:cloud     # Copiloto IA local, Webhooks HMAC-SHA256 + SSRF Guard y paridad Cloud
```

---

## 3.4 Paso 3 — Levantar el Entorno Local Completo

### Opción A — Inicio Unificado en Windows (1 clic)
```powershell
.\scripts\start-cloud-local.cmd
```
Esto abre 3 terminales coordinadas:
- **API REST Local (`:4000`)** — `http://localhost:4000/v1/health`
- **Enterprise React App (`:5174`)** — `http://localhost:5174/`
- **Landing Comercial (`:5175`)** — `http://localhost:5175/`

### Opción B — Inicio Manual en 3 Terminales (Windows / macOS / Linux)
```powershell
# Terminal 1: API REST Local (simula API Gateway + Aurora PostgreSQL)
npm run dev:api

# Terminal 2: Aplicación Enterprise React + TypeScript
npm run dev:frontend

# Terminal 3: Landing Comercial Pública
npm run dev:landing
```

---

## 3.5 Consultar la Edición Histórica de Google Apps Script (Opcional)

La versión anterior de Apps Script ya no forma parte de `main`, pero permanece respaldada e intacta en GitHub:

```bash
git fetch origin
git checkout legacy/gas-edition   # Rama completa de la edición GAS
# o
git checkout v1.0-gas-beta        # Tag anotado del punto exacto congelado

# Volver a la línea oficial Local & Cloud-Native
git checkout main
```
