# EcoCruz — capa de infraestructura

Todo lo necesario para pasar de "código en la laptop" a "demo viva en HTTPS en
un celular", sin tocar `backend-legacy/`.

```
infra/
├── setup-env.sh           Asistente seguro -> backend-v2/.env (secretos ocultos)
├── bootstrap-supabase.sh  schema.sql + prisma generate/db push + seed + PASS/FAIL
├── start-live-demo.sh     Backend 3001 + frontend 8080 + 2 túneles Cloudflare
├── stop-live-demo.sh      Apaga todo si se cerró la terminal a la fuerza
├── logs/                  backend.log, frontend.log, tunnel-*.log
├── .runtime/              pids y URLs de la última ejecución
└── deploy/
    ├── Dockerfile.backend      Imagen multi-stage Node 22 + Prisma + NestJS
    ├── Dockerfile.backend.dockerignore  Contexto mínimo de la imagen
    ├── render.yaml             Blueprint para Render (Railway/Fly usan el Dockerfile)
    ├── cloudflare-pages-vercel.md  Frontend permanente en ~30 s
    └── MERGE_CHECKLIST.md      Merge seguro a volumedweb/EcoCruz
```

## Puesta en marcha (3 comandos)

```bash
cd ~/ecocruz/infra
./setup-env.sh          # pide las credenciales (no se muestran en pantalla)
./bootstrap-supabase.sh # crea el esquema, genera Prisma, siembra y verifica
./start-live-demo.sh    # backend + frontend + túneles HTTPS
```

`Ctrl+C` apaga todo. Si la terminal murió de golpe: `./stop-live-demo.sh`.

## Qué credenciales tener a mano

| Variable | Dónde se obtiene |
|---|---|
| `DATABASE_URL` | Supabase → Project Settings → Database → Connection string (Prisma / pooler 6543) |
| `DIRECT_URL` | Misma pantalla → Direct connection (5432). Recomendado |
| `SUPABASE_URL` | Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Project Settings → API → `anon` / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → `service_role` (¡solo servidor!) |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey |

Opcionales: `ALERT_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.

> `setup-env.sh` valida el rol del JWT: si pegás la `service_role` en el campo
> del `anon`, lo rechaza. Ese error es el que más veces termina en una clave
> secreta publicada en el frontend.

## Flags útiles

```bash
./setup-env.sh --check                 # valida backend-v2/.env sin escribir nada
./bootstrap-supabase.sh --count-only    # solo verifica conteos (PASS/FAIL)
./bootstrap-supabase.sh --skip-seed     # esquema + Prisma, sin seed
./bootstrap-supabase.sh --demo          # seed completo; solo en una base desechable
./start-live-demo.sh --no-tunnel        # demo local sin URLs públicas
./start-live-demo.sh --rebuild          # fuerza nest build
./start-live-demo.sh --patch-config     # reescribe API_URL en frontend/config.js
TUNNEL_PROTOCOL=http2 ./start-live-demo.sh   # si la red bloquea QUIC/UDP 7844
```

El modo predeterminado solo carga y verifica el seed base. Para iniciar sesión con las cuentas de demostración, establezca una contraseña temporal propia mediante la variable de entorno `DEMO_SEED_PASSWORD` antes de ejecutar `--demo`. Si no se configura, el seed genera una contraseña aleatoria para las cuentas nuevas y conserva las contraseñas de las cuentas existentes. No imprime las contraseñas.

Como excepción, cualquier cuenta de demo que todavía use la contraseña histórica publicada se rota automáticamente. Para recuperar acceso después de esa rotación, ejecute `--demo` con una contraseña temporal nueva configurada mediante `DEMO_SEED_PASSWORD`.

## Cómo funciona el túnel

El túnel rechaza `DEMO_BYPASS_AUTH=true` de forma predeterminada. Use `--no-tunnel` para una demo local. Solo en un entorno desechable, `ALLOW_PUBLIC_DEMO_BYPASS=1` permite el túnel con una advertencia: los usuarios anónimos reciben únicamente el perfil ciudadano, sin organización ni permisos administrativos.

`cloudflared tunnel --url http://localhost:PORT` crea un *Quick Tunnel*: HTTPS
público, sin cuenta ni dominio, con una URL `https://<aleatoria>.trycloudflare.com`.
Es efímera a propósito: cada arranque genera una URL nueva. Para producción
permanente usá Render (backend) + Cloudflare Pages/Vercel (frontend), ver
`deploy/`.

La cámara y el GPS del celular **exigen HTTPS**; por eso el frontend se sirve a
través del túnel y no por `http://192.168.x.x`.

## Notas

- En una base vacía, configure `RUN_DB_PUSH_ON_BOOT=true` y `RUN_DB_SEED_BASE_ON_BOOT=true` para crear el esquema y cargar la municipalidad receptora, sus zonas y el inventario de hidrantes sin verificar. El seed es idempotente: no crea usuarios, incidentes ni permisos de demostración y no sobrescribe los hidrantes operativos. El código predeterminado es `ORG-MUNI-04`; cambie `DEFAULT_INTAKE_ORG_CODE` solo si la API desplegada admite el mismo ajuste.

- Los scripts resuelven la raíz del proyecto desde su propia ubicación. Podés
  sobreescribirla con `ECO_ROOT=/ruta/al/repo`.
- Nada de esto escribe en `backend-v2/` salvo `setup-env.sh` (crea `.env`) y
  `bootstrap-supabase.sh` (Prisma escribe en `node_modules/.prisma`).
- `.env` nunca se imprime, nunca se loguea y debe quedar fuera de git.
