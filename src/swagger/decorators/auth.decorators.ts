import { applyDecorators, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtension,
  ApiForbiddenResponse,
  ApiSecurity,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeysGuard } from '../../api-keys/guards/api-keys.guard';
import { CombinedGuard } from '../../api-keys/guards/combined.guard';
import { AccessTokenGuard } from '../../auth/guards/access-token.guard';
import { RefreshTokenGuard } from '../../auth/guards/refresh-token.guard';
import { Role } from '../../enums/role.enum';
import { Roles } from '../../role/decorator/roles.decorator';
import { RoleGuard } from '../../role/guards/role.guard';
import { ForbiddenResponse, UnauthorizedResponse } from '../envelope';
import { SECURITY } from '../swagger.constants';

/**
 * Each decorator here installs the guard(s) *and* documents them, so the
 * Swagger lock icon, the 401/403 responses and the actual enforcement come from
 * one place and cannot disagree.
 *
 * Replaces the hand-written
 *   @Roles(Role.ADMIN) @UseGuards(AccessTokenGuard, RoleGuard)
 * pairs. The guards and their order are unchanged.
 */

const unauthorized = (description: string) =>
  ApiUnauthorizedResponse({ description, type: UnauthorizedResponse });

/**
 * A valid access token (`Authorization: Bearer ...`). With roles, the caller's
 * role must be one of them (`RoleGuard`, evaluated after `AccessTokenGuard`).
 */
export function JwtAuth(...roles: Role[]) {
  const decorators = [
    ApiBearerAuth(SECURITY.ACCESS_TOKEN),
    unauthorized('Missing, malformed or expired access token.'),
  ];

  if (roles.length === 0) {
    return applyDecorators(UseGuards(AccessTokenGuard), ...decorators);
  }

  return applyDecorators(
    Roles(...roles),
    UseGuards(AccessTokenGuard, RoleGuard),
    ...decorators,
    ApiForbiddenResponse({
      description: `The caller's role is not one of: ${roles.join(', ')}.`,
      type: ForbiddenResponse,
    }),
    // Read by annotateRequiredRoles() to add a "Requires role" line.
    ApiExtension('x-required-roles', roles),
  );
}

/** A valid refresh token as the bearer token (`RefreshTokenGuard`). */
export function RefreshTokenAuth() {
  return applyDecorators(
    UseGuards(RefreshTokenGuard),
    ApiBearerAuth(SECURITY.REFRESH_TOKEN),
    unauthorized('Missing, malformed or expired refresh token.'),
  );
}

/** A valid, enabled API key in the `api-key` header (`ApiKeysGuard`). */
export function ApiKeyAuth() {
  return applyDecorators(
    UseGuards(ApiKeysGuard),
    ApiSecurity(SECURITY.API_KEY),
    unauthorized('Missing, unknown, disabled or expired API key.'),
  );
}

/**
 * Either an access token or an API key (`CombinedGuard`). The two schemes are
 * documented as alternatives, not as a requirement for both.
 */
export function JwtOrApiKeyAuth() {
  return applyDecorators(
    UseGuards(CombinedGuard),
    ApiSecurity(SECURITY.API_KEY),
    ApiBearerAuth(SECURITY.ACCESS_TOKEN),
    unauthorized('Neither a valid API key nor a valid access token was sent.'),
  );
}
