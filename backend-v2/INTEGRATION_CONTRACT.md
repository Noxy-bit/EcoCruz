# EcoCruz Integration Contract (`volumedweb/EcoCruz` <-> `~/ecocruz/backend` v2)

## 1. Audit of `volumedweb/EcoCruz`

Inspected at `~/ecocruz/_refs/volumedweb-EcoCruz` (read-only reference, untouched).

### What the teammate built
1. **Frontend (`frontend/`):** Static HTML5 + CSS + Vanilla JS SPA/multi-page app using Leaflet `1.9.4`, `@supabase/supabase-js@2` CDN, and `frontend/config.js` (`window.ECO_CONFIG`):
   - `frontend/index.html`: Citizen & institutional portal with 4 tabs (`basura`, `incendio`, `desague`, `mapa`), camera frame capture (`data:image/jpeg;base64,...`), HTML5 Geolocation, and `?demo=1` offline mode.
   - `frontend/incendios.html`: Firefighter operational console with WebAudio siren alarm on new `PENDING` reports, Leaflet map, status filter buttons, and Excel/PDF export triggers.
   - `frontend/basura.html`: Waste cooperative console (`COOPERATIVA_RESIDUOS`).
   - `frontend/desagues.html`: Water/sewerage cooperative console (`COOPERATIVA_AGUA`).
   - *Bug spotted in teammate's HTML:* `basura.html:228` and `desagues.html:233` both check `me?.sections.includes('incendio')` on session restore instead of `'basura'` / `'desague'`. Fix during frontend merge.
2. **Backend (`backend/`):** NestJS 11 + Prisma 6.17 + Supabase (forked from `uagrm-clean-backend`) adding `src/reports/`:
   - 3 separate tables in Prisma: `BasuraReport`, `IncendioReport`, `DesagueReport` (status: `PENDING | IN_PROGRESS | RESOLVED`).
   - Roles: `ADMIN`, `BOMBEROS`, `COOPERATIVA_AGUA`, `COOPERATIVA_RESIDUOS`, `USER`.
   - `gemini.service.ts`: direct REST `fetch` to Gemini (`analyzeTrash` only — counts recyclable vs non-recyclable items; does not analyze fire classes or sewerage yet).
   - `export.service.ts`: `exceljs` and `pdfkit` period exports.

---

## 2. API, Payload, Field Mapping & CORS Contract

### CORS & Body Limits
- `CORS_ORIGIN=*` (enabled by default in dev; supports comma-separated origins in production).
- `express.json({ limit: '15mb' })` so `data:image/jpeg;base64,...` captures from `frontend/index.html` never fail with `413 Payload Too Large`.
- Note on port: teammate's `frontend/config.js` defaults to `API_URL: 'http://localhost:3000'` while EcoCruz v2 `.env.example` defaults to `PORT=3001` (adjustable via `PORT` in `.env` or `ECO_CONFIG.API_URL`).

### Endpoints Expected by `volumedweb/EcoCruz/frontend` (Compatibility Layer)
To ensure zero-friction connection without rewriting the existing HTML panels immediately, EcoCruz v2 exposes both the **v2 `/api/*` endpoints** and a **legacy-compatible `/reports/*` adapter** (`src/compat/reports-compat.controller.ts`):

