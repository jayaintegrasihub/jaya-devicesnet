import { ZodValidationPipe } from '@anatine/zod-nestjs';
import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { MqttAccountService } from './mqtt-account.service';
import { MqttAccountEntity } from './entity/mqtt-account.entity';
import { CreateMqttAccountDto } from './dto/create-mqtt-account.dto';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('mqtt-account')
@ApiTags(TAGS.MQTT_ACCOUNTS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class MqttAccountController {
  constructor(private mqttAccountService: MqttAccountService) {}

  @Get('/')
  @RequestLogs('getAllMqttAccount')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List MQTT accounts',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ mqttAccounts: [MqttAccountEntity] })
  @ApiFilterQueries('username', 'serialNumber')
  async findAll(@Query() params: any) {
    const mqttAccount = await this.mqttAccountService.findAll({
      where: params,
    });
    const mqttAccountEntity = mqttAccount.map(
      (mqttAccount: Partial<MqttAccountEntity>) =>
        new MqttAccountEntity(mqttAccount),
    );
    return {
      status: 'success',
      data: { mqttAccounts: mqttAccountEntity },
    };
  }

  @Get('/:serialNumber')
  @RequestLogs('getMqttAccount')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Get the MQTT account of a device' })
  @ApiSuccessData({ mqttAccount: MqttAccountEntity })
  @ApiErrors(404)
  async findOne(@Param('serialNumber') serialNumber: string) {
    const mqttAccount = await this.mqttAccountService.findOne({
      serialNumber: serialNumber,
    });
    if (mqttAccount == null)
      throw new NotFoundException('mqtt account not found');
    const mqttAccountEntity = new MqttAccountEntity(mqttAccount);
    return {
      status: 'success',
      data: { mqttAccount: mqttAccountEntity },
    };
  }

  @Post('/')
  @RequestLogs('postMqttAccount')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Create an MQTT account',
    description:
      'Creates broker credentials for the device. The username is the serial number and the password is generated.',
  })
  @ApiSuccessData({ mqttAccount: MqttAccountEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateMqttAccountDto) {
    const { serialNumber } = data;
    const mqttAccount = await this.mqttAccountService.create(serialNumber);
    const mqttAccountEntity = new MqttAccountEntity(mqttAccount);
    return {
      status: 'success',
      data: { mqttAccount: mqttAccountEntity },
    };
  }

  // No update controller

  @Delete('/:serialNumber')
  @RequestLogs('deleteMqttAccount')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Delete an MQTT account' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('serialNumber') serialNumber: string) {
    await this.mqttAccountService.delete({ serialNumber: serialNumber });
    return {
      status: 'success',
      data: null,
    };
  }
}
