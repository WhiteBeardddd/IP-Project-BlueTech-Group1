import './trust-system-ca.js';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PORTS } from '@bluetech/shared';
import { AppModule } from './app.module.js';
import { setupApiDocs } from './api-docs.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  // A trailing slash would never match the browser's Origin header.
  app.enableCors({ origin: (process.env.SYSTEM_B_FRONTEND_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:3001').replace(/\/+$/, '') });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  setupApiDocs(app);
  await app.listen(process.env.PORT ?? process.env.SYSTEM_B_PORT ?? PORTS.systemBBackend);
}
void bootstrap();
