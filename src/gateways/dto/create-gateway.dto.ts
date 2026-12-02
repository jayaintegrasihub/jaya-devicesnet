import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const CreateGatewayZ = z.object({
  serialNumber: z
    .string()
    .describe('Unique device serial number (max 30 characters).'),
  alias: z
    .string()
    .describe('Unique, human-friendly name (max 30 characters).'),
  description: z.string(),
  group: z
    .custom((val) => {
      return typeof val === 'object';
    })
    .describe('Free-form JSON object.'),
  type: z
    .string()
    .describe(
      'Device type name (see the Device types endpoints), max 30 characters.',
    ),
  tenantId: z
    .string()
    .describe('Id of the tenant the device belongs to.')
    .optional(),
});

export class CreateGatewayDto extends createZodDto(CreateGatewayZ) {}
