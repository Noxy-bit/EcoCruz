import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

/** Sube las fotos al bucket de Supabase Storage y devuelve la URL pública. */
@Injectable()
export class StorageService {
  private supabase: SupabaseClient;
  private bucket: string;

  constructor(config: ConfigService) {
    this.supabase = createClient(config.get('SUPABASE_URL'), config.get('SUPABASE_SERVICE_ROLE'));
    this.bucket = config.get('SUPABASE_BUCKET') ?? 'reportes';
  }

  parseDataUrl(dataUrl: string) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl ?? '');
    if (!m) throw new BadRequestException('La imagen debe ser un data URL jpeg/png/webp en base64');
    return { mime: m[1], base64: m[2] };
  }

  async uploadImage(folder: string, dataUrl: string): Promise<string> {
    const { mime, base64 } = this.parseDataUrl(dataUrl);
    const path = `${folder}/${randomUUID()}.${mime.split('/')[1]}`;
    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(path, Buffer.from(base64, 'base64'), { contentType: mime });
    if (error) throw new BadRequestException(`No se pudo subir la imagen: ${error.message}`);
    return this.supabase.storage.from(this.bucket).getPublicUrl(path).data.publicUrl;
  }
}
