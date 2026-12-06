import { Injectable, Logger } from '@nestjs/common';

export interface WindTelemetry {
  source: 'open-meteo' | 'scz-fallback';
  latitude: number;
  longitude: number;
  wind_direction_deg: number;
  wind_cardinal: string;
  wind_speed_kmh: number;
  wind_gusts_kmh: number;
  temperature_c: number;
  relative_humidity_pct: number;
  smoke_plume_bearing_deg: number;
  smoke_plume_cardinal: string;
  recommended_approach_bearing_deg: number;
  recommended_approach_cardinal: string;
  tactical_entry_advice: string;
  observed_at: string;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

@Injectable()
export class WindService {
  private readonly logger = new Logger(WindService.name);

  async getTelemetry(latitude?: number | null, longitude?: number | null): Promise<WindTelemetry> {
    const lat = latitude ?? -17.7833;
    const lon = longitude ?? -63.1821;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m,relative_humidity_2m`;

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!response.ok) {
        throw new Error(`Open-Meteo HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        current?: {
          wind_speed_10m?: number;
          wind_direction_10m?: number;
          wind_gusts_10m?: number;
          temperature_2m?: number;
          relative_humidity_2m?: number;
          time?: string;
        };
      };

      const current = data.current;
      if (!current || typeof current.wind_direction_10m !== 'number') {
        throw new Error('Open-Meteo response missing current wind telemetry');
      }

      return this.buildTelemetry({
        source: 'open-meteo',
        latitude: lat,
        longitude: lon,
        windDirectionDeg: Math.round(current.wind_direction_10m),
        windSpeedKmh: Math.round((current.wind_speed_10m ?? 18) * 10) / 10,
        windGustsKmh: Math.round((current.wind_gusts_10m ?? 28) * 10) / 10,
        temperatureC: current.temperature_2m ?? 28,
        relativeHumidityPct: current.relative_humidity_2m ?? 60,
        observedAt: current.time ? new Date(current.time).toISOString() : new Date().toISOString(),
      });
    } catch (error: any) {
      this.logger.warn(
        `Open-Meteo unavailable (${error?.message ?? 'timeout'}); using Santa Cruz deterministic wind fallback`,
      );
      return this.buildTelemetry({
        source: 'scz-fallback',
        latitude: lat,
        longitude: lon,
        windDirectionDeg: 335, // Predominant Santa Cruz North-Northwest wind
        windSpeedKmh: 22,
        windGustsKmh: 34,
        temperatureC: 29,
        relativeHumidityPct: 62,
        observedAt: new Date().toISOString(),
      });
    }
  }

  private buildTelemetry(params: {
    source: 'open-meteo' | 'scz-fallback';
    latitude: number;
    longitude: number;
    windDirectionDeg: number;
    windSpeedKmh: number;
    windGustsKmh: number;
    temperatureC: number;
    relativeHumidityPct: number;
    observedAt: string;
  }): WindTelemetry {
    const dir = ((params.windDirectionDeg % 360) + 360) % 360;
    const plumeBearing = (dir + 180) % 360;
    const approachBearing = dir; // Approach from upwind so smoke blows away from responders

    const windCardinal = this.degToCardinal(dir);
    const plumeCardinal = this.degToCardinal(plumeBearing);
    const approachCardinal = this.degToCardinal(approachBearing);

    const tacticalAdvice =
      `Viento desde ${windCardinal} (${dir}°) a ${params.windSpeedKmh} km/h ` +
      `(ráfagas ${params.windGustsKmh} km/h): pluma tóxica desplazándose hacia ${plumeCardinal} (${plumeBearing}°). ` +
      `Aproximación táctica recomendada por flanco ${approachCardinal} (${approachBearing}°) para evitar visibilidad cero e inhalación de humo.`;

    return {
      source: params.source,
      latitude: params.latitude,
      longitude: params.longitude,
      wind_direction_deg: dir,
      wind_cardinal: windCardinal,
      wind_speed_kmh: params.windSpeedKmh,
      wind_gusts_kmh: params.windGustsKmh,
      temperature_c: params.temperatureC,
      relative_humidity_pct: params.relativeHumidityPct,
      smoke_plume_bearing_deg: plumeBearing,
      smoke_plume_cardinal: plumeCardinal,
      recommended_approach_bearing_deg: approachBearing,
      recommended_approach_cardinal: approachCardinal,
      tactical_entry_advice: tacticalAdvice,
      observed_at: params.observedAt,
    };
  }

  private degToCardinal(deg: number): string {
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return CARDINALS[idx];
  }
}
