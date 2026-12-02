import { createZodDto } from '@anatine/zod-nestjs';
import { z } from 'zod';

const CreateTenantZ = z.object({
  name: z
    .string()
    .describe(
      "Unique, max 30 characters. Also becomes the name of the tenant's InfluxDB bucket.",
    ),
  description: z.string().optional(),
});

export class CreateTenantDto extends createZodDto(CreateTenantZ) {}
