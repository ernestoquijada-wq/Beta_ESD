# 5. Guía de Flujo Git, Ramas y Checklist Pre-Push

> [!IMPORTANT]
> El repositorio oficial está publicado en `https://github.com/ernestoquijada-wq/Beta_ESD.git` con 3 ramas principales:
> - **`main`** — Línea oficial **100% Local & Cloud-Native** (`v3.1.0+`).
> - **`staging`** — Entorno de integración y QA sincronizado con `main`.
> - **`legacy/gas-edition`** *(+ tag `v1.0-gas-beta`)* — Congelado histórico de la edición Google Apps Script.

---

## 5.1 Checklist de Seguridad Pre-Push (Obligatorio)

Antes de ejecutar `git commit` o `git push`, confirma con `git status` que **NINGUNO** de los siguientes archivos aparezca listado:

- [ ] `.env`, `frontend-react/.env`, `landing-site/.env` (solo deben subir los archivos `*.env.example`).
- [ ] `node_modules/`, `frontend-react/node_modules/`, `landing-site/node_modules/`.
- [ ] `dist/`, `build/`, archivos `.key`, `.pem` o credenciales privadas.
- [ ] Secretos en código fuente (API keys LLM, secretos HMAC/JWT o URLs internas con tokens).

---

## 5.2 Flujo Diario Recomendado y Verificación Pre-Push

```powershell
# 1. Validar que todos los gates de calidad estén en verde
npm run typecheck:core
npm run typecheck:frontend
npm run typecheck:landing
npm test
npm run audit:ub
npm run test:mutate

# 2. Verificar higiene del árbol de trabajo
git status -sb

# 3. Registrar commit atómico y descriptivo
git add <archivos>
git commit -m "feat(modulo): descripcion clara del cambio"

# 4. Subir a GitHub (main y/o rama de feature)
git push origin main
```

---

## 5.3 Cómo Sincronizar `staging` o Consultar `legacy/gas-edition`

```bash
# Sincronizar staging (fast-forward desde main)
git checkout staging
git merge --ff-only main
git push origin staging
git checkout main

# Consultar la versión congelada de Google Apps Script
git fetch origin
git checkout legacy/gas-edition   # o: git checkout v1.0-gas-beta
```

---

## 5.4 Verificación Rápida para Nuevos Integrantes

```powershell
git clone https://github.com/ernestoquijada-wq/Beta_ESD.git esd-control-saas
cd esd-control-saas
npm run install:frontend
npm run install:landing
npm test
.\scripts\start-cloud-local.cmd
```
