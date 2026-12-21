import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { EcoCruzModule, IncidentStatus } from '@prisma/client';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { recyclingMetrics } from '../vision/recycling-metrics';

export type LegacySection = 'basura' | 'incendio' | 'desague';
export type ExportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type ExportFormat = 'xlsx' | 'pdf';

const PERIOD_LABELS: Record<ExportPeriod, string> = {
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  yearly: 'Anual',
};

const MODULE_TO_SECTION: Record<EcoCruzModule, LegacySection> = {
  eco_basura: 'basura',
  eco_incendios: 'incendio',
  eco_alcantarillado: 'desague',
};

const SECTION_TO_MODULE: Record<LegacySection, EcoCruzModule> = {
  basura: EcoCruzModule.eco_basura,
  incendio: EcoCruzModule.eco_incendios,
  desague: EcoCruzModule.eco_alcantarillado,
};

const STATUS_TO_LEGACY: Record<IncidentStatus, 'PENDING' | 'IN_PROGRESS' | 'RESOLVED'> = {
  detected: 'PENDING',
  assigned: 'IN_PROGRESS',
  in_progress: 'IN_PROGRESS',
  verified_closed: 'RESOLVED',
};

export function resolvePeriodRange(period: ExportPeriod, ref = new Date()) {
  const to = new Date(ref);
  const from = new Date(ref);
  if (period === 'daily') from.setHours(0, 0, 0, 0);
  else if (period === 'weekly') from.setDate(from.getDate() - 7);
  else if (period === 'monthly') from.setMonth(from.getMonth() - 1);
  else if (period === 'yearly') from.setFullYear(from.getFullYear() - 1);
  else throw new BadRequestException('period debe ser daily, weekly, monthly o yearly');
  return { from, to };
}

@Injectable()
export class ReportsExportService {
  private readonly logger = new Logger(ReportsExportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async generate(period: ExportPeriod, format: ExportFormat, sections: LegacySection[]): Promise<Buffer> {
    if (!['daily', 'weekly', 'monthly', 'yearly'].includes(period)) {
      throw new BadRequestException('period debe ser daily, weekly, monthly o yearly');
    }
    if (!['xlsx', 'pdf'].includes(format)) {
      throw new BadRequestException('format debe ser xlsx o pdf');
    }

    const data = await this.collect(period, sections);
    return format === 'xlsx' ? this.buildXlsx(data) : this.buildPdf(data);
  }

  private async collect(period: ExportPeriod, sections: LegacySection[]) {
    const { from, to } = resolvePeriodRange(period);
    const allowedModules = sections.map((s) => SECTION_TO_MODULE[s]);

    const incidents = allowedModules.length
      ? await this.prisma.incident.findMany({
          where: {
            module: { in: allowedModules },
            detectedAt: { gte: from, lte: to },
          },
          include: { aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 } },
          orderBy: { detectedAt: 'desc' },
          take: 500,
        })
      : [];

    const mapped = incidents.map((inc) => {
      const ai = inc.aiAnalyses[0];
      return {
        type: MODULE_TO_SECTION[inc.module],
        created_at: inc.detectedAt,
        latitude: inc.latitude ?? -17.7833,
        longitude: inc.longitude ?? -63.1821,
        description: inc.description ?? inc.title,
        status: STATUS_TO_LEGACY[inc.status] ?? 'PENDING',
        severity: inc.severity,
        ...recyclingMetrics(inc.module, ai),
      };
    });

    const basura = mapped.filter((r) => r.type === 'basura');
    const incendio = mapped.filter((r) => r.type === 'incendio');
    const desague = mapped.filter((r) => r.type === 'desague');

    const stats = {
      basura: basura.length,
      reciclables: basura.reduce((sum, r) => sum + (r.recyclableCount ?? 0), 0),
      residuosSinClasificar: basura.filter((r) => r.level === 'UNCLASSIFIED').length,
      incendios: incendio.length,
      incendiosResueltos: incendio.filter((r) => r.status === 'RESOLVED').length,
      desagues: desague.length,
      desaguesResueltos: desague.filter((r) => r.status === 'RESOLVED').length,
    };

    const label = `${PERIOD_LABELS[period]} (${from.toLocaleDateString('es')} - ${to.toLocaleDateString('es')})`;
    const summary = await this.summarizePeriod(stats, label);

    return { from, to, basura, incendio, desague, stats, label, summary, sections };
  }

