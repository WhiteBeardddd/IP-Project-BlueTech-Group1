import './trust-system-ca.js';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PORTS } from '@bluetech/shared';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // A trailing slash would never match the browser's Origin header.
  app.enableCors({ origin: process.env.FRONTEND_URL?.replace(/\/+$/, '') });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(process.env.PORT ?? PORTS.systemBBackend);
}
void bootstrap();
