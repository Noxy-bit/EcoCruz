# Investigación: ¿ya existe algo como EcoCruz?

Fecha de la búsqueda: 5 dic 2026. Fuente: búsquedas web y páginas oficiales. Lo que no pude comprobar está marcado.

## Conclusión corta
Existen soluciones para **cada problema por separado**, pero ninguna encontrada junta los **tres problemas (basura + incendio + desagüe) en un solo mapa ciudadano**, con **IA que cuenta lo reciclable** y **reportes automáticos en Excel/PDF**.

## 1. En Santa Cruz / Bolivia (competencia directa)
| Qué existe | Qué hace | Qué le falta frente a EcoCruz |
|---|---|---|
| **Alerta Ciudadana** (Gobernación de Santa Cruz, incendios.santacruz.gob.bo) | Foto + ubicación para reportar y seguir **incendios forestales** | Solo incendios. No cubre basura ni desagües |
| **SATRIFO** (Fundación Amigos de la Naturaleza) | Alerta temprana de riesgo de incendios: focos de calor, áreas quemadas, riesgo | Es monitoreo por satélite, no reportes ciudadanos |
| **App "Monitoreo de Incendios"** (Google Play, no gubernamental) | Monitorea incendios forestales y focos de calor | Solo incendios; no es un canal de reporte local |
| **Nueva app de reporte ciudadano** de la Secretaría de Sostenibilidad y Medio Ambiente | En desarrollo; su primer módulo reporta incendios forestales | Aún en desarrollo; empieza solo por incendios |
| **Alcaldía de Santa Cruz: Reclamos, Denuncias y Sugerencias** | Formularios web y call center (800 12 5700), Línea Verde | Formularios generales, sin mapa público ni foto-IA (según la página consultada) |
| **EMACRUZ** (aseo urbano) | Líneas gratuitas por sector y denuncias por WhatsApp/redes | Canal por teléfono y mensajes; sin mapa ni clasificación |
| **SAGUAPAC** (agua y alcantarillado) | App móvil con reclamos y emergencias 24 h por teléfono y WhatsApp | Solo la cooperativa de agua; no es un mapa ciudadano abierto |

## 2. Internacional (referentes)
| App | Qué hace | Diferencia |
|---|---|---|
| **SeeClickFix** (CivicPlus) | Reporte ciudadano de baches, basura, inundaciones, etc. Tiene IA para foto/categoría. SaaS de pago para municipios | Genérico y de pago; no está pensado para Bolivia |
| **FixMyStreet** (mySociety) | Código abierto; foto + ubicación, enviado al municipio | Genérico (calles); sin IA de reciclaje |
| **TERO** (tero.red, Chile) | App gratuita para reportar humo o fuego con foto y mapa | Solo incendios |
| **Litterati** | Fotos de basura para mapear residuos | Enfocada en basura; no cubre incendios ni desagües (no verificado en detalle) |

## 3. IA para clasificar basura
Ya existen: **Bower** (app respaldada por Google que identifica residuos del hogar y cómo reciclarlos), **Rubbish**, **ZeroTrash AI**, **Google TrashScan**. Responden *¿cómo reciclo este objeto?* para una persona; **no son un sistema de reporte geolocalizado para las autoridades**.

## 4. Qué nos diferencia (para el pitch)
1. **Los tres problemas en un solo mapa** con código de colores: verde basura, rojo incendio, celeste desagüe.
2. **Pensado para la ciudad**, no solo para el monte: la Gobernación cubre incendios forestales; basura y desagües siguen por teléfono y formularios.
3. **IA de basura útil para la gestión:** no dice "esto se recricla", cuenta los elementos reciclables de un punto crítico y lo clasifica por nivel.
4. **Reportes automáticos** diario, semanal, mensual y anual en Excel y PDF para las autoridades.
5. **Barato y abierto:** Supabase, Leaflet/OpenStreetMap y la capa gratuita de Gemini.

## 5. Posibles preguntas del jurado y respuesta
- *"¿Y la Gobernación ya tiene Alerta Ciudadana?"* → Sí, para incendios forestales. Nosotros la complementamos en la ciudad con basura y desagües, y se podría integrar.
- *"¿Y SeeClickFix?"* → Es genérico y de pago. EcoCruz está enfocado en tres problemas ambientales locales y con IA de reciclaje.
- *"¿Por qué no solo llamar?"* → Una llamada no deja foto, ubicación exacta ni historial; el mapa muestra dónde se concentran los problemas.

## 6. Pendiente de verificar antes del pitch
- Si la Alcaldía o EMACRUZ ya tienen una app con mapa para basura (solo vi canales de teléfono, WhatsApp y formularios).
- Detalles de Litterati y de la nueva app de la Secretaría de Sostenibilidad (estado de lanzamiento).
- Evitar afirmar "no existe nada igual": decir "no encontramos ninguna que junte los tres".

## Fuentes consultadas
- incendios.santacruz.gob.bo/alerta-ciudadana/reporte-rapido
- incendios.fan-bo.org (SATRIFO)
- gmsantacruz.gob.bo/Reclamos-Denuncias-Sugerencias
- saguapac.com.bo y su app móvil
- fixmystreet.com, mark-a-spot.com (comparativa de plataformas), publicaciones de SeeClickFix
- tero.red (publicación de la Municipalidad de Nacimiento)
- forbes.com (Bower), rubbish.love, onecleardrop.com
- Publicaciones de EMACRUZ y de la Secretaría de Sostenibilidad en Facebook
