import { inline } from '../swagger/decorators/response.decorators';
import { defineSchema } from '../swagger/schema-registry';

/**
 * Response shapes of the telemetry endpoints, taken from TelemetryService.
 * Rows come straight from InfluxDB, so the columns are open-ended: tags differ
 * per tenant and the health fields differ per device model.
 */

const timestamp = {
  type: 'string',
  format: 'date-time',
  example: '2024-01-12T13:01:34Z',
} as const;

const serialNumber = (description: string, example: string) => ({
  type: 'string' as const,
  description,
  example,
});

const TelemetryPoint = defineSchema('TelemetryPoint', {
  type: 'object',
  description:
    'One InfluxDB row: the value of one field at one time. Tag columns such as `Building` or `Floor` are included and depend on the tenant.',
  required: ['_time', '_value', '_field', 'device'],
  properties: {
    _time: timestamp,
    _value: {
      description:
        'The reading. A number, string or boolean, depending on the field.',
      oneOf: [{ type: 'number' }, { type: 'string' }, { type: 'boolean' }],
      example: 222,
    },
    _field: { type: 'string', example: 'loraRssi' },
    _measurement: {
      type: 'string',
      description: 'The device type.',
      example: 'water',
    },
    device: serialNumber('Serial number of the node.', 'AI3494545BA558'),
    gateway: serialNumber(
      'Serial number of the gateway that relayed the reading.',
      'MIA744DBD758A68',
    ),
  },
  additionalProperties: true,
});

const DeviceStatus = defineSchema('DeviceStatus', {
  type: 'object',
  description:
    "A device's latest health row, plus its online status. Which health fields appear depends on the device model.",
  required: ['status'],
  properties: {
    _time: {
      ...timestamp,
      description: 'When the device was last heard from.',
    },
    device: serialNumber('Serial number of the device.', 'AI3494545BA558'),
    gateway: serialNumber(
      'Serial number of the gateway the device reports through.',
      'MIA744DBD758A68',
    ),
    status: {
      type: 'string',
      enum: ['ONLINE', 'OFFLINE'],
      description:
        '`ONLINE` if the device was heard from in the last 5 minutes.',
    },
    alias: { type: 'string', example: 'Tray 3' },
    id: {
      type: 'string',
      format: 'uuid',
      description: 'Record id. Present in status lists.',
    },
    telemetry: {
      type: 'object',
      additionalProperties: true,
      description:
        'Latest value of each field, keyed by field name. Only on `status-telemetry-device`, and only for nodes.',
    },
  },
  additionalProperties: true,
});

const StatusDevices = defineSchema('StatusDevices', {
  type: 'object',
  required: ['nodes', 'gateways', 'timeNow'],
  properties: {
    nodes: { type: 'array', items: DeviceStatus },
    gateways: { type: 'array', items: DeviceStatus },
    timeNow: {
      type: 'integer',
      format: 'int64',
      description: 'Server time (Unix ms) the statuses were computed against.',
      example: 1705064494000,
    },
  },
});

const TelemetrySnapshot = defineSchema('TelemetrySnapshot', {
  type: 'object',
  required: ['telemetry'],
  properties: {
    telemetry: {
      type: 'object',
      additionalProperties: TelemetryPoint,
      description:
        'Latest reading of each field, keyed by field name. Empty when there is no data.',
    },
    statusDevice: DeviceStatus,
  },
});

const DeviceHistory = defineSchema('DeviceHistory', {
  type: 'object',
  required: ['device', 'historyData'],
  properties: {
    device: serialNumber('Serial number of the node.', 'AI3494545BA558'),
    historyData: {
      type: 'object',
      description: 'Readings per field, keyed by field name.',
      additionalProperties: {
        type: 'array',
        items: { type: 'object', additionalProperties: true },
      },
    },
  },
});

const Runtime = defineSchema('Runtime', {
  type: 'object',
  required: ['_value', 'alias', 'serialNumber'],
  properties: {
    _value: {
      type: 'number',
      description:
        'Minutes the field was `1`/on in the range. `0` when there is no data.',
      example: 125,
    },
    alias: { type: 'string', example: 'Pump 1' },
    serialNumber: serialNumber('Serial number of the node.', 'AI3494545BA558'),
  },
});

const CompletenessCount = defineSchema('CompletenessCount', {
  type: 'object',
  properties: {
    time: timestamp,
    device: serialNumber('Serial number of the device.', 'AI3494545BA558'),
    count: { type: 'integer', description: 'Points received in the day.' },
  },
});

