import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { config } from '../../infrastructure/config';
import { AccountStatusGuard } from './account-status';
import { JwtAuthGuard } from './jwt-auth';
import { PartyScopeGuard } from './party-scope';
import { PasswordRecentlyVerifiedGuard } from './password-recently-verified';
import { RolesGuard } from './roles';

/**
 * Guards are used as class-level @UseGuards(...) in every feature controller,
 * so their dependencies (JwtService, PrismaService, Reflector) must be visible
 * from every module. Registering them once in a global module avoids having to
 * re-import JwtModule in each feature module.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: config.jwtSecret,
      signOptions: { expiresIn: config.jwtTtlSeconds },
    }),
  ],
  providers: [
    JwtAuthGuard,
    AccountStatusGuard,
    RolesGuard,
    PartyScopeGuard,
    PasswordRecentlyVerifiedGuard,
  ],
  exports: [
    JwtModule,
    JwtAuthGuard,
    AccountStatusGuard,
    RolesGuard,
    PartyScopeGuard,
    PasswordRecentlyVerifiedGuard,
  ],
})
export class GuardsModule {}
