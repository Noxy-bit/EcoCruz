# Planificación del proyecto – Hackatón UPB

## 1. Información general
- **Nombre del proyecto:** EcoCruz (Sistema de Control Ambiental)
- **Lema:** «Una iniciativa para una SCZ más verde» (SCZ = Santa Cruz)
- **Equipo:** **Camba Tech** (integrantes y roles por definir)
- **Fecha / duración:** _por definir_
- **Categoría:** Medio ambiente / ciudad inteligente

## 2. Problema y objetivo
- **Problema:** Los incidentes ambientales urbanos (basura acumulada, incendios, desagües de alcantarillado) se reportan tarde, por canales dispersos y sin seguimiento.
- **Público:** ciudadanos (reportan) y entidades locales o ambientales (atienden).
- **Objetivo:** centralizar el reporte geolocalizado de incidentes y darles seguimiento.
- **Problemática (del pizarrón):** logística ambiental deficiente; falta de inclusión ciudadana; normativa aplicable por revisar (la tercera viñeta del pizarrón no se leía).

## 3. Solución
Plataforma web/móvil donde el ciudadano reporta con foto y ubicación, y las autoridades gestionan los casos en un panel con mapa.

El sistema se maneja **por secciones**, una por problemática:

| Sección | Color en el mapa | Qué se reporta | Estado del reporte |
|---|---|---|---|
| Basura | Verde | Foto + ubicación (**sin clasificación con IA**) | **No** lleva estado (por ahora; ver pregunta 30) |
| Incendio | Rojo | Foto + ubicación; la IA describe el tipo de incendio (propuesta del pizarrón, por confirmar) | Sí: pendiente → en atención → resuelto |
| Desagüe | Celeste | Foto + ubicación | Sí: pendiente → en atención → resuelto |

### Perfiles de usuario
- **Usuario (ciudadano):** inicia sesión con su **cuenta de Google (correo)** para reportar basura, incendio o desagüe y consultar el mapa.
- **Tres perfiles de gestión (instituciones encargadas):**
  - **Bomberos** (voluntarios y cuerpos de bomberos de la ciudad) → gestionan los **incendios**.
  - **Cooperativas de agua** de Santa Cruz → gestionan los **desagües** de alcantarillado.
  - **Cooperativas de control de residuos** → gestionan la **basura**.
- **Administrador de la plataforma:** por ahora lo hace el **equipo del proyecto** (alta de instituciones y cuentas). A futuro, ver sección 3.2.

### Cuatro interfaces (propuesta, aún no se construye)
| Interfaz | Dispositivo | Quién entra | Qué hace |
|---|---|---|---|
| **Usuario** | **Celular** (diseño móvil primero) | Ciudadano con cuenta de Google | Reporta, ve el mapa y el estado de sus reportes |
| **Incendios** | **Computadora** (pantalla ancha) | Administrador de bomberos | Lista de alertas con alarma sonora, cambia estados, mapa rojo |
| **Desagües** | **Computadora** (pantalla ancha) | Administrador de cooperativa de agua | Lista de alertas con sonido, cambia estados, mapa celeste |
| **Basura** | **Computadora** (pantalla ancha) | Administrador de cooperativa de residuos | Lista de alertas con sonido, mapa verde |

**Enfoque por dispositivo**
- **Usuario → celular:** usa la cámara y el GPS del teléfono, botones grandes y una sola columna.
- **Gestión → computadora:** pantalla ancha con la lista de alertas junto al mapa, y las bocinas del computador para el sonido y la alarma. Es lo que hace posible la alarma de incendio por ahora (y las sirenas a futuro).

Las tres de gestión piden login y cada una solo ve su sección. Hoy la app es una sola pantalla con perfiles; separarla en cuatro es trabajo pendiente.

## 3.1 Funcionamiento de cada perfil

### Usuario (ciudadano)
- **Cuenta:** inicia sesión con **Google** (correo). No hay formulario de registro propio ni contraseña que guardar. El reporte queda asociado a su correo.
- **Reporta:** elige la sección (basura, incendio o desagüe), toma la foto y el GPS y envía.
  - Basura y desagüe: solo foto + ubicación.
  - Incendio: foto + ubicación; la IA describe el tipo de incendio (por confirmar).
