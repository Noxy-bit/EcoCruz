# EcoCruz — Viabilidad jurídica, cumplimiento normativo y sostenibilidad

**Equipo:** CambaTech 4.0 — Oscar Alejandro Nava Orihuela, Adrian Pachajaya Iriarte, Mariel Dayana Daza Carranza, Brayan Lopez Rodriguez
**Evento:** Hackathon IEEE UPB 4.0 — Santa Cruz de la Sierra, Bolivia
**Eje:** 03 — Seguridad Industrial Inteligente / SMS-HSE y Gestión Ambiental Automatizada
**Actualizado:** 2026-12-05

EcoCruz es una plataforma modular de tres verticales —Eco-Incendios, Eco-Basura y Eco-Alcantarillado/Hidrantes— que convierte evidencia visual en incidentes trazables, alertas interoperables y decisiones operativas para industrias, municipios, bomberos, cooperativas de agua y comunidades educativas. No sanciona ni reemplaza a la autoridad: documenta, verifica y acelera la respuesta.

---

## 1. Tabla de cumplimiento normativo

| Objetivo operativo | Norma ISO / NFPA / Bolivia | Qué demuestra EcoCruz |
|---|---|---|
| Detección temprana y alarma de incendios | ISO 7240; NFPA 72 | Registro de evidencia, hora, zona y severidad; verificación de cobertura y fallas de detección. |
| Gestión de emergencias e incidentes | ISO 22320 | Incidente con mando, roles, cronología, estado y trazabilidad interinstitucional. |
| Alerta pública y comunicación de crisis | ISO 22322; CAP (ITU-T X.1303) | Alerta CAP 1.2 con severidad, certeza, área geográfica e instrucciones; cancelación registrada. |
| Comunicaciones de servicios de emergencia | NFPA 1225 / NFPA 1221 | Mensaje estructurado, acuse de recepción, escalamiento y reintento ante falta de respuesta. |
| Despliegue de bomberos de carrera | NFPA 1710 | Métricas de despacho, llegada y control; priorización de hidrantes y preplanificación. |
| Despliegue de bomberos voluntarios | NFPA 1720 | Escalamiento ajustado a capacidad local y registro de tiempos reales por zona. |
| Intercambio de datos geoespaciales | NFPA 950; GeoJSON | Exportación de incidente, hidrantes y perímetro en formato interoperable. |
| Prevención y protección contra incendios | SIPPCI; Ley 449; DS 2995 | Certificado SIPPCI, clase de fuego A/B/C/D/K, carga de fuego, nivel bajo/medio/alto, Art. 23 (hidrantes) y Art. 28 (plan de emergencia). |
| Gestión de riesgos y desastres | Ley 602 | Incidente integrado al mapa de riesgos y al plan de contingencia del tenant. |
| Instalaciones de protección contra incendios | IBNORCA Serie NB 58000 | Verificación de extintores, hidrantes, señalización y mantenimiento; brechas documentadas. |
| Selección y uso de extintores | NFPA 10 | Matriz de agente óptimo, agentes prohibidos y justificación técnica por clase de fuego. |
| Operatividad de hidrantes | NFPA 291 | Estado operativo, presión/caudal, reporte a la cooperativa y actualización del mapa. |
| Gestión integral de residuos | Ley 755 (Art. 23 y 35); GAMSCS/EMACRUZ | Clasificación visual, segregación, ruta de recolección y evidencia de cierre. |
| Medio ambiente industrial | Ley 1333; RASIM | Registro de emisiones, efluentes y derrames; evidencia para auditoría ambiental. |
| Seguridad y salud en el trabajo | DL 16998; ISO 45001 (cláusula 8.2) | Preparación y respuesta ante emergencias, brigada, EPP y lección aprendida. |
| Calidad de software crítico | ISO/IEC 25010 | Trazabilidad, pruebas, disponibilidad, usabilidad y criterios de aceptación. |
| Seguridad de la información y anti-spoofing | ISO/IEC 27001 | Minimización, cifrado, control por roles, registro de auditoría y aislamiento por tenant. |
| Gestión municipal y aseo urbano | GAMSCS; EMACRUZ | Reporte geolocalizado, enrutamiento por zona y cierre verificable. |

**Lectura para el jurado:** EcoCruz no inventa un marco legal nuevo. Se inserta en el marco existente y convierte cada obligación en un registro verificable: qué se detectó, con qué evidencia, qué norma aplica, a quién se notificó y cuándo se cerró.

---

## 2. Modelo de sostenibilidad financiera B2B/B2G

### 2.1 Costos reales de infraestructura

La plataforma corre sobre AWS (cómputo y almacenamiento), Supabase (Postgres, autenticación y tiempo real) y Cloudflare (CDN, WAF y protección de borde). El costo variable dominante es el análisis de visión; el costo fijo es la base de datos y el hosting. Para mantener el margen:

- Reducción de imagen en el cliente antes de enviarla (lado máximo 1280 px, JPEG 0.9).
- Motor de reglas para el cruce normativo; no se usa un LLM para matching legal.
- Caché de análisis repetidos y de catálogos normativos.
- Modelos de visión económicos y procesamiento por lotes cuando la urgencia lo permite.
- Costo objetivo: centavos de dólar por análisis; el precio del SaaS se define por sede, no por foto.

