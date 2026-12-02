import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const UpdateApiKeysZ = z.object({
  expiresAt: z
    .string()
    .describe(
      'Stored as given. It does not change when the existing key actually expires.',
    )
    .optional(),
  isEnable: z.boolean().optional(),
  description: z.string().optional(),
});

export class UpdateApiKeysDto extends createZodDto(UpdateApiKeysZ) {}