- **Ve:** el mapa con los tres colores y la lista de sus propios reportes con su estado (en incendio y desagüe).
- **Datos que se guardan:** el correo de Google y el nombre que Google entrega. Falta definir si además se pide teléfono.

### Incendios (bomberos)
- **Cuenta:** administrador de bomberos (una por institución o por estación, por definir).
- **Alertas:** cada incendio reportado entra a una **lista de alertas** y suena una **alarma fuerte por las bocinas del computador**, distinta a la de los otros perfiles, para que se oiga como alerta.
  - Ahora: salida de audio del computador.
  - A futuro: **sirenas en las estaciones** (ver 4.1).
- **Gestiona:** ve el reporte (foto, ubicación en el mapa rojo, hora) y cambia el estado: pendiente → en atención → resuelto.
- **IA (propuesta del pizarrón):** descripción automática del tipo de incendio a partir de la foto, para que la estación sepa qué enfrenta.
- **Ideas del pizarrón a futuro:** plano de hidrantes en el mapa y detección de la columna de humo en la foto.
- **A futuro (4.1):** la alerta llega primero a la estación más cercana, que confirma «Voy en camino»; las demás quedan en alerta de apoyo.
- **Reportes:** descarga el documento diario, semanal, mensual o anual (Excel y PDF) solo de incendios.

### Desagües (cooperativas de agua)
- **Cuenta:** administrador de la cooperativa de agua.
- **Alertas:** cada desagüe reportado entra a la **lista de alertas** y suena un **sonido de notificación** (más suave que el de incendio).
- **Gestiona:** ve foto y ubicación en el mapa celeste y cambia el estado: pendiente → en atención → resuelto.
- **Reportes:** documento diario, semanal, mensual o anual (Excel y PDF) solo de desagües.

### Basura (cooperativas de control de residuos)
- **Cuenta:** administrador de la cooperativa de residuos.
- **Alertas:** cada reporte de basura entra a la **lista** y suena un **sonido de notificación**.
- **Ve:** foto, ubicación en el mapa verde, hora y descripción del ciudadano. **Sin clasificación con IA.**
- **Por qué se quitó la IA:** las cooperativas de recojo no reclaman por reciclaje y el reciclaje es voluntario (la gente lleva sus residuos, no los reporta). Lo que sí se reporta es **basura acumulada que hay que recoger**.
- **Estado:** no lleva por ahora; con la IA fuera, conviene decidir si hace falta «recogido» (pregunta 30).
- **Reportes:** documento diario, semanal, mensual o anual (Excel y PDF) solo de basura.

### Cómo funcionan las alertas (todas las interfaces de gestión)
| Aspecto | Ahora | A futuro |
|---|---|---|
| Aviso | Lista de reportes nuevos + sonido de notificación al llegar uno | Aviso por WhatsApp/SMS **a los administradores de las instituciones** (no a los ciudadanos), para cuando no tienen el panel abierto |
| Incendio | Alarma fuerte en las bocinas del computador | Sirenas en las estaciones de bomberos |
| Condición | El panel debe estar abierto con el sonido activado | Aviso aunque el panel esté cerrado |

## 3.2 Futuro: administrador de la plataforma
- **Ahora:** el **equipo del proyecto** administra la plataforma: da de alta a las instituciones, crea las cuentas de gestión y puede ver todo.
- **A futuro:** se espera que la **Gobernación** asuma ese rol: dar de alta instituciones, administrar cuentas y ver todas las secciones.
- **Para el pitch:** muestra un camino claro de adopción por una entidad pública.
- **Por definir:** qué permisos tendría la Gobernación y cómo se traspasa la administración del equipo a ella.

## 3.3 Instituciones por módulo (del pizarrón)
Los módulos del pizarrón se llaman **Eco-Incendios**, **Eco-Basura** y **Eco-Alcantarillado**. Cada reporte llega a la institución encargada.

