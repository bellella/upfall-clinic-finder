import type { INestApplication } from '@nestjs/common';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { RequestLogMiddleware } from './common/request-log.middleware.js';

/** main.ts와 e2e 테스트가 같은 설정으로 앱을 띄우도록 한곳에 모은다. */
export function configureApp(app: INestApplication) {
  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, methods: ['GET'] });
  app.use(new RequestLogMiddleware().use);
  app.useGlobalFilters(new AllExceptionsFilter());
  const http = app.getHttpAdapter().getInstance() as {
    disable?: (key: string) => void;
  };
  http.disable?.('x-powered-by');
}
