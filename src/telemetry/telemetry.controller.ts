import { ZodValidationPipe } from '@anatine/zod-nestjs';
import {
  ClassSerializerInterceptor,
  Controller,
  Get,
  Post,
  HttpCode,
  HttpStatus,
  Param,
  Query,
  Sse,
  UseInterceptors,
  UsePipes,
  Body,
  Inject,
  InternalServerErrorException,
  Res,
} from '@nestjs/common';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { TelemetryService } from './telemetry.service';
import { from, interval, map, Observable, startWith, switchMap } from 'rxjs';
import { CommandPayloadDto } from './dto/command.dto';
import { MQTT_CLIENT_INSTANCE } from 'src/mqtt/mqtt.constant';
import { MqttClient } from '@nestjs/microservices/external/mqtt-client.interface';
import { Column } from 'exceljs';
import { ExcelService } from 'src/utils/excel/excel.service';
import { Response } from 'express';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiKeyAuth,
  JwtAuth,
  JwtOrApiKeyAuth,
} from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiRawResponse,
  ApiSseResponse,
  ApiSuccessData,
  inline,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import {
  CompletenessQueryDto,
  FindHistoryDevicesQueryDto,
  FindHistoryQueryDto,
  FindLastQueryDto,
  HealthHistoryQueryDto,
  ReportCompletenessBySerialQueryDto,
  ReportCompletenessQueryDto,
  RuntimeDeviceQueryDto,
  RuntimeQueryDto,
} from './dto/telemetry-query.dto';
import {
  COMMAND_RESULT,
  COMPLETENESS,
  COMPLETENESS_REPORT,
  DEVICE_COMPLETENESS_REPORT,
  DEVICE_HISTORY_LIST,
  DEVICE_STATUS,
  EXAMPLE_POINT,
  EXAMPLE_STATUS,
  EXAMPLE_STATUS_DEVICES,
  HEALTH_HISTORY,
  POINT_BY_FIELD,
  POINTS_BY_FIELD,
  RUNTIME,
  RUNTIME_LIST,
  STATUS_DEVICES,
  TELEMETRY_SNAPSHOT,
  XLSX_MIME,
} from './telemetry.schemas';

