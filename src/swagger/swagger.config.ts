export interface BasicCredentials {
  user: string;
  password: string;
}

export interface SwaggerRuntimeConfig {
  /** `SWAGGER_ENABLED` is truthy. Docs are never served unless this is set. */
  enabled: boolean;
  /** Full docs (`/docs`). Required whenever `enabled` is true. */
  internal?: BasicCredentials;
  /**
   * Optional second login that only opens the integrator-facing docs
   * (`/docs-integration`). The internal login always opens both.
   */
  integration?: BasicCredentials;
  /** Misconfigurations to log at startup. */
  problems: string[];
}

const TRUTHY = /^(true|1|yes|on)$/i;

/**
 * RFC 7617: the user-id cannot contain a colon, because the credentials are
 * sent as `user:password`. A user name with one could never authenticate.
 */
function readPair(
  env: NodeJS.ProcessEnv,
  userKey: string,
  passwordKey: string,
  problems: string[],
): BasicCredentials | undefined {
  const user = env[userKey];
  const password = env[passwordKey];

  if (!user && !password) return undefined;

  if (!user || !password) {
    problems.push(`${userKey} and ${passwordKey} must be set together.`);
    return undefined;
  }
  if (user.includes(':')) {
    problems.push(`${userKey} must not contain ':'.`);
    return undefined;
  }
  return { user, password };
}

export function readSwaggerConfig(
  env: NodeJS.ProcessEnv,
): SwaggerRuntimeConfig {
  const problems: string[] = [];
  const enabled = TRUTHY.test(env.SWAGGER_ENABLED ?? '');

  return {
    enabled,
    internal: readPair(env, 'SWAGGER_USER', 'SWAGGER_PASSWORD', problems),
    integration: readPair(
      env,
      'SWAGGER_INTEGRATION_USER',
      'SWAGGER_INTEGRATION_PASSWORD',
      problems,
    ),
    problems,
  };
}
