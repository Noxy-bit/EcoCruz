# Estado de integración de EcoCruz

El frontend activo está en `frontend/` y consume `backend-v2/`. El directorio `backend-legacy/` se conserva como referencia.

| Funcionalidad | Ruta en v2 | Estado |
|---|---|---|
| Envío con imagen y ubicación | `POST /reports/:section` | Implementado para `basura`, `incendio` y `desague`. |
| Mapa y listas | `GET /reports/map`, `GET /reports/:section` | Implementado. |
| Historial del ciudadano | `GET /reports/mine` | Implementado; requiere sesión. |
| Perfil del panel | `GET /reports/me` | Implementado; devuelve las secciones del perfil. |
| Actualización de estado | `PATCH /reports/:section/:id/status` | Implementado para perfiles institucionales. |
| Exportación por periodo | `GET /reports/export?period=weekly&format=xlsx` | Implementada en XLSX y PDF; periodos diario, semanal, mensual y anual. |
| Administración institucional | `GET/POST /institutions`, `PATCH /institutions/:id/deactivate`, `PATCH /institutions/:id/activate` | Implementada; requiere acceso administrativo. |

## Validación pendiente en un entorno integrado

- Probar el flujo sin `?demo` con un proyecto Supabase de desarrollo: iniciar sesión con Google, enviar un reporte desde un móvil y confirmar su aparición en el historial.
- Comprobar con cuentas institucionales de prueba el cambio de estado, la descarga de XLSX/PDF y la activación y desactivación de cuentas.
- Revisar las políticas de acceso a datos y evidencias en Supabase antes del despliegue público. Las pruebas con datos simulados no validan los permisos ni las integraciones externas.
