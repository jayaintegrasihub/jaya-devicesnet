import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { ProvisioningService } from './provisioning.service';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { StartProvisionDto } from './dto/start-provisioning.dto';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiRawResponse,
  refOf,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import { ProvisioningResponse } from './entity/provisioning-response.entity';

@Controller('provisioning')
@ApiTags(TAGS.PROVISIONING)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class ProvisioningController {
  constructor(private provisioningService: ProvisioningService) {}

  @Post('/')
  @RequestLogs('startProvisioning')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Provision a device',
    description:
      'Creates the broker account of a registered gateway or node, with a rule allowing it to publish to `JI/v2/#`, and returns its credentials. Calling it again returns the same credentials. The response is not wrapped in `{ status, data }`.',
  })
  @ApiRawResponse(refOf(ProvisioningResponse))
  @ApiErrors(400, 404)
  provisioning(@Body() data: StartProvisionDto) {
    const { serialNumber } = data;
    return this.provisioningService.provision(serialNumber);
  }
}
