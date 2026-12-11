import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** 요청마다 한 줄 JSON 로그. Vercel Logs에서 path·status로 바로 검색할 수 있다. */
export class RequestLogMiddleware {
  private static readonly logger = new Logger('HTTP');

  use = (req: Request, res: Response, next: NextFunction) => {
    const started = performance.now();
    res.on('finish', () => {
      RequestLogMiddleware.logger.log(
        JSON.stringify({
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          ms: Math.round(performance.now() - started),
        }),
      );
    });
    next();
  };
}
