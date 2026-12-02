import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { Tenants } from '@prisma/client';
import { Exclude } from 'class-transformer';

export class TenantsEntity implements Tenants {
  constructor({ ...data }: Partial<TenantsEntity>) {
    Object.assign(this, data);
  }

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    maxLength: 30,
    description: "Unique. Also the name of the tenant's InfluxDB bucket.",
  })
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiHideProperty()
  @Exclude()
  bucketId: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

/** The `{ id, name }` projection of a tenant embedded in devices. Documentation only. */
export class TenantRefEntity {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;
}
