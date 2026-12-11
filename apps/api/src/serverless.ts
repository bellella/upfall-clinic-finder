import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

/**
 * Vercel 함수 진입점. 콜드 스타트 때 한 번 Nest 앱을 만들고, 이후 요청은 같은 인스턴스를 재사용한다.
 * 로컬 실행은 main.ts(app.listen)를 쓴다.
 */
type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let handlerPromise: Promise<Handler> | undefined;

async function createHandler(): Promise<Handler> {
  const app = await NestFactory.create(AppModule, { logger: ['log', 'warn', 'error'] });
  configureApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  handlerPromise ??= createHandler();
  const app = await handlerPromise;
  app(req, res);
}
