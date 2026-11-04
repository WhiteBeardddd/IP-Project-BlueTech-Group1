import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PORTS } from '@bluetech/shared';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.FRONTEND_URL });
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
