import { ApiProperty } from '@nestjs/swagger';
import { Types } from '@prisma/client';

export class TypesEntity implements Types {
  constructor({ ...data }: Partial<TypesEntity>) {
    Object.assign(this, data);
  }

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ type: [String] })
  groups: string[];

  @ApiProperty({ maxLength: 30, description: 'Unique.' })
  name: string;

  @ApiProperty({
    required: false,
    description: 'Omitted from list responses.',
  })
  createdAt: Date;

  @ApiProperty({
    required: false,
    description: 'Omitted from list responses.',
  })
  updatedAt: Date;
}
