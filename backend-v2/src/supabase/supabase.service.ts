import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

export interface UploadedEvidence {
  path: string;
  publicUrl: string;
  storedInSupabase: boolean;
}

@Injectable()
export class SupabaseService {
  private readonly logger = new Logger(SupabaseService.name);
  private readonly client: SupabaseClient | null = null;
  private readonly bucket: string;
  private readonly serviceRoleConfigured: boolean = false;

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>('SUPABASE_URL');
    const serviceRoleKey = this.configService.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    const key = serviceRoleKey || this.configService.get<string>('SUPABASE_ANON_KEY');
    this.bucket = this.configService.get<string>('SUPABASE_EVIDENCE_BUCKET') || 'evidences';

    if (this.isConfiguredValue(url) && this.isConfiguredValue(key)) {
      this.serviceRoleConfigured = this.isConfiguredValue(serviceRoleKey);
      this.client = createClient(url!, key!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } else {
      this.logger.warn(
        'Supabase credentials are not configured; auth verification is disabled and evidence uploads will use fallback URLs.',
      );
    }
  }

  getClient(): SupabaseClient | null {
    return this.client;
  }

  hasServiceRoleKey(): boolean {
    return this.client !== null && this.serviceRoleConfigured;
  }

  isReady(): boolean {
    return this.client !== null;
  }

  async verifyAccessToken(token: string) {
    if (!this.client) {
      return null;
    }
    const { data, error } = await this.client.auth.getUser(token);
    if (error || !data?.user) {
      return null;
    }
    return data.user;
  }

  async uploadEvidence(
    organizationId: string,
    buffer: Buffer,
    mimeType: string,
    originalName?: string,
  ): Promise<UploadedEvidence> {
    const ext = this.resolveExtension(mimeType, originalName);
    const objectPath = `${organizationId}/${Date.now()}-${randomUUID()}.${ext}`;

    if (!this.client) {
      return {
        path: `local-fallback/${objectPath}`,
        publicUrl: `https://ecocruz.local/evidences/${objectPath}`,
        storedInSupabase: false,
      };
    }

    const { error } = await this.client.storage.from(this.bucket).upload(objectPath, buffer, {
      contentType: mimeType,
      upsert: false,
    });

    if (error) {
      this.logger.error(`Supabase storage upload failed: ${error.message}`);
      throw new BadGatewayException(`Failed to upload evidence to Supabase Storage: ${error.message}`);
    }

    const { data } = this.client.storage.from(this.bucket).getPublicUrl(objectPath);
    return {
      path: objectPath,
      publicUrl: data.publicUrl,
      storedInSupabase: true,
    };
  }

  private resolveExtension(mimeType: string, originalName?: string): string {
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
    const extFromName = originalName?.split('.').pop()?.toLowerCase();
    if (extFromName && /^[a-z0-9]{2,5}$/.test(extFromName)) return extFromName;
    return 'jpg';
  }

  private isConfiguredValue(value?: string): boolean {
    return Boolean(value && !value.includes('YOUR_'));
  }
}
