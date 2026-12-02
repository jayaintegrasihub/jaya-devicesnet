import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { BadRequestException, ArgumentMetadata } from '@nestjs/common';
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
} from './telemetry-query.dto';

// Same pipe the controllers use (@UsePipes(ZodValidationPipe)).
const pipe = new ZodValidationPipe();
const parse = (metatype: any, query: Record<string, unknown>) =>
  pipe.transform(query, { type: 'query', metatype } as ArgumentMetadata);

/** The messages the client would get, as HttpExceptionFilter builds them. */
function failures(metatype: any, query: Record<string, unknown>): string[] {
  try {
    parse(metatype, query);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return (error as BadRequestException).getResponse()['message'];
  }
  throw new Error('expected the query to be rejected');
}

const RANGE = {
  startTime: '2024-01-12T13:01:34Z',
  endTime: '2024-01-12T14:01:34Z',
};

describe('time parameters', () => {
  it.each([
    '2024-01-12T13:01:34Z',
    '2024-01-12T13:01:34.123Z',
    '2024-01-12T13:01:34+07:00',
    '2024-01-12T13:01:34.5-03:30',
    '2024-01-12',
  ])('accept %s', (startTime) => {
    expect(parse(HealthHistoryQueryDto, { ...RANGE, startTime })).toEqual({
      ...RANGE,
      startTime,
    });
  });

  it.each([
    ['a relative duration', '-1h'],
    ['now()', 'now()'],
    ['a date with no leading zeros', '2024-1-2'],
    ['a time with no date', '13:01:34Z'],
    ['an impossible month', '2024-13-45'],
    ['an impossible day', '2024-02-31T00:00:00Z'],
    ['an empty string', ''],
    [
      'a Flux injection attempt',
      '2024-01-12T13:01:34Z) |> drop(columns: ["x"]',
    ],
    ['a space instead of T', '2024-01-12 13:01:34Z'],
  ])('reject %s', (_label, startTime) => {
    expect(failures(HealthHistoryQueryDto, { ...RANGE, startTime })).toEqual([
      expect.stringMatching(/^startTime: /),
    ]);
  });

  it('requires both ends of the range', () => {
    expect(failures(HealthHistoryQueryDto, {})).toEqual([
      'startTime: Required',
      'endTime: Required',
    ]);
  });

  it('rejects a repeated parameter (an array)', () => {
    expect(
      failures(HealthHistoryQueryDto, {
        ...RANGE,
        endTime: [RANGE.endTime, 'x'],
      }),
    ).toEqual([expect.stringMatching(/^endTime: /)]);
  });
});

describe('error messages', () => {
  // HttpExceptionFilter splits each "<path>: <message>" on ':' and keeps the
  // first two parts, so any further colon would truncate the message.
  it.each([
    ['startTime', { startTime: 'nope', endTime: RANGE.endTime }],
    ['fields', { fields: 'a b', ...RANGE }],
    ['aggregate', { fields: 'a', ...RANGE, aggregate: 'soon' }],
  ])('for %s contain no colon besides the path separator', (_field, query) => {
    const messages = failures(FindHistoryQueryDto, query);

    expect(messages.length).toBeGreaterThan(0);
    for (const message of messages) {
      expect(message.split(':')).toHaveLength(2);
    }
  });
});

describe('FindLastQueryDto', () => {
  it('accepts no parameters at all', () => {
    expect(parse(FindLastQueryDto, {})).toEqual({});
  });

  it('accepts a list of fields', () => {
    expect(
      parse(FindLastQueryDto, { fields: 'TDS,loraRssi,messageId' }),
    ).toEqual({
      fields: 'TDS,loraRssi,messageId',
    });
  });

  it.each([
    'a,,b',
    ',a',
    'a,',
    'a b',
    'a"b',
    'a\\b',
    'a$b',
    'a;b',
    '',
    'a,b c',
  ])('rejects the field list %j', (fields) => {
    expect(failures(FindLastQueryDto, { fields })).toEqual([
      expect.stringMatching(/^fields: /),
    ]);
  });

  describe('tag filters', () => {
    it('are passed through, which the handlers rely on', () => {
      expect(
        parse(FindLastQueryDto, {
          fields: 'TDS',
          building: 'Atas',
          floor: '1',
          'Division-2': 'North wing',
        }),
      ).toEqual({
        fields: 'TDS',
        building: 'Atas',
        floor: '1',
        'Division-2': 'North wing',
      });
    });

    it.each(['say "hi"', 'back\\slash', 'cost: ${x}', 'line\nbreak'])(
      'reject a value that could break out of a Flux string: %j',
      (value) => {
        expect(failures(FindLastQueryDto, { building: value })).toHaveLength(1);
      },
    );

    it.each(['a b', 'x"y', 'a]b', ''])('reject the tag name %j', (name) => {
      expect(failures(FindLastQueryDto, { [name]: 'v' })).toHaveLength(1);
    });

    it('reject a tag given more than once', () => {
      expect(failures(FindLastQueryDto, { floor: ['1', '2'] })).toHaveLength(1);
    });
  });
});

