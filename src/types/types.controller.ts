import { ZodValidationPipe } from '@anatine/zod-nestjs';
import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { TypesService } from './types.service';
import { TypesEntity } from './entity/types.entity';
import { CreateTypeDto } from './dto/create-type.dto';
import { UpdateTypeDto } from './dto/update-type.dto';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { Role } from 'src/enums/role.enum';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('types')
@ApiTags(TAGS.DEVICE_TYPES)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class TypesController {
  constructor(private typesService: TypesService) {}

  @Get('/')
  @RequestLogs('getAllTypes')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List device types',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ types: [TypesEntity] })
  @ApiFilterQueries('name')
  async findAll(@Query() params: any) {
    const types = await this.typesService.findAll({ where: params });
    const typesEntity = types.map(
      ({ createdAt: _x, updatedAt: _y, ...type }) => new TypesEntity(type),
    );
    return {
      status: 'success',
      data: { types: typesEntity },
    };
  }

  @Get('/:id')
  @RequestLogs('getType')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get a device type' })
  @ApiSuccessData({ type: TypesEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const type = await this.typesService.findOne({ id });
    const typeEntity = new TypesEntity(type);
    return {
      status: 'success',
      data: { type: typeEntity },
    };
  }

  @Post('/')
  @RequestLogs('postType')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Create a device type' })
  @ApiSuccessData({ type: TypesEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateTypeDto) {
    const type = await this.typesService.create(data);
    const typeEntity = new TypesEntity(type);
    return {
      status: 'success',
      data: { type: typeEntity },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchType')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Update a device type',
    description: 'All fields are required.',
  })
  @ApiSuccessData({ type: TypesEntity })
  @ApiErrors(400, 404, 409)
  async update(@Param('id') id: string, @Body() data: UpdateTypeDto) {
    const type = await this.typesService.update({
      where: { id },
      data,
    });
    const typeEntity = new TypesEntity(type);
    return {
      status: 'success',
      data: { type: typeEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteType')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Delete a device type' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string) {
    await this.typesService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }
}