| Módulo | Instituciones | Nota |
|---|---|---|
| Eco-Incendios | Bomberos (voluntarios y departamentales), **DEM**, **SDCAM**, **GAMSCS** (Gobierno Autónomo Municipal de Santa Cruz de la Sierra), **Defensa Civil** [?] | El pizarrón decía «Defensa Cruz»; hay que confirmar el nombre. Que la DEM esté aquí responde en parte la pregunta 17 |
| Eco-Basura | Cooperativas de control de residuos | El pizarrón no nombra la institución; la investigación mencionó EMACRUZ (por verificar) |
| Eco-Alcantarillado | **Saguapac**, **Cooplan LTDA**, **Coopappi RL**, **Cospail RL** | Son las cooperativas de agua del perfil de desagües |

**Reporte gradual en incendios** (pizarrón): el aviso llegaría de forma gradual, por niveles o según la magnitud. Encaja con la escalada de la sección 4.1 (estación más cercana → apoyo de las demás); falta confirmar el sentido exacto.

## 3.4 Arquitectura propuesta (del pizarrón)
```
[App móvil: foto + ubicación + tipo]
        ↓
[Servidor / API]
        ↓
[IA: descripción del incendio (por confirmar)]
        ↓
[Enrutador de instituciones]
        ↓
[Institución encargada] → [Seguimiento]
```
- El **enrutador** decide a qué institución va cada reporte según su tipo (y, en incendios, según la estación más cercana).
- Con la IA fuera de basura, la IA solo describiría incendios (por confirmar) y redactaría los documentos de Gemini.

## 3.5 Diseño visual de la app (referencia del equipo)
Boceto de la pantalla del usuario (celular): [diseno/referencia-app-usuario.png](diseno/referencia-app-usuario.png). Es el diseño de referencia para la interfaz de usuario.

**Logo:** EcoCruz con el lema «Una iniciativa para una SCZ más verde» (verde claro y verde oscuro sobre marfil, con hojas en la E y la O). Original en [diseno/logo-ecocruz-original.png](diseno/logo-ecocruz-original.png). Ya está en el encabezado de la app, en `ecocruz/frontend/` (`logo-header.png`, `logo-ecocruz.png` y `favicon.png`).

**Paleta (regla 60 / 30 / 10)**
| Rol | Color | HEX | Uso |
|---|---|---|---|
| 60 % principal | Marfil antiguo | `#F4F1EA` | Fondo general y áreas de lectura |
| 60 % superficie secundaria | Marfil suave | `#EAE5D9` | Tarjetas inactivas, campos y divisores |
| 30 % secundario | Verde oscuro | `#102A1E` | Encabezado, navegación inferior, tarjetas de estado y textos principales |
| 10 % acento | Verde claro | `#34D399` | Botón principal, borde de selección, pines del GPS e indicadores de progreso |
| Apoyo | Blanco puro | `#FFFFFF` | Texto e íconos sobre el verde oscuro, y tarjetas destacadas |

**Qué muestra la pantalla de reporte**
- **Encabezado:** logo con iniciales, nombre, distrito y calle actuales, y una campana de notificaciones.
- **Ubicación GPS actual:** calle detectada con el distintivo «GPS OK».
- **Categoría del incidente** (se elige una tarjeta): «Enrutamiento auto» a la derecha.
- **Destino automático:** tarjeta oscura que dice a qué institución llegará el reporte (en el ejemplo, SAGUAPAC, con su jurisdicción y teléfonos de emergencia).
- **Evidencia fotográfica:** botón «+ Foto», con GPS y hora incluidos.
- **Botón principal:** «Enviar reporte ahora».
- **Navegación inferior:** Reportar, Mapa y Tickets.

**Cómo se aplica al plan**
- Los colores de la paleta son los de la **interfaz**. Los colores del **mapa** siguen siendo verde (basura), rojo (incendio) y celeste (desagüe).
- La tarjeta «Destino automático» muestra el **enrutador de instituciones** de la sección 3.4.
- «Tickets» sería la lista de reportes del usuario con su estado.
- Aplica a la interfaz de **celular**. Las tres de **computadora** usarían la misma paleta, a decidir.

