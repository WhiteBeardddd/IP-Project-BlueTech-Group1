import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AccountsModule } from '../accounts/accounts.module.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthGuard, RolesGuard } from './auth.guards.js';
import { AuthService, DEFAULT_JWT_EXPIRES_IN_SECONDS } from './auth.service.js';

@Module({
  imports: [
    AccountsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('SYSTEM_A_JWT_SECRET') ?? config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) {
          throw new Error('SYSTEM_A_JWT_SECRET must be set to at least 32 characters (see root .env.example)');
        }
        return {
          secret,
          signOptions: {
            algorithm: 'HS256',
            expiresIn: Number(
              config.get('JWT_EXPIRES_IN_SECONDS') ?? DEFAULT_JWT_EXPIRES_IN_SECONDS,
            ),
          },
          verifyOptions: { algorithms: ['HS256'] },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Order matters: authenticate first, then check roles.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
