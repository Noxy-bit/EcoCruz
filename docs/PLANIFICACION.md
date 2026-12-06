# Planificación del proyecto – Hackatón UPB

## 1. Información general
- **Nombre del proyecto:** EcoCruz (Sistema de Control Ambiental)
- **Equipo:** _integrantes y roles por definir_
- **Fecha / duración:** _por definir_
- **Categoría:** Medio ambiente / ciudad inteligente

## 2. Problema y objetivo
- **Problema:** Los incidentes ambientales urbanos (basura acumulada, incendios, desagües de alcantarillado) se reportan tarde, por canales dispersos y sin seguimiento.
- **Público:** ciudadanos (reportan) y entidades locales o ambientales (atienden).
- **Objetivo:** centralizar el reporte geolocalizado de incidentes y darles seguimiento.

## 3. Solución
Plataforma web/móvil donde el ciudadano reporta con foto y ubicación, y las autoridades gestionan los casos en un panel con mapa.

El sistema se maneja **por secciones**, una por problemática:

| Sección | Color en el mapa | Qué se reporta | Estado del reporte |
|---|---|---|---|
| Basura | Verde | Foto + ubicación. La IA clasifica la basura y cuenta los elementos reciclables | **No** lleva estado; se clasifica por cantidad de elementos reciclables |
| Incendio | Rojo | Foto + ubicación | Sí: pendiente → en atención → resuelto |
| Desagüe | Celeste | Foto + ubicación | Sí: pendiente → en atención → resuelto |

### Perfiles de usuario
- **Perfil libre:** sin registro; cualquier persona reporta cualquier situación (basura, incendio o desagüe) y consulta el mapa.
- **Tres perfiles de gestión (instituciones encargadas):**
  - **Bomberos** (bomberos voluntarios y cuerpos de bomberos de la ciudad) → gestionan los **incendios**.
  - **Cooperativas de agua** de Santa Cruz → gestionan los **desagües** de alcantarillado.
  - **Cooperativas de control de residuos** → gestionan la **basura**.
- **Administrador de la plataforma:** da de alta a las instituciones y ve todo.

### Interfaces (propuesta en planificación, aún no se construye)
Se crearían **4 interfaces** separadas:

| Interfaz | Quién entra | Qué ve y qué hace |
|---|---|---|
| **Usuario (normal)** | Cualquier persona, sin cuenta | Reporta basura, incendio o desagüe con foto + ubicación y consulta el mapa |
| **Incendios** | Cuenta de administrador de bomberos | Recibe las **alertas** de incendio, cambia el estado, ve el mapa rojo |
| **Desagües** | Cuenta de administrador de cooperativa de agua | Recibe las **alertas** de desagüe, cambia el estado, ve el mapa celeste |
| **Basura** | Cuenta de administrador de cooperativa de residuos | Recibe las **alertas** de basura, ve el nivel de reciclables, ve el mapa verde |

- Las tres interfaces de gestión requieren login con cuenta de administrador; cada una solo ve su sección.
- Cuando un usuario reporta, la alerta llega a la interfaz de la sección que le corresponde.
- Hoy la app es una sola pantalla con perfiles; esto implicaría separarla en cuatro. Falta decidir cómo (ver preguntas abiertas, sección 12).

## 4. Alcance (MVP)
- [ ] Tres secciones separadas: basura, incendio y desagüe
- [ ] Reporte de incendio y desagüe: solo foto + ubicación GPS
- [ ] Reporte de basura: foto + ubicación + clasificación con IA (reciclable / no reciclable)
- [ ] Mapa con marcadores por color (verde, rojo, celeste)
- [ ] Estados del reporte solo en incendios y desagües
- [x] Perfil libre y tres perfiles institucionales, cada uno limitado a su sección
- [ ] Panel de administración con filtros (sección, zona, estado, fecha)
- [ ] Reportes con Gemini: documento diario, semanal, mensual o anual en Excel y PDF, con fecha y especificaciones

**Reconocimiento de imágenes con IA: solo para basura.** En incendio y desagüe basta con la foto y la ubicación.

**Fuera de alcance:** notificaciones push/SMS, sensores IoT, estadísticas avanzadas.

## 4.1 Idea a futuro: alerta a la estación de bomberos más cercana (solo planificación, aún no entra al proyecto)
**Idea:** cuando alguien reporta un incendio, la alerta le llega a la **estación de bomberos más cercana** y esta puede **confirmar que va en camino**.

