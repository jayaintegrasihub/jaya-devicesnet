import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const CreateApiKeysZ = z.object({
  username: z.string().describe('Unique name of the key (max 30 characters).'),
  expiresAt: z
    .string()
    .describe(
      'When the key expires (ISO 8601). The token lifetime is counted in whole days from now, so this must be at least a day ahead.',
    ),
  isEnable: z.boolean(),
  description: z.string().optional(),
});

export class CreateApiKeysDto extends createZodDto(CreateApiKeysZ) {}
