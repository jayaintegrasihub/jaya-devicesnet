import { INestApplication, Logger } from '@nestjs/common';
import { patchNestjsSwagger } from '@anatine/zod-nestjs';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { basicAuth } from './basic-auth.middleware';
import { pickOperations } from './openapi-filter';
import {
  annotateRequiredRoles,
  operationsOf,
  toOpenApi30,
} from './openapi-normalize';
import { definedSchemas } from './schema-registry';
import {
  API_TITLE,
  API_VERSION,
  DOCS_PATH,
  INTEGRATION_DOCS_PATH,
  SECURITY,
  TAG_DESCRIPTIONS,
  TAGS,
} from './swagger.constants';
import type { BasicCredentials, SwaggerRuntimeConfig } from './swagger.config';

const FULL_DESCRIPTION = `
REST API of the Jaya DevicesNet platform: tenants, gateways, nodes, MQTT credentials, and the telemetry stored in InfluxDB.

## Authentication

| Scheme | How to send it | Used for |
| --- | --- | --- |
| \`access-token\` | \`Authorization: Bearer <access token>\` | User sessions. Get one from \`POST /auth/signin\`. |
| \`refresh-token\` | \`Authorization: Bearer <refresh token>\` | \`GET /auth/refresh\` only. |
| \`api-key\` | \`api-key: <key>\` header | Machine clients. An admin creates keys with \`POST /api-keys\`. |

Some telemetry routes accept **either** an access token **or** an API key. Use **Authorize** to set credentials; *Try it out* then sends them.

## Response format

| Outcome | Body |
| --- | --- |
| Success | \`{ "status": "success", "data": { ... } }\` |
| Client error (4xx) | \`{ "status": "fail", "data": { ... } }\` |
| Server error (5xx) | \`{ "status": "error", "message": "..." }\` |

A few responses are not wrapped: \`GET /\` (a short greeting), \`GET /health\`, \`POST /provisioning\`, the server-sent-event streams and the Excel exports.
`.trim();

const INTEGRATION_DESCRIPTION = `
The endpoints available to integrations and devices. Every request is authenticated with an **API key**.

## Authentication

Send your key in the \`api-key\` request header. Use **Authorize** to set it; *Try it out* then sends it. A disabled or expired key is rejected with \`401\`.

## Response format

| Outcome | Body |
| --- | --- |
| Success | \`{ "status": "success", "data": { ... } }\` |
| Client error (4xx) | \`{ "status": "fail", "data": { ... } }\` |
| Server error (5xx) | \`{ "status": "error", "message": "..." }\` |

\`GET /health\`, \`POST /provisioning\` and the server-sent-event streams are not wrapped.
`.trim();

/** Used for path parameters whose `@ApiParam` did not provide a description. */
const PATH_PARAM_DESCRIPTIONS: Record<string, string> = {
  id: 'Record id (UUID).',
  serialNumber: 'Device serial number.',
  alias: 'Node alias.',
  device: 'Node serial number.',
  tenant: 'Tenant name.',
};

function buildConfig() {
  const builder = new DocumentBuilder()
    .setTitle(API_TITLE)
    .setDescription(FULL_DESCRIPTION)
    .setVersion(API_VERSION)
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token from `POST /auth/signin`.',
      },
      SECURITY.ACCESS_TOKEN,
    )
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Refresh token from `POST /auth/signin`.',
      },
      SECURITY.REFRESH_TOKEN,
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'api-key',
        description: 'API key created with `POST /api-keys`.',
      },
      SECURITY.API_KEY,
    );

  for (const tag of Object.values(TAGS)) {
    builder.addTag(tag, TAG_DESCRIPTIONS[tag]);
  }
  return builder.build();
}

/** Merges the schemas from `defineSchema()` into `components.schemas`. */
function addRegisteredSchemas(doc: OpenAPIObject): void {
  const generated = doc.components?.schemas ?? {};

  for (const [name, schema] of Object.entries(definedSchemas())) {
    if (name in generated) {
      throw new Error(
        `Schema "${name}" is defined with defineSchema() and also generated from a class.`,
      );
    }
    generated[name] = schema;
  }
  doc.components = { ...doc.components, schemas: generated };
}

