/**
 * EcoCruz v2 End-to-End Smoke Test
 * Usage: npm run test:smoke (with backend server running on API_BASE_URL, default http://localhost:3001)
 */

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';

// 1x1 transparent PNG in base64 for lightweight payload testing
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

async function assertOk(res: Response, label: string) {
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  if (!res.ok) {
    throw new Error(`[FAIL] ${label} -> HTTP ${res.status}: ${JSON.stringify(json)}`);
  }
  console.log(`[PASS] ${label} -> HTTP ${res.status}`);
  return json;
}

async function run() {
  console.log(`Running EcoCruz v2 smoke tests against ${BASE_URL}...`);

  const health = await assertOk(await fetch(`${BASE_URL}/api/health`), 'GET /api/health');
  if (health.database !== 'connected') {
    throw new Error(`Database is not connected: ${JSON.stringify(health)}`);
  }

  const orgs = await assertOk(
    await fetch(`${BASE_URL}/api/organizations`),
    'GET /api/organizations',
  );
  if (!Array.isArray(orgs) || orgs.length === 0) {
    throw new Error('No organizations found. Did you run npm run prisma:seed?');
  }
  const org = orgs.find((o: any) => o.externalCode === 'ORG-AGRO-01') || orgs[0];
  const zone = org.zones?.[0];
  if (!zone) {
    throw new Error(`Organization ${org.id} has no zones.`);
  }

  // 1. Fire Industrial Oil scenario (base64 webcam frame)
  const fireResult = await assertOk(
    await fetch(`${BASE_URL}/api/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organization_id: org.id,
        zone_id: zone.id,
        module: 'eco_incendios',
        demo_scenario: 'fire_industrial_oil',
        latitude: -17.7861,
        longitude: -63.2015,
        description: 'Tablero eléctrico cerca de tambores de aceite vegetal en importadora',
        source: 'webcam',
        image_base64: `data:image/png;base64,${SAMPLE_PNG_BASE64}`,
      }),
    }),
    'POST /api/vision/analyze (base64 fire_industrial_oil)',
  );

  const incidentId = fireResult?.incident?.id;
  if (!incidentId) {
    throw new Error('Missing incident.id from /api/vision/analyze response');
  }

  // 2. Multipart form-data upload
  const form = new FormData();
  const blob = new Blob([Buffer.from(SAMPLE_PNG_BASE64, 'base64')], { type: 'image/png' });
  form.append('image', blob, 'smoke-frame.png');
  form.append('organization_id', org.id);
  form.append('zone_id', zone.id);
  form.append('description', 'Smoke test: posible derrame de solvente en almacén');
  form.append('source', 'upload');

  await assertOk(
    await fetch(`${BASE_URL}/api/vision/analyze`, {
      method: 'POST',
      body: form,
    }),
    'POST /api/vision/analyze (multipart/form-data)',
  );

  // 3. Hydrants nearby & Fire lessons
  await assertOk(
    await fetch(`${BASE_URL}/api/hydrants/nearby?lat=-17.7861&lon=-63.2015&radius_m=2000`),
    'GET /api/hydrants/nearby',
  );
  await assertOk(
    await fetch(`${BASE_URL}/api/fire-intelligence/lessons`),
    'GET /api/fire-intelligence/lessons',
  );

  // 4. CAP XML & GeoJSON exports
  const capRes = await fetch(`${BASE_URL}/api/incidents/${incidentId}/export/cap`);
  const capXml = await capRes.text();
  if (!capRes.ok || !capXml.includes('<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">')) {
    throw new Error(`[FAIL] GET /api/incidents/${incidentId}/export/cap -> invalid CAP XML`);
  }
  console.log(`[PASS] GET /api/incidents/${incidentId}/export/cap -> HTTP ${capRes.status}`);

  await assertOk(
    await fetch(`${BASE_URL}/api/incidents/export/geojson?organizationId=${org.id}`),
    'GET /api/incidents/export/geojson',
  );

  // 5. Status workflow transitions
  for (const status of ['assigned', 'in_progress', 'verified_closed']) {
    await assertOk(
      await fetch(`${BASE_URL}/api/incidents/${incidentId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          closureNotes: status === 'verified_closed' ? 'Verified during smoke test' : undefined,
        }),
      }),
      `PATCH /api/incidents/${incidentId}/status -> ${status}`,
    );
  }

  // 6. Metrics, Incentives, Alerts, Legal
  const metrics = await assertOk(
    await fetch(`${BASE_URL}/api/metrics/${org.id}`),
    `GET /api/metrics/${org.id}`,
  );
  console.log('Pitch KPIs snapshot:', JSON.stringify(metrics.kpis));

  await assertOk(
    await fetch(`${BASE_URL}/api/incentives/${org.id}`),
    `GET /api/incentives/${org.id}`,
  );
  await assertOk(await fetch(`${BASE_URL}/api/alerts/${org.id}`), `GET /api/alerts/${org.id}`);
  await assertOk(await fetch(`${BASE_URL}/api/legal-frameworks`), 'GET /api/legal-frameworks');

  console.log('All EcoCruz v2 end-to-end smoke tests passed.');
}

run().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
