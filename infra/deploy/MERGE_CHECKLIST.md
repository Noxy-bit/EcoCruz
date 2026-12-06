# Merge seguro hacia `volumedweb/EcoCruz`

Objetivo: llevar **backend + frontend + data + infra** a una rama nueva
(`feat/ecocruz-v2-hackathon`) **sin pisar** el trabajo del compañero y **sin
filtrar credenciales**.

Garantías del procedimiento:

- El código del compañero **no se borra**: se mueve a `backend-legacy/` y
  `frontend-legacy/` dentro de la misma rama (git conserva la historia).
- Se revisa el *dry-run* de `rsync` antes de copiar nada.
- Hay un escaneo de secretos **antes** de cada commit y **antes** del push.
- El push y el PR son decisiones tuyas: el script no los ejecuta solo.

> Ejecutá los bloques **en orden**, uno por uno. No uses `git add -A`.

---

## 0. Precondiciones

```bash
# Agy confirmó que terminó backend y frontend
ls -la ~/ecocruz/backend ~/ecocruz/frontend
# La rama de trabajo local no debe tener cambios sin commitear
git -C ~/ecocruz/backend status --porcelain
# Herramientas
git --version && gh --version && rsync --version | head -1
# Identidad correcta en los commits
git config --global user.name  "Tu Nombre"
git config --global user.email "tu@correo.com"
```

Si `~/ecocruz/frontend` no existe todavía, esperá a Agy. El resto del checklist
funciona igual cuando aparezca.

---

## 1. Auditar secretos ANTES de tocar el repo remoto

```bash
cd ~/ecocruz

# 1.1 Claves de Google / Gemini
grep -RInE 'AIza[0-9A-Za-z_-]{30,}' \
  backend frontend data infra \
  --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist \
  --exclude-dir=logs --exclude=.env --exclude=.env.example || echo "OK: sin claves Gemini"

# 1.2 JWTs de Supabase (anon o service_role)
grep -RInE 'eyJhbGciOiJIUzI1NiIs' \
  backend frontend data infra \
  --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist \
  --exclude-dir=logs --exclude=.env --exclude=.env.example || echo "OK: sin JWTs"

# 1.2b Claves secretas nuevas de Supabase (sb_secret_...)
grep -RInE 'sb_secret_[A-Za-z0-9_-]{10,}' \
  backend frontend data infra \
  --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist \
  --exclude-dir=logs --exclude=.env --exclude=.env.example || echo "OK: sin sb_secret"

# 1.3 Connection strings con contraseña
grep -RInE 'postgres(ql)?://[^@ ]+:[^@ ]+@' \
  backend frontend data infra \
  --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist \
  --exclude-dir=logs --exclude=.env --exclude=.env.example || echo "OK: sin connection strings"
```

Si algo aparece fuera de `.env`, **pará** y rotá esa credencial en Supabase o
Google AI Studio antes de continuar.

Verificá además que `.env` esté protegido:

```bash
grep -qxE '\.env' ~/ecocruz/backend/.gitignore && echo "OK: .env ignorado"
git -C ~/ecocruz/backend ls-files --error-unmatch .env 2>/dev/null \
  && echo "PELIGRO: .env está trackeado" || echo "OK: .env no trackeado"
```

---

## 2. Clonar el repositorio colaborativo (fuera de `_refs`)

```bash
mkdir -p ~/ecocruz/_merge
git clone https://github.com/volumedweb/EcoCruz.git ~/ecocruz/_merge/EcoCruz
cd ~/ecocruz/_merge/EcoCruz
git remote -v
git log --oneline -3
```

---

## 3. Crear la rama segura

```bash
cd ~/ecocruz/_merge/EcoCruz
git switch main
git pull --ff-only origin main
git switch -c feat/ecocruz-v2-hackathon
git status
```

Si `git pull` falla porque el remoto divergió, resolvé primero en `main` y
volvé a crear la rama.

---

## 4. Preservar el trabajo del compañero (renames, no borrados)

```bash
cd ~/ecocruz/_merge/EcoCruz

# ¿Existen? Si el repo ya no tiene alguno, saltá ese git mv.
git mv backend  backend-legacy
git mv frontend frontend-legacy

git status --short | head -20
git commit -m "chore(repo): preserve v1 app under backend-legacy and frontend-legacy"
```

`git mv` conserva la historia: en el PR se ve como *rename*, y el código del
compañero sigue accesible y recuperable. **No hay pérdida de trabajo.**

> Alternativa conservadora: si el equipo prefiere no renombrar nada, saltá este
> paso y copiá nuestro backend como `backend-v2/` (cambiando rutas en
> `render.yaml` y en los scripts). El resto del checklist es idéntico.

