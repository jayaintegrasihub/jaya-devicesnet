import { ZodValidationPipe } from '@anatine/zod-nestjs';
import {
  ClassSerializerInterceptor,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { GatewaysEntity } from 'src/gateways/entity/gateways.entity';
import { GatewaysService } from 'src/gateways/gateways.service';
import { NodesEntity } from 'src/nodes/entity/node.entity';
import { NodesService } from 'src/nodes/nodes.service';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiKeyAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiSuccessData,
  oneOfModels,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('service-connector')
@ApiTags(TAGS.SERVICE_CONNECTOR)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class ServiceConnectorController {
  constructor(
    private gatewaysService: GatewaysService,
    private nodesService: NodesService,
  ) {}

  @Get('/:id')
  @RequestLogs('findDeviceOnServiceConnector')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Look up a device',
    description: 'Finds a gateway or a node by serial number.',
  })
  @ApiParam({ name: 'id', description: 'Gateway or node serial number.' })
  @ApiSuccessData({ device: oneOfModels(GatewaysEntity, NodesEntity) })
  @ApiErrors(404)
  async findAll(@Param('id') id: string) {
    let gateway: GatewaysEntity | null = null;
    let node: NodesEntity | null = null;

    try {
      gateway = await this.gatewaysService.findOneWithSerialNumber({
        serialNumber: id,
      });
    } catch (error) {}

    try {
      node = await this.nodesService.findOneWithSerialNumber({
        serialNumber: id,
      });
    } catch (error) {}

    if (!gateway && !node) {
      throw new NotFoundException('Device not found');
    }

    return {
      status: 'success',
      data: { device: gateway || node },
    };
  }
}
