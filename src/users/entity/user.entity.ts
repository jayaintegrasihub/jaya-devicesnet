import { ApiProperty } from '@nestjs/swagger';

/**
 * Shape of a user in responses. Documentation only: the controller strips
 * fields inline instead of using an entity class, and which fields survive
 * differs per endpoint (noted on the optional ones).
 */
export class UserEntity {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Unique.' })
  username: string;

  @ApiProperty({ format: 'email', description: 'Unique.' })
  email: string;

  @ApiProperty({
    example: 'user',
    description: '`admin` grants access to the admin endpoints.',
  })
  role: string;

  @ApiProperty({
    type: String,
    nullable: true,
    required: false,
    description:
      'Hash of the current refresh token (`null` after sign-out). Not returned by create and update.',
  })
  refreshToken?: string | null;

  @ApiProperty({
    required: false,
    description: 'Not returned by the list endpoint.',
  })
  createdAt?: Date;

  @ApiProperty({
    required: false,
    description: 'Not returned by the list endpoint.',
  })
  updatedAt?: Date;

  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    required: false,
    description:
      'Assigned tenants. List and detail responses embed the tenants themselves; create and update responses return the assignment rows (`userId`, `tenantId`, `assignedAt`).',
  })
  tenant?: Record<string, unknown>[];
}
