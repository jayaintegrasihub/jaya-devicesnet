/**
 * Operations that are allowed to have no `security` requirement, as
 * `"<METHOD> <OpenAPI path>"`. `openapi:check` fails for any other
 * unauthenticated operation, so exposing a route without a guard is a visible,
 * reviewed change instead of an accident.
 *
 * The check also fails when an entry here turns out to be secured (or no longer
 * exists), so this list cannot silently go stale.
 */
export const PUBLIC_OPERATIONS: ReadonlySet<string> = new Set([
  // Liveness probe used by the Docker HEALTHCHECK.
  'GET /',
  // Credentials exchange.
  'POST /auth/signin',

  // Excel downloads. These two have no guard: `@UseGuards` was commented out in
  // 1fe55ec ("release guard on export excel"), perhaps so that a plain download
  // link works, as a browser cannot add an Authorization header to one. They
  // are listed because that is what the code does today. If a guard is added,
  // `openapi:check` will say to remove them from here.
  'GET /telemetry/export/report-completeness',
  'GET /telemetry/export/report-completeness/{serialNumber}',
]);