describe('FindHistoryQueryDto', () => {
  const valid = { fields: 'TDS,loraRssi', ...RANGE };

  it('accepts the documented example, with tags and an aggregate window', () => {
    const query = { ...valid, aggregate: '10m', building: 'Atas' };

    expect(parse(FindHistoryQueryDto, query)).toEqual(query);
  });

  it('requires fields and the range', () => {
    expect(failures(FindHistoryQueryDto, { building: 'Atas' })).toEqual([
      'fields: Required',
      'startTime: Required',
      'endTime: Required',
    ]);
  });

  it.each(['1m', '2m', '10m', '1h', '2h', '30s', '1d', '1w'])(
    'accepts the aggregate window %s',
    (aggregate) => {
      expect(parse(FindHistoryQueryDto, { ...valid, aggregate })).toBeDefined();
    },
  );

  it.each(['m', '1', '1 m', 'ten minutes', '1m) |> drop()', '-1h', '1.5h'])(
    'rejects the aggregate window %j',
    (aggregate) => {
      expect(failures(FindHistoryQueryDto, { ...valid, aggregate })).toEqual([
        expect.stringMatching(/^aggregate: /),
      ]);
    },
  );
});

describe('FindHistoryDevicesQueryDto', () => {
  it('requires every parameter', () => {
    expect(failures(FindHistoryDevicesQueryDto, {})).toHaveLength(5);
  });

  it('accepts a complete query and drops unknown keys', () => {
    expect(
      parse(FindHistoryDevicesQueryDto, {
        fields: 'TDS',
        ...RANGE,
        type: 'water',
        tenantName: 'Acme',
        extra: 'ignored',
      }),
    ).toEqual({ fields: 'TDS', ...RANGE, type: 'water', tenantName: 'Acme' });
  });

  it('rejects a type that is not an identifier', () => {
    expect(
      failures(FindHistoryDevicesQueryDto, {
        fields: 'TDS',
        ...RANGE,
        type: 'water") |> drop()',
        tenantName: 'Acme',
      }),
    ).toEqual([expect.stringMatching(/^type: /)]);
  });
});

describe('runtime queries', () => {
  it('RuntimeQueryDto needs type and field', () => {
    expect(failures(RuntimeQueryDto, RANGE)).toEqual([
      'type: Required',
      'field: Required',
    ]);
    expect(
      parse(RuntimeQueryDto, { ...RANGE, type: 'pump', field: 'running' }),
    ).toEqual({ ...RANGE, type: 'pump', field: 'running' });
  });

  it('RuntimeDeviceQueryDto needs only the field', () => {
    expect(failures(RuntimeDeviceQueryDto, RANGE)).toEqual(['field: Required']);
  });

  it('rejects a field with quotes', () => {
    expect(
      failures(RuntimeDeviceQueryDto, { ...RANGE, field: 'a"b' }),
    ).toHaveLength(1);
  });
});

describe('time zones', () => {
  it.each([
    'Asia/Jakarta',
    'UTC',
    'America/Argentina/Buenos_Aires',
    'Etc/GMT+7',
  ])('accepts %s', (timezone) => {
    expect(parse(CompletenessQueryDto, { ...RANGE, timezone })).toBeDefined();
  });

  it.each(['Asia/Jakarta"', 'Asia Jakarta', '', '../etc', 'UTC) |> x'])(
    'rejects %j',
    (timezone) => {
      expect(failures(CompletenessQueryDto, { ...RANGE, timezone })).toEqual([
        expect.stringMatching(/^timezone: /),
      ]);
    },
  );

  it('is required for completeness, because the Flux query needs it', () => {
    expect(failures(CompletenessQueryDto, RANGE)).toEqual([
      'timezone: Required',
    ]);
  });

  it('is optional for the reports, where only the Excel export uses it', () => {
    expect(
      parse(ReportCompletenessQueryDto, { tenantId: 't1', ...RANGE }),
    ).toEqual({ tenantId: 't1', ...RANGE });
    expect(parse(ReportCompletenessBySerialQueryDto, RANGE)).toEqual(RANGE);
  });
});

describe('ReportCompletenessQueryDto', () => {
  it('requires a tenant id', () => {
    expect(failures(ReportCompletenessQueryDto, RANGE)).toEqual([
      'tenantId: Required',
    ]);
  });

  it('treats the device type as optional', () => {
    const query = { tenantId: 't1', type: 'water', ...RANGE, timezone: 'UTC' };

    expect(parse(ReportCompletenessQueryDto, query)).toEqual(query);
  });
});
