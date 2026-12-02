import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiExtraModels,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import type {
  ReferenceObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import {
  ConflictResponse,
  NotFoundResponse,
  ServerErrorResponse,
  ValidationFailResponse,
} from '../envelope';

type SchemaLike = SchemaObject | ReferenceObject;

/** A schema plus the classes it `$ref`s, which must be registered as models. */
export interface Described {
  schema: SchemaLike;
  models: Type[];
}

/** What can sit under a key of `data`: a class, `[Class]` for a list, or a described schema. */
export type DataEntry = Type | [Type] | Described;

export const refOf = (model: Type): Described => ({
  schema: { $ref: getSchemaPath(model) },
  models: [model],
});

export const arrayOf = (model: Type): Described => ({
  schema: { type: 'array', items: { $ref: getSchemaPath(model) } },
  models: [model],
});

/** An object with arbitrary keys whose values are all `model`. */
export const recordOf = (model: Type): Described => ({
  schema: {
    type: 'object',
    additionalProperties: { $ref: getSchemaPath(model) },
  },
  models: [model],
});

export const inline = (schema: SchemaLike, models: Type[] = []): Described => ({
  schema,
  models,
});

/** `model` plus extra properties, for responses that decorate a record. */
export const extended = (
  model: Type,
  properties: Record<string, SchemaObject>,
): Described => ({
  schema: {
    allOf: [{ $ref: getSchemaPath(model) }, { type: 'object', properties }],
  },
  models: [model],
});

/** One of several models. */
export const oneOfModels = (...models: Type[]): Described => ({
  schema: { oneOf: models.map((model) => ({ $ref: getSchemaPath(model) })) },
  models,
});

function describe(entry: DataEntry): Described {
  if (typeof entry === 'function') return refOf(entry);
  if (Array.isArray(entry)) return arrayOf(entry[0]);
  return entry;
}

const registerModels = (models: Type[]) =>
  models.length > 0 ? [ApiExtraModels(...new Set(models))] : [];

/**
 * Documents a success response in the API's envelope:
 *
 *   { "status": "success", "data": { <key>: <value>, ... } }
 *
 * @example
 *   @ApiSuccessData({ tenants: [TenantsEntity] })
 *   @ApiSuccessData({ user: UserEntity }, { status: HttpStatus.CREATED })
 */
export function ApiSuccessData(
  data: Record<string, DataEntry>,
  options: {
    status?: HttpStatus;
    description?: string;
    /** Keys of `data` that can be absent from the response. */
    optionalKeys?: string[];
  } = {},
) {
  const entries = Object.entries(data).map(
    ([key, entry]) => [key, describe(entry)] as const,
  );

  return applyDecorators(
    ...registerModels(entries.flatMap(([, described]) => described.models)),
    ApiResponse({
      status: options.status ?? HttpStatus.OK,
      description: options.description ?? 'Success.',
      schema: {
        type: 'object',
        required: ['status', 'data'],
        properties: {
          status: { type: 'string', enum: ['success'] },
          data: {
            type: 'object',
            required: entries
              .map(([key]) => key)
              .filter((key) => !options.optionalKeys?.includes(key)),
            properties: Object.fromEntries(
              entries.map(([key, described]) => [key, described.schema]),
            ),
          },
        },
      },
    }),
  );
}

/** Success response whose `data` is always `null` (deletes, sign-out, ...). */
export function ApiSuccessEmpty(
  options: { status?: HttpStatus; description?: string } = {},
) {
  return ApiResponse({
    status: options.status ?? HttpStatus.OK,
    description: options.description ?? 'Success.',
    schema: {
      type: 'object',
      required: ['status', 'data'],
      properties: {
        status: { type: 'string', enum: ['success'] },
        data: { type: 'object', nullable: true, example: null },
      },
    },
  });
}

/** Success response that is *not* wrapped in the envelope. */
export function ApiRawResponse(
  described: Described,
  options: { status?: HttpStatus; description?: string; mime?: string } = {},
) {
  return applyDecorators(
    ...registerModels(described.models),
    ...(options.mime ? [ApiProduces(options.mime)] : []),
    ApiResponse({
      status: options.status ?? HttpStatus.OK,
      description: options.description ?? 'Success.',
      schema: described.schema,
    }),
  );
}

/**
 * Server-sent events. Swagger UI cannot render an event stream, so the
 * description says how to consume it and the schema carries an example event.
 */
export function ApiSseResponse(
  data: Record<string, DataEntry>,
  options: { description: string; example: unknown },
) {
  const keys = Object.keys(data);
  const models = Object.values(data).flatMap((entry) => describe(entry).models);
  const event = JSON.stringify({ status: 'success', data: options.example });

  return applyDecorators(
    ...registerModels(models),
    ApiProduces('text/event-stream'),
    ApiResponse({
      status: HttpStatus.OK,
      description:
        `${options.description}\n\n` +
        `Each event's \`data\` line is a JSON document \`{ "status": "success", "data": { ${keys
          .map((key) => `"${key}": …`)
          .join(', ')} } }\`. ` +
        'Swagger UI cannot display event streams: use `curl -N` or a streaming client.',
      schema: { type: 'string', example: `data: ${event}\n\n` },
    }),
  );
}

type ErrorStatus = 400 | 404 | 409 | 500;

const ERROR_DOCS: Record<ErrorStatus, () => MethodDecorator & ClassDecorator> =
  {
    400: () =>
      ApiBadRequestResponse({
        description:
          'The request was rejected by validation. `data` maps each invalid field to the reason.',
        type: ValidationFailResponse,
      }),
    404: () =>
      ApiNotFoundResponse({
        description: 'The requested resource does not exist.',
        type: NotFoundResponse,
      }),
    409: () =>
      ApiConflictResponse({
        description:
          'A unique constraint is violated (for example the name is already taken).',
        type: ConflictResponse,
      }),
    500: () =>
      ApiInternalServerErrorResponse({
        description: 'The server could not complete the request.',
        type: ServerErrorResponse,
      }),
  };

/**
 * Documents the failure responses a handler can produce. 401/403 come from the
 * auth decorators, so they are not listed here.
 */
export function ApiErrors(...statuses: ErrorStatus[]) {
  return applyDecorators(...statuses.map((status) => ERROR_DOCS[status]()));
}

/** Documents optional exact-match query filters (the handler passes the query to Prisma `where`). */
export function ApiFilterQueries(...names: string[]) {
  return applyDecorators(
    ...names.map((name) =>
      ApiQuery({
        name,
        required: false,
        type: String,
        description: `Return only records whose \`${name}\` equals this value.`,
      }),
    ),
  );
}
