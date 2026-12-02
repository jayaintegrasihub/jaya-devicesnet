import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './http-exception.filter';
import { PrismaClientExceptionFilter } from './prisma-client-exception.filter';
import { readSwaggerConfig } from './swagger/swagger.config';
import { setupSwagger } from './swagger/swagger.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(
    new HttpExceptionFilter(),
    new PrismaClientExceptionFilter(httpAdapter),
  );
  app.enableCors();

  // API docs. Off unless SWAGGER_ENABLED=true, and always behind basic auth.
  setupSwagger(app, readSwaggerConfig(process.env));

  // Close Prisma/MQTT/Redis connections on SIGTERM instead of dropping them.
  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