### 2.2 Tres líneas de ingreso

1. **B2B SaaS por sede (industrial y comercial).** Suscripción mensual/anual por planta, comercio o campus. Incluye auditoría continua, planes de emergencia, cumplimiento SIPPCI, ISO 45001 (8.2) y RASIM, tablero de métricas y evidencia exportable. Cliente objetivo: industrias del Parque Industrial, comercios del 8vo Anillo, universidades y colegios.
2. **B2G licencia municipal por distrito.** Licencia para GAMSCS/EMACRUZ/SDCAM con reportes ciudadanos, mapa de hidrantes, enrutamiento y tablero de cumplimiento. Se cobra por distrito o por volumen de incidentes, con piloto medible.
3. **Alianzas que financian incentivos.** Aseguradoras (reducción de siniestralidad), cooperativas de agua (mantenimiento preventivo de hidrantes), empresas y universidades (becas, cursos, kits). Los incentivos no dependen de donaciones: dependen de valor medible para el aliado.

### 2.3 Por qué no depender solo de donaciones o de la Alcaldía

Una donación financia un piloto, no una operación. Un contrato municipal único concentra riesgo político y presupuestario. El modelo híbrido B2B + B2G + alianzas diversifica ingresos y alinea a cada pagador con un beneficio concreto:

- La industria paga por cumplimiento y evidencia auditable.
- El municipio paga por capacidad de fiscalización y respuesta.
- La aseguradora paga por menor siniestralidad y mejor riesgo.
- La cooperativa paga por mantenimiento preventivo y menos pérdidas de agua.
- El ciudadano recibe incentivos verificados, no puntos vacíos.

### 2.4 Camino piloto → contrato

1. Piloto de 90 días con métricas base (tiempo de detección, tiempo de cierre, hidrantes verificados, incidentes duplicados).
2. Informe de resultados y ahorro estimado.
3. Contrato SaaS anual con renovación por desempeño.
4. Expansión a nuevas sedes/distritos con el mismo motor multi-tenant.

---

## 3. Hoja de ruta Q1–Q4 2027

| Trimestre | Hito | Responsable | Evidencia de cierre |
|---|---|---|---|
| Q1 2027 | Registro de marca y software EcoCruz ante SENAPI; constitución de la empresa en SEPREC; piloto con industrias del Parque Industrial, unidades de bomberos y UAGRM. | Dirección + legal | Certificados de registro, acta de constitución, carta de piloto y métricas base. |
| Q2 2027 | 2–3 pilotos industriales; integración de hidrantes con SAGUAPAC/cooperativas; alerta CAP/GeoJSON con DEM y bomberos. | Producto + operaciones | Hidrantes verificados, alertas CAP emitidas, informe de tiempos de respuesta. |
| Q3 2027 | Piloto municipal en un distrito; alianza con aseguradora; hoja de ruta ISO/IEC 27001; programa de incentivos con UAGRM y colegios. | Producto + alianzas | Convenio municipal, carta de intención de aseguradora, política de seguridad. |
| Q4 2027 | Escalamiento a 10 sedes/distritos; auditoría SIPPCI con consultora aliada; capital semilla y preparación de ronda. | Dirección + finanzas | Contratos firmados, ingresos recurrentes, pipeline de inversión. |

**Nota:** las fechas son planificación, no compromisos firmados. Los pilotos se presentan como objetivos Q1 2027.

---

## 4. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Baja adopción en industrias | Piloto con métricas de ahorro y cumplimiento; onboarding asistido; integración con lo que ya usan. |
| Dependencia de una sola API de visión | Abstracción de proveedor, modelos alternativos y modo de revisión humana. |
| Datos sensibles o imágenes con personas | Minimización, difuminado de rostros, retención configurable, RLS por tenant y auditoría. |
| Hidrantes desactualizados | Verificación en campo, reporte a la cooperativa, fecha de inspección y estado visible. |
| Riesgo regulatorio | EcoCruz documenta; la autoridad decide. Se evita emitir sanciones o certificados sin competencia. |
| Costos de nube | Reducción en cliente, caché, motor de reglas y precios por sede con margen objetivo. |
| Falsos positivos de la IA | Umbral de confianza, revisión humana, hash de imagen + zona + ventana temporal y cierre verificado. |

---

## 5. Mensajes clave para el jurado

- **El problema es operativo, no solo ambiental:** el bombero llega sin saber si el hidrante funciona ni por dónde entrar sin quedar bloqueado por el humo.
- **La solución es específica:** clase de fuego, agente óptimo, agentes prohibidos, pluma de viento, hidrantes operativos y enrutamiento gradual.
- **La trazabilidad es legal:** SIPPCI, Ley 449/DS 2995, Ley 602, NB 58000, Ley 755, Ley 1333/RASIM, DL 16998, ISO 22320/22322/7240/45001/25010/27001, NFPA 1225/1710/1720/72/950 y CAP.
- **El modelo es sostenible:** B2B SaaS + B2G + alianzas; no dependemos de donaciones ni de un solo cliente.
- **El incentivo es real:** la IA valida la evidencia; sin verificación no hay puntos; los canjes se financian con aliados educativos y comerciales.