**Diferencias entre el boceto y el plan (por resolver)**
| Boceto | Plan actual | Qué decidir |
|---|---|---|
| Nombre «ECOALERTA SCZ» | EcoCruz | ¿Se mantiene EcoCruz? Hay que cambiar el nombre en el diseño |
| 4 categorías: alcantarillado sanitario, drenaje pluvial, basura en vía, escombros y poda | 3 secciones: basura, incendio y desagüe | El boceto **no tiene incendio**. ¿Se agrega? ¿Se separan alcantarillado y drenaje pluvial? ¿Entran escombros y poda? |
| Pestaña «Tickets» | «Mis reportes» con su estado | ¿Cada reporte es un ticket con número? |
| «Jurisdicción AAPS» y teléfonos de emergencia | No contemplado | ¿Se muestra la jurisdicción y los contactos de la institución? |
| Distrito 1 en el encabezado | No contemplado | ¿Se detecta el distrito para enrutar? |
| El verde claro de acento y el verde de basura son parecidos | Basura verde en el mapa | Distinguirlos para no confundir el botón con la categoría |

## 4. Alcance (MVP)
- [ ] Tres secciones separadas: basura, incendio y desagüe
- [ ] Reporte de incendio y desagüe: solo foto + ubicación GPS
- [ ] Reporte de basura: foto + ubicación (sin clasificación con IA)
- [ ] Mapa con marcadores por color (verde, rojo, celeste)
- [ ] Estados del reporte solo en incendios y desagües
- [ ] Inicio de sesión del ciudadano con Google
- [x] Tres perfiles institucionales, cada uno limitado a su sección
- [ ] Lista de alertas con sonido en cada interfaz de gestión; en incendio, alarma fuerte por las bocinas del computador
- [ ] Panel de administración con filtros (sección, zona, estado, fecha)
- [ ] Reportes con Gemini: documento diario, semanal, mensual o anual en Excel y PDF, con fecha y especificaciones

**IA de imágenes:** se quita de basura. Queda como propuesta la descripción del tipo de incendio. En desagüe y basura basta con la foto y la ubicación.

**Fuera de alcance (por ahora):** notificaciones push/SMS/WhatsApp, sirenas físicas en las estaciones, sensores IoT, estadísticas avanzadas.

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
3. **La más cercana recibe la alerta** (aparece en su panel de Bomberos como alerta nueva, con la alarma sonora).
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

### 5.1 Ya definido (se aplica)
| Área | Tecnología | Estado |
|---|---|---|
| Base de datos | Supabase (PostgreSQL) | Definido |
| Fotos de los reportes | Supabase Storage | Definido |
| Login del ciudadano | Google, vía Supabase Auth | Definido; falta crear las credenciales en Google Cloud y activarlas en Supabase |
| Login de las instituciones | Cuentas de administrador en Supabase Auth, con rol por institución | Definido; falta crear las cuentas |
| Mapa | Leaflet + OpenStreetMap (gratuito) | Definido |
| Backend | NestJS + Prisma (de `uagrm-clean-backend`) | Definido |
| Frontend | HTML + JavaScript, con Supabase en lugar de Firebase | Definido; falta decidir cómo se parte en 4 interfaces |
| IA | Gemini: redacta los documentos; describe incendios (por confirmar). Ya no clasifica basura | Definido en parte |
| Reportes diarios, semanales, mensuales y anuales | Gemini para el texto, más Excel y PDF | Definido |
| Estaciones de bomberos | 11 estaciones con coordenadas, ver 4.1 | Datos listos; falta verificarlos |

