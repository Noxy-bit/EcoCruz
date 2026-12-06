import { Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

export type GisLayerName = 'hydrants' | 'fire_stations' | 'hospitals' | 'waste_points';

@Injectable()
export class GisService {
  getLayers(options?: { layer?: GisLayerName; format?: 'json' | 'geojson' }) {
    const filename =
      options?.format === 'geojson' ? 'scz_gis_layers.geojson' : 'scz_gis_layers.json';
    const data = this.readDataFile<any>(filename);

    if (!options?.layer) {
      return data;
    }

    if (options.format === 'geojson') {
      return {
        ...data,
        features: (data.features ?? []).filter(
          (f: any) => f?.properties?.layer === options.layer,
        ),
      };
    }

    return {
      city: data.city,
      bbox: data.bbox,
      generated_at: data.generated_at,
      layer: options.layer,
      items: data.layers?.[options.layer] ?? [],
    };
  }

  private readDataFile<T>(filename: string): T {
    const candidates = [
      path.resolve(__dirname, '../../../data-v2', filename),
      path.resolve(__dirname, '../../../data', filename),
      path.resolve(__dirname, '../../data-v2', filename),
      path.resolve(__dirname, '../../data', filename),
      path.resolve(process.cwd(), '../data-v2', filename),
      path.resolve(process.cwd(), '../data', filename),
      path.resolve(process.cwd(), 'data-v2', filename),
      path.resolve(process.cwd(), 'data', filename),
    ];

    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
      }
    }

    throw new NotFoundException(
      `GIS layer file '${filename}' not found. Run 'npm run gis:fetch' first.`,
    );
  }
}
