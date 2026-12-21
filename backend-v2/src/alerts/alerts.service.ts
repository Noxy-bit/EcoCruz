import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertChannel, AlertsLog, Incident, IncidentSeverity, Organization } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const SEVERITY_RANK: Record<IncidentSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async listByOrganization(organizationId: string, limit = 50) {
    return this.prisma.alertsLog.findMany({
      where: { organizationId },
      include: { incident: { select: { id: true, title: true, status: true, zoneId: true } } },
      orderBy: { sentAt: 'desc' },
      take: limit,
    });
  }

  async triggerIfNeeded(
    incident: Incident,
    organization: Organization,
    matchedRegulation: string,
    recommendedAction: string,
    mode: 'simulation' | 'verified',
  ): Promise<AlertsLog[]> {
    const thresholds = (organization.alertThresholds ?? {}) as Record<string, any>;
    const minSeverity = (thresholds.min_severity_for_alert as IncidentSeverity) || IncidentSeverity.high;

    if (!incident.isValidReport || SEVERITY_RANK[incident.severity] < SEVERITY_RANK[minSeverity]) {
      return [];
    }

    const payload = {
      event: 'ecocruz.incident.alert',
      simulated: mode === 'simulation',
      organizationId: organization.id,
      organizationName: organization.name,
      incidentId: incident.id,
      zoneId: incident.zoneId,
      title: incident.title,
      category: incident.category,
      severity: incident.severity,
      matchedRegulation,
      recommendedAction,
      evidenceUrl: incident.evidenceUrl,
      latitude: incident.latitude,
      longitude: incident.longitude,
      detectedAt: incident.detectedAt.toISOString(),
    };

    const logs: AlertsLog[] = [];

    // 1. Always emit Supabase Realtime alert entry (Postgres Changes subscription)
    const realtimeLog = await this.prisma.alertsLog.create({
      data: {
        organizationId: organization.id,
        incidentId: incident.id,
        severity: incident.severity,
        channel: AlertChannel.realtime,
        target: `org:${organization.id}:alerts`,
        payload,
        deliveryStatus: mode === 'simulation' ? 'simulated' : 'sent',
      },
    });
    logs.push(realtimeLog);
    if (mode === 'simulation') return logs;

    // 2. Optional configurable webhooks (Generic / WhatsApp / Telegram)
    const orgWebhooks = (organization.webhookConfig ?? {}) as Record<string, any>;
    const genericWebhook =
      (orgWebhooks.webhookUrl as string) || this.configService.get<string>('ALERT_WEBHOOK_URL');
    const whatsappWebhook = orgWebhooks.whatsappWebhookUrl as string | undefined;
    const telegramBot =
      (orgWebhooks.telegramBotToken as string) || this.configService.get<string>('TELEGRAM_BOT_TOKEN');
    const telegramChat =
      (orgWebhooks.telegramChatId as string) || this.configService.get<string>('TELEGRAM_CHAT_ID');

    if (genericWebhook) {
      logs.push(
        await this.dispatchJsonWebhook(organization.id, incident, AlertChannel.webhook, genericWebhook, payload),
      );
    }

    if (whatsappWebhook) {
      logs.push(
        await this.dispatchJsonWebhook(organization.id, incident, AlertChannel.whatsapp, whatsappWebhook, payload),
      );
    }

    if (telegramBot && telegramChat) {
      logs.push(
        await this.dispatchTelegram(organization.id, incident, telegramBot, telegramChat, payload),
      );
    }

    return logs;
  }

  private async dispatchJsonWebhook(
    organizationId: string,
    incident: Incident,
    channel: AlertChannel,
    url: string,
    payload: Record<string, any>,
  ): Promise<AlertsLog> {
    let deliveryStatus = 'sent';
    let errorMessage: string | null = null;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) {
        deliveryStatus = 'failed';
        errorMessage = `HTTP ${response.status}`;
      }
    } catch (err: any) {
      deliveryStatus = 'failed';
      errorMessage = err?.message ?? 'Webhook dispatch failed';
      this.logger.warn(`Alert ${channel} failed for incident ${incident.id}: ${errorMessage}`);
    }

    return this.prisma.alertsLog.create({
      data: {
        organizationId,
        incidentId: incident.id,
        severity: incident.severity,
        channel,
        target: url,
        payload,
        deliveryStatus,
        errorMessage,
      },
    });
  }

  private async dispatchTelegram(
    organizationId: string,
    incident: Incident,
    botToken: string,
    chatId: string,
    payload: Record<string, any>,
  ): Promise<AlertsLog> {
    const text = [
      `🚨 *EcoCruz Alerta ${incident.severity.toUpperCase()}*`,
      `*Institución:* ${payload.organizationName}`,
      `*Incidente:* ${payload.title}`,
      `*Categoría:* ${payload.category}`,
      `*Normativa:* ${payload.matchedRegulation}`,
      `*Acción:* ${payload.recommendedAction}`,
    ].join('\n');

    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    return this.dispatchJsonWebhook(organizationId, incident, AlertChannel.telegram, url, {
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    });
  }
}
