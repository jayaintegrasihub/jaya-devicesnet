/**
 * Names of the OpenAPI security schemes. Shared by the DocumentBuilder (which
 * declares them) and the auth decorators (which reference them), so the two
 * cannot drift apart.
 */
export const SECURITY = {
  /** `Authorization: Bearer <access token>` (AccessTokenGuard). */
  ACCESS_TOKEN: 'access-token',
  /** `Authorization: Bearer <refresh token>` (RefreshTokenGuard). */
  REFRESH_TOKEN: 'refresh-token',
  /** `api-key: <key>` request header (ApiKeysGuard). */
  API_KEY: 'api-key',
} as const;

export const API_TITLE = 'Jaya DevicesNet API';

/**
 * Shown as `info.version`. It is a constant because package.json is not copied
 * into the production image. swagger.constants.spec.ts fails if it drifts from
 * package.json.
 */
export const API_VERSION = '2.0.0';

/** Swagger UI paths (the raw spec is served at `<path>-json` / `<path>-yaml`). */
export const DOCS_PATH = 'docs';
export const INTEGRATION_DOCS_PATH = 'docs-integration';

/** Tag names, in the order they appear in Swagger UI. */
export const TAGS = {
  HEALTH: 'Health',
  AUTH: 'Auth',
  USERS: 'Users',
  TENANTS: 'Tenants',
  GATEWAYS: 'Gateways',
  NODES: 'Nodes',
  DEVICE_TYPES: 'Device types',
  TELEMETRY: 'Telemetry',
  API_KEYS: 'API keys',
  MQTT_ACCOUNTS: 'MQTT accounts',
  MQTT_ACL: 'MQTT ACL',
  PROVISIONING: 'Provisioning',
  SERVICE_CONNECTOR: 'Service connector',
  REQUEST_LOGS: 'Request logs',
} as const;

export const TAG_DESCRIPTIONS: Record<string, string> = {
  [TAGS.HEALTH]: 'Liveness and API-key checks.',
  [TAGS.AUTH]: 'Sign in, refresh and sign out.',
  [TAGS.USERS]: 'User accounts and their tenant assignments.',
  [TAGS.TENANTS]:
    'Tenants. Each tenant owns an InfluxDB bucket with the same name.',
  [TAGS.GATEWAYS]: 'Gateways registered to a tenant.',
  [TAGS.NODES]:
    'Nodes (the field devices that report telemetry) registered to a tenant.',
  [TAGS.DEVICE_TYPES]:
    'Device types. A type is also the InfluxDB measurement name of its telemetry.',
  [TAGS.TELEMETRY]:
    'Latest and historical readings, device status, runtime and completeness reports, and commands to devices.',
  [TAGS.API_KEYS]: 'Keys used by machine clients (`api-key` header).',
  [TAGS.MQTT_ACCOUNTS]: 'Credentials devices use to connect to the broker.',
  [TAGS.MQTT_ACL]: 'Broker publish/subscribe rules.',
  [TAGS.PROVISIONING]: 'Device self-provisioning.',
  [TAGS.SERVICE_CONNECTOR]: 'Device lookup for other services.',
  [TAGS.REQUEST_LOGS]: 'Audit trail of mutating requests.',
};
