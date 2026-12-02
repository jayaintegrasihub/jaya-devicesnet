import { createZodDto } from '@anatine/zod-nestjs';
import { z } from 'zod';

const CommandPayloadZ = z.object({
  tenantName: z.string().describe('Name of the tenant that owns the node.'),
  nodeId: z.string().describe('Serial number of the node to command.'),
  gatewayId: z
    .string()
    .describe(
      'Serial number of the gateway the node is behind. Omit for a node that connects directly.',
    )
    .optional(),
  payload: z
    .record(z.unknown())
    .describe(
      'JSON object published as-is, with QoS 2, to `JI/v2/<gatewayId>/<nodeId>/command` (or `JI/v2/<nodeId>/command` without a gateway).',
    ),
});

export class CommandPayloadDto extends createZodDto(CommandPayloadZ) {}
