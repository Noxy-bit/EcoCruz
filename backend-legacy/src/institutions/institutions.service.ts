import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'crypto';
import { Role } from '@prisma/client';
import { DatabaseService } from 'libs/common/database/database.service';

/** Perfiles que se pueden crear desde el panel (ADMIN no se crea aquí). */
export const INSTITUTION_ONLY: Role[] = [Role.BOMBEROS, Role.COOPERATIVA_AGUA, Role.COOPERATIVA_RESIDUOS];

@Injectable()
export class InstitutionsService {
  private supabase: SupabaseClient;

  constructor(private db: DatabaseService, config: ConfigService) {
    this.supabase = createClient(config.get('SUPABASE_URL'), config.get('SUPABASE_SERVICE_ROLE'));
  }

  list() {
    return this.db.user.findMany({
      where: { role: { in: INSTITUTION_ONLY } },
      select: { id: true, name: true, email: true, role: true, active: true, created_at: true },
      orderBy: { created_at: 'desc' },
    });
  }

  /** Crea la cuenta en Supabase Auth y su perfil con el rol. Devuelve la contraseña temporal una sola vez. */
  async create(dto: { name: string; email: string; role: Role; password?: string }) {
    const email = dto.email.trim().toLowerCase();
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('Ya existe una cuenta con ese correo');
    const password = dto.password || randomBytes(9).toString('base64url');
    const { data, error } = await this.supabase.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw new BadRequestException(error?.message || 'No se pudo crear la cuenta');
    try {
      const user = await this.db.user.create({ data: { id: data.user.id, email, name: dto.name.trim(), role: dto.role } });
      return { id: user.id, name: user.name, email, role: user.role, active: true, temporaryPassword: password };
    } catch (e) {
      await this.supabase.auth.admin.deleteUser(data.user.id); // no dejar cuentas huérfanas
      throw e;
    }
  }

  /** Baja lógica: conserva el historial y bloquea el acceso (también cierra la sesión en Supabase). */
  async setActive(id: string, active: boolean) {
    const u = await this.db.user.findUnique({ where: { id } });
    if (!u || !INSTITUTION_ONLY.includes(u.role)) throw new NotFoundException('Institución no encontrada');
    await this.supabase.auth.admin.updateUserById(id, { ban_duration: active ? 'none' : '876000h' });
    await this.db.user.update({ where: { id }, data: { active } });
    return { id, active };
  }
}