---

## 5. Copiar nuestro código (primero en seco)

```bash
SRC=~/ecocruz
DST=~/ecocruz/_merge/EcoCruz

# 5.1 Backend — sin .git, node_modules, dist ni .env
rsync -avn \
  --exclude '.git/' --exclude 'node_modules/' --exclude 'dist/' --exclude 'coverage/' \
  --exclude '.env' --exclude '.env.local' --exclude '.env.*.local' --exclude '*.log' \
  "$SRC/backend/" "$DST/backend/"
```

Revisá la lista. Cuando esté limpia, quitá la `n`:

```bash
rsync -av \
  --exclude '.git/' --exclude 'node_modules/' --exclude 'dist/' --exclude 'coverage/' \
  --exclude '.env' --exclude '.env.local' --exclude '.env.*.local' --exclude '*.log' \
  "$SRC/backend/" "$DST/backend/"
```

```bash
# 5.2 Frontend
rsync -avn --exclude '.git/' --exclude 'node_modules/' "$SRC/frontend/" "$DST/frontend/"
rsync -av  --exclude '.git/' --exclude 'node_modules/' "$SRC/frontend/" "$DST/frontend/"

# 5.3 Datos de seed
rsync -av "$SRC/data/" "$DST/data/"

# 5.4 Infraestructura (sin logs, backups ni runtime)
rsync -avn \
  --exclude 'logs/' --exclude '.runtime/' --exclude 'backups/' --exclude '.env' \
  "$SRC/infra/" "$DST/infra/"
rsync -av \
  --exclude 'logs/' --exclude '.runtime/' --exclude 'backups/' --exclude '.env' \
  "$SRC/infra/" "$DST/infra/"
```

Verificación rápida:

```bash
cd "$DST"
ls backend | head
test -f backend/.env && echo "PELIGRO: .env copiado" || echo "OK: sin .env"
test -d backend/node_modules && echo "PELIGRO: node_modules copiado" || echo "OK: sin node_modules"
test -d backend/.git && echo "PELIGRO: .git anidado" || echo "OK: sin .git"
```

---

## 6. `.gitignore` raíz (el repo remoto NO tiene uno)

```bash
cd ~/ecocruz/_merge/EcoCruz
cat > .gitignore <<'EOF'
# Dependencies / build
node_modules/
dist/
coverage/
.nest/

# Secrets — never commit these
.env
.env.local
.env.*.local
*.pem
*.key

# Runtime artifacts
*.log
logs/
infra/logs/
infra/.runtime/
infra/backups/

# OS / editors
.DS_Store
Thumbs.db
.idea/
.vscode/
EOF
git add .gitignore
git commit -m "chore(repo): add root .gitignore that blocks .env and build artifacts"
```

---

## 7. Revisar exactamente qué se va a commitear

```bash
cd ~/ecocruz/_merge/EcoCruz
git add backend frontend data infra
git status --short
git diff --cached --stat
```

Controles obligatorios (todos deben decir `OK`):

```bash
git diff --cached --name-only | grep -E '(^|/)\.env$' \
  && echo "PELIGRO: .env staged" || echo "OK: sin .env staged"

git diff --cached --name-only | grep -E 'node_modules/|(^|/)dist/' \
  && echo "PELIGRO: artefactos staged" || echo "OK: sin artefactos"

git diff --cached --name-only | grep -E 'infra/logs/|infra/\.runtime/' \
  && echo "PELIGRO: logs staged" || echo "OK: sin logs"

git diff --cached --name-only | grep -E '(^|/)\.env\.example$' \
  && echo "OK: .env.example presente" || echo "AVISO: falta .env.example"
```

---

## 8. Commits atómicos (revisables por separado)

```bash
cd ~/ecocruz/_merge/EcoCruz
git reset

git add backend
git commit -m "feat(backend): add EcoCruz v2 NestJS API (Prisma + Supabase + Gemini vision)"

git add frontend
git commit -m "feat(frontend): add EcoCruz v2 mobile web app (camera + GPS + maps)"

git add data infra
git commit -m "chore(data,infra): add seed data, Supabase bootstrap and HTTPS demo tooling"

git log --oneline -6
```

---

## 9. Escaneo final de secretos sobre la rama