  private async summarizePeriod(
    stats: {
      basura: number;
      reciclables: number;
      residuosSinClasificar: number;
      incendios: number;
      incendiosResueltos: number;
      desagues: number;
      desaguesResueltos: number;
    },
    label: string,
  ): Promise<string> {
    const fallback = `Periodo ${label}: ${stats.basura} reportes de residuos (${stats.reciclables} elementos reciclables en reportes clasificados; ${stats.residuosSinClasificar} reportes sin clasificar), ${stats.incendios} incidentes de incendio (${stats.incendiosResueltos} resueltos) y ${stats.desagues} alertas de desagüe/hidrantes (${stats.desaguesResueltos} resueltas).`;

    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    const provider = this.configService.get<string>('VISION_PROVIDER');
    if (!apiKey || provider === 'mock') {
      return fallback;
    }

    try {
      const model = this.configService.get<string>('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model,
        contents: `Redacta en español, en un párrafo breve y formal, el resumen ambiental del periodo "${label}" para Santa Cruz de la Sierra a partir de estos datos: ${JSON.stringify(stats)}`,
      });
      return response.text?.trim() || fallback;
    } catch (error) {
      this.logger.warn(`Gemini period summary fell back cleanly: ${(error as Error).message}`);
      return fallback;
    }
  }

  private async buildXlsx(d: Awaited<ReturnType<ReportsExportService['collect']>>): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Resumen');
    ws.addRows([['Reporte ambiental EcoCruz', d.label], ['Generado', new Date().toLocaleString('es')], []]);
    if (d.sections.includes('basura')) {
      ws.addRows([
        ['Basura (reportes)', d.stats.basura],
        ['Reciclables en reportes clasificados', d.stats.reciclables],
        ['Reportes sin clasificar', d.stats.residuosSinClasificar],
      ]);
    }
    if (d.sections.includes('incendio')) {
      ws.addRows([['Incendios', d.stats.incendios], ['Incendios resueltos', d.stats.incendiosResueltos]]);
    }
    if (d.sections.includes('desague')) {
      ws.addRows([['Desagües', d.stats.desagues], ['Desagües resueltos', d.stats.desaguesResueltos]]);
    }
    ws.addRows([[], ['Resumen'], [d.summary]]);
    ws.getColumn(1).width = 28;

    const baseCols = (extra: Array<{ header: string; key: string; width: number }>) => [
      { header: 'Fecha', key: 'created_at', width: 22 },
      { header: 'Latitud', key: 'latitude', width: 12 },
      { header: 'Longitud', key: 'longitude', width: 12 },
      { header: 'Descripción', key: 'description', width: 42 },
      ...extra,
    ];

    if (d.sections.includes('basura')) {
      const sheet = wb.addWorksheet('Basura');
      sheet.columns = baseCols([
        { header: 'Reciclables', key: 'recyclableCount', width: 12 },
        { header: 'No reciclables', key: 'nonRecyclableCount', width: 14 },
        { header: 'Nivel', key: 'level', width: 18 },
      ]);
      sheet.addRows(d.basura.map((r) => ({
        ...r,
        level: r.level === 'UNCLASSIFIED' ? 'Sin clasificar' : r.level,
      })));
    }

    const statusSheets: Array<[LegacySection, string, typeof d.incendio]> = [
      ['incendio', 'Incendios', d.incendio],
      ['desague', 'Desagües', d.desague],
    ];
    for (const [key, title, rows] of statusSheets) {
      if (!d.sections.includes(key)) continue;
      const sheet = wb.addWorksheet(title);
      sheet.columns = baseCols([{ header: 'Estado', key: 'status', width: 14 }]);
      sheet.addRows(rows);
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  private async buildPdf(d: Awaited<ReturnType<ReportsExportService['collect']>>): Promise<Buffer> {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    doc.fontSize(20).text('Reporte ambiental EcoCruz').moveDown(0.3);
    doc.fontSize(12).text(`Periodo: ${d.label}`).text(`Generado: ${new Date().toLocaleString('es')}`).moveDown();
    doc.fontSize(13).text('Resumen', { underline: true }).moveDown(0.3);
    doc.fontSize(11).text(d.summary).moveDown();
    doc.fontSize(13).text('Cifras', { underline: true }).moveDown(0.3);
    doc.fontSize(11);
    if (d.sections.includes('basura')) {
      doc.text(`Basura: ${d.stats.basura} reportes (${d.stats.reciclables} elementos reciclables en reportes clasificados; ${d.stats.residuosSinClasificar} reportes sin clasificar)`);
    }
    if (d.sections.includes('incendio')) {
      doc.text(`Incendios: ${d.stats.incendios} (resueltos: ${d.stats.incendiosResueltos})`);
    }
    if (d.sections.includes('desague')) {
      doc.text(`Desagües: ${d.stats.desagues} (resueltos: ${d.stats.desaguesResueltos})`);
    }
    doc.moveDown();

    const addSection = (title: string, rows: typeof d.basura, formatRow: (r: (typeof d.basura)[number]) => string) => {
      doc.fontSize(13).text(title, { underline: true }).moveDown(0.3).fontSize(10);
      if (!rows.length) doc.text('Sin reportes en el periodo.');
      rows.slice(0, 60).forEach((r) => doc.text(formatRow(r)));
      doc.moveDown();
    };

    const coords = (r: (typeof d.basura)[number]) =>
      `${new Date(r.created_at).toLocaleString('es')} | ${Number(r.latitude).toFixed(5)}, ${Number(r.longitude).toFixed(5)}`;

    if (d.sections.includes('basura')) {
      addSection('Basura', d.basura, (r) => r.level === 'UNCLASSIFIED'
        ? `${coords(r)} | Sin clasificar`
        : `${coords(r)} | reciclables: ${r.recyclableCount}, no reciclables: ${r.nonRecyclableCount}, nivel: ${r.level}`);
    }
    if (d.sections.includes('incendio')) {
      addSection('Incendios', d.incendio, (r) => `${coords(r)} | ${r.status}`);
    }
    if (d.sections.includes('desague')) {
      addSection('Desagües', d.desague, (r) => `${coords(r)} | ${r.status}`);
    }

    doc.end();
    return done;
  }
}
