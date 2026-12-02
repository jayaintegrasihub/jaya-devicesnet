import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const UpdateGatewayZ = z.object({
  alias: z
    .string()
    .describe('Unique, human-friendly name (max 30 characters).')
    .optional(),
  description: z.string().optional(),
  group: z
    .custom((val) => {
      return typeof val === 'object';
    })
    .describe('Free-form JSON object.')
    .optional(),
  type: z
    .string()
    .describe(
      'Device type name (see the Device types endpoints), max 30 characters.',
    )
    .optional(),
  tenantId: z
    .string()
    .describe('Id of the tenant the device belongs to.')
    .optional(),
});

export class UpdateGatewayDto extends createZodDto(UpdateGatewayZ) {}
