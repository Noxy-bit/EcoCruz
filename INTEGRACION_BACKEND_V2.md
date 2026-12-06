# Guía de Integración — EcoCruz Backend v2 (`backend-v2/`)

> **Nota clave para el equipo y Claude:**  
> `frontend/`, `backend/` y todos los archivos previos de `main` quedaron **100% intactos** (cero archivos modificados, movidos o borrados). Todo el avance de **EcoCruz v2** vive en carpetas dedicadas (`backend-v2/`, `data-v2/`, `infra/`, `docs/ecocruz-v2/`).

---

## 1. Base de Datos Compartida en Supabase

* El esquema SQL completo de EcoCruz v2 está en `backend-v2/supabase/schema.sql` (y sincronizado en `backend-v2/prisma/schema.prisma`) y **ya está aplicado y corriendo en vivo en el Supabase compartido**.
* Incluye las 3 verticales (`eco_incendios`, `eco_basura`, `eco_alcantarillado`), RBAC (`users`, `organizations`, `zones`), `fire_assessments`, `hydrants` (`columna` | `subterraneo`), `hydrant_status_logs`, `institutions`, `routing_rules`, `incident_dispatches`, `fire_case_lessons`, `legal_frameworks`, `incentives_ledger` y `alerts_log` + bucket `evidences` + Supabase Realtime.

---

## 2. Cómo levantar `backend-v2/` en local

```bash
cp backend-v2/.env.example backend-v2/.env
# Completar DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY y GEMINI_API_KEY
cd backend-v2
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run start:dev
```

* Swagger UI interactivo: `http://localhost:3001/api/docs`
* Smoke test end-to-end: `npm run test:smoke`

---

## 3. Endpoints de `backend-v2/` listos para consumir desde `frontend/`

### Visión Artificial, SIPPCI/NFPA, Viento e Hidrantes
* `POST /api/vision/analyze`
  * Acepta `multipart/form-data` (archivo `image`/`file`) o JSON `image_base64`, con `organization_id`, `zone_id`, `latitude`, `longitude`, `description`, `module`, `demo_scenario`.
  * Devuelve en una sola respuesta:
    * `incident` y `ai_analysis` (`ecocruz_module`, `category`, `severity`, `is_valid_report`, `matched_regulation`, `recommended_action`, `estimated_risk_impact`).
    * `fire_assessment` (metodología **SIPPCI / NFPA**): `fire_class` (`A|B|C|D|K|mixed|none`), `recommended_extinguishing_agent` (`water_fog|afff_foam|co2|dry_chemical_pqs|wet_chemical_k|class_d_powder|containment_only`), `prohibited_agents` (ej. `["water_jet"]`), `smoke_color_indicator`, `hazard_scenarios`, `decision_tree_rationale`, `estimated_fire_load_level`.
    * `wind_telemetry` (**Open-Meteo** en vivo con fallback Santa Cruz): `wind_direction_deg`, `wind_cardinal`, `wind_speed_kmh`, `wind_gusts_kmh`, `smoke_plume_bearing_deg`, `recommended_approach_bearing_deg`, `tactical_entry_advice`.
    * `nearby_hydrants`: top 3 hidrantes operativos más cercanos + alertas si hay un hidrante dañado/obstruido más cerca o si el más cercano es `subterraneo` (Art. 23 DS 2995).
    * `institutional_routing`: despacho gradual Nivel 1/2/3 (`Brigada HSE`, `DEM`, `GAMSCS`, `Bomberos Policía`, `Bomberos Voluntarios`, `SAGUAPAC`, `Defensa Civil`, `SDCAM`, `EMACRUZ`).
    * `fire_case_lessons`: lecciones históricas de Santa Cruz (China Cruz, Wet Chemical, Comerciales 8vo Anillo).

### Hidrantes y Capas GIS de Santa Cruz
* `GET /api/hydrants` — Lista completa de hidrantes (`hydrant_type`: `columna` | `subterraneo`, `water_utility`, `operational_status`, `source`).
* `GET /api/hydrants/nearby?lat=...&lon=...&radius_m=1500` — Ordenados por distancia Haversine, separando operativos vs alertas (citando Art. 23 DS 2995).
* `PATCH /api/hydrants/:id/status` — Actualiza estado (`operational | low_pressure | damaged | obstructed | out_of_service`); si reporta falla dispara ticket automático a `SAGUAPAC`, `COOPLAN_LTDA`, `COOPAPPI_RL` o `COSPAIL_RL` y acredita puntos si incluye `photo_url`.
* `GET /api/gis/layers` (opcional `?layer=hydrants|fire_stations|hospitals|waste_points&format=json|geojson`) y `GET /api/gis/layers/geojson`:
  * **31 hidrantes** (`16` relevados reales de SAGUAPAC RL + `7` OpenStreetMap Overpass + `8` cobertura de cooperativas)
  * **8 estaciones de bomberos**, **70 hospitales** y **10 puntos de residuos/reciclaje**.

### Incidentes, Interoperabilidad (CAP / GeoJSON), Métricas y Normativa
* `GET /api/incidents` (filtros: `organizationId`, `module`, `zoneId`, `assignedToId`, `status`, `severity`, `category`)
* `GET /api/incidents/my-tasks` — Tareas asignadas al operador autenticado.
* `PATCH /api/incidents/:id/status` — Flujo `detected` → `assigned` → `in_progress` → `verified_closed` (acepta `assignedToId` y `closureNotes`).
* `GET /api/incidents/:id/export/cap` — XML estándar **CAP 1.2 (ITU-T X.1303)**.
* `GET /api/incidents/export/geojson?organizationId=...` — **GeoJSON `FeatureCollection`** (NFPA 950 / ISO 22320) con incidentes, vector de pluma de humo e hidrantes.
* `GET /api/fire-intelligence/lessons` — Casos históricos de incendios en Santa Cruz.
* `GET /api/legal-frameworks` — Marco legal completo (SIPPCI/Ley 449/DS 2995, Ley 602, NB 58000, ISO 22320/22322/7240/45001, NFPA, Ley 755, Ley 1333/RASIM, DL 16998, GAMSC).
* `GET /api/metrics/:organizationId` — KPIs listos para el pitch.
* `GET /api/organizations` & `POST /api/organizations` / `POST /api/organizations/:id/zones`.

### Autenticación, RBAC y Compatibilidad con `frontend/` actual
* `POST /api/auth/login`, `GET /api/auth/me`, `GET/POST /api/users`, `PATCH/DELETE /api/users/:id` — Soporta JWT locales firmados **y tokens de Supabase Auth (Google OAuth)**, auto-provisionando cuentas ciudadanas al primer login.
* **Rutas de compatibilidad `/reports/*` ya incluidas** (`POST /reports/:section`, `GET /reports/:section`, `GET /reports/map`, `GET /reports/me`, `PATCH /reports/:section/:id/status`) para que el `frontend/` existente en `main` funcione contra `backend-v2/` sin romper su contrato actual mientras acopla gradualmente los nuevos campos tácticos.
