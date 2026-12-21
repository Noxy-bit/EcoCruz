# EcoCruz

EcoCruz permite registrar residuos, incendios y problemas de alcantarillado con fotografía y ubicación. Incluye un mapa ciudadano y paneles institucionales para revisar incidentes y exportar informes.

- `backend-v2/`: API activa en NestJS, Prisma y PostgreSQL; integra Supabase y Gemini.
- `frontend/`: sitio estático HTML, CSS y JavaScript con Leaflet.
- `data-v2/`: datos de demostración y capas GIS.
- `infra/`: preparación local, demostración y despliegue.
- `backend-legacy/`: implementación histórica; no se utiliza para ejecutar v2.

## Entorno local

Requisitos: Node.js 22, npm, PostgreSQL de desarrollo y Python 3 para servir el frontend.

```sh
cd backend-v2
npm ci
cp .env.example .env
```

En `backend-v2/.env`, configure `DATABASE_URL` con una base **de desarrollo**, `NODE_ENV=development` y `VISION_PROVIDER=mock`. Retire las variables de Supabase de ejemplo si no conecta un proyecto propio. Use `DEMO_BYPASS_AUTH=true` únicamente para pruebas locales, nunca en una instancia pública.

```sh
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run start:dev
```

El seed carga datos y cuentas de demostración; no debe ejecutarse en producción. La API escucha en `http://localhost:3001`; consulte `/api/health` y `/api/gis/layers`. Desde la raíz, en otra terminal:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory frontend
```

Abra `http://localhost:8080/`. El modo `?demo=1` usa datos locales del navegador; para probar OAuth con la API, configure la URL de la API y los valores públicos de su proyecto Supabase de desarrollo en `frontend/config.js`. Nunca exponga la clave `service_role` en el frontend. Cámara y GPS requieren HTTPS o localhost.

## Verificación

Desde `backend-v2/`:

```sh
npm run build
npm test -- --runInBand
npm run lint
# Con la API local en ejecución y la base de demostración sembrada:
npm run test:smoke
```

Desde la raíz, `node infra/check-frontend-syntax.mjs` comprueba los archivos JavaScript y los scripts de HTML. GitHub Actions ejecuta build, Jest, lint y sintaxis en cada push y PR, sin credenciales de producción.

## Despliegue

Desde la raíz:

```sh
docker build -f infra/deploy/Dockerfile.backend -t ecocruz-backend .
```

En Render, seleccione `infra/deploy/render.yaml` como ruta del Blueprint. El contexto Docker es la raíz para incluir v2 y `data-v2/`. Configure las credenciales en el proveedor, mantenga el bypass desactivado y use un secreto JWT exclusivo del entorno. Consulte la [guía de infraestructura](infra/README.md) y el [estado de integración](docs/PENDIENTES_INTEGRACION.md).
