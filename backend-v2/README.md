# EcoCruz Backend — CambaTech 4.0 (Hackathon IEEE UPB 4.0)

Multi-tenant Industrial Safety (HSE) & Environmental Vision backend built with NestJS, Prisma, Supabase (PostgreSQL + Storage + Realtime), and Gemini Vision.

Para mostrar despachos recibidos de otras organizaciones en los paneles, configure el `externalCode` de la organización receptora con el `code` de su institución de enrutamiento. Por ejemplo, el cuerpo policial de bomberos puede utilizar `INST-BOMBEROS-POL`. Esta relación no cambia el propietario del incidente ni concede permisos de escritura o de exportación.

`DEFAULT_INTAKE_ORG_CODE` identifica la municipalidad activa que recibe los reportes ciudadanos (valor predeterminado: `ORG-MUNI-04`). Si cambia el código externo de esa municipalidad para vincularla con el enrutamiento, actualice esta variable. El reporte utiliza la zona activa más cercana con coordenadas; si ninguna está georreferenciada, se utiliza la primera por código.

## Quick Setup

1. **Create your Supabase project** and run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor (creates all tables, enums, indexes, the `evidences` Storage bucket, and Realtime publication).
2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY`.
   - Use `DEMO_BYPASS_AUTH=true` only for isolated local demos, never on a shared host.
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

## Production authentication and data access

- Startup with `NODE_ENV=production` requires `DEMO_BYPASS_AUTH=false` and a dedicated, randomly generated `AUTH_JWT_SECRET` (at least 32 bytes; for example, generate one with `openssl rand -hex 32`). Do not reuse Supabase keys. Replacing the previous signing key invalidates existing local sessions; users must sign in again.
- Never run the demo seed on a production database. It contains known demo credentials. For an existing deployment, disable or rotate those accounts before exposing the API. Use individually provisioned accounts.
- Give institutional accounts their actual `organizationId` before rollout, especially accounts created by the old `/institutions` endpoint. Unscoped accounts cannot administer or manage institutional incidents. An organization administrator acts only within their organization; known institutional profiles are further restricted to their module. Only platform administrators can manage across organizations. New municipal compatibility accounts default to the seeded organization `ORG-MUNI-04` when created by a platform administrator without an organization.
- The public report/incident responses omit account identity. `/reports/mine` matches the authenticated account ID only. Historical reports stored only with a free-text label are not automatically linked. CAP, GeoJSON, document exports and managed report lists require institutional credentials.
- These checks apply to the NestJS API. They do not privatize previously public evidence, sanitize free-text descriptions, or restrict direct PostgREST/Realtime access. Review Supabase roles, RLS and evidence storage separately before using real personal data.

## Core Endpoints

- `GET /api/health` — Readiness check (DB, Supabase Storage, Vision provider)
- `GET /api/organizations` — Multi-tenant organizations & zones
- `POST /api/organizations` / `POST /api/organizations/:id/zones` — Provision orgs & zones
- `POST /api/vision/analyze` — Accepts `multipart/form-data` or `image_base64` webcam frame, stores evidence, runs Gemini Vision (or mock fallback), matches Bolivian regulations (`legal_frameworks`), triggers alerts (`alerts_log` + webhooks), and credits verified points (`incentives_ledger`)
- `GET /api/incidents` / `PATCH /api/incidents/:id/status` — Traceable ticket workflow (`detected` -> `assigned` -> `in_progress` -> `verified_closed`)
- `GET /api/metrics/:organizationId` — Pitch-ready KPIs
- `GET /api/incentives/:organizationId` — Rewards catalog & verified points ledger
- `GET /api/alerts/:organizationId` — Dispatched alert history
- `GET /api/legal-frameworks` — Bolivian HSE & environmental regulations
