import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";

import { AppLoggerService } from "@app/common/appLogger/appLogger.service";
import { ConfigService } from "@nestjs/config";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { UserService } from "libs/common/modules/user/user.service";
import { UserNotFoundError } from "libs/common/modules/user/user.error";
import ws from 'ws';


@Injectable()
export class AuthService {
  private supabase: SupabaseClient;

  constructor(
    private logger: AppLoggerService,
    private configService: ConfigService,
    private userService: UserService, 
  ) {
this.supabase = createClient(
  this.configService.get('SUPABASE_URL'),
  this.configService.get('SUPABASE_SERVICE_ROLE'),
  {
    realtime: {
      transport: ws,
    },
  },
);
  }

  async validateRequest(context: ExecutionContext) {
    const token = this.extractToken(context);
    return this.authenticate(context, token);
  }

  private async authenticate(context: ExecutionContext, token: string) {
    try {
      const { data, error } = await this.supabase.auth.getUser(token);

      if (error || !data?.user) {
        throw new UnauthorizedException("Invalid token");
      }

      const supabaseUser = data.user;


      let user = await this.userService.findUnique(supabaseUser.id)
      if (!user) throw new UserNotFoundError()
      if (!user.active) throw new UnauthorizedException("Cuenta dada de baja")

      const authContext = {
        userId: user.id,
        email: user.email,
        role: user.role,
        provider: "supabase",
      };

      this.attachToRequest(context, authContext);
      return authContext;
    } catch (error: any) {
      this.logger.info("unauthorized", { error: error?.message });
      throw new UnauthorizedException(error?.message || "unauthorized");
    }
  }

  private extractToken(context: ExecutionContext): string {
    const req = context.switchToHttp().getRequest();
    const header = req.headers["authorization"];

    if (!header) throw new UnauthorizedException("Missing Authorization header");

    const [_type, token] = header.split(" ");

    if (!token) throw new UnauthorizedException("Missing token");

    return token;
  }

  private attachToRequest(context: ExecutionContext, authContext: any) {
    const req = context.switchToHttp().getRequest();
    req.user = authContext;
  }
}