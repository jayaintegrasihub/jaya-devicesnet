import { ApiProperty } from '@nestjs/swagger';
import { MqttAccount } from '@prisma/client';

export class MqttAccountEntity implements MqttAccount {
  constructor({ ...data }: Partial<MqttAccountEntity>) {
    Object.assign(this, data);
  }

  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({
    description: 'Whether the broker treats the account as a super user.',
  })
  isSuperUser: boolean;

  @ApiProperty({ description: 'Generated when the account is created.' })
  password: string;

  @ApiProperty({ description: 'Unique. Equal to the device serial number.' })
  username: string;

  @ApiProperty({ description: 'Unique device serial number.' })
  serialNumber: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