### 5.2 Por decidir (qué aplicar o resolver)
| # | Tema | Por qué hay que decidirlo | Opciones | Recomendación | Prioridad |
|---|---|---|---|---|---|
| T1 | **Alertas en tiempo real**: cómo se entera el panel de un reporte nuevo | De esto depende la lista y el sonido de alerta | Supabase Realtime, WebSockets propios, consultar cada pocos segundos | Supabase Realtime (ya se usa Supabase) | MVP, alta |
| T2 | **Sonido y alarma** en el navegador | Los navegadores bloquean el audio hasta que el usuario interactúa | Audio del navegador con botón «Activar sonido» al entrar | Botón «Activar sonido» + dos sonidos: suave y alarma fuerte para incendio | MVP, alta |
| T3 | **Estructura del frontend**: 4 interfaces | Hoy es una sola pantalla; la de usuario es para celular y las tres de gestión para computadora | 4 páginas HTML; una app con framework (React, Vue); una sola app que cambia según la cuenta | 4 páginas HTML sin framework (1 móvil + 3 de escritorio), para llegar a tiempo | MVP, alta |
| T4 | **Hosting**: dónde se publica | El jurado debe abrirla desde su celular | Servicios gratuitos para el frontend y para el backend | Un hosting gratuito para cada parte | MVP, alta |
| T5 | **Navegador o instalable (PWA)** | Define si el celular la usa como app | Solo navegador; PWA | Usuario en el navegador del celular y gestión en el navegador del computador; PWA después | MVP, media |
| T6 | **IA de incendios**: si entra al MVP | Cambia el alcance y el uso de Gemini | Descripción con Gemini y visión; no incluirla | Decidir con el equipo; si entra, categorías simples | MVP, media |
| T7 | **Cuentas de las instituciones**: quién las crea y cómo | Hay que dar de alta a bomberos y cooperativas | A mano en Supabase; un panel de administrador | A mano en el MVP; el panel queda para cuando lo asuma la Gobernación | MVP, media |
| T8 | **Priorización de basura sin IA** | La IA ya no ordena los reportes | Por antigüedad; por cantidad de reportes en la zona | Por antigüedad y reportes cercanos | MVP, media |
| T9 | **Cálculo de la estación más cercana** | Es la base de la alerta de bomberos | Línea recta; ruta real con un servicio de rutas | Línea recta primero | Futuro (4.1) |
| T10 | **Aviso por WhatsApp o SMS** a los administradores | Para cuando el panel está cerrado | WhatsApp Business, SMS de un proveedor | Sin definir; investigar costos | Futuro |
| T11 | **Sirenas en las estaciones** | Reemplazarían las bocinas del computador | Sirena conectada a internet, módulo con relé | Sin definir; investigar con las estaciones | Futuro |
| T12 | **Plano de hidrantes** | Es una idea del pizarrón | Conseguir los datos de la institución; dibujarlos a mano en el mapa | Sin definir; primero conseguir la fuente | Futuro |
| T13 | **Detección de la columna de humo** | Es una idea del pizarrón | Modelo de visión; análisis con Gemini | Sin definir | Futuro |
| T14 | **Seguridad y privacidad**: correo y ubicación del ciudadano | Se guardan datos personales | Reglas de acceso por rol en Supabase; qué datos ve cada institución | Reglas por rol y mostrar solo lo necesario | MVP, media |
| T15 | **Pruebas**: datos y claves para probar de punta a punta | Nada se ha probado con claves reales | Cuenta de Supabase y clave de Gemini del equipo | Crear el proyecto de Supabase y la clave cuanto antes | MVP, alta |

**Herramientas del equipo para desarrollar (del pizarrón):** Claude, Gemini, OpenCode + CLI, MCPs, Perplexity; también aparecen Devin, Agy + CLI y AudioMass (audio de la presentación) [?].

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
4. Añadir los módulos del backend: reportes y generación de reportes (la clasificación de basura con IA se quitó).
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
| Quitar la clasificación con IA de basura (el código actual aún la tiene) | | Pendiente (cambio nuevo del plan) |
| Generación de reportes Excel/PDF con Gemini | | Hecho; falta probar |
| Perfiles: 3 institucionales (bomberos, agua, residuos) | | Hecho; falta crear las cuentas reales en Supabase |
| Login del ciudadano con Google (hoy el reporte es sin cuenta) | | Pendiente (cambio nuevo del plan) |
| Lista de alertas con sonido y alarma de incendio | | Pendiente (cambio nuevo del plan) |
| Panel de administración | | Parcial: login y cambio de estado; sin filtros |
| Panel de incendios para computadora (`incendios.html`: lista, mapa, alarma con sonido, filtros, estados, Excel y PDF) | | Hecho en modo demo; falta probar con el servidor y el login real |
| Paneles de desagües (`desagues.html`) y basura (`basura.html`) para computadora, con aviso sonoro suave | | Hecho en modo demo; falta probar con el servidor y el login real |
| Decisiones técnicas por tomar (tabla 5.2, T1 a T15) | | Pendiente |
| Pruebas y demo | | Pendiente |
| Pitch | | Pendiente |

