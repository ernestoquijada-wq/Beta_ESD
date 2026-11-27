# 5. Guía de Conexión a Git y Checklist Pre-Push

> [!IMPORTANT]
> Ejecuta estos comandos **desde la raíz del repositorio** (`ESD SALE/`) únicamente cuando estés listo para inicializar el historial local y publicar en tu repositorio remoto (GitHub, GitLab, Azure DevOps o Bitbucket).

---

## 5.1 Checklist de Seguridad Pre-Push (Obligatorio)

Antes de ejecutar `git commit` o `git push`, confirma con `git status` que **NINGUNO** de los siguientes archivos aparezca listado para subirse:

- [ ] `.clasp.json` (contiene el `scriptId` real de producción; en Git solo debe subir `clasp.example.json`).
- [ ] `.clasp.prod.backup.json` o `.clasprc.json`.
- [ ] `.env`, `frontend-react/.env`, `landing-site/.env` (solo deben subir los archivos `*.env.example`).
- [ ] `node_modules/`, `frontend-react/node_modules/`, `landing-site/node_modules/`.
- [ ] `previews/` o `previews/*.env.json`.
- [ ] `dist/`, `build/`, archivos `.key`, `.pem` o credenciales privadas.

---

## 5.2 Comandos Exactos de Inicialización y Publicación

```powershell
# 1. Inicializar repositorio Git en la rama principal 'main'
git init -b main

# 2. Verificar higiene: confirmar que NO aparezcan .clasp.json, .env, node_modules/ ni previews/
git status

# 3. Validar una vez más que la suite de pruebas pasa al 100%
npm test

# 4. Agregar archivos rastreables respetando .gitignore
git add .

# 5. Doble verificación de archivos en staging antes del primer commit
git status --short

# 6. Crear el commit inicial de la versión Beta (Handover Ready)
git commit -m "chore: initial Beta release with hybrid architecture, security hardening, TDD suite (51 tests) and handover docs"

# 7. Vincular el repositorio remoto (reemplaza <URL_REPO_REMOTO> por la URL HTTPS o SSH)
git remote add origin <URL_REPO_REMOTO>

# 8. Subir la rama principal 'main'
git push -u origin main

# 9. (Opcional recomendado) Crear y publicar la rama 'staging' para el equipo
git checkout -b staging
git push -u origin staging
git checkout main
```

---

## 5.3 Verificación Post-Push para el Equipo Receptor

Una vez publicado el repositorio, el nuevo desarrollador puede validar su entorno en menos de 3 minutos con:

```powershell
git clone <URL_REPO_REMOTO>
cd esd-control-saas
npm test
```
