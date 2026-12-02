import type {
  ReferenceObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';

/**
 * Named component schemas written as plain JSON Schema.
 *
 * Classes with `@ApiProperty` suit stable, Prisma-backed models. They suit
 * InfluxDB rows badly: the columns are open-ended (tags differ per tenant), a
 * value can be a number, string or boolean, and several responses are
 * dictionaries keyed by field name. Those are easier to state exactly as a
 * schema, and registering them here still gives them a name in `components`
 * (and so a type in generated clients) instead of repeating them inline.
 */
const schemas = new Map<string, SchemaObject>();

/** Registers `schema` under `name` and returns a `$ref` to use in responses. */
export function defineSchema(
  name: string,
  schema: SchemaObject,
): ReferenceObject {
  const existing = schemas.get(name);
  if (existing && JSON.stringify(existing) !== JSON.stringify(schema)) {
    throw new Error(
      `Schema "${name}" is already defined with different content.`,
    );
  }
  schemas.set(name, schema);
  return { $ref: `#/components/schemas/${name}` };
}

export function definedSchemas(): Record<string, SchemaObject> {
  return Object.fromEntries(schemas);
}
