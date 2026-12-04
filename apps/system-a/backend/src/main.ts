import './trust-system-ca.js';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PORTS } from '@bluetech/shared';
import { AppModule } from './app.module.js';

async function bootstrap() {
  // rawBody: HRMS webhooks are verified with an HMAC over the exact bytes received.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  // A trailing slash would never match the browser's Origin header.
  app.enableCors({ origin: process.env.FRONTEND_URL?.replace(/\/+$/, '') });
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(process.env.PORT ?? PORTS.systemABackend);
}
void bootstrap();
