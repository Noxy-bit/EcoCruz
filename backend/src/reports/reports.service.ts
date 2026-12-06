import { Injectable, NotFoundException } from '@nestjs/common';
import { RecyclableLevel, ReportStatus } from '@prisma/client';
import { DatabaseService } from 'libs/common/database/database.service';
import { CreateReportDto } from './dto';
import { GeminiService } from './gemini.service';
import { StorageService } from './storage.service';

export type { ReportType } from './permissions';
import type { ReportType } from './permissions';

export function levelFor(recyclable: number): RecyclableLevel {
  if (recyclable <= 0) return RecyclableLevel.NONE;
  if (recyclable <= 3) return RecyclableLevel.LOW;
  if (recyclable <= 7) return RecyclableLevel.MEDIUM;
  return RecyclableLevel.HIGH;
}

@Injectable()
export class ReportsService {
  constructor(
    private db: DatabaseService,
    private storage: StorageService,
    private gemini: GeminiService,
  ) {}

  async createBasura(dto: CreateReportDto) {
    const { mime, base64 } = this.storage.parseDataUrl(dto.image);
    const [analysis, imageUrl] = await Promise.all([
      this.gemini.analyzeTrash(mime, base64),
      this.storage.uploadImage('basura', dto.image),
    ]);
    const recyclableCount = analysis.items.filter((i) => i.recyclable).length;
    return this.db.basuraReport.create({
      data: {
        description: dto.description,
        imageUrl,
        latitude: dto.latitude,
        longitude: dto.longitude,
        recyclableCount,
        nonRecyclableCount: analysis.items.length - recyclableCount,
        level: levelFor(recyclableCount),
        items: analysis.items as any,
        aiSummary: analysis.summary,
      },
    });
  }

  async createIncendio(dto: CreateReportDto) {
    const imageUrl = await this.storage.uploadImage('incendio', dto.image);
    return this.db.incendioReport.create({
      data: { description: dto.description, imageUrl, latitude: dto.latitude, longitude: dto.longitude },
    });
  }

  async createDesague(dto: CreateReportDto) {
    const imageUrl = await this.storage.uploadImage('desague', dto.image);
    return this.db.desagueReport.create({
      data: { description: dto.description, imageUrl, latitude: dto.latitude, longitude: dto.longitude },
    });
  }

  list(type: ReportType, from?: Date, to?: Date): Promise<any[]> {
    const where = from || to ? { created_at: { gte: from, lte: to } } : {};
    const args = { where, orderBy: { created_at: 'desc' as const } };
    if (type === 'basura') return this.db.basuraReport.findMany(args);
    if (type === 'incendio') return this.db.incendioReport.findMany(args);
    return this.db.desagueReport.findMany(args);
  }

  /** Todos los reportes con color de mapa, para pintar el mapa de una vez. */
  async map() {
    const [b, i, d] = await Promise.all([this.list('basura'), this.list('incendio'), this.list('desague')]);
    return [
      ...b.map((r) => ({ ...r, type: 'basura', color: 'verde' })),
      ...i.map((r) => ({ ...r, type: 'incendio', color: 'rojo' })),
      ...d.map((r) => ({ ...r, type: 'desague', color: 'celeste' })),
    ];
  }

  /** El estado solo existe en incendios y desagües. */
  async setStatus(type: 'incendio' | 'desague', id: string, status: ReportStatus) {
    try {
      if (type === 'incendio') return await this.db.incendioReport.update({ where: { id }, data: { status } });
      return await this.db.desagueReport.update({ where: { id }, data: { status } });
    } catch {
      throw new NotFoundException('Reporte no encontrado');
    }
  }
}
