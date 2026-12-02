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
import { GatewaysService } from './gateways.service';
import { GatewaysEntity } from './entity/gateways.entity';
import { CreateGatewayDto } from './dto/create-gateway.dto';
import { UpdateGatewayDto } from './dto/update-gateway.dto';
import { Prisma } from '@prisma/client';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { Role } from 'src/enums/role.enum';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
  inline,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('gateways')
@ApiTags(TAGS.GATEWAYS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class GatewaysController {
  constructor(private gatewaysService: GatewaysService) {}

  @Get('/')
  @RequestLogs('getAllGateways')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'List gateways',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ gateways: [GatewaysEntity] })
  @ApiFilterQueries('alias', 'serialNumber', 'type', 'tenantId')
  async findAll(@Query() params: any) {
    const gateways = await this.gatewaysService.findAll({ where: params });
    const gatewaysEntity = gateways.map(
      (gateway: Partial<GatewaysEntity>) => new GatewaysEntity(gateway),
    );
    return {
      status: 'success',
      data: { gateways: gatewaysEntity },
    };
  }

  @Get('/:id')
  @RequestLogs('getGateway')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get a gateway' })
  @ApiParam({ name: 'id', description: 'Gateway id (UUID) or serial number.' })
  @ApiSuccessData({ gateway: GatewaysEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const gateway = await this.gatewaysService.findOne(id);
    const gatewaysEntity = new GatewaysEntity(gateway);
    return {
      status: 'success',
      data: { gateway: gatewaysEntity },
    };
  }

  @Post('/')
  @RequestLogs('postGateway')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Register a gateway' })
  @ApiSuccessData({ gateway: GatewaysEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateGatewayDto) {
    const gateway = await this.gatewaysService.create(
      data as Prisma.GatewaysCreateInput,
    );
    const gatewaysEntity = new GatewaysEntity(gateway);
    return {
      status: 'success',
      data: { gateway: gatewaysEntity },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchGateway')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Update a gateway',
    description: 'The serial number cannot be changed.',
  })
  @ApiSuccessData({ gateway: GatewaysEntity })
  @ApiErrors(400, 404, 409)
  async update(@Param('id') id: string, @Body() data: UpdateGatewayDto) {
    const gateway = await this.gatewaysService.update({
      where: { id },
      data: data as Prisma.GatewaysUpdateInput,
    });
    const gatewaysEntity = new GatewaysEntity(gateway);
    return {
      status: 'success',
      data: { gateway: gatewaysEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteGateway')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Delete a gateway' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string) {
    await this.gatewaysService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }

  @Get('/find-node/:id')
  @RequestLogs('findNode')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'List the nodes behind a gateway',
    description:
      'Nodes that reported through the gateway in the last 7 days, each merged with its latest health row.',
  })
  @ApiParam({ name: 'id', description: 'Gateway id (UUID) or serial number.' })
  @ApiSuccessData({
    nodes: inline({
      type: 'array',
      items: { type: 'object', additionalProperties: true },
    }),
  })
  @ApiErrors(404)
  async findNode(@Param('id') id: string) {
    const nodes = await this.gatewaysService.findNode(id);
    return {
      status: 'success',
      data: { nodes },
    };
  }
}
