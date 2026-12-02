import type { OpenAPIObject } from '@nestjs/swagger';
import {
  annotateRequiredRoles,
  findOas31Constructs,
  toOpenApi30,
  walkSchema,
} from './openapi-normalize';

const docWith = (schemas: Record<string, any>, paths: any = {}) =>
  ({
    openapi: '3.0.0',
    info: { title: 't', version: '1' },
    paths,
    components: { schemas },
  }) as unknown as OpenAPIObject;

describe('toOpenApi30', () => {
  it('turns single-element type arrays into a plain type', () => {
    const doc = docWith({
      A: { type: ['object'], properties: { a: { type: ['string'] } } },
    });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      type: 'object',
      properties: { a: { type: 'string' } },
    });
  });

  it('turns a nullable type array into type + nullable', () => {
    const doc = docWith({ A: { type: ['string', 'null'] } });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      type: 'string',
      nullable: true,
    });
  });

  it('turns a multi-type array into oneOf', () => {
    const doc = docWith({ A: { type: ['string', 'number'] } });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      oneOf: [{ type: 'string' }, { type: 'number' }],
    });
  });

  it('expresses a null-only type as nullable with an enum', () => {
    const doc = docWith({
      A: { type: ['null'] },
      B: { type: 'null' },
    });

    toOpenApi30(doc);

    for (const name of ['A', 'B']) {
      expect(doc.components!.schemas![name]).toEqual({
        nullable: true,
        enum: [null],
      });
    }
  });

  it('converts numeric exclusive bounds to the 3.0 boolean form', () => {
    const doc = docWith({
      A: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 10 },
    });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      type: 'number',
      minimum: 0,
      exclusiveMinimum: true,
      maximum: 10,
      exclusiveMaximum: true,
    });
  });

  it('leaves bounds that are already in the 3.0 form alone', () => {
    const doc = docWith({
      A: { type: 'integer', minimum: 0, exclusiveMinimum: true },
    });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      type: 'integer',
      minimum: 0,
      exclusiveMinimum: true,
    });
  });

  it('rewrites const, examples and prefixItems', () => {
    const doc = docWith({
      A: { type: 'string', const: 'x' },
      B: { type: 'string', examples: ['one', 'two'] },
      C: { type: 'array', prefixItems: [{ type: 'string' }] },
    });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({ type: 'string', enum: ['x'] });
    expect(doc.components!.schemas!.B).toEqual({
      type: 'string',
      example: 'one',
    });
    expect(doc.components!.schemas!.C).toEqual({
      type: 'array',
      items: { oneOf: [{ type: 'string' }] },
    });
  });

  it('recurses into items, additionalProperties and compositions', () => {
    const doc = docWith({
      A: {
        type: ['object'],
        additionalProperties: { type: ['string'] },
        properties: {
          list: { type: ['array'], items: { type: ['integer'] } },
          either: { anyOf: [{ type: ['string'] }, { type: ['boolean'] }] },
        },
      },
    });

    toOpenApi30(doc);

    expect(findOas31Constructs(doc)).toEqual([]);
  });

  it('also converts schemas inline in parameters, bodies and responses', () => {
    const doc = docWith(
      {},
      {
        '/x': {
          post: {
            parameters: [
              { in: 'query', name: 'q', schema: { type: ['string'] } },
            ],
            requestBody: {
              content: { 'application/json': { schema: { type: ['object'] } } },
            },
            responses: {
              200: {
                description: 'ok',
                content: {
                  'application/json': { schema: { type: ['array'] } },
                },
              },
            },
          },
        },
      },
    );

    expect(findOas31Constructs(doc)).toHaveLength(3);
    toOpenApi30(doc);
    expect(findOas31Constructs(doc)).toEqual([]);
  });

  it('does not follow $refs', () => {
    const doc = docWith({
      A: {
        type: ['object'],
        properties: { b: { $ref: '#/components/schemas/B' } },
      },
      B: { type: ['string'] },
    });

    toOpenApi30(doc);

    expect(doc.components!.schemas!.A).toEqual({
      type: 'object',
      properties: { b: { $ref: '#/components/schemas/B' } },
    });
    expect(doc.components!.schemas!.B).toEqual({ type: 'string' });
  });
});

describe('findOas31Constructs', () => {
  it('names the schema each construct is in', () => {
    const doc = docWith({
      Good: { type: 'string' },
      Bad: { type: ['string', 'null'], const: 'x' },
    });

    const found = findOas31Constructs(doc);

    expect(found.map((f) => f.where)).toEqual([
      'components.schemas.Bad',
      'components.schemas.Bad',
    ]);
    expect(found.map((f) => f.construct).sort()).toEqual([
      'const',
      'type array',
    ]);
  });
});

describe('walkSchema', () => {
  it('visits nested schemas but skips $refs and non-objects', () => {
    const seen: string[] = [];

    walkSchema(
      {
        type: 'object',
        properties: {
          a: { type: 'string' },
          b: { $ref: '#/components/schemas/B' },
          c: { type: 'array', items: { type: 'integer' } },
        },
      },
      (node) => seen.push(node.type),
    );
    walkSchema(undefined, () => seen.push('never'));
    walkSchema('text', () => seen.push('never'));

    expect(seen).toEqual(['object', 'string', 'array', 'integer']);
  });
});

describe('annotateRequiredRoles', () => {
  it('appends the roles to the description', () => {
    const doc = docWith(
      {},
      {
        '/a': {
          get: { description: 'Lists.', 'x-required-roles': ['admin'] },
        },
        '/b': { get: { 'x-required-roles': ['admin', 'ops'] } },
        '/c': { get: { description: 'Open.' } },
      },
    );

    annotateRequiredRoles(doc);

    expect((doc.paths['/a'] as any).get.description).toBe(
      'Lists.\n\n**Requires role:** `admin`.',
    );
    expect((doc.paths['/b'] as any).get.description).toBe(
      '**Requires role:** `admin` or `ops`.',
    );
    expect((doc.paths['/c'] as any).get.description).toBe('Open.');
  });
});
