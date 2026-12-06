# Integración frontend (diseño de Brayan) + backend-v2 (Noxy-bit)

Decisión del equipo: **el frontend es el de `frontend/`** (diseño EcoCruz móvil + paneles de PC) y **todo el backend y la base de datos son los de `backend-v2/`**.
El backend anterior (NestJS v1) se conserva en `backend-legacy/` solo como referencia.

`frontend/config.js` apunta ahora a `http://localhost:3001` (puerto de `backend-v2`). Las rutas `/reports/*` de compatibilidad ya cubren: reportar, listar, mapa, `me` y cambio de estado.

## Lo que el frontend usa y `backend-v2` aún no expone
| Función del frontend | Ruta que espera | Estado en backend-v2 |
|---|---|---|
| Mis reportes (historial del ciudadano con Google) | `GET /reports/mine` (devuelve los reportes del usuario autenticado; `type`, `status`, `imageUrl`, `description`, `created_at`) | Falta. Los reportes deben guardar el usuario que reporta |
| Exportar Excel/PDF por período en los paneles | `GET /reports/export?period=daily\|weekly\|monthly\|yearly&format=xlsx\|pdf` | Falta (existe en `backend-legacy`) |
| Crear / dar de baja cuentas de instituciones (`admin.html`) | `GET/POST /institutions`, `PATCH /institutions/:id/deactivate` y `/activate` | Falta; en v2 hay `/api/users` y `/organizations`, hay que mapearlo (o adaptar `admin.html`) |
| Enviar reporte con foto | `POST /reports/:section` con `image` (data URL), `latitude`, `longitude`, `description` | Cubierto por compatibilidad |

Tras aplicar el esquema de v2 en Supabase, probar el flujo completo con `?demo` desactivado.