## 8. Cronograma
Ideación → Unificación de proyectos → Desarrollo (reportes, mapa, IA, exportación) → Pruebas con datos de ejemplo → Pitch.

## 9. Riesgos
| Riesgo | Mitigación |
|---|---|
| Google Lens no ofrece API gratuita oficial | Ya no se usa para basura; si se usa IA en incendios, será Gemini con visión |
| Reportes falsos o duplicados | Cuenta obligatoria, foto obligatoria y agrupar reportes cercanos |
| Los navegadores bloquean el sonido hasta que el usuario interactúa, y el panel debe estar abierto | Botón «Activar sonido» al iniciar sesión y mantener el panel abierto en la central |
| Mezclar dos proyectos con tecnologías distintas (Firebase y Supabase) | Migrar todo a Supabase |
| Límites de la capa gratuita de Gemini | Caché de resultados y limitar el uso en la demo |
| Poco tiempo | Limitarse al MVP |

## 10. Pitch
- **Gancho:** un caso real de basura, incendio o desagüe sin atender.
- **Demo:** mostrar el celular (usuario) y la computadora (panel con alarma) al mismo tiempo. Entrar con Google → reportar basura → verla en el mapa en verde. Reportar un incendio → rojo, descripción de la IA, alarma y estado. Generar el reporte mensual en PDF.
- **Cierre:** impacto y próximos pasos.

## 11. Decisiones tomadas
- El ciudadano inicia sesión con su cuenta de Google para reportar (ya no es perfil libre).
- Los avisos por WhatsApp/SMS, a futuro, serían para los administradores de las instituciones.
- Se integra la información del pizarrón: módulos Eco-Incendios, Eco-Basura y Eco-Alcantarillado, instituciones por módulo y arquitectura con enrutador.
- Alertas: lista + sonido de notificación; en incendio, alarma fuerte por las bocinas del computador. A futuro, sirenas en las estaciones.
- Administrador de la plataforma: el equipo por ahora; a futuro la Gobernación.
- Diseño visual: paleta marfil, verde oscuro y verde claro (60/30/10) según el boceto del equipo; el nombre y las categorías del boceto están por conciliar con el plan.
- El sonido de los paneles de computadora está **siempre activo**: no se puede apagar. El navegador exige un primer clic en la página para permitir audio, así que el panel avisa y se desbloquea con cualquier clic. En la computadora de la central, el navegador se puede abrir con la opción `--autoplay-policy=no-user-gesture-required` para que suene sin ese clic.
- Dispositivos: la interfaz de usuario es para celular y las tres de gestión (incendios, desagües, basura) son para computadora.
- Cuatro interfaces: usuario y tres de administrador (incendios, desagües, basura) que reciben las alertas. Solo planificación, aún sin construir.
- Nombre del proyecto: **EcoCruz**.
- Alerta a la estación de bomberos más cercana con confirmación «en camino»: queda en planificación, no entra aún al proyecto.
- Tres perfiles de gestión: bomberos, cooperativas de agua y cooperativas de residuos.
- Manejo por secciones: incendio, desagüe y basura.
- Colores: verde (basura), rojo (incendio), celeste (desagüe).
- Estado del reporte solo en incendio y desagüe; la basura no lleva estado por ahora.
- Se quita la clasificación con IA de basura: las cooperativas no reclaman por reciclaje y el reciclaje es voluntario. La IA queda solo para describir incendios (por confirmar).
- Base: dos proyectos existentes, unidos en uno.
- Base de datos: Supabase. Mapa: Leaflet/OpenStreetMap. IA: Gemini. Reportes: Gemini en Excel y PDF.

## 12. Preguntas para completar la información que falta
Cada pregunta sirve para llenar un hueco concreto del plan. La columna «Respuesta» queda vacía para ir completándola; con las respuestas se actualizan las secciones indicadas.