@Controller('telemetry')
@ApiTags(TAGS.TELEMETRY)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class TelemetryController {
  constructor(
    private telemetryService: TelemetryService,
    @Inject(MQTT_CLIENT_INSTANCE) private mqtt: MqttClient,
    private excelService: ExcelService,
  ) {}

  @Get('/last/:device')
  @RequestLogs('getLastTelemetry')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Get the latest readings of a node',
    description:
      "The latest value of each requested field (every field when `fields` is omitted), searching the last 30 days, plus the node's online status. Other query parameters filter by tag.",
  })
  @ApiSuccessData(
    { telemetry: POINT_BY_FIELD, statusDevice: DEVICE_STATUS },
    { optionalKeys: ['statusDevice'] },
  )
  @ApiParam({ name: 'device', description: 'Node serial number.' })
  @ApiErrors(400, 404)
  async findLast(
    @Query() query: FindLastQueryDto,
    @Param('device') device: string,
  ) {
    const telemetry = await this.telemetryService.findLast(query, device);
    return {
      status: 'success',
      data: { ...telemetry },
    };
  }

  @Sse('/last/sse/:device')
  @RequestLogs('getLastTelemetrySse')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Stream the latest readings of a node',
    description:
      'Server-sent events carrying the same data as `GET /telemetry/last/{device}`.',
  })
  @ApiSseResponse(
    { telemetry: TELEMETRY_SNAPSHOT },
    {
      description:
        'Emits the latest readings at once and then every 10 seconds.',
      example: {
        telemetry: {
          telemetry: { loraRssi: EXAMPLE_POINT },
          statusDevice: EXAMPLE_STATUS,
        },
      },
    },
  )
  @ApiParam({ name: 'device', description: 'Node serial number.' })
  @ApiErrors(400, 404)
  findLastSse(
    @Query() query: FindLastQueryDto,
    @Param('device') device: string,
  ): Observable<MessageEvent> {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() => from(this.telemetryService.findLast(query, device))),
      map(
        (telemetry) =>
          ({
            data: {
              status: 'success',
              data: { telemetry },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Get('/history/:device')
  @RequestLogs('getHistoryTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtOrApiKeyAuth()
  @ApiOperation({
    summary: 'Get the historical readings of a node',
    description:
      'The readings of each field between `startTime` and `endTime`, oldest first. With `aggregate` they are reduced to the median of each window. Other query parameters filter by tag.',
  })
  @ApiSuccessData({ telemetries: POINTS_BY_FIELD })
  @ApiParam({ name: 'device', description: 'Node serial number.' })
  @ApiErrors(400, 404)
  async findHistory(
    @Query() query: FindHistoryQueryDto,
    @Param('device') device: string,
  ) {
    const telemetries = await this.telemetryService.findHistory(query, device);
    return {
      status: 'success',
      data: { telemetries },
    };
  }

  @Get('/history-devices')
  @RequestLogs('getHistoryTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtOrApiKeyAuth()
  @ApiOperation({
    summary: 'Get the historical readings of all nodes of a type',
    description:
      'Every node of `type` in the tenant, with its readings grouped by field.',
  })
  @ApiSuccessData({ telemetries: DEVICE_HISTORY_LIST })
  @ApiErrors(400, 404)
  async findHistoryDevices(@Query() query: FindHistoryDevicesQueryDto) {
    const telemetries = await this.telemetryService.findHistoryDevices(query);
    return {
      status: 'success',
      data: { telemetries },
    };
  }

  @Get('/status-device/:tenant')
  @RequestLogs('getStatusDeviceTelemetry')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: "Get the online status of a tenant's devices",
    description:
      'Every node and gateway of the tenant. A device is `ONLINE` if it was heard from in the last 5 minutes.',
  })
  @ApiSuccessData({ statusDevices: STATUS_DEVICES })
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Only include devices of this type.',
  })
  @ApiErrors(404)
  async statusDevice(
    @Param('tenant') tenant: string,
    @Query('type') type: string,
  ) {
    const statusDevices = await this.telemetryService.statusDevices(
      tenant,
      type,
    );
    return {
      status: 'success',
      data: { statusDevices },
    };
  }

  @Sse('/status-device/sse/:tenant')
  @RequestLogs('getStatusDeviceTelemetrySse')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: "Stream the online status of a tenant's devices",
    description:
      'Server-sent events carrying the same data as `GET /telemetry/status-device/{tenant}`.',
  })
  @ApiSseResponse(
    { statusDevices: STATUS_DEVICES },
    {
      description: 'Emits the statuses at once and then every 10 seconds.',
      example: { statusDevices: EXAMPLE_STATUS_DEVICES },
    },
  )
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Only include devices of this type.',
  })
  @ApiErrors(404)
  statusDeviceSse(
    @Param('tenant') tenant: string,
    @Query('type') type: string,
  ): Observable<MessageEvent> {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() => from(this.telemetryService.statusDevices(tenant, type))),
      map(
        (statusDevices) =>
          ({
            data: {
              status: 'success',
              data: { statusDevices },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Sse('/status-telemetry-device/sse/:tenant')
  @RequestLogs('getStatusDeviceTelemetrySse')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: "Stream the status and latest readings of a tenant's devices",
    description:
      'Like the status stream, but each node also carries its latest readings in `telemetry`. `type` names the measurement the readings are read from, so without it `telemetry` is empty.',
  })
  @ApiSseResponse(
    { statusDevices: STATUS_DEVICES },
    {
      description:
        'Emits the statuses with their latest readings at once and then every 10 seconds.',
      example: { statusDevices: EXAMPLE_STATUS_DEVICES },
    },
  )
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Only include devices of this type.',
  })
  @ApiErrors(404)
  statusTelemetryDeviceSse(
    @Param('tenant') tenant: string,
    @Query('type') type: string,
  ): Observable<MessageEvent> {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() =>
        from(this.telemetryService.statusTelemetryDevice(tenant, type)),
      ),
      map(
        (statusDevices) =>
          ({
            data: {
              status: 'success',
              data: { statusDevices },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Get('/access-token/status-device/:tenant')
  @RequestLogs('getStatusDeviceTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: "Get the online status of a tenant's devices (access token)",
    description:
      'Same as `GET /telemetry/status-device/{tenant}`, for callers that authenticate with an access token.',
  })
  @ApiSuccessData({ statusDevices: STATUS_DEVICES })
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Only include devices of this type.',
  })
  @ApiErrors(404)
  async accessTokenStatusDevice(
    @Param('tenant') tenant: string,
    @Query('type') type: string,
  ) {
    const statusDevices = await this.telemetryService.statusDevices(
      tenant,
      type,
    );
    return {
      status: 'success',
      data: { statusDevices },
    };
  }

  @Get('/runtime/:tenant')
  @RequestLogs('getRuntimeTelemetry')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: "Get the runtime of a tenant's nodes",
    description:
      'For each node of `type`, the minutes `field` was `1` between `startTime` and `endTime`.',
  })
  @ApiSuccessData({ runtime: RUNTIME_LIST })
  @ApiErrors(400, 404)
  async runtime(
    @Param('tenant') tenant: string,
    @Query() query: RuntimeQueryDto,
  ) {
    const { startTime, endTime, type, field } = query;
    const runtime = await this.telemetryService.runtime(
      startTime,
      endTime,
      tenant,
      type,
      field,
    );
    return {
      status: 'success',
      data: { runtime },
    };
  }

  @Get('/runtime-device/:serialNumber')
  @RequestLogs('getRuntimeTelemetry')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Get the runtime of a node',
    description:
      'The minutes `field` was `1` between `startTime` and `endTime`.',
  })
  @ApiParam({ name: 'serialNumber', description: 'Node serial number.' })
  @ApiSuccessData({ runtime: RUNTIME })
  @ApiErrors(400, 404)
  async runtimePerDevice(
    @Param('serialNumber') serialNumber: string,
    @Query() query: RuntimeDeviceQueryDto,
  ) {
    const { startTime, endTime, field } = query;
    const runtime = await this.telemetryService.runtimePerDevice(
      startTime,
      endTime,
      serialNumber,
      field,
    );
    return {
      status: 'success',
      data: { runtime },
    };
  }

  @Get('/details/:device')
  @RequestLogs('getDetailsTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Get the latest readings of a node (access token)',
    description:
      'Same as `GET /telemetry/last/{device}`, for callers that authenticate with an access token.',
  })
  @ApiSuccessData(
    { telemetry: POINT_BY_FIELD, statusDevice: DEVICE_STATUS },
    { optionalKeys: ['statusDevice'] },
  )
  @ApiParam({ name: 'device', description: 'Node serial number.' })
  @ApiErrors(400, 404)
  async findLastWithStatus(
    @Query() query: FindLastQueryDto,
    @Param('device') device: string,
  ) {
    const telemetry = await this.telemetryService.findLast(query, device);
    return {
      status: 'success',
      data: telemetry,
    };
  }

  @Sse('/gateway-health/:device')
  @RequestLogs('getGatewayHealth')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Stream the health of a gateway',
    description:
      "Server-sent events with the gateway's latest health row and online status.",
  })
  @ApiSseResponse(
    { gatewayHealth: DEVICE_STATUS },
    {
      description: 'Emits the health at once and then every 10 seconds.',
      example: { gatewayHealth: EXAMPLE_STATUS },
    },
  )
  @ApiParam({ name: 'device', description: 'Gateway serial number.' })
  @ApiErrors(404)
  gatewayHealth(@Param('device') device: string): Observable<MessageEvent> {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() => from(this.telemetryService.gatewayHealth(device))),
      map(
        (gatewayHealth) =>
          ({
            data: {
              status: 'success',
              data: { gatewayHealth },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Sse('/access-token/status-device/sse/:tenant')
  @RequestLogs('getStatusDeviceTelemetrySSE')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: "Stream the online status of a tenant's devices (access token)",
    description:
      'Same as `GET /telemetry/status-device/sse/{tenant}`, for callers that authenticate with an access token.',
  })
  @ApiSseResponse(
    { statusDevices: STATUS_DEVICES },
    {
      description: 'Emits the statuses at once and then every 10 seconds.',
      example: { statusDevices: EXAMPLE_STATUS_DEVICES },
    },
  )
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Only include devices of this type.',
  })
  @ApiErrors(404)
  sse(
    @Param('tenant') tenant: string,
    @Query('type') type: string,
  ): Observable<MessageEvent> {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() => from(this.telemetryService.statusDevices(tenant, type))),
      map(
        (statusDevices) =>
          ({
            data: {
              status: 'success',
              data: { statusDevices },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Sse('/details/sse/:device')
  @RequestLogs('getDetailsTelemetrySse')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Stream the latest readings of a node (access token)',
    description:
      'Same as `GET /telemetry/last/sse/{device}`, for callers that authenticate with an access token.',
  })
  @ApiSseResponse(
    { telemetry: TELEMETRY_SNAPSHOT },
    {
      description:
        'Emits the latest readings at once and then every 10 seconds.',
      example: {
        telemetry: {
          telemetry: { loraRssi: EXAMPLE_POINT },
          statusDevice: EXAMPLE_STATUS,
        },
      },
    },
  )
  @ApiParam({ name: 'device', description: 'Node serial number.' })
  @ApiErrors(400, 404)
  findLastWithStatusSse(
    @Query() query: FindLastQueryDto,
    @Param('device') device: string,
  ) {
    return interval(10000).pipe(
      startWith(0),
      switchMap(() => from(this.telemetryService.findLast(query, device))),
      map(
        (telemetry) =>
          ({
            data: {
              status: 'success',
              data: { telemetry },
            },
          }) as MessageEvent,
      ),
    );
  }

  @Get('/completeness/:serialNumber')
  @RequestLogs('getCompletenessTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Get the daily data completeness of a device',
    description:
      'How many health messages and data points the device sent each day in the range. A day starts at midnight in `timezone`.',
  })
  @ApiSuccessData({ completeness: COMPLETENESS })
  @ApiParam({
    name: 'serialNumber',
    description: 'Gateway or node serial number.',
  })
  @ApiErrors(400, 404)
  async completeness(
    @Param('serialNumber') serialNumber: string,
    @Query() query: CompletenessQueryDto,
  ) {
    const { startTime, endTime, timezone } = query;
    const completeness = await this.telemetryService.completeness(
      startTime,
      endTime,
      serialNumber,
      timezone,
    );
    return {
      status: 'success',
      data: { completeness },
    };
  }

  @Post('/command')
  @RequestLogs('commandHandlerTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtOrApiKeyAuth()
  @ApiOperation({
    summary: 'Send a command to a node',
    description:
      "Publishes `payload` to the node's command topic over MQTT with QoS 2 and returns once the broker has it; it does not wait for the device. Answers 500 when the API is not connected to the broker.",
  })
  @ApiSuccessData({ command: COMMAND_RESULT })
  @ApiErrors(400, 404, 500)
  async command(@Body() data: CommandPayloadDto) {
    if (!this.mqtt.connected) {
      throw new InternalServerErrorException(
        'server not connected to message broker',
      );
    }
    const command = await this.telemetryService.postCommandToMQTT(data);
    return {
      status: 'success',
      data: { command },
    };
  }

  @Get('/health-history/:serialNumber')
  @RequestLogs('getHealthHistory')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Get the health history of a device',
    description:
      'The health rows of a gateway or node in the range, oldest first.',
  })
  @ApiSuccessData({ healthHistory: HEALTH_HISTORY })
  @ApiParam({
    name: 'serialNumber',
    description: 'Gateway or node serial number.',
  })
  @ApiErrors(400, 404)
  async healthHistory(
    @Param('serialNumber') serialNumber: string,
    @Query() query: HealthHistoryQueryDto,
  ) {
    const { startTime, endTime } = query;
    const healthHistory = await this.telemetryService.healthHistory(
      serialNumber,
      startTime,
      endTime,
    );
    return {
      status: 'success',
      data: { healthHistory },
    };
  }

  @Get('/report-completeness')
  @RequestLogs('getCompletenessTelemetry')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Get the completeness report of a tenant',
    description:
      'For every gateway and node of the tenant (optionally only those of `type`), the daily health message `count` and `duration` in the range. The Excel export derives the expected message count of a day as `duration / 10`.',
  })
  @ApiSuccessData({ report: COMPLETENESS_REPORT })
  @ApiErrors(400, 404)
  async reportCompleteness(@Query() query: ReportCompletenessQueryDto) {
    const { tenantId, type, startTime, endTime, timezone } = query;

    const report = await this.telemetryService.reportCompleteness(
      tenantId,
      type,
      startTime,
      endTime,
      timezone,
    );
    return {
      status: 'success',
      data: { report },
    };
  }

  @Get('/report-completeness/:serialNumber')
  @RequestLogs('getCompletenessbySerialNumber')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({ summary: 'Get the completeness report of a device' })
  @ApiSuccessData({ completenessDevice: DEVICE_COMPLETENESS_REPORT })
  @ApiParam({
    name: 'serialNumber',
    description: 'Gateway or node serial number.',
  })
  @ApiErrors(400, 404)
  async reportCompletenessBySerialNumber(
    @Query() query: ReportCompletenessBySerialQueryDto,
    @Param('serialNumber') serialNumber: string,
  ) {
    const { startTime, endTime, timezone } = query;
    const completenessDevice =
      await this.telemetryService.reportCompletenessBySerialNumber(
        serialNumber,
        startTime,
        endTime,
        timezone,
      );
    return {
      status: 'success',
      data: { completenessDevice },
    };
  }

  @Get('export/report-completeness')
  // @RequestLogs('exportCompleteness')
  @HttpCode(HttpStatus.OK)
  // @UseGuards(AccessTokenGuard)
  @ApiOperation({
    summary: 'Export the completeness report of a tenant',
    description:
      'The data of `GET /telemetry/report-completeness` as an Excel workbook. Timestamps are written in `timezone`.',
  })
  @ApiRawResponse(inline({ type: 'string', format: 'binary' }), {
    mime: XLSX_MIME,
    description: 'The workbook, as an attachment.',
  })
  @ApiErrors(400, 404)
  async exportReportCompleteness(
    @Query() query: ReportCompletenessQueryDto,
    @Res() res: Response,
  ) {
    const { tenantId, type, startTime, endTime, timezone } = query;
    const reports = await this.telemetryService.reportCompleteness(
      tenantId,
      type,
      startTime,
      endTime,
      timezone,
    );

    const gatewaysReport = reports.gateways
      .map((gateway) => {
        const alias = gateway.alias;
        return gateway.report.map((r: any) => ({
          alias,
          expectedDataCount: Math.round(r.duration / 10),
          percentage: ((r.count / (r.duration / 10)) * 100).toFixed(1),
          ...r,
        }));
      })
      .flat();
    const nodesReport = reports.nodes
      .map((node) => {
        const alias = node.alias;
        return node.report.map((r: any) => ({
          alias,
          expectedDataCount: Math.round(r.duration / 10),
          percentage: ((r.count / (r.duration / 10)) * 100).toFixed(1),
          ...r,
        }));
      })
      .flat();
    const deviceReport = gatewaysReport.concat(nodesReport);

    const columns: Partial<Column>[] = [
      { header: 'alias', key: 'alias', width: 10 },
      { header: 'time', key: '_start', width: 10 },
      { header: 'device', key: 'device', width: 10 },
      { header: 'count', key: 'count', width: 10 },
      { header: 'duration', key: 'duration', width: 10 },
      { header: 'expected data count', key: 'expectedDataCount', width: 10 },
      { header: 'percentage', key: 'percentage', width: 10 },
    ];

    const buffer = await this.excelService.generateExcel(
      'Report',
      columns,
      deviceReport,
      timezone,
    );

    const filename = new Date().toISOString() + '_Report_Completeness.xlsx';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(buffer);
  }

  @Get('export/report-completeness/:serialNumber')
  // @RequestLogs('exportCompleteness')
  @HttpCode(HttpStatus.OK)
  // @UseGuards(AccessTokenGuard)
  @ApiOperation({
    summary: 'Export the completeness report of a device',
    description:
      'The data of `GET /telemetry/report-completeness/{serialNumber}` as an Excel workbook. Timestamps are written in `timezone`.',
  })
  @ApiParam({
    name: 'serialNumber',
    description: 'Gateway or node serial number.',
  })
  @ApiRawResponse(inline({ type: 'string', format: 'binary' }), {
    mime: XLSX_MIME,
    description: 'The workbook, as an attachment.',
  })
  @ApiErrors(400, 404)
  async exportCompletenessBySerialNumber(
    @Query() query: ReportCompletenessBySerialQueryDto,
    @Param('serialNumber') serialNumber: string,
    @Res() res: Response,
  ) {
    const { startTime, endTime, timezone } = query;
    const result = await this.telemetryService.reportCompletenessBySerialNumber(
      serialNumber,
      startTime,
      endTime,
      timezone,
    );
    const alias = result.alias;
    const reports = result.report.map((x: any) => ({
      alias,
      expectedDataCount: Math.round(x.duration / 10),
      percentage: ((x.count / (x.duration / 10)) * 100).toFixed(1),
      ...x,
    }));

    const columns: Partial<Column>[] = [
      { header: 'alias', key: 'alias', width: 10 },
      { header: 'time', key: '_start', width: 10 },
      { header: 'device', key: 'device', width: 10 },
      { header: 'count', key: 'count', width: 10 },
      { header: 'duration', key: 'duration', width: 10 },
      { header: 'expected data count', key: 'expectedDataCount', width: 10 },
      { header: 'percentage', key: 'percentage', width: 10 },
    ];

    const buffer = await this.excelService.generateExcel(
      'Report',
      columns,
      reports,
      timezone,
    );

    const filename =
      new Date().toISOString() + '_Report_Completeness_By_SerialNumber.xlsx';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(buffer);
  }
}
