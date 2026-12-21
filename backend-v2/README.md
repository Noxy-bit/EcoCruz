# EcoCruz Backend — CambaTech 4.0 (Hackathon IEEE UPB 4.0)

Multi-tenant Industrial Safety (HSE) & Environmental Vision backend built with NestJS, Prisma, Supabase (PostgreSQL + Storage + Realtime), and Gemini Vision.

## Quick Setup

1. **Create your Supabase project** and run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor (creates all tables, enums, indexes, the `evidences` Storage bucket, and Realtime publication).
2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY`.
   - Keep `DEMO_BYPASS_AUTH=true` for frictionless live hackathon demos.
   - Set `VISION_PROVIDER=mock` (or keep `VISION_FALLBACK_ON_ERROR=true`) if internet drops during the pitch.
3. **Sync Prisma & Seed Santa Cruz + Bolivian Legal Frameworks**:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   ```
4. **Run the server**:
   ```bash
   npm run start:dev
   ```
   - Swagger UI: `http://localhost:3001/api/docs`
   - Healthcheck: `http://localhost:3001/api/health`
5. **Run the end-to-end smoke test** (with the server running):
   ```bash
   npm run test:smoke
   ```

## Core Endpoints

### Solicitudes de eliminación de cuenta

Antes de desplegar `POST /api/auth/account-deletion`, aplica
[`supabase/account-deletion-requests.sql`](./supabase/account-deletion-requests.sql)
con el rol propietario de las tablas, después del esquema base. `prisma db push`
por sí solo no instala los controles RLS de esta tabla.

El usuario debe enviar su token de EcoCruz. La ruta registra una solicitud por cuenta;
enviar otra vez conserva la fecha original. El modo demo no puede crear solicitudes.
El responsable del despliegue debe revisar la cola mediante una conexión administrativa a PostgreSQL:

```sql
SELECT user_id, requested_at
FROM public.account_deletion_requests
ORDER BY requested_at;
```

La solicitud no borra ni desactiva datos por sí sola. Antes de retirar una cuenta,
verifica la identidad y revisa la cuenta de aplicación, el vínculo con Supabase Auth
si existe y los datos identificativos en etiquetas, textos, coordenadas y evidencias.
Quita de la cola la solicitud cuando el caso esté resuelto. Define quién atenderá la
cola y cómo notificará al solicitante antes de publicar el formulario.

- `GET /api/health` — Readiness check (DB, Supabase Storage, Vision provider)
- `GET /api/organizations` — Multi-tenant organizations & zones
- `POST /api/organizations` / `POST /api/organizations/:id/zones` — Provision orgs & zones
- `POST /api/vision/analyze` — Accepts `multipart/form-data` or `image_base64` webcam frame, stores evidence, runs Gemini Vision (or mock fallback), matches Bolivian regulations (`legal_frameworks`), triggers alerts (`alerts_log` + webhooks), and credits verified points (`incentives_ledger`)
- `GET /api/incidents` / `PATCH /api/incidents/:id/status` — Traceable ticket workflow (`detected` -> `assigned` -> `in_progress` -> `verified_closed`)
- `GET /api/metrics/:organizationId` — Pitch-ready KPIs
- `GET /api/incentives/:organizationId` — Rewards catalog & verified points ledger
- `GET /api/alerts/:organizationId` — Dispatched alert history
- `GET /api/legal-frameworks` — Bolivian HSE & environmental regulations
