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
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { MqttAclService } from './mqtt-acl.service';
import { MqttAclEntity } from './entity/mqtt-acl.entity';
import { CreateMqttAclDto } from './dto/create-mqtt-acl.dto';
import { Prisma } from '@prisma/client';
import { UpdateMqttAclDto } from './dto/update-mqtt-acl.dto';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('mqtt-acl')
@ApiTags(TAGS.MQTT_ACL)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class MqttAclController {
  constructor(private mqttAclService: MqttAclService) {}

  @Get('/')
  @RequestLogs('getAllMqttAcl')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List ACL rules',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ mqttAcls: [MqttAclEntity] })
  @ApiFilterQueries(
    'serialNumber',
    'username',
    'clientid',
    'topic',
    'action',
    'permission',
  )
  async findAll(@Query() params: any) {
    const mqttAcls = await this.mqttAclService.findAll({ where: params });
    const mqttAclsEntity = mqttAcls.map(
      (gateway: Partial<MqttAclEntity>) => new MqttAclEntity(gateway),
    );
    return {
      status: 'success',
      data: { mqttAcls: mqttAclsEntity },
    };
  }

  @Post('/')
  @RequestLogs('postMqttAcl')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Create an ACL rule' })
  @ApiSuccessData({ mqttAcl: MqttAclEntity })
  @ApiErrors(400)
  async create(@Body() data: CreateMqttAclDto) {
    const mqttAcl = await this.mqttAclService.create(
      data as Prisma.MqttAclCreateInput,
    );
    const mqttAclEntity = new MqttAclEntity(mqttAcl);
    return {
      status: 'success',
      data: { mqttAcl: mqttAclEntity },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchMqttAcl')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Update an ACL rule' })
  @ApiParam({ name: 'id', type: 'integer', description: 'Rule id.' })
  @ApiSuccessData({ mqttAcl: MqttAclEntity })
  @ApiErrors(400, 404)
  async update(@Param('id') id: number, @Body() data: UpdateMqttAclDto) {
    const mqttAcl = await this.mqttAclService.update({
      where: { id },
      data: data as Prisma.MqttAclUpdateInput,
    });
    const mqttAclEntity = new MqttAclEntity(mqttAcl);
    return {
      status: 'success',
      data: { mqttAcl: mqttAclEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteMqttAcl')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Delete an ACL rule' })
  @ApiParam({ name: 'id', type: 'integer', description: 'Rule id.' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: number) {
    await this.mqttAclService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }
}