**Estaciones recibidas (11)**
Pasadas por el equipo con su enlace de Google Maps. Las coordenadas y teléfonos se sacaron de Google Maps (vía los place_id) el 5 dic 2026; hay que verificarlas en terreno antes de usarlas.

| # | Estación | Tipo | Latitud | Longitud | Teléfono | Mapa |
|---|---|---|---|---|---|---|
| 1 | Dirección Departamental de Bomberos | Gubernamental (Policía Boliviana) | -17.80078 | -63.17502 | 78111984 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJf2rCSEHo8ZMRjbfcIwM0-is) |
| 2 | Unidad de Bomberos de la Policía Boliviana S.C. | Gubernamental (Policía Boliviana) | -17.80056 | -63.17499 | 78111984 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJgRA9TEHo8ZMRLns4CQhNag8) |
| 3 | Secretaría Municipal de Defensa y Protección Ciudadana (DEM) | Gobierno municipal | -17.79228 | -63.18661 | 3360960 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJXy9YsRbo8ZMRUgRmjAs_Lgk) |
| 4 | Unidad Operativa Bomberos | Gubernamental | -17.76360 | -63.14849 | — | [ver](https://www.google.com/maps/place/?q=place_id:ChIJE9e5VQDn8ZMRj8nDuX2QgJk) |
| 5 | Bomberos Voluntarios UUBR | Voluntarios | -17.81741 | -63.22008 | 78187734 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJMxCJvI7C8ZMRv3hy110sGLY) |
| 6 | Unidad de Bomberos (Av. Unzaga de la Vega) | Voluntarios | -17.81745 | -63.22005 | 78187734 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJLYC7u47C8ZMRLXyo4wAYYJ4) |
| 7 | 1ra Compañía de Bomberos Voluntarios (Fundasol) | Voluntarios | -17.76416 | -63.14838 | 33469000 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJXe4Xyy7m8ZMRM0aDsIBDpz4) |
| 8 | Bomberos Voluntarios (Los Tusequis / 4.º Anillo Noreste) | Voluntarios | -17.76414 | -63.14849 | — | [ver](https://www.google.com/maps/place/?q=place_id:ChIJwawUyS7m8ZMR5-xJrQG_daw) |
| 9 | Bomberos Voluntarios Santa Cruz D-12 | Voluntarios | -17.86286 | -63.18633 | 76336056 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJCbQwGpTr8ZMRunr2VuonLtg) |
| 10 | Bomberos Voluntarios Rescate Urbano (Villa 1.º de Mayo) | Voluntarios | -17.80181 | -63.13376 | 78497627 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJX4925E_p8ZMREQBrrNVyy8k) |
| 11 | Bomberos Voluntarios Guaraní Bolivia (Plan 3000) | Voluntarios | -17.85590 | -63.14847 | 73652281 | [ver](https://www.google.com/maps/place/?q=place_id:ChIJVQrUAuvp8ZMRestw3Q5bSj8) |

Nota: la n.º 3 (DEM, en la Ex-Terminal, zona La Ramada) es una secretaría municipal de defensa civil, quizá no una estación con carros. Hay que confirmar si recibe alertas igual que las demás.

**Cómo funcionaría**
1. Guardar las estaciones con sus coordenadas (nombre, tipo, coordenadas, teléfono).
2. Al llegar un reporte de incendio, calcular la distancia a cada estación y ordenarlas de la más cercana a la más lejana.
3. **La más cercana recibe la alerta** (aparece en su panel de Bomberos como alerta nueva).
4. **Las más lejanas quedan «en alerta»**: ven el incendio como aviso previo, sin tener que salir, por si hace falta apoyo.
5. La estación más cercana pulsa **«Voy en camino»**. El reporte pasa a «en atención» y el ciudadano ve que ya vienen.
6. Si necesita ayuda (la estación la pide con un botón «Solicitar apoyo») o no confirma a tiempo, las estaciones en alerta pasan de aviso a alerta activa, de la más cercana a la más lejana, y cualquiera puede confirmar «Voy en camino».

**Qué habría que conseguir o decidir**
- [x] Coordenadas de las 11 estaciones (obtenidas; falta verificarlas)
- [ ] Varias estaciones comparten punto en el mapa (n.º 1 y 2; 5 y 6; 4, 7 y 8): son 7 ubicaciones distintas, no 11. Confirmar si son la misma sede o si falta ubicar bien alguna
- [ ] Cuántas estaciones quedan «en alerta» (¿todas las demás o solo las 2 o 3 siguientes?)
- [ ] Tiempo de espera antes de activar el apoyo si la estación no confirma
- [ ] Cómo se avisa: solo dentro del panel o también por WhatsApp/SMS (esto último queda fuera del MVP actual)
- [ ] Si la distancia es en línea recta o por ruta (la ruta real necesitaría un servicio de rutas)

**Cambios que implicaría (cuando se decida hacerlo)**
- Tabla de estaciones con coordenadas.
- Nuevo estado del incendio: «Estación en camino», con la estación y la hora de confirmación.
- Asignar cada incendio a una estación principal y registrar las estaciones en alerta (aviso previo / alerta activa).
- Mostrar las alertas en el panel de Bomberos, con el botón «Voy en camino» y el botón «Solicitar apoyo».
- Cada estación necesitaría su propia cuenta de Bomberos (hoy el perfil Bomberos es uno solo).

**Para el pitch:** da una respuesta más rápida y una trazabilidad que hoy no tiene el reporte por llamada.

## 5. Tecnologías
| Área | Tecnología |
|---|---|
| Base de datos y autenticación | Supabase |
| Mapa | Leaflet + OpenStreetMap (gratuito) |
| IA para clasificar basura (reciclable / no reciclable) | Gemini con visión (capa gratuita). Google Lens no tiene API pública oficial, ver riesgos |
| Reportes diarios/semanales/mensuales/anuales (Excel y PDF) | API de Gemini para redactar el contenido, más librerías de exportación |
| Backend base | NestJS + Prisma + Supabase (de `uagrm-clean-backend`) |
| Frontend base | HTML + Firebase (de `EcoUAGRM-App`), a migrar a Supabase |

## 6. Proyectos base (fork en tu cuenta de GitHub `volumedweb`)
Se hizo fork y se clonó en esta carpeta, con todo su historial y directorios:

| Carpeta | Origen | Qué tiene |
|---|---|---|
| `uagrm-clean-backend/` | lanorrron/uagrm-clean-backend | Backend NestJS + Prisma + Supabase: usuarios, invitaciones, guard de autenticación, logger, manejo de errores |
| `EcoUAGRM-App/` | Noxy-bit/EcoUAGRM-App | MVP en un solo `index.html` con geolocalización y Firebase (monitoreo de limpieza de la FICCT-UAGRM) |

**Plan de integración (los dos en uno):**
1. Crear una carpeta única del proyecto, con el backend NestJS y el frontend.
2. Reemplazar Firebase del frontend por Supabase, para usar una sola base de datos.
3. Añadir al esquema de Prisma las tablas de reportes: basura, incendio y desagüe.
4. Añadir los módulos del backend: reportes, clasificación de basura con IA y generación de reportes.
5. Adaptar el mapa a los tres colores y a las tres secciones.

**Resultado:** el proyecto unificado está en `ecocruz/` (ver su `README.md`). Los forks originales siguen intactos en sus carpetas.

## 7. Tareas
| Tarea | Responsable | Estado |
|---|---|---|
| Fork y clonado de los dos repos | | Hecho |
| Unificar los dos proyectos (`ecocruz/`) | | Hecho (falta probar con claves reales) |
| Esquema de BD (3 tipos de reporte) | | Hecho; falta aplicar la migración en Supabase |
| Formulario de reporte por sección | | Hecho |
| Mapa con colores por tipo | | Hecho |
| IA de clasificación de basura | | Hecho; falta probar con la clave de Gemini |
| Generación de reportes Excel/PDF con Gemini | | Hecho; falta probar |
| Perfiles: libre + 3 institucionales (bomberos, agua, residuos) | | Hecho; falta crear las cuentas reales en Supabase |
| Panel de administración | | Parcial: login y cambio de estado; sin filtros |
| Pruebas y demo | | Pendiente |
| Pitch | | Pendiente |

## 8. Cronograma
Ideación → Unificación de proyectos → Desarrollo (reportes, mapa, IA, exportación) → Pruebas con datos de ejemplo → Pitch.

## 9. Riesgos
| Riesgo | Mitigación |
|---|---|
| Google Lens no ofrece API gratuita oficial | Usar Gemini con visión para clasificar la basura |
| Reportes falsos o duplicados | Foto obligatoria y agrupar reportes cercanos |
| Mezclar dos proyectos con tecnologías distintas (Firebase y Supabase) | Migrar todo a Supabase |
| Límites de la capa gratuita de Gemini | Caché de resultados y limitar el uso en la demo |
| Poco tiempo | Limitarse al MVP |

## 10. Pitch
- **Gancho:** un caso real de basura, incendio o desagüe sin atender.
- **Demo:** reportar basura → la IA la clasifica → verla en el mapa en verde. Reportar un incendio → rojo y estado. Generar el reporte mensual en PDF.
- **Cierre:** impacto y próximos pasos.

## 11. Decisiones tomadas
- Cuatro interfaces: usuario (libre) y tres de administrador (incendios, desagües, basura) que reciben las alertas. Solo planificación, aún sin construir.
- Nombre del proyecto: **EcoCruz**.
- Alerta a la estación de bomberos más cercana con confirmación «en camino»: queda en planificación, no entra aún al proyecto.
- Perfil libre para cualquier persona y tres perfiles de gestión: bomberos, cooperativas de agua y cooperativas de residuos.
- Manejo por secciones: incendio, desagüe y basura.
- Colores: verde (basura), rojo (incendio), celeste (desagüe).
- Estado del reporte solo en incendio y desagüe; la basura se clasifica por cantidad de elementos reciclables.
- IA de imágenes solo para basura; en lo demás, foto y ubicación.
- Base: dos proyectos existentes, unidos en uno.
- Base de datos: Supabase. Mapa: Leaflet/OpenStreetMap. IA: Gemini. Reportes: Gemini en Excel y PDF.

## 12. Preguntas abiertas (para ver si hacen falta en el proyecto)
Marca cada una como **sí**, **no** o **después**.

**Interfaces y cuentas**
- [ ] ¿Las 4 interfaces son 4 páginas/enlaces distintos (por ejemplo `/`, `/incendios`, `/desagues`, `/basura`) o una sola app que cambia según la cuenta?
- [ ] ¿Cada institución tiene una cuenta compartida o cada persona/estación tiene la suya (por ejemplo una por estación de bomberos)?
- [ ] ¿Quién crea las cuentas de administrador? ¿Un super-administrador de EcoCruz?
- [ ] ¿El administrador de una institución puede dar de alta a sus propios operadores?

**Alertas**
- [ ] ¿Cómo se entera el administrador de una alerta nueva: solo al abrir el panel, con sonido/aviso en pantalla, o también por WhatsApp/SMS/correo?
- [ ] ¿Las alertas de basura también son «urgentes» o solo se listan?
- [ ] ¿Qué pasa si nadie atiende una alerta (recordatorio, escalar)?

**Reportes de ciudadanos**
- [ ] ¿Hace falta que el ciudadano deje teléfono o nombre (para contactarlo) o se mantiene anónimo?
- [ ] ¿Cómo evitar falsos reportes y duplicados (varias personas reportan el mismo incendio)? ¿Se agrupan por cercanía?
- [ ] ¿El ciudadano puede ver el estado de su reporte (por ejemplo con un código)?
- [ ] ¿Se permite más de una foto o un video corto?

**Estados**
- [ ] ¿Quién cierra un reporte como «resuelto» y hace falta una foto de evidencia al cerrar?
- [ ] ¿Hace falta un estado «rechazado / falso» para los reportes falsos?
- [ ] La basura no tiene estado: ¿cómo sabe la cooperativa que ya recogió? ¿Se necesita «recogido» igual?

**Bomberos y apoyo**
- [ ] ¿Cuántas estaciones quedan «en alerta» además de la más cercana?
- [ ] ¿Quién decide pedir apoyo: la estación con un botón o el sistema por tiempo?
- [ ] ¿La distancia es en línea recta o por ruta?

**Reportes y datos**
- [ ] ¿Los documentos de Gemini los descargan las instituciones o también el administrador general?
- [ ] ¿Se necesita un panel con estadísticas/zonas con más reportes?
- [ ] ¿Se guarda un historial de quién cambió cada estado y cuándo?

**Pitch y entrega**
- [ ] ¿Qué se muestra en la demo: datos reales o simulados?
- [ ] ¿Dónde se publica (hosting) para que el jurado lo abra desde su celular?
- [ ] ¿La app se usa en el navegador o hay que instalarla (PWA)?
