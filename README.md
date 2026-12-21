# EcoCruz

MVP de control ambiental: los ciudadanos reportan **basura**, **incendios** y **desagües** con foto + ubicación.
Une dos proyectos base: `uagrm-clean-backend` (NestJS + Prisma + Supabase) y `EcoUAGRM-App` (frontend de cámara + GPS).

| Sección | Color del mapa | Estado | IA |
|---|---|---|---|
| Basura | Verde | No; se clasifica por cantidad de reciclables | Gemini (visión): reciclable / no reciclable |
| Incendio | Rojo | Pendiente → En atención → Resuelto | No |
| Desagüe | Celeste | Pendiente → En atención → Resuelto | No |

## Perfiles
| Perfil | Acceso | Qué puede hacer |
|---|---|---|
| **Libre** | Sin login, cualquier persona | Reportar basura, incendio o desagüe y ver el mapa |
| **Bomberos** (`BOMBEROS`) | Login institucional | Gestionar el estado de los **incendios** y exportar su documento |
| **Cooperativa de agua** (`COOPERATIVA_AGUA`) | Login institucional | Gestionar el estado de los **desagües** y exportar su documento |
| **Cooperativa de residuos** (`COOPERATIVA_RESIDUOS`) | Login institucional | Ver la **basura** (niveles de reciclables) y exportar su documento |
| **Administrador** (`ADMIN`) | Login | Todo; invita y asigna los perfiles institucionales |

Ver el modo demo: `frontend/index.html?demo=1` (perfil libre) o `?demo=1&rol=bomberos|agua|residuos|admin`.

## Estructura
- `backend/` API NestJS: reportes, IA de basura, exportación Excel/PDF, autenticación con Supabase.
- `frontend/` web móvil (HTML + Leaflet/OpenStreetMap + supabase-js).

## Puesta en marcha

Para actualizar una base con solicitudes de eliminación existentes, aplica
`backend-v2/supabase/account-deletion-requests.sql` antes de ejecutar
`prisma db push` o desplegar la API. La cola conserva el identificador
original aun cuando se elimina la cuenta.
1. Crear un proyecto en Supabase y un bucket público llamado `reportes` (Storage).
2. `cd backend && cp .env.example .env` y completar las claves (Supabase y `GEMINI_API_KEY`, gratis en Google AI Studio).
3. `npx prisma migrate deploy` (crea las tablas) y `npm run start:dev`.
4. En `frontend/config.js` poner la URL del API y las claves públicas de Supabase.
5. Servir `frontend/` con cualquier servidor estático (la cámara y el GPS exigen https o localhost).

## API
| Método | Ruta | Acceso |
|---|---|---|
| POST | `/reports/basura` · `/incendio` · `/desague` | público |
| GET | `/reports/map` · `/basura` · `/incendio` · `/desague` | público |
| GET | `/reports/me` (perfil y secciones que gestiona) | cualquier perfil institucional |
| PATCH | `/reports/incendio/:id/status` | ADMIN, BOMBEROS |
| PATCH | `/reports/desague/:id/status` | ADMIN, COOPERATIVA_AGUA |
| GET | `/reports/export?period=daily\|weekly\|monthly\|yearly&format=xlsx\|pdf` | perfiles institucionales; cada uno exporta solo su sección |

Niveles de reciclables (basura): 0 → NONE, 1–3 → LOW, 4–7 → MEDIUM, 8+ → HIGH.
