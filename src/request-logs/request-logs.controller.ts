import {
  ClassSerializerInterceptor,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { RequestLogsService } from './request-logs.service';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import { ApiSuccessData } from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import { RequestLogEntity } from './entity/request-log.entity';

@Controller('request-logs')
@ApiTags(TAGS.REQUEST_LOGS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class RequestLogsController {
  constructor(private requestLogs: RequestLogsService) {}

  @Get('/')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List request logs',
    description:
      'Pass `startTime` and `endTime` to get the logs in a time range, or `cursor` and `take` to page through them by id.',
  })
  @ApiSuccessData({ requestLogs: [RequestLogEntity] })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description:
      'Id of the last log of the previous page. Ignored when `startTime` and `endTime` are given.',
  })
  @ApiQuery({
    name: 'take',
    required: false,
    description: 'Page size, or a limit on the time range.',
  })
  @ApiQuery({
    name: 'startTime',
    required: false,
    description: 'Start of the range (ISO 8601). Needs `endTime`.',
  })
  @ApiQuery({
    name: 'endTime',
    required: false,
    description: 'End of the range (ISO 8601). Needs `startTime`.',
  })
  async findAll(
    @Query('cursor') cursor: string,
    @Query('take') take: string,
    @Query('startTime') startTime: string,
    @Query('endTime') endTime: string,
  ) {
    let requestLogs: Array<any> = [];
    if (startTime && endTime) {
      requestLogs = await this.requestLogs.findMany({
        take: parseInt(take),
        where: {
          createdAt: {
            gte: startTime,
            lte: endTime,
          },
        },
        orderBy: {
          createdAt: 'asc',
        },
      });
    } else {
      requestLogs = await this.requestLogs.findMany({
        take: parseInt(take),
        cursor: { id: parseInt(cursor) },
        skip: 1,
        orderBy: {
          createdAt: 'asc',
        },
      });
    }

    return {
      status: 'success',
      data: { requestLogs },
    };
  }
}
