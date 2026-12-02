import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { Nodes, Prisma } from '@prisma/client';
import { Exclude } from 'class-transformer';
import {
  TenantRefEntity,
  TenantsEntity,
} from 'src/tenants/entity/tenants.entity';

export class NodesEntity implements Nodes {
  constructor({ tenant, ...data }: Partial<NodesEntity>) {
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

  @ApiProperty({
    maxLength: 30,
    description:
      'Device type name. Also the InfluxDB measurement the node writes to.',
  })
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
