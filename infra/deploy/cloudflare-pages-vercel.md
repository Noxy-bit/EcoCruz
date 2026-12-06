# Despliegue permanente del frontend (HTTPS en ~30 s)

El frontend de EcoCruz es **HTML/CSS/JS estático** (sin build). Cualquier host
estático sirve; estas son las dos rutas que funcionan en el hackathon.

> Orden correcto: **primero el backend** (Render/Railway/Fly.io), porque
> `frontend/config.js` necesita la URL pública del API antes de desplegar.
> Si desplegás el frontend primero, editá `config.js` y volvé a desplegar.

---

## Opción A — Cloudflare Pages (recomendada)

Gratis, sin límite de ancho de banda, HTTPS automático, CDN global y URL
`https://<proyecto>.pages.dev`.

### 1. Autenticarse

```bash
cd ~/ecocruz/frontend
npx wrangler@latest login
```

Se abre el navegador. En un servidor sin navegador usá un token:

```bash
export CLOUDFLARE_API_TOKEN="tu-api-token"      # Permiso: Cloudflare Pages -> Edit
export CLOUDFLARE_ACCOUNT_ID="tu-account-id"
```

### 2. Crear el proyecto (una sola vez)

```bash
npx wrangler@latest pages project create ecocruz --production-branch main
```

### 3. Desplegar

```bash
# desde ~/ecocruz/frontend
npx wrangler@latest pages deploy . --project-name ecocruz --branch main
```

Salida esperada:

```
✨ Deployment complete! Take a peek over at https://ecocruz.pages.dev
```

### 4. Redeploy (cada cambio)

```bash
cd ~/ecocruz/frontend
npx wrangler@latest pages deploy . --project-name ecocruz --branch main
```

### 5. Dominio propio (opcional)

Dashboard de Cloudflare → **Workers & Pages → ecocruz → Custom domains**.
Si el dominio está en Cloudflare, el certificado se emite solo.

### Notas

- `--branch main` marca el deploy como **producción**; sin el flag, Wrangler
  intenta inferir la rama de git y puede crear un *preview*.
- El proyecto `ecocruz` ya existe después del paso 2; si lo recreás, cambia el
  nombre y la URL.
- Para desplegar desde la raíz del repo:
  `npx wrangler@latest pages deploy frontend --project-name ecocruz --branch main`

---

## Opción B — Vercel

### 1. Autenticarse

```bash
cd ~/ecocruz/frontend
npx vercel@latest login
```

### 2. Primer deploy (vincula el proyecto)

```bash
npx vercel@latest --prod
```

Respondé el asistente:

| Pregunta | Respuesta |
|---|---|
| Set up and deploy? | `Y` |
| Which scope? | tu cuenta |
| Link to existing project? | `N` |
| Project name? | `ecocruz` |
| Directory containing your code? | `./` |
| Want to modify these settings? | `N` |

Vercel detecta el sitio estático y publica en `https://ecocruz.vercel.app`.

### 3. Redeploy (cada cambio)

```bash
cd ~/ecocruz/frontend
npx vercel@latest --prod
```

Sin preguntas interactivas (CI):

```bash
npx vercel@latest deploy --prod --yes
```

### Si Vercel insiste con un build

Creá `frontend/vercel.json` (el frontend es estático, no necesita build):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "outputDirectory": ".",
  "cleanUrls": true
}
```

---

## Checklist post-deploy (2 minutos)

1. Abrí la URL pública desde el celular **con datos móviles** (no Wi-Fi).
2. Aceptá el permiso de ubicación; verificá que el mapa centre en Santa Cruz.
3. Probá la cámara en la sección de reportes.
4. En DevTools → Network, confirmá que las llamadas van a la URL de Render y
   no a `http://localhost:3001`.
5. Confirmá que no haya errores de *mixed content* (todo debe ser `https://`).

## Problemas típicos

| Síntoma | Causa | Solución |
|---|---|---|
| El sitio abre pero no carga datos | `config.js` sigue apuntando a `localhost` | Editá `API_URL` y redeployá |
| `Mixed Content` bloqueado | El frontend es HTTPS y el API HTTP | Usá la URL HTTPS de Render |
| 404 al refrescar una ruta | Host sin rewrite a `index.html` | Cloudflare Pages y Vercel ya lo resuelven para `.html` |
| CORS bloqueado | `CORS_ORIGIN` restringido | En Render: `CORS_ORIGIN=*` |
| Error de cámara | Falta HTTPS o permiso | Abrí la URL `https://` y habilitá la cámara |

## Automatizar el redeploy

```bash
# ~/ecocruz/frontend/.deploy.sh
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npx wrangler@latest pages deploy . --project-name ecocruz --branch main
```

```bash
chmod +x ~/ecocruz/frontend/.deploy.sh && ~/ecocruz/frontend/.deploy.sh
```
