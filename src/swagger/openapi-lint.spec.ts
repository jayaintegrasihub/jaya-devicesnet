import type { OpenAPIObject } from '@nestjs/swagger';
import { lintOpenApi } from './openapi-lint';

const ok = {
  200: {
    description: 'ok',
    content: { 'application/json': { schema: { type: 'object' } } },
  },
};

function goodDoc(): any {
  return {
    openapi: '3.0.0',
    info: { title: 't', version: '1' },
    paths: {
      '/things/{id}': {
        get: {
          operationId: 'Things_get',
          tags: ['Things'],
          summary: 'Get a thing',
          security: [{ 'access-token': [] }],
          parameters: [{ name: 'id', in: 'path', required: true }],
          responses: ok,
        },
      },
      '/ping': {
        get: {
          operationId: 'App_ping',
          tags: ['Health'],
          summary: 'Ping',
          responses: ok,
        },
      },
    },
    components: {
      securitySchemes: { 'access-token': { type: 'http', scheme: 'bearer' } },
      schemas: {},
    },
  };
}

const lint = (doc: any, publicOperations = ['GET /ping']) =>
  lintOpenApi(doc as OpenAPIObject, {
    publicOperations: new Set(publicOperations),
  });

const rules = (doc: any, publicOperations?: string[]) =>
  lint(doc, publicOperations).map((v) => v.rule);

describe('lintOpenApi', () => {
  it('passes a well-formed document', () => {
    expect(lint(goodDoc())).toEqual([]);
  });

  it('requires a tag', () => {
    const doc = goodDoc();
    delete doc.paths['/ping'].get.tags;

    expect(lint(doc)).toEqual([
      { rule: 'tag', operation: 'GET /ping', message: 'has no tag' },
    ]);
  });

  it('requires a summary', () => {
    const doc = goodDoc();
    delete doc.paths['/ping'].get.summary;

    expect(rules(doc)).toEqual(['summary']);
  });

  it('requires a 2xx response with a schema', () => {
    const doc = goodDoc();
    doc.paths['/ping'].get.responses = { 200: { description: 'ok' } };
    doc.paths['/things/{id}'].get.responses = {
      404: {
        description: 'x',
        content: { 'application/json': { schema: {} } },
      },
    };

    expect(rules(doc)).toEqual(['response-schema', 'response-schema']);
  });

  it('accepts a schema on any 2xx, in any media type', () => {
    const doc = goodDoc();
    doc.paths['/ping'].get.responses = {
      201: {
        description: 'ok',
        content: { 'text/event-stream': { schema: { type: 'string' } } },
      },
    };

    expect(lint(doc)).toEqual([]);
  });

  describe('security', () => {
    it('fails an unauthenticated operation that is not allow-listed', () => {
      const [violation] = lint(goodDoc(), []);

      expect(violation).toMatchObject({
        rule: 'security',
        operation: 'GET /ping',
      });
    });

    it('fails an allow-listed operation that has since been secured', () => {
      const doc = goodDoc();
      doc.paths['/ping'].get.security = [{ 'access-token': [] }];

      const [violation] = lint(doc);

      expect(violation.message).toContain('remove it');
    });

    it('fails an allow-list entry that no longer exists', () => {
      const [violation] = lint(goodDoc(), ['GET /ping', 'GET /gone']);

      expect(violation.message).toContain('"GET /gone"');
    });

    it('fails a requirement that names an undeclared scheme', () => {
      const doc = goodDoc();
      doc.paths['/things/{id}'].get.security = [{ nope: [] }];

      expect(rules(doc)).toEqual(['security-scheme']);
    });
  });

  it('fails a $ref that does not resolve', () => {
    const doc = goodDoc();
    doc.paths['/ping'].get.responses = {
      200: {
        description: 'ok',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Missing' },
          },
        },
      },
    };

    const [violation] = lint(doc);

    expect(violation).toMatchObject({ rule: 'ref' });
    expect(violation.message).toContain('Missing');
  });

  it('fails duplicate operationIds', () => {
    const doc = goodDoc();
    doc.paths['/ping'].get.operationId = 'Things_get';

    expect(rules(doc)).toEqual(['operation-id']);
  });

  it('fails an undocumented path parameter', () => {
    const doc = goodDoc();
    doc.paths['/things/{id}'].get.parameters = [];

    expect(rules(doc)).toEqual(['path-params']);
  });

  it('fails a path parameter that is not marked required', () => {
    const doc = goodDoc();
    doc.paths['/things/{id}'].get.parameters[0].required = false;

    expect(rules(doc)).toEqual(['path-params']);
  });

  it('fails OpenAPI 3.1 constructs left in a schema', () => {
    const doc = goodDoc();
    doc.components.schemas.Thing = { type: ['string', 'null'] };

    const [violation] = lint(doc);

    expect(violation).toMatchObject({
      rule: 'oas30',
      operation: 'components.schemas.Thing',
    });
  });
});
