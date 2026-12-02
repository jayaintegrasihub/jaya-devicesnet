import { createZodDto } from '@anatine/zod-nestjs';
import { DateTime } from 'luxon';
import { z } from 'zod';

/**
 * Query parameters of the telemetry endpoints.
 *
 * These values are interpolated into Flux queries, so each one is restricted
 * to the characters it can legitimately contain. Unknown query keys are
 * dropped by `z.object` (the handlers only read the keys listed here), except
 * on the two endpoints that accept free-form tag filters.
 */

// `2024-01-12T13:01:34Z`, `2024-01-12T13:01:34.123+07:00` or `2024-01-12`.
// (A literal `+` in a URL must be sent as `%2B`; `Z` avoids the issue.)
const TIME =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

// NOTES on the validation messages:
// - Keep ':' out of them. HttpExceptionFilter splits each "<path>: <message>"
//   on ':' and keeps only the first two parts, so a colon inside the message
//   would truncate it for the client.
// - It also keeps only the last message per field, so a value must never
//   fail two checks at once: the calendar check below only runs once the
//   format check has passed.
const time = (description: string) =>
  z
    .string()
    .describe(description)
    .regex(TIME, 'must be an ISO 8601 date or timestamp, in UTC where possible')
    // Date.parse() would accept 2024-02-31 (V8 rolls it over); Flux would not.
    .refine(
      (value) => !TIME.test(value) || DateTime.fromISO(value).isValid,
      'is not a valid date',
    );

const IDENTIFIER = /^[\w.-]+$/;
const identifier = (description: string) =>
  z
    .string()
    .describe(description)
    .regex(IDENTIFIER, 'may only contain letters, digits, "_", "." and "-"');

const fieldList = (description: string) =>
  z
    .string()
    .describe(description)
    .regex(
      /^[\w.-]+(,[\w.-]+)*$/,
      'must be field names separated by commas, using letters, digits, "_", "." and "-"',
    );

// Flux duration, e.g. `10m`, `1h`, `1d`.
const windowDuration = z
  .string()
  .describe(
    'Aggregate readings into windows of this length, using the median. A number and a unit (`s`, `m`, `h`, `d`, `w`), e.g. `10m` or `1h`.',
  )
  .regex(
    /^\d+(ns|us|ms|s|m|h|d|w|mo|y)$/,
    'must be a number and a unit, such as 10m or 1h',
  );

const timezone = (description: string) =>
  z
    .string()
    .describe(description)
    .regex(
      /^[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*$/,
      'must be an IANA time zone name such as Asia/Jakarta',
    );

const TAG_KEY = /^[\w.-]+$/;
// Tag values are free text (building names, floors, ...). Only what would break
// out of a Flux string literal is rejected.
const tagValue = z
  .string()
  .regex(
    /^[^"\\$\u0000-\u001f]*$/,
    'must not contain quotes, backslashes, "$" or control characters',
  );

/**
 * An object schema that also accepts any number of tag filters (`?building=A&floor=2`).
 * Every extra key must be a valid tag name and have a string value.
 */
function withTagFilters<T extends z.ZodRawShape>(shape: T) {
  return z
    .object(shape)
    .catchall(tagValue)
    .superRefine((query, ctx) => {
      for (const key of Object.keys(query)) {
        if (!(key in shape) && !TAG_KEY.test(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: 'is not a valid tag name',
          });
        }
      }
    });
}

const range = {
  startTime: time(
    'Start of the range, inclusive. ISO 8601, e.g. `2024-01-12T13:01:34Z`.',
  ),
  endTime: time(
    'End of the range, exclusive. ISO 8601, e.g. `2024-01-12T14:01:34Z`.',
  ),
};

// --- last / details ---------------------------------------------------------

const FindLastQueryZ = withTagFilters({
  fields: fieldList(
    'Comma-separated field names, e.g. `TDS,loraRssi,messageId`. Omit to return every field. Any other query parameter filters by tag, e.g. `building=Atas&floor=1`.',
  ).optional(),
});
export class FindLastQueryDto extends createZodDto(FindLastQueryZ) {}

// --- history ----------------------------------------------------------------

const FindHistoryQueryZ = withTagFilters({
  fields: fieldList(
    'Comma-separated field names, e.g. `TDS,loraRssi,messageId`. Any other query parameter filters by tag, e.g. `building=Atas&floor=1`.',
  ),
  ...range,
  aggregate: windowDuration.optional(),
});
export class FindHistoryQueryDto extends createZodDto(FindHistoryQueryZ) {}

const FindHistoryDevicesQueryZ = z.object({
  fields: fieldList('Comma-separated field names, e.g. `TDS,loraRssi`.'),
  ...range,
  type: identifier('Device type (the InfluxDB measurement).'),
  tenantName: z.string().min(1).describe('Name of the tenant.'),
});
export class FindHistoryDevicesQueryDto extends createZodDto(
  FindHistoryDevicesQueryZ,
) {}

// --- runtime ----------------------------------------------------------------

const RuntimeQueryZ = z.object({
  ...range,
  type: identifier('Device type of the nodes to include.'),
  field: identifier('Field that is `1` while the node is running.'),
});
export class RuntimeQueryDto extends createZodDto(RuntimeQueryZ) {}

const RuntimeDeviceQueryZ = z.object({
  ...range,
  field: identifier('Field that is `1` while the node is running.'),
});
export class RuntimeDeviceQueryDto extends createZodDto(RuntimeDeviceQueryZ) {}

// --- completeness / health --------------------------------------------------

const CompletenessQueryZ = z.object({
  ...range,
  timezone: timezone(
    'IANA time zone that defines where a day starts, e.g. `Asia/Jakarta`.',
  ),
});
export class CompletenessQueryDto extends createZodDto(CompletenessQueryZ) {}

const HealthHistoryQueryZ = z.object({ ...range });
export class HealthHistoryQueryDto extends createZodDto(HealthHistoryQueryZ) {}

const ReportCompletenessQueryZ = z.object({
  tenantId: z.string().min(1).describe('Id of the tenant.'),
  type: identifier('Only include devices of this type.').optional(),
  ...range,
  timezone: timezone(
    'IANA time zone for the timestamps in the exported file. Ignored by the JSON endpoint.',
  ).optional(),
});
export class ReportCompletenessQueryDto extends createZodDto(
  ReportCompletenessQueryZ,
) {}

const ReportCompletenessBySerialQueryZ = z.object({
  ...range,
  timezone: timezone(
    'IANA time zone for the timestamps in the exported file. Ignored by the JSON endpoint.',
  ).optional(),
});
export class ReportCompletenessBySerialQueryDto extends createZodDto(
  ReportCompletenessBySerialQueryZ,
) {}
