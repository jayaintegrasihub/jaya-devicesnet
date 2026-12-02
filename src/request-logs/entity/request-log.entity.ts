import { ApiProperty } from '@nestjs/swagger';

/** One row of the audit trail. Documentation only. */
export class RequestLogEntity {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({ description: 'Username of the caller.' })
  user: string;

  @ApiProperty({
    example: 'postTenant',
    description: 'Name given to the operation by `@RequestLogs(...)`.',
  })
  auditLog: string;

  @ApiProperty({ type: String, nullable: true })
  ipAddress: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['success', 'error'],
  })
  status: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Request body, as a JSON string.',
  })
  body: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Route parameters, as a JSON string.',
  })
  params: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Response body, as a JSON string.',
  })
  response: string | null;

  @ApiProperty()
  createdAt: Date;
}
