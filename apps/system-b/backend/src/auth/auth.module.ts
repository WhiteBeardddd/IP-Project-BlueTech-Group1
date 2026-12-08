import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { EmployeesModule } from '../employees/employees.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService, DEFAULT_JWT_EXPIRES_IN_SECONDS } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PermissionGuard } from './permission.guard.js';

@Module({
  imports: [
    UsersModule,
    EmployeesModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('SYSTEM_B_JWT_SECRET') ?? config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) {
          throw new Error('SYSTEM_B_JWT_SECRET must be set to at least 32 characters (see root .env.example)');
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
    // Order matters: authenticate first, then check permissions.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AuthModule {}
