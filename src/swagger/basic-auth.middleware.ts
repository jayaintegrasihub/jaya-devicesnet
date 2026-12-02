import { createHash, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { BasicCredentials } from './swagger.config';

/**
 * Constant-time string comparison. Both sides are hashed first so that
 * `timingSafeEqual` always gets equal-length buffers and the length of the
 * expected value is not leaked either.
 */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function parseBasicHeader(
  header: string | undefined,
): BasicCredentials | undefined {
  if (!header) return undefined;

  const [scheme, encoded] = header.split(' ');
  if (scheme?.toLowerCase() !== 'basic' || !encoded) return undefined;

  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  // Only the first colon separates user from password; the password may
  // contain colons.
  const separator = decoded.indexOf(':');
  if (separator === -1) return undefined;

  return {
    user: decoded.slice(0, separator),
    password: decoded.slice(separator + 1),
  };
}

/**
 * HTTP Basic authentication for the API docs. Accepts any of the given
 * credential pairs.
 *
 * The docs are served by raw Express routes (SwaggerModule registers them on
 * the HTTP adapter), so Nest guards never see them. This middleware must be
 * registered *before* `SwaggerModule.setup`, because Express runs handlers in
 * registration order.
 */
export function basicAuth(accepted: BasicCredentials[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const given = parseBasicHeader(req.headers.authorization);

    if (given) {
      // Compare against every pair without short-circuiting, so the response
      // time does not reveal which pair (if any) matched.
      let ok = false;
      for (const candidate of accepted) {
        const userOk = safeEqual(given.user, candidate.user);
        const passwordOk = safeEqual(given.password, candidate.password);
        ok = (userOk && passwordOk) || ok;
      }
      if (ok) return next();
    }

    res.setHeader(
      'WWW-Authenticate',
      'Basic realm="Jaya DevicesNet API docs", charset="UTF-8"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(401).send('Authentication required');
  };
}
