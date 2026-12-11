import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * 모든 오류를 { statusCode, error, message, issues? } 형태로 통일한다.
 * 예상하지 못한 오류는 스택을 서버 로그에만 남기고, 응답에는 일반 문구만 보낸다(S5: 내부 스택·비밀값 미노출).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const payload =
        typeof body === 'object' && body !== null && 'error' in body && 'message' in body
          ? body
          : {
              error: status === 404 ? 'NOT_FOUND' : 'HTTP_ERROR',
              message: exception.message,
            };
      res.status(status).json({ statusCode: status, ...payload });
      return;
    }

    this.logger.error(
      `${req.method} ${req.originalUrl} 처리 중 오류`,
      exception instanceof Error ? exception.stack : String(exception),
    );
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: '일시적인 서버 오류입니다. 잠시 후 다시 시도해 주세요.',
    });
  }
}