### A. Para el equipo (decisiones internas)
| # | Pregunta | Qué completa | Respuesta |
|---|---|---|---|
| 1 | El equipo se llama Camba Tech. ¿Cuántos son y qué hace cada uno (backend, frontend, diseño, pitch)? | Sección 1 y tareas (7) | |
| 2 | ¿Cuándo es la hackatón y cuánto tiempo hay para construir y presentar? | Sección 1 y cronograma (8) | |
| 3 | ¿Las 4 interfaces son 4 enlaces distintos (`/`, `/incendios`, `/desagues`, `/basura`) o una sola app que cambia según la cuenta? | Sección 3 (Interfaces) y esfuerzo de desarrollo | |
| 4 | ¿Qué debe verse sí o sí en la demo para ganar (el «momento wow»)? | Pitch (10) y prioridades del MVP (4) | |
| 5 | ¿La demo usa datos reales de Santa Cruz o simulados? ¿Hay alguna institución que pueda probarla de verdad? | Pitch y pruebas | |
| 6 | ¿La app se usa en el navegador del celular o debe poder instalarse (PWA)? | Tecnologías (5) | |
| 7 | ¿Dónde se publica para que el jurado la abra desde su celular (hosting gratuito)? | Tecnologías y entrega | |

### B. Para las instituciones (bomberos, cooperativas de agua y de residuos)
| # | Pregunta | Qué completa | Respuesta |
|---|---|---|---|
| 8 | ¿Cómo reciben hoy los avisos de incendio, desagüe o basura (llamada, WhatsApp, radio)? ¿Cuántos por día? | Problema (2) y pitch: la línea base para mostrar la mejora | |
| 9 | ¿Quién atendería las alertas en el panel? ¿Hay alguien las 24 horas? (El dispositivo ya está decidido: computadora) | Perfiles de gestión (3), cuentas y forma de avisar | Dispositivo: computadora para gestión y celular para el usuario (respondida en parte) |
| 10 | ¿Qué cuentas necesita cada institución: una compartida o una por estación o persona? | Cuentas y permisos | |
| 11 | ¿Qué datos necesitan ver en una alerta para actuar (dirección, referencia, foto, teléfono, hora)? | Formulario de reporte y panel | |
| 12 | ¿Qué estados usan en su trabajo real (por ejemplo «en camino», «en el lugar», «controlado»)? | Estados del reporte (3) | |
| 13 | ¿Qué reportes o estadísticas les piden hoy sus jefes o entidades (formato, frecuencia)? | Reportes con Gemini (4): contenido del Excel y el PDF | |
| 14 | ¿Quiénes son las cooperativas de agua y de residuos de Santa Cruz que participarían, y con quién se habla? | Perfiles y lista de cuentas reales | |
| 15 | Sin IA en basura, ¿cómo prioriza la cooperativa los reportes (por antigüedad, por cantidad de reportes en la zona, por foto)? | Interfaz de basura | Se quitó la IA de basura (las cooperativas no reclaman por reciclaje; es voluntario). Falta definir la prioridad |

### C. Bomberos y alerta a la estación más cercana (4.1)
| # | Pregunta | Qué completa | Respuesta |
|---|---|---|---|
| 16 | ¿Las 11 estaciones están bien ubicadas? ¿Cuáles son realmente la misma sede (1 y 2; 5 y 6; 4, 7 y 8)? | Lista de estaciones y coordenadas | |
| 17 | ¿La DEM (n.º 3) debe recibir alertas de incendio o no? | Lista de estaciones | El pizarrón la lista entre las instituciones de incendios (por confirmar cómo recibe) |
| 18 | ¿Faltan estaciones (por ejemplo Jenecherú y Urubó, que aparecieron en la búsqueda)? | Lista de estaciones | |
| 19 | ¿Cuántos minutos esperar a que la estación confirme «voy en camino» antes de activar el apoyo? | Reglas de escalada | |
| 20 | ¿Cuántas estaciones deben quedar «en alerta» además de la más cercana? ¿Quién pide el apoyo, la estación o el sistema? | Reglas de escalada | |
| 21 | ¿Se mide la distancia en línea recta o por ruta? Para el MVP, ¿basta la línea recta? | Cálculo de la estación más cercana | |

