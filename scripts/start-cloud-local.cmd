@echo off
setlocal
set "ROOT=%~dp0.."
set "NODE_DIR=C:\Users\ernesto.quijada\Documents\Visual Studio\node-v26.13.0-win-x64"
if exist "%NODE_DIR%\node.exe" (
  set "PATH=%NODE_DIR%;%PATH%"
)

echo ============================================================================
echo  ESD CONTROL SAAS - ENTORNO LOCAL NUBE COMPLETO (SIMULACION PRODUCCION)
echo ============================================================================
echo  1. Cloud Simulator API (API Gateway + Aurora Postgres Local): http://localhost:4000
echo  2. Enterprise React App (Tenant & Control Plane + Billing) : http://localhost:5174
echo  3. Landing Comercial Publica (landing-site)               : http://localhost:5175
echo ============================================================================

start "ESD Cloud API (:4000)" cmd /k "cd /d "%ROOT%\cloud-simulator-api" && node server.mjs"
timeout /t 2 /nobreak >nul
start "ESD React App (:5174)" cmd /k "cd /d "%ROOT%\frontend-react" && npm.cmd run dev"
start "ESD Landing Site (:5175)" cmd /k "cd /d "%ROOT%\landing-site" && npm.cmd run dev"

echo.
echo Servidores iniciados en ventanas separadas.
echo Abre en tu navegador:
echo   - Web Comercial : http://localhost:5175/
echo   - App Cloud SaaS: http://localhost:5174/
echo   - Health API    : http://localhost:4000/v1/health
echo.
endlocal
