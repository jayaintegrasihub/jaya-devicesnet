import { createZodDto } from '@anatine/zod-nestjs';
import z from 'zod';

const UpdateUsersZ = z
  .object({
    password: z.string().min(8).optional(),
    confirmPassword: z
      .string()
      .min(8)
      .describe('Required when `password` is set, and must equal it.')
      .optional(),
    tenantIds: z
      .array(z.string())
      .describe(
        "Replaces the user's tenant assignments. Send an empty array to remove them all; omit to leave them unchanged.",
      )
      .optional(),
  })
  .refine((data) => !data.password || !!data.confirmPassword, {
    message: 'Confirm Password is required',
    path: ['confirmPassword'],
  });

export class UpdateUsersDto extends createZodDto(UpdateUsersZ) {}
