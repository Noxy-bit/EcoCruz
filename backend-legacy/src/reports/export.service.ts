import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { GeminiService } from './gemini.service';
import { ReportsService } from './reports.service';
import type { ReportType } from './permissions';

export type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

const LABELS: Record<Period, string> = {
  daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual', yearly: 'Anual',
};

export function periodRange(period: Period, ref = new Date()) {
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
export class ExportService {
  constructor(private reports: ReportsService, private gemini: GeminiService) {}

  private async collect(period: Period, sections: ReportType[]) {
    const { from, to } = periodRange(period);
    const get = (t: ReportType) => (sections.includes(t) ? this.reports.list(t, from, to) : Promise.resolve([] as any[]));
    const [basura, incendio, desague] = await Promise.all([get('basura'), get('incendio'), get('desague')]);
    const stats = {
      basura: basura.length,
      reciclables: basura.reduce((n, r) => n + r.recyclableCount, 0),
      incendios: incendio.length,
      incendiosResueltos: incendio.filter((r) => r.status === 'RESOLVED').length,
      desagues: desague.length,
      desaguesResueltos: desague.filter((r) => r.status === 'RESOLVED').length,
    };
    const label = `${LABELS[period]} (${from.toLocaleDateString('es')} - ${to.toLocaleDateString('es')})`;
    const summary = await this.gemini.summarizePeriod(stats, label);
    return { from, to, basura, incendio, desague, stats, label, summary, sections };
  }

  async xlsx(period: Period, sections: ReportType[]): Promise<Buffer> {
    const d = await this.collect(period, sections);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Resumen');
    ws.addRows([['Reporte ambiental', d.label], ['Generado', new Date().toLocaleString('es')], []]);
    if (d.sections.includes('basura')) ws.addRows([['Basura (reportes)', d.stats.basura], ['Elementos reciclables', d.stats.reciclables]]);
    if (d.sections.includes('incendio')) ws.addRows([['Incendios', d.stats.incendios], ['Incendios resueltos', d.stats.incendiosResueltos]]);
    if (d.sections.includes('desague')) ws.addRows([['Desagües', d.stats.desagues], ['Desagües resueltos', d.stats.desaguesResueltos]]);
    ws.addRows([[], ['Resumen'], [d.summary]]);
    ws.getColumn(1).width = 28;
    const cols = (extra: any[]) => [
      { header: 'Fecha', key: 'created_at', width: 20 },
      { header: 'Latitud', key: 'latitude', width: 12 },
      { header: 'Longitud', key: 'longitude', width: 12 },
      { header: 'Descripción', key: 'description', width: 40 },
      ...extra,
    ];
    if (d.sections.includes('basura')) {
      const b = wb.addWorksheet('Basura');
      b.columns = cols([
        { header: 'Reciclables', key: 'recyclableCount', width: 12 },
        { header: 'No reciclables', key: 'nonRecyclableCount', width: 14 },
        { header: 'Nivel', key: 'level', width: 10 },
      ]);
      b.addRows(d.basura);
    }
    const statusSheets = [['incendio', 'Incendios', d.incendio], ['desague', 'Desagües', d.desague]] as const;
    for (const [key, name, rows] of statusSheets) {
      if (!d.sections.includes(key)) continue;
      const s = wb.addWorksheet(name);
      s.columns = cols([{ header: 'Estado', key: 'status', width: 14 }]);
      s.addRows(rows);
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async pdf(period: Period, sections: ReportType[]): Promise<Buffer> {
    const d = await this.collect(period, sections);
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));

    doc.fontSize(20).text('Reporte ambiental').moveDown(0.3);
    doc.fontSize(12).text(`Periodo ${d.label}`).text(`Generado: ${new Date().toLocaleString('es')}`).moveDown();
    doc.fontSize(13).text('Resumen', { underline: true }).moveDown(0.3);
    doc.fontSize(11).text(d.summary).moveDown();
    doc.fontSize(13).text('Cifras', { underline: true }).moveDown(0.3);
    doc.fontSize(11);
    if (d.sections.includes('basura')) doc.text(`Basura: ${d.stats.basura} reportes (${d.stats.reciclables} elementos reciclables)`);
    if (d.sections.includes('incendio')) doc.text(`Incendios: ${d.stats.incendios} (resueltos: ${d.stats.incendiosResueltos})`);
    if (d.sections.includes('desague')) doc.text(`Desagües: ${d.stats.desagues} (resueltos: ${d.stats.desaguesResueltos})`);
    doc.moveDown();
    const section = (title: string, rows: any[], fmt: (r: any) => string) => {
      doc.fontSize(13).text(title, { underline: true }).moveDown(0.3).fontSize(10);
      if (!rows.length) doc.text('Sin reportes en el periodo.');
      rows.slice(0, 60).forEach((r) => doc.text(fmt(r)));
      doc.moveDown();
    };
    const base = (r: any) => `${new Date(r.created_at).toLocaleString('es')} | ${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`;
    if (d.sections.includes('basura')) section('Basura', d.basura, (r) => `${base(r)} | reciclables: ${r.recyclableCount}, no reciclables: ${r.nonRecyclableCount}`);
    if (d.sections.includes('incendio')) section('Incendios', d.incendio, (r) => `${base(r)} | ${r.status}`);
    if (d.sections.includes('desague')) section('Desagües', d.desague, (r) => `${base(r)} | ${r.status}`);
    doc.end();
    return done;
  }
}
