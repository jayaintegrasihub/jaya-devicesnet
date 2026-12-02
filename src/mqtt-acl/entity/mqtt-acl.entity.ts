import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { $Enums, ACTION, MqttAcl, PERMISSION } from '@prisma/client';

export class MqttAclEntity implements MqttAcl {
  constructor({ ...data }: Partial<MqttAclEntity>) {
    Object.assign(this, data);
  }

  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty()
  ipaddress: string;

  @ApiProperty()
  clientid: string;

  @ApiProperty()
  username: string;

  @ApiProperty({ enum: Object.values(ACTION) })
  action: $Enums.ACTION;

  @ApiProperty({ enum: Object.values(PERMISSION) })
  permission: $Enums.PERMISSION;

  @ApiProperty({ type: 'integer', nullable: true })
  qos: number | null;

  @ApiProperty({ type: 'integer', nullable: true })
  retain: number | null;

  @ApiProperty({ description: 'MQTT topic filter (wildcards allowed).' })
  topic: string;

  @ApiProperty({ description: 'Serial number of the device the rule is for.' })
  serialNumber: string;

  // Declared on the class, but the MqttAcl table has no such columns, so they
  // never appear in a response.
  @ApiHideProperty()
  createdAt: Date;

  @ApiHideProperty()
  updatedAt: Date;
}