const Completeness = defineSchema('Completeness', {
  type: 'object',
  required: ['healthCount', 'dataCount'],
  properties: {
    healthCount: {
      type: 'array',
      description: 'Health messages received per day.',
      items: CompletenessCount,
    },
    dataCount: {
      type: 'object',
      description: 'Data points received per day, keyed by field name.',
      additionalProperties: { type: 'array', items: CompletenessCount },
    },
  },
});

const CompletenessRow = defineSchema('CompletenessRow', {
  type: 'object',
  properties: {
    _start: { ...timestamp, description: 'Start of the day the row covers.' },
    device: serialNumber('Serial number of the device.', 'AI3494545BA558'),
    count: { type: 'integer', description: 'Health messages received.' },
    duration: {
      type: 'integer',
      description: 'Uptime the device reported that day, in seconds.',
    },
  },
  additionalProperties: true,
});

const deviceWithReport = {
  type: 'object' as const,
  description:
    'The gateway or node record (see Gateways and Nodes) extended with its completeness `report`.',
  required: ['report'],
  properties: {
    id: { type: 'string' as const, format: 'uuid' },
    alias: { type: 'string' as const },
    serialNumber: { type: 'string' as const },
    type: { type: 'string' as const },
    report: { type: 'array' as const, items: CompletenessRow },
  },
  additionalProperties: true,
};

const DeviceCompletenessReport = defineSchema(
  'DeviceCompletenessReport',
  deviceWithReport,
);

const CompletenessReport = defineSchema('CompletenessReport', {
  type: 'object',
  required: ['gateways', 'nodes'],
  properties: {
    gateways: { type: 'array', items: DeviceCompletenessReport },
    nodes: { type: 'array', items: DeviceCompletenessReport },
  },
});

const CommandResult = defineSchema('CommandResult', {
  type: 'object',
  required: ['message'],
  properties: {
    message: { type: 'string', example: 'command send successfully' },
  },
});

// Ready to pass to ApiSuccessData / ApiSseResponse.

/** `{ [field]: TelemetryPoint }` */
export const POINT_BY_FIELD = inline({
  type: 'object',
  additionalProperties: TelemetryPoint,
  description: 'Latest reading of each requested field, keyed by field name.',
});

/** `{ [field]: TelemetryPoint[] }` */
export const POINTS_BY_FIELD = inline({
  type: 'object',
  additionalProperties: { type: 'array', items: TelemetryPoint },
  description:
    'Readings of each requested field, oldest first, keyed by field name.',
});

export const DEVICE_STATUS = inline(DeviceStatus);
export const STATUS_DEVICES = inline(StatusDevices);
export const TELEMETRY_SNAPSHOT = inline(TelemetrySnapshot);
export const DEVICE_HISTORY_LIST = inline({
  type: 'array',
  items: DeviceHistory,
});
export const RUNTIME = inline(Runtime);
export const RUNTIME_LIST = inline({ type: 'array', items: Runtime });
export const COMPLETENESS = inline(Completeness);
export const COMPLETENESS_REPORT = inline(CompletenessReport);
export const DEVICE_COMPLETENESS_REPORT = inline(DeviceCompletenessReport);
export const COMMAND_RESULT = inline(CommandResult);
export const HEALTH_HISTORY = inline({
  type: 'array',
  description: 'Health rows of the device, oldest first.',
  items: {
    type: 'object',
    properties: {
      _time: timestamp,
      device: serialNumber('Serial number of the device.', 'AI3494545BA558'),
    },
    additionalProperties: true,
  },
});

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Example events for the server-sent-event streams.

export const EXAMPLE_STATUS = {
  _time: '2024-01-12T13:01:34Z',
  device: 'AI3494545BA558',
  gateway: 'MIA744DBD758A68',
  status: 'ONLINE',
  alias: 'Tray 3',
};

export const EXAMPLE_POINT = {
  _time: '2024-01-12T13:01:34Z',
  _value: 222,
  _field: 'loraRssi',
  _measurement: 'water',
  device: 'AI3494545BA558',
  gateway: 'MIA744DBD758A68',
};

export const EXAMPLE_STATUS_DEVICES = {
  nodes: [EXAMPLE_STATUS],
  gateways: [],
  timeNow: 1705064494000,
};
