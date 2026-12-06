import { GisService } from './gis.service';

describe('GisService', () => {
  it('loads scz_gis_layers.json and filters by layer and geojson format', () => {
    const service = new GisService();

    const full = service.getLayers();
    expect(full.counts.hydrants).toBeGreaterThanOrEqual(24);
    expect(full.layers.hydrants.some((h: any) => h.source === 'saguapac_verified_sample')).toBe(true);

    const hydrantsOnly = service.getLayers({ layer: 'hydrants', format: 'geojson' });
    expect(hydrantsOnly.type).toBe('FeatureCollection');
    expect(hydrantsOnly.features.every((f: any) => f.properties.layer === 'hydrants')).toBe(true);
  });
});