### D. Alertas y reportes ciudadanos
| # | Pregunta | Qué completa | Respuesta |
|---|---|---|---|
| 22 | ¿Cómo se avisa de una alerta nueva: solo al abrir el panel, con sonido o aviso en pantalla, o por WhatsApp o SMS? | Alertas (alcance 4) y «fuera de alcance» | Lista + sonido; incendio con alarma por bocinas del computador; a futuro sirenas en estaciones (respondida) |
| 23 | ¿Las alertas de basura son urgentes o solo una lista de pendientes? | Interfaz de basura | |
| 24 | ¿El ciudadano deja nombre o teléfono, o es anónimo? | Formulario de reporte y privacidad | Inicia sesión con Google y reporta con su cuenta (respondida) |
| 25 | ¿Cómo se evitan los reportes falsos y los repetidos (varios reportan el mismo incendio)? ¿Se agrupan por cercanía y tiempo? | Riesgos (9) | |
| 26 | ¿El ciudadano puede ver cómo va su reporte (con un código o en el mapa)? | Interfaz de usuario | |
| 27 | ¿Se permite más de una foto o un video corto? ¿Qué tamaño máximo? | Formulario y almacenamiento | |

### E. Estados, datos e historial
| # | Pregunta | Qué completa | Respuesta |
|---|---|---|---|
| 28 | ¿Quién marca un reporte como «resuelto» y hace falta una foto de evidencia? | Estados y panel | |
| 29 | ¿Hace falta un estado «falso / rechazado»? | Estados | |
| 30 | La basura no tiene estado: ¿cómo sabe la cooperativa que ya la recogió? ¿Se agrega «recogido»? | Sección basura (3) | |
| 31 | ¿Se guarda un historial de quién cambió cada estado y cuándo? | Esquema de datos y reportes | |
| 32 | ¿Quién descarga los documentos de Gemini: cada institución, el administrador general o ambos? | Reportes y permisos | |
| 33 | ¿Hace falta un panel de estadísticas o un mapa de calor de las zonas con más reportes? | Alcance (4) | |

### F. Datos que hay que conseguir
- [ ] Teléfono o contacto de cada institución para hablar con ellas (preguntas B).
- [ ] Confirmación de las coordenadas de las estaciones (pregunta 16).
- [ ] Ejemplo real de un informe que hoy hacen las instituciones (pregunta 13).
- [ ] Fotos reales de basura, incendio y desagüe para probar la demo (pregunta 5).
- [ ] Claves reales de Supabase y Gemini (para probar todo de punta a punta).

### G. Pendientes del pizarrón
- [ ] ¿Cuál es el nombre exacto de la institución que el pizarrón escribía como «Defensa Cruz» (Defensa Civil [?]), y cuál es su relación con bomberos, DEM, SDCAM y GAMSCS?
- [ ] ¿Qué es la tercera viñeta de la problemática y qué normativa aplica a cada módulo?
- [ ] ¿Cómo llega el reporte «gradualmente» en incendios: por niveles o según la magnitud?
- [ ] ¿De dónde sale el plano de hidrantes y quién lo mantiene? ¿La detección de la columna de humo entra al MVP o es futuro?
- [ ] ¿La IA que describe el tipo de incendio entra al MVP? ¿Qué categorías (forestal, vivienda, vehículo, basura)?
- [ ] ¿Qué institución recibe los reportes de basura (cooperativas, EMACRUZ, alcaldía)?

### H. Diseño (del boceto)
- [ ] ¿El proyecto se llama EcoCruz o ECOALERTA SCZ, como dice el boceto?
- [ ] ¿Se agrega incendio al boceto, que hoy no lo tiene? ¿Se separan alcantarillado sanitario y drenaje pluvial?
- [ ] ¿Entran las categorías «Escombros / poda» y «Basura en vía»? ¿Qué institución las recibe?
- [ ] ¿«Tickets» es la lista de mis reportes con número y estado?
- [ ] ¿Se muestran en la pantalla la jurisdicción y los teléfonos de emergencia de la institución?
- [ ] ¿Las interfaces de computadora usan la misma paleta?
- [ ] ¿Hay boceto para las pantallas de mapa y de tickets, y para las de computadora?
