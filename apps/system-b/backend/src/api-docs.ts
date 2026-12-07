import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupApiDocs(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('CubeTech HRMS API')
    .setDescription('System B: recruitment, employee records, payroll and integration. Log in through POST /auth/login, then paste access_token into Authorize; permissions depend on the user role. /integration/v1 routes use HRMS_INTEGRATION_API_KEY in x-bluetech-api-key instead. Try it out sends real requests; write endpoints change demo data. Some response types are shared TypeScript interfaces and are not expanded into schemas.')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-bluetech-api-key', description: 'HRMS_INTEGRATION_API_KEY from the local root .env. Server-to-server calls only; never use the Supabase service-role key here.' }, 'integrationKey')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: { persistAuthorization: false, tagsSorter: 'alpha' },
  });
}
