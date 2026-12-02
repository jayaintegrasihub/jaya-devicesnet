import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const CreateUsersZ = z.object({
  username: z.string().describe('Unique.'),
  email: z.string().email().describe('Unique.'),
  password: z.string().min(8),
  confirmPassword: z
    .string()
    .min(8)
    .describe(
      'Must equal `password`, otherwise the request is rejected with 403.',
    ),
  role: z
    .string()
    .describe('`admin` or `user`. Defaults to `user`.')
    .optional(),
  tenantIds: z
    .array(z.string())
    .describe('Ids of the tenants the user can access.')
    .optional(),
});

export class CreateUsersDto extends createZodDto(CreateUsersZ) {}
