import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupApiDocs(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('BlueTech Job Board API')
    .setDescription('System A: public jobs, applicant accounts, careers chat and portal administration. Log in through POST /auth/login, then paste access_token into Authorize. HRMS webhooks use a per-request HMAC signature instead of a user token. Try it out sends real requests; write endpoints change demo data. Some response types are shared TypeScript interfaces and are not expanded into schemas.')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-bluetech-signature', description: 'sha256=<HMAC-SHA256 of the exact request body using HRMS_INTEGRATION_API_KEY>. Recalculate for each request; do not paste the secret itself.' }, 'webhookSignature')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: { persistAuthorization: false, tagsSorter: 'alpha' },
  });
}
