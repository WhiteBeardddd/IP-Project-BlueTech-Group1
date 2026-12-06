import './trust-system-ca.js';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PORTS } from '@bluetech/shared';
import { AppModule } from './app.module.js';
import { setupApiDocs } from './api-docs.js';

async function bootstrap() {
  // rawBody: HRMS webhooks are verified with an HMAC over the exact bytes received.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  // A trailing slash would never match the browser's Origin header.
  app.enableCors({ origin: (process.env.SYSTEM_A_FRONTEND_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:3000').replace(/\/+$/, '') });
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  setupApiDocs(app);
  await app.listen(process.env.PORT ?? process.env.SYSTEM_A_PORT ?? PORTS.systemABackend);
}
void bootstrap();
