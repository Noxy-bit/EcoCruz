import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { IsEnum } from 'class-validator';
import type { Response } from 'express';
import { ReportStatus, Role } from '@prisma/client';
import { Public, Roles } from '@app/auth/decorators/auth.decorator';
import { CreateReportDto } from './dto';
import { ExportService } from './export.service';
import type { Period } from './export.service';
import { ReportsService } from './reports.service';
import { INSTITUTION_ROLES, sectionsFor } from './permissions';

class UpdateStatusDto {
  @IsEnum(ReportStatus)
  status: ReportStatus;
}

@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService, private exporter: ExportService) {}

  // --- Ciudadano: reportar (sin login) ---
  @Public() @Post('basura')
  basura(@Body() dto: CreateReportDto) { return this.reports.createBasura(dto); }

  @Public() @Post('incendio')
  incendio(@Body() dto: CreateReportDto) { return this.reports.createIncendio(dto); }

  @Public() @Post('desague')
  desague(@Body() dto: CreateReportDto) { return this.reports.createDesague(dto); }

  // --- Mapa y listados ---
  @Public() @Get('map')
  map() { return this.reports.map(); }

  @Public() @Get('basura')
  listBasura() { return this.reports.list('basura'); }

  @Public() @Get('incendio')
  listIncendio() { return this.reports.list('incendio'); }

  @Public() @Get('desague')
  listDesague() { return this.reports.list('desague'); }

  // --- Perfiles institucionales ---
  /** Quién soy y qué secciones puedo gestionar (para armar la interfaz). */
  @Roles(...INSTITUTION_ROLES) @Get('me')
  me(@Req() req: any) {
    return { email: req.user.email, role: req.user.role, sections: sectionsFor(req.user.role) };
  }

  // Estado: solo incendio (Bomberos) y desagüe (Cooperativa de agua); ADMIN ambos
  @Roles(Role.ADMIN, Role.BOMBEROS) @Patch('incendio/:id/status')
  incendioStatus(@Param('id', ParseUUIDPipe) id: string, @Body() b: UpdateStatusDto) {
    return this.reports.setStatus('incendio', id, b.status);
  }

  @Roles(Role.ADMIN, Role.COOPERATIVA_AGUA) @Patch('desague/:id/status')
  desagueStatus(@Param('id', ParseUUIDPipe) id: string, @Body() b: UpdateStatusDto) {
    return this.reports.setStatus('desague', id, b.status);
  }

  /** GET /reports/export?period=daily|weekly|monthly|yearly&format=xlsx|pdf */
  /** Cada institución exporta solo su sección; ADMIN exporta todo. */
  @Roles(...INSTITUTION_ROLES) @Get('export')
  async export(@Req() req: any, @Query('period') period: Period, @Query('format') format: 'xlsx' | 'pdf', @Res() res: Response) {
    if (!['daily', 'weekly', 'monthly', 'yearly'].includes(period)) throw new BadRequestException('period inválido');
    if (!['xlsx', 'pdf'].includes(format)) throw new BadRequestException('format debe ser xlsx o pdf');
    const sections = sectionsFor(req.user.role);
    const buf = format === 'xlsx' ? await this.exporter.xlsx(period, sections) : await this.exporter.pdf(period, sections);
    const stamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
      'Content-Disposition': `attachment; filename="reporte-${period}-${stamp}.${format}"`,
    });
    res.send(buf);
  }
}