| Frontend Call | Request Payload / Query | Expected Response Fields | EcoCruz v2 Mapping |
| :--- | :--- | :--- | :--- |
| `POST /reports/:section` (`basura` \| `incendio` \| `desague`) | `{ description?: string, image: string (data URL), latitude: number, longitude: number }` | `{ id, description, imageUrl, latitude, longitude, status, created_at, ... }` | Routes to the authenticated staff member's organization, or to the seeded municipal organization for citizen reports |
| `GET /reports/:section` | — | Array sorted by `created_at` desc: `id`, `description`, `imageUrl`, `latitude`, `longitude`, `status` (`PENDING`\|`IN_PROGRESS`\|`RESOLVED`), `created_at` | Maps `detected -> PENDING`, `assigned \| in_progress -> IN_PROGRESS`, `verified_closed -> RESOLVED` |
| `GET /reports/map` | — | Array with `type: 'basura'\|'incendio'\|'desague'`, `color: 'verde'\|'rojo'\|'celeste'`, `latitude`, `longitude`, `imageUrl`, `status` | Queries unified `incidents` across the 3 `ecocruz_module` verticals |
| `GET /reports/managed/:section` | Institutional bearer token | Same shape as `GET /reports/:section` | Enforces the account's organization and module |
| `GET /reports/mine` | Bearer token | Reports associated with the authenticated account | Matches by reporter ID, not by client-supplied labels |
| `PATCH /reports/:section/:id/status` | `{ status: 'PENDING' \| 'IN_PROGRESS' \| 'RESOLVED' }` | Updated report object | Maps to `IncidentsService` status transition |
| `GET /reports/me` | `Authorization: Bearer <supabase_jwt>` (or `DEMO_BYPASS_AUTH=true`) | `{ email, role, sections: ('basura'\|'incendio'\|'desague')[] }` | Maps `UserRole` (`hse_supervisor`, `operator`, `org_admin`, `super_admin`) to allowed sections |

### New EcoCruz v2 Endpoints for Upgraded UI / Pitch Demo
- `POST /api/vision/analyze` — Full multimodal pipeline (`multipart/form-data` or `image_base64`, optional `demo_scenario`, GPS) returning:
  - `incident`, `ai_analysis` (includes `ecocruz_module`, `fire_class`, `recommended_extinguishing_agent`, `prohibited_agents`, `smoke_color_indicator`, `hazard_scenarios`, `decision_tree_rationale`, `estimated_fire_load_level`)
  - `wind_telemetry` (`wind_direction_deg`, `wind_cardinal`, `wind_speed_kmh`, `wind_gusts_kmh`, `smoke_plume_bearing_deg`, `recommended_approach_bearing_deg`, `tactical_entry_advice`)
  - `nearby_hydrants` (top 3 operational + nearest damaged/obstructed warning)
  - `institutional_routing` (gradual Level 1/2/3 dispatches + `incident_dispatches`)
  - `fire_case_lessons` (historical Santa Cruz lessons matched to the finding)
- `GET /api/hydrants/nearby?lat=...&lon=...&radius_m=1500` & `PATCH /api/hydrants/:id/status`
- `GET /api/fire-intelligence/lessons`
- `GET /api/incidents/:id/export/cap` (CAP XML `ITU-T X.1303`), with an institutional bearer token
- `GET /api/incidents/export/geojson?organizationId=...` (GeoJSON `FeatureCollection` per NFPA 950 / ISO 22320), with an institutional bearer token
- `GET /api/metrics/:organizationId`, `GET /api/incentives/:organizationId`, `GET /api/alerts/:organizationId`, `GET /api/legal-frameworks`

---

## 3. Clean Git Merge & Folder Unification Plan

1. **Keep `~/ecocruz/backend` as the single source of truth for the backend** (NestJS 11 + unified multi-tenant Prisma schema + v2 modules + `/reports/*` compatibility adapter). Do **not** merge `volumedweb/EcoCruz/backend` code over `~/ecocruz/backend`—only port `exceljs`/`pdfkit` export later if desired for `/reports/export`.
2. **Merge layout in target monorepo:**
   - `/backend` ← `~/ecocruz/backend`
   - `/frontend` ← `volumedweb/EcoCruz/frontend` (update `config.js` `API_URL` and fix the `'desague'`/`'basura'` check in `desagues.html`/`basura.html`)
   - `/data` ← `~/ecocruz/data`
   - `/docs` ← combine `~/ecocruz/docs` + `volumedweb/EcoCruz/docs`
3. **Merge steps (safe, zero-conflict):**
   ```bash
   # In a clean integration branch off volumedweb/EcoCruz:
   git checkout -b feat/ecocruz-v2-integration
   git rm -r backend/
   # Copy ~/ecocruz/backend into backend/ (excluding node_modules and .env)
   # Apply frontend/basura.html & frontend/desagues.html section check fix
   # Set frontend/config.js API_URL to http://localhost:3001 (or backend PORT=3000)
   git add . && git commit -m "feat: integrate EcoCruz v2 backend with fire intelligence, wind plume, hydrants, and CAP/GeoJSON"
   ```
