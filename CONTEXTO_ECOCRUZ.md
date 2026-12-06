# CONTEXTO_ECOCRUZ.md — Guía Maestra de Arquitectura y Continuidad (Devin + Claude)

> **Estado del repo `volumedweb/EcoCruz` en la rama `feat/ecocruz-v2-hackathon`:**
> - `frontend/` y `backend/` originales de `main` (`6660748`) permanecen **100% intactos** (cero archivos modificados, movidos o borrados).
> - Toda la evolución v2 está en carpetas nuevas dedicadas: `backend-v2/`, `data-v2/`, `infra/`, `docs/ecocruz-v2/`, más `INTEGRACION_BACKEND_V2.md` y este `CONTEXTO_ECOCRUZ.md`.

---

## 1. Arquitectura Final EcoCruz v2 (CambaTech 4.0 · IEEE UPB 4.0)

Un solo motor multi-tenant escalable (**NestJS 11 + TypeScript + Prisma 6.19 + Supabase PostgreSQL/Storage/Realtime + Gemini Vision `@google/genai`**) que unifica **3 verticales** con foco demo estrella en **Eco-Incendios + Hidrantes Operativos** (Eje 03 — Seguridad Industrial Inteligente):

1. **`eco_incendios`** (Vertical estrella): incendios estructurales, industriales, eléctricos, químicos, de interfase, falta de EPP y obstrucción de rutas.
2. **`eco_basura`**: residuos sólidos, segregación/reciclaje, acumulación crítica y residuos peligrosos.
3. **`eco_alcantarillado`**: drenaje pluvial, desbordes, fugas de agua y fallas de hidrantes.

### Flujo de Ejecución (`POST /api/vision/analyze`)
`Webcam / Upload` → `Supabase Storage (evidences)` → `VisionProvider` (`Gemini` o `Mock` fallback) → `WindService` (**Open-Meteo** en vivo + fallback Santa Cruz) → `HydrantsService` (top 3 operativos + alerta de obstrucción/daño cercano) → `FireIntelligenceService` (lecciones históricas locales) → `LegalService` (normativas Bolivia/ISO/NFPA) → `RoutingService` (despacho gradual Nivel 1/2/3) → `AlertsService` (Realtime + webhooks) → `IncentivesService` (anti-spam 1 crédito por incidente).

---

## 2. Reglas Técnicas del Jurado / Mentores (Obligatorias)

Aplicadas tras mentoría directa con **Ing. Andrés G. Pérez La Fuente** (CEO Engineering Insights DATA — SIPPCI/NFPA/API/AWWA/CCPS/ISO) y especialista en gestión municipal:

1. **Caracterización del Fuego + Árbol de Decisión (SIPPCI / NFPA):**
   - Clasificación obligatoria `fire_class`: `A | B | C | D | K | mixed | none`.
   - `recommended_extinguishing_agent`: `water_fog | afff_foam | co2 | dry_chemical_pqs | wet_chemical_k | class_d_powder | containment_only`.
   - `prohibited_agents`: ej. `["water_jet"]` en fuegos eléctricos (`C`), combustibles (`B`) o aceites/grasas vegetales (`K`) para evitar electrocución o boilover.
   - `estimated_fire_load_level`: `bajo | medio | alto` (Art. 19 DS 2995).
   - `decision_tree_rationale`: explicación paso a paso (`Caso → Árbol de decisión → Matriz → Decisión normativa`).
2. **Pluma de Viento en Tiempo Real:**
   - Vector de humo `(wind_direction_deg + 180) % 360` y flanco de ataque seguro (contra el origen del viento) para evitar visibilidad cero e inhalación tóxica.
3. **Problema Real de Hidrantes (SAGUAPAC + Cooperativas):**
   - SAGUAPAC muestra tipo y dirección pero **no estado operativo ni presión**. EcoCruz agrega `operational_status` (`operational`, `low_pressure`, `damaged`, `obstructed`, `out_of_service`, `unverified`) y `hydrant_type` (`columna` | `subterraneo`), alertando mayor riesgo de obstrucción superficial en subterráneos (**Art. 23 DS 2995**) y generando tickets automáticos hacia `SAGUAPAC`, `COOPLAN_LTDA`, `COOPAPPI_RL` o `COSPAIL_RL`.
