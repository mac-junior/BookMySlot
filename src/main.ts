import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule);

  const config = app.get<ConfigService>(ConfigService);

  // Global URL prefix: /v1/...
  const prefix = config.get<string>('apiPrefix', 'v1');
  app.setGlobalPrefix(prefix);

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // CORS
  app.enableCors({
    origin: true,
    credentials: true,
  });

  // Swagger configuration
  const swaggerConfig = new DocumentBuilder()
    .setTitle('BookMySlot API')
    .setDescription('Multi-tenant appointment scheduling and queue management')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  // Generate Swagger documentation
  const document = SwaggerModule.createDocument(app, swaggerConfig);

  // Register Swagger endpoint
  SwaggerModule.setup('docs', app, document);

  const port = config.get<number>('port', 4000);

  await app.listen(port);

  logger.log(`API running at http://localhost:${port}/${prefix}`);
  logger.log(`Swagger docs at http://localhost:${port}/docs`);
}

void bootstrap();
