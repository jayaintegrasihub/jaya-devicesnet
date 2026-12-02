import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const CreateMqttAclZ = z.object({
  serialNumber: z
    .string()
    .describe('Serial number of the device the rule belongs to.'),
  ipaddress: z.string(),
  clientid: z.string(),
  username: z.string(),
  action: z.enum(['publish', 'subscribe', 'all']),
  permission: z.enum(['allow', 'deny']),
  qos: z.number().optional(),
  retain: z.number().optional(),
  topic: z
    .string()
    .describe('MQTT topic filter. `+` and `#` wildcards are allowed.'),
});

export class CreateMqttAclDto extends createZodDto(CreateMqttAclZ) {}