4. **Escalamiento Gradual e Interoperabilidad:**
   - Nivel 1 (`low/medium`): Brigada HSE + DEM + GAMSCS.
   - Nivel 2 (`high`): Bomberos Policía (Ley 449) + Bomberos Voluntarios + SAGUAPAC.
   - Nivel 3 (`critical`): Defensa Civil + SDCAM + alerta pública **ISO 22322**.
   - Estándares: **CAP 1.2 XML (ITU-T X.1303)** y **GeoJSON (NFPA 950 / ISO 22320)**.
5. **Casos Históricos de Santa Cruz (`fire_case_lessons`):**
   - Importadora China Cruz (Nov 2026, 3er Anillo Roca y Coronado), Wet Chemical (déficit AFFF), Comerciales 8vo Anillo (sin SIPPCI ni mapa de hidrantes).
6. **Marco Legal Cargado (`legal_frameworks`):**
   - Ley 449 / DS 2995 (SIPPCI), Ley 602, NB 58000, ISO 22320/22322/7240/45001, NFPA 10/72/950/1225/1710/1720, Ley 755, Ley 1333/RASIM, DL 16998 y GAMSC.

---

## 3. Endpoints Reales (`backend-v2/`, Swagger en `/api/docs`)

* **Salud:** `GET /api/health`
* **Auth & RBAC:** `POST /api/auth/login`, `GET /api/auth/me`, `GET/POST /api/users`, `PATCH/DELETE /api/users/:id`
  * 5 cuentas seed listas (`EcoCruz2026!`): `admin@ecocruz.bo`, `hse@agroindustrial.bo`, `operador@agroindustrial.bo`, `bomberos@ecocruz.bo`, `ciudadano@ecocruz.bo`.
* **Visión & Análisis:** `POST /api/vision/analyze` (`multipart/form-data` o `image_base64`, con `demo_scenario`: `fire_industrial_oil` | `waste_critical` | `sewer_hydrant_fail`).
* **Hidrantes & GIS SCZ:** `GET /api/hydrants`, `GET /api/hydrants/nearby?lat=&lon=&radius_m=`, `PATCH /api/hydrants/:id/status`, `GET /api/gis/layers`, `GET /api/gis/layers/geojson`.
* **Incidentes & Exportación:** `GET /api/incidents`, `GET /api/incidents/my-tasks`, `GET /api/incidents/:id`, `PATCH /api/incidents/:id/status`, `GET /api/incidents/:id/export/cap`, `GET /api/incidents/export/geojson`.
* **Inteligencia, Métricas, Normativa & Multi-Tenant:** `GET /api/fire-intelligence/lessons`, `GET /api/legal-frameworks`, `GET /api/metrics/:organizationId`, `GET /api/incentives/:organizationId`, `GET /api/alerts/:organizationId`, `GET/POST /api/organizations`, `GET/POST /api/organizations/:id/zones`.
* **Compatibilidad con `frontend/` v1:** `POST /reports/:section`, `GET /reports/:section`, `GET /reports/map`, `GET /reports/me`, `PATCH /reports/:section/:id/status`.

---

## 4. Qué falta pulir (Próximos pasos para Claude & Devin)

1. **Acoplar `frontend/` de `main` a `backend-v2/`** (ver `INTEGRACION_BACKEND_V2.md`): conectar la vista `incendios.html` a `/api/vision/analyze`, capa de hidrantes `/api/hydrants` + `/api/gis/layers`, cono de viento y descarga CAP/GeoJSON manteniendo la estética Ubuntu/marfil/menta de `eco-theme.css`.
2. **Integración de `admin.html` y vista `operator`:** conectar creación/gestión de usuarios (`/api/users`) y asignación de tickets (`assignedToId`) manteniendo el login con Google de Supabase para ciudadanos.
3. **Producción / Demo final:** setear `DEMO_BYPASS_AUTH=false` si se quiere demo estricta con login, configurar `GEMINI_API_KEY` real con `VISION_FALLBACK_ON_ERROR=true`, y probar túnel HTTPS (`infra/start-live-demo.sh`) para cámara móvil en vivo.
4. **Post-hackathon:** pilotos en producción planificados para **Q1/Q2 2027**.
