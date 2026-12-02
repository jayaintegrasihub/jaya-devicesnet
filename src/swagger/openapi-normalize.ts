import type { OpenAPIObject } from '@nestjs/swagger';

// Schema objects are walked structurally, so they are typed loosely on purpose.
type Json = Record<string, any>;

export const HTTP_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

/** Every operation in the document, in path order. */
export function* operationsOf(
  doc: OpenAPIObject,
): Generator<{ method: string; path: string; operation: Json }> {
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = (item as Json)[method];
      if (operation) yield { method, path, operation };
    }
  }
}

/**
 * Visits `schema` and every schema nested inside it. `$ref`s are not followed.
 * `visit` runs on a node before its children are read, so it may rewrite it.
 */
export function walkSchema(schema: any, visit: (node: Json) => void): void {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return;
  if ('$ref' in schema) return;

  visit(schema);

  for (const child of Object.values<any>(schema.properties ?? {})) {
    walkSchema(child, visit);
  }
  walkSchema(schema.items, visit);
  walkSchema(schema.not, visit);
  if (
    schema.additionalProperties &&
    typeof schema.additionalProperties === 'object'
  ) {
    walkSchema(schema.additionalProperties, visit);
  }
  for (const key of ['allOf', 'anyOf', 'oneOf', 'prefixItems']) {
    for (const child of schema[key] ?? []) walkSchema(child, visit);
  }
}

/** Every top-level schema in the document, with a label saying where it is. */
export function* topLevelSchemas(
  doc: OpenAPIObject,
): Generator<{ where: string; schema: Json }> {
  for (const [name, schema] of Object.entries(doc.components?.schemas ?? {})) {
    yield { where: `components.schemas.${name}`, schema };
  }

  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = (item as Json)[method];
      if (!op) continue;
      const where = `${method.toUpperCase()} ${path}`;

      for (const param of op.parameters ?? []) {
        if (param.schema)
          yield {
            where: `${where} parameter ${param.name}`,
            schema: param.schema,
          };
      }
      for (const media of Object.values<Json>(op.requestBody?.content ?? {})) {
        if (media.schema)
          yield { where: `${where} request body`, schema: media.schema };
      }
      for (const [status, res] of Object.entries<Json>(op.responses ?? {})) {
        for (const media of Object.values<Json>(res.content ?? {})) {
          if (media.schema)
            yield {
              where: `${where} response ${status}`,
              schema: media.schema,
            };
        }
      }
    }
  }
}

/**
 * `@anatine/zod-openapi` emits JSON Schema 2020-12 / OpenAPI 3.1 constructs
 * (`type: ['string', 'null']`, numeric `exclusiveMinimum`, ...), while
 * `@nestjs/swagger` 7 declares `openapi: 3.0.0`. Strict 3.0 consumers (client
 * generators, validators) reject the mix, so rewrite the schemas to 3.0.
 */
function convertNodeToOas30(s: Json): void {
  if (Array.isArray(s.type)) {
    const nonNull: string[] = s.type.filter((t: string) => t !== 'null');
    if (nonNull.length !== s.type.length) s.nullable = true;

    if (nonNull.length === 0) {
      delete s.type;
      s.enum = [null];
    } else if (nonNull.length === 1) {
      s.type = nonNull[0];
    } else {
      delete s.type;
      s.oneOf = [...(s.oneOf ?? []), ...nonNull.map((type) => ({ type }))];
    }
  } else if (s.type === 'null') {
    // 3.0 has no null type.
    delete s.type;
    s.nullable = true;
    s.enum = [null];
  }

  if (typeof s.exclusiveMinimum === 'number') {
    s.minimum = s.exclusiveMinimum;
    s.exclusiveMinimum = true;
  }
  if (typeof s.exclusiveMaximum === 'number') {
    s.maximum = s.exclusiveMaximum;
    s.exclusiveMaximum = true;
  }
  if ('const' in s) {
    s.enum = [s.const];
    delete s.const;
  }
  if (Array.isArray(s.examples)) {
    if (s.example === undefined && s.examples.length > 0)
      s.example = s.examples[0];
    delete s.examples;
  }
  if (Array.isArray(s.prefixItems)) {
    s.items ??= { oneOf: s.prefixItems };
    delete s.prefixItems;
  }
  delete s.$schema;
}

export function toOpenApi30(doc: OpenAPIObject): OpenAPIObject {
  for (const { schema } of topLevelSchemas(doc)) {
    walkSchema(schema, convertNodeToOas30);
  }
  return doc;
}

/** Describes OpenAPI 3.1-only constructs still present (empty when clean). */
export function findOas31Constructs(
  doc: OpenAPIObject,
): Array<{ where: string; construct: string }> {
  const found: Array<{ where: string; construct: string }> = [];

  for (const { where, schema } of topLevelSchemas(doc)) {
    walkSchema(schema, (s) => {
      if (Array.isArray(s.type)) found.push({ where, construct: 'type array' });
      if (s.type === 'null') found.push({ where, construct: "type 'null'" });
      if (typeof s.exclusiveMinimum === 'number')
        found.push({ where, construct: 'numeric exclusiveMinimum' });
      if (typeof s.exclusiveMaximum === 'number')
        found.push({ where, construct: 'numeric exclusiveMaximum' });
      if ('const' in s) found.push({ where, construct: 'const' });
      if (Array.isArray(s.examples))
        found.push({ where, construct: 'examples array' });
      if ('prefixItems' in s) found.push({ where, construct: 'prefixItems' });
    });
  }
  return found;
}

/**
 * `JwtAuth(Role.X)` records the roles in an `x-required-roles` extension.
 * Surface them in the description too, so Swagger UI readers see them without
 * having to open the 403 response.
 */
export function annotateRequiredRoles(doc: OpenAPIObject): OpenAPIObject {
  for (const { operation } of operationsOf(doc)) {
    const roles: string[] | undefined = operation['x-required-roles'];
    if (!roles?.length) continue;

    const note = `**Requires role:** ${roles.map((r) => `\`${r}\``).join(' or ')}.`;
    operation.description = [operation.description, note]
      .filter(Boolean)
      .join('\n\n');
  }
  return doc;
}
