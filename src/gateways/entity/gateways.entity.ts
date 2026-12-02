import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { Gateways, Prisma } from '@prisma/client';
import { Exclude } from 'class-transformer';
import {
  TenantRefEntity,
  TenantsEntity,
} from 'src/tenants/entity/tenants.entity';

export class GatewaysEntity implements Gateways {
  constructor({ tenant, ...data }: Partial<GatewaysEntity>) {
    Object.assign(this, data);

    if (tenant) {
      this.tenant = new TenantsEntity(tenant);
    }
  }

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ maxLength: 30, description: 'Unique, human-friendly name.' })
  alias: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Free-form JSON object.',
  })
  group: Prisma.JsonValue;

  @ApiProperty({ maxLength: 30, description: 'Unique device serial number.' })
  serialNumber: string;

  @ApiProperty({ maxLength: 30, description: 'Device type name.' })
  type: string;

  @ApiHideProperty()
  @Exclude()
  tenantId: string | null;

  @ApiProperty({
    type: () => TenantRefEntity,
    nullable: true,
    required: false,
    description: 'Present on list and detail responses.',
  })
  tenant: Partial<TenantsEntity> | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
