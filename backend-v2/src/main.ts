import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { configureTrustProxy } from './common/trust-proxy';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureTrustProxy(app.getHttpAdapter().getInstance(), process.env.TRUST_PROXY);

  // Allow large base64 frames from live laptop webcam
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Permissive CORS by default in dev (* reflects request origin cleanly for tester.html and volumedweb frontend)
  const rawCors = (process.env.CORS_ORIGIN ?? '*').trim();
  const corsOrigin =
    rawCors === '*' || rawCors === ''
      ? true
      : rawCors.split(',').map((o) => o.trim());

  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Organization-Id'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('EcoCruz v2 API')
    .setDescription(
      'Multi-tenant Fire Intelligence (SIPPCI/NFPA), Wind Plume, Hydrants, Institutional Routing, CAP/GeoJSON & Environmental Vision Platform — CambaTech 4.0',
    )
    .setVersion('2.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`EcoCruz v2 backend running on http://localhost:${port}`);
  console.log(`Swagger UI available at http://localhost:${port}/api/docs`);
}
bootstrap();
