import { ApiProperty } from '@nestjs/swagger';

/**
 * Documentation-only classes for the error bodies produced by
 * HttpExceptionFilter and PrismaClientExceptionFilter:
 *
 *   4xx  -> { status: 'fail',  data: { ... } }
 *   5xx  -> { status: 'error', message: '...' }
 *
 * Nothing instantiates these; they exist so that each shape has a name and an
 * example in the generated spec.
 */

export class ValidationFailResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description:
      'Invalid field (dotted path) mapped to the reason it was rejected.',
    example: {
      username: ' Required',
      'tenantIds.0': ' Expected string, received number',
    },
  })
  data: Record<string, string>;
}

export class UnauthorizedResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: { message: 'Unauthorized', statusCode: 401 },
  })
  data: Record<string, unknown>;
}

export class InvalidCredentialsResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: {
      username: 'Username/Password mismtach',
      password: 'Username/Password is wrong',
    },
  })
  data: Record<string, unknown>;
}

export class ForbiddenResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: {
      message: 'Insufficient permissions',
      error: 'Forbidden',
      statusCode: 403,
    },
  })
  data: Record<string, unknown>;
}

export class NotFoundResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Either the Nest exception body, or `{ message }` when a database lookup found nothing (Prisma P2025).',
    example: {
      message: 'Device not found',
      error: 'Not Found',
      statusCode: 404,
    },
  })
  data: Record<string, unknown>;
}

export class ConflictResponse {
  @ApiProperty({ enum: ['fail'] })
  status: 'fail';

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: {
      message: '[P2002]: Unique constraint failed on the fields: (`name`)',
    },
  })
  data: Record<string, unknown>;
}

export class ServerErrorResponse {
  @ApiProperty({ enum: ['error'] })
  status: 'error';

  @ApiProperty({ example: 'Internal Server Error' })
  message: string;
}