function describePathParameters(doc: OpenAPIObject): void {
  for (const { operation } of operationsOf(doc)) {
    for (const param of operation.parameters ?? []) {
      if (param.in === 'path' && !param.description) {
        const fallback = PATH_PARAM_DESCRIPTIONS[param.name];
        if (fallback) param.description = fallback;
      }
    }
  }
}

const usesApiKey = (operation: Record<string, any>) =>
  (operation.security ?? []).some(
    (requirement: Record<string, unknown>) => SECURITY.API_KEY in requirement,
  );

/**
 * The integrator view: only operations an API key can call. Routes that accept
 * "an access token or an API key" are shown with the API key alone.
 */
function buildIntegrationDocument(full: OpenAPIObject): OpenAPIObject {
  const doc = pickOperations(full, usesApiKey);

  for (const { operation } of operationsOf(doc)) {
    operation.security = [{ [SECURITY.API_KEY]: [] }];
  }

  doc.components = {
    ...doc.components,
    securitySchemes: {
      [SECURITY.API_KEY]: full.components!.securitySchemes![SECURITY.API_KEY],
    },
  };
  doc.info = {
    title: `${API_TITLE} - Integration`,
    description: INTEGRATION_DESCRIPTION,
    version: API_VERSION,
  };
  return doc;
}

export interface OpenApiDocuments {
  /** Everything, for people who work on the platform. */
  full: OpenAPIObject;
  /** Only what an API key can call, for integrators. */
  integration: OpenAPIObject;
}

let zodPatched = false;

/**
 * Builds the OpenAPI documents from the live route table. Works on an app
 * created with `{ preview: true }`, so no database, broker or InfluxDB is
 * needed (that is how `openapi:generate` runs in CI).
 */
export function createOpenApiDocuments(
  app: INestApplication,
): OpenApiDocuments {
  if (!zodPatched) {
    // Teaches @nestjs/swagger to read createZodDto() classes. Without it the
    // stock schema factory throws on `z.custom()` fields ("circular dependency
    // ... property key: group").
    patchNestjsSwagger();
    zodPatched = true;
  }

  const full = SwaggerModule.createDocument(app, buildConfig(), {
    // `UsersController_findAll` -> `Users_findAll`
    operationIdFactory: (controllerKey, methodKey) =>
      `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
  });

  addRegisteredSchemas(full);
  toOpenApi30(full);
  annotateRequiredRoles(full);
  describePathParameters(full);

  return { full, integration: buildIntegrationDocument(full) };
}

function mount(
  app: INestApplication,
  path: string,
  document: OpenAPIObject,
  accepted: BasicCredentials[],
): void {
  // The UI, `<path>-json` and `<path>-yaml` are all raw Express routes.
  // Registered first so the middleware runs before SwaggerModule's handlers.
  app.use([`/${path}`, `/${path}-json`, `/${path}-yaml`], basicAuth(accepted));

  SwaggerModule.setup(path, app, document, {
    customSiteTitle: document.info.title,
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      filter: true,
      displayRequestDuration: true,
    },
  });
}

/**
 * Serves the API docs, always behind HTTP basic auth:
 *
 *   /docs              full API         (SWAGGER_USER / SWAGGER_PASSWORD)
 *   /docs-integration  API-key routes   (also opens with SWAGGER_INTEGRATION_*)
 *
 * Fails closed: if the config is incomplete nothing is mounted and the problem
 * is logged, but the API itself still starts.
 *
 * @returns whether the docs are being served
 */
export function setupSwagger(
  app: INestApplication,
  config: SwaggerRuntimeConfig,
): boolean {
  if (!config.enabled) return false;

  const logger = new Logger('Swagger');
  config.problems.forEach((problem) => logger.error(problem));

  if (!config.internal) {
    logger.error(
      'SWAGGER_ENABLED is set, but SWAGGER_USER and SWAGGER_PASSWORD are missing or invalid. ' +
        'The API docs are NOT being served.',
    );
    return false;
  }

  const docs = createOpenApiDocuments(app);
  mount(app, DOCS_PATH, docs.full, [config.internal]);
  mount(
    app,
    INTEGRATION_DOCS_PATH,
    docs.integration,
    config.integration
      ? [config.integration, config.internal]
      : [config.internal],
  );

  logger.log(
    `API docs: /${DOCS_PATH} (full), /${INTEGRATION_DOCS_PATH} (integration), behind basic auth`,
  );
  return true;
}
