import { ApiProperty } from '@nestjs/swagger';

/**
 * Body of `POST /provisioning`. Unlike most endpoints it is not wrapped in
 * `{ status, data }`. Documentation only.
 */
export class ProvisioningResponse {
  @ApiProperty({ description: 'MQTT username (the serial number).' })
  username: string;

  @ApiProperty({ description: 'MQTT password.' })
  password: string;

  @ApiProperty({ enum: ['success'] })
  status: 'success';
}