```bash
cd ~/ecocruz/_merge/EcoCruz

git grep -nE 'AIza[0-9A-Za-z_-]{30,}' -- . ':!*.example' \
  || echo "OK: sin claves Gemini"

git grep -nE 'eyJhbGciOiJIUzI1NiIs' -- . ':!*.example' \
  || echo "OK: sin JWTs"

git grep -nE 'postgres(ql)?://[^@ ]+:[^@ ]+@' -- . ':!*.example' \
  || echo "OK: sin connection strings"

git ls-files | grep -E '(^|/)\.env$' \
  && echo "PELIGRO: .env versionado" || echo "OK: sin .env versionado"

git ls-files | grep -E 'node_modules/|(^|/)dist/' \
  && echo "PELIGRO: artefactos versionados" || echo "OK: sin artefactos versionados"
```

Si algo falla, **no hagas push**: corregí, `git add` y `git commit --amend`.

---

## 10. Push de la rama

**Caso A — tenés permiso de escritura en `volumedweb/EcoCruz`:**

```bash
cd ~/ecocruz/_merge/EcoCruz
git push -u origin feat/ecocruz-v2-hackathon
```

**Caso B — no tenés permiso (fork + PR cruzado):**

```bash
cd ~/ecocruz/_merge/EcoCruz

# Crear el fork sin que gh toque los remotes existentes
gh repo fork volumedweb/EcoCruz --clone=false --remote=false

# Agregar el fork como remote explícito "fork" (origin sigue siendo el original)
GH_USER="$(gh api user -q .login)"
git remote add fork "https://github.com/$GH_USER/EcoCruz.git"
git remote -v                     # origin = volumedweb, fork = tuyo

git push -u fork feat/ecocruz-v2-hackathon
```

---

## 11. Pull Request

**Caso A:**

```bash
cd ~/ecocruz/_merge/EcoCruz
gh pr create \
  --repo volumedweb/EcoCruz \
  --base main \
  --head feat/ecocruz-v2-hackathon \
  --title "feat: EcoCruz v2 (backend + frontend + data + infra)" \
  --body-file ~/ecocruz/_merge/pr-body.md
```

**Caso B (fork):**

```bash
gh pr create \
  --repo volumedweb/EcoCruz \
  --base main \
  --head "$(gh api user -q .login):feat/ecocruz-v2-hackathon" \
  --title "feat: EcoCruz v2 (backend + frontend + data + infra)" \
  --body-file ~/ecocruz/_merge/pr-body.md
```

Cuerpo sugerido del PR (`~/ecocruz/_merge/pr-body.md`):

```markdown
## Qué incluye
- Backend NestJS v2 (Prisma + Supabase + Gemini vision, 3 verticales)
- Frontend mobile-first (cámara + GPS + mapas)
- Datos de seed (Santa Cruz: hidrantes, normativas, instituciones)
- Infra: bootstrap de Supabase, demo HTTPS con Cloudflare Tunnel, deploy

## Compatibilidad
- El código v1 queda intacto en `backend-legacy/` y `frontend-legacy/`
- No se versiona ningún `.env` (verificado con `git grep`)

## Cómo probar
1. `cp backend/.env.example backend/.env` y completar credenciales
2. `infra/bootstrap-supabase.sh`
3. `infra/start-live-demo.sh`
```

---

## 12. Después del merge

```bash
cd ~/ecocruz/_merge/EcoCruz
git switch main
git pull --ff-only origin main
git log --oneline -5
```

Opcional: traer la rama fusionada de vuelta a tu copia local de trabajo.

---

## 13. Rollback

| Momento | Comando |
|---|---|
| Antes del push | `git reset --hard origin/main` |
| Rama pusheada, sin PR | `git push origin --delete feat/ecocruz-v2-hackathon` |
| PR mergeado | Revertir el PR desde GitHub, o `git revert -m 1 <merge-sha>` en `main` |
| Recuperar el código del compañero | `git mv backend-legacy backend` y commit |

---

## Anexo — conflictos y casos raros

**`git mv` falla porque el directorio no existe**

```bash
git ls-tree -d --name-only HEAD
```

Usá solo los directorios que aparezcan.

**El remoto cambió mientras trabajabas**

```bash
cd ~/ecocruz/_merge/EcoCruz
git fetch origin
git rebase origin/main
git push --force-with-lease origin feat/ecocruz-v2-hackathon
```

**El PR muestra cientos de archivos como "deleted"**

Es señal de que `rsync` copió a un directorio equivocado. Pará y verificá:

```bash
git status --short | grep '^ D' | head
```

**Los scripts de `infra/` no encuentran el backend**

Resuelven la raíz desde su propia ubicación (`infra/` → padre). Si los movés,
forzá la ruta:

```bash
ECO_ROOT=/ruta/al/repo ~/ecocruz/infra/start-live-demo.sh
```
