import type { OpenAPIObject } from '@nestjs/swagger';
import { pickOperations } from './openapi-filter';

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

function sampleDoc(): OpenAPIObject {
  return {
    openapi: '3.0.0',
    info: { title: 't', version: '1' },
    tags: [
      { name: 'Keyed', description: 'k' },
      { name: 'Admin', description: 'a' },
    ],
    paths: {
      '/keyed': {
        get: {
          tags: ['Keyed'],
          security: [{ 'api-key': [] }],
          responses: {
            200: {
              description: 'ok',
              content: { 'application/json': { schema: ref('Keyed') } },
            },
          },
        },
        post: {
          tags: ['Admin'],
          security: [{ 'access-token': [] }],
          requestBody: {
            content: { 'application/json': { schema: ref('AdminBody') } },
          },
          responses: {},
        },
      },
      '/admin': {
        get: {
          tags: ['Admin'],
          security: [{ 'access-token': [] }],
          responses: {
            200: {
              description: 'ok',
              content: { 'application/json': { schema: ref('AdminOnly') } },
            },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        'api-key': { type: 'apiKey', in: 'header', name: 'api-key' },
        'access-token': { type: 'http', scheme: 'bearer' },
      },
      schemas: {
        Keyed: { type: 'object', properties: { nested: ref('Nested') } },
        Nested: { type: 'object', properties: { deeper: ref('Deeper') } },
        Deeper: { type: 'string' },
        AdminBody: { type: 'object' },
        AdminOnly: { type: 'object' },
        Orphan: { type: 'object' },
      },
    },
  } as unknown as OpenAPIObject;
}

const usesApiKey = (op: Record<string, any>) =>
  (op.security ?? []).some((req: object) => 'api-key' in req);

describe('pickOperations', () => {
  it('keeps only the accepted operations and drops emptied paths', () => {
    const out = pickOperations(sampleDoc(), usesApiKey);

    expect(Object.keys(out.paths)).toEqual(['/keyed']);
    expect(Object.keys(out.paths['/keyed'] as any)).toEqual(['get']);
  });

  it('keeps schemas reachable through other schemas and drops the rest', () => {
    const out = pickOperations(sampleDoc(), usesApiKey);

    expect(Object.keys(out.components!.schemas!).sort()).toEqual([
      'Deeper',
      'Keyed',
      'Nested',
    ]);
  });

  it('prunes tags and security schemes nothing uses any more', () => {
    const out = pickOperations(sampleDoc(), usesApiKey);

    expect(out.tags!.map((t) => t.name)).toEqual(['Keyed']);
    expect(Object.keys(out.components!.securitySchemes!)).toEqual(['api-key']);
  });

  it('does not modify the input document', () => {
    const doc = sampleDoc();
    const before = JSON.stringify(doc);

    pickOperations(doc, usesApiKey);

    expect(JSON.stringify(doc)).toBe(before);
  });

  it('copes with schemas that reference each other in a cycle', () => {
    const doc = sampleDoc();
    doc.components!.schemas!.Nested = {
      type: 'object',
      properties: { back: ref('Keyed') },
    } as any;

    const out = pickOperations(doc, usesApiKey);

    expect(Object.keys(out.components!.schemas!).sort()).toEqual([
      'Keyed',
      'Nested',
    ]);
  });

  it('passes the method and path to the predicate', () => {
    const calls: string[] = [];

    pickOperations(sampleDoc(), (_op, method, path) => {
      calls.push(`${method} ${path}`);
      return true;
    });

    expect(calls.sort()).toEqual(['get /admin', 'get /keyed', 'post /keyed']);
  });
});
