import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { ApiKeys } from '@prisma/client';
import { Exclude } from 'class-transformer';

export class ApiKeysEntity implements ApiKeys {
  constructor({ ...data }: Partial<ApiKeysEntity>) {
    Object.assign(this, data);
  }

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ maxLength: 30, description: 'Unique name of the key.' })
  username: string;

  @ApiProperty({
    description:
      'Expiry as it was supplied (ISO 8601). Informational: the key itself expires when its token does.',
  })
  expiresAt: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ description: 'A disabled key is rejected.' })
  isEnable: boolean;

  @ApiHideProperty()
  @Exclude()
  apiKey: string;

  @ApiHideProperty()
  @Exclude()
  secretKey: string;

  @ApiProperty({
    required: false,
    description: 'Omitted from list responses.',
  })
  createdAt: Date;

  @ApiProperty({
    required: false,
    description: 'Omitted from list responses.',
  })
  updatedAt: Date;
}

/**
 * What `POST /api-keys` returns. Unlike every other endpoint it includes
 * `apiKey` (and the signing `secretKey`), because the create response is the
 * only place the key is ever shown. Documentation only.
 */
export class ApiKeyCreatedEntity {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ maxLength: 30 })
  username: string;

  @ApiProperty()
  expiresAt: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  isEnable: boolean;

  @ApiProperty({
    description:
      'The API key. Send it in the `api-key` header. It cannot be retrieved again later.',
  })
  apiKey: string;

  @ApiProperty({ description: 'Secret the key was signed with.' })
  secretKey: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
