/**
 * Writes the OpenAPI documents to disk without running the app.
 *
 *   node dist/swagger/generate-openapi.js [outDir] [--check]
 *
 * Writes `openapi.json` (full) and `openapi.integration.json` into `outDir`
 * (default: the current directory). With `--check` it also lints both
 * documents (structure rules, then OpenAPI 3.0 schema validation) and exits
 * non-zero on violations; that is what CI runs.
 *
 * Uses `{ preview: true }`, so providers are never instantiated: no Postgres,
 * Redis, MQTT broker or InfluxDB is needed, and no .env.
 */
import SwaggerParser = require('@apidevtools/swagger-parser');
import { NestFactory } from '@nestjs/core';
import type { OpenAPIObject } from '@nestjs/swagger';
import { mkdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { AppModule } from '../app.module';
import { lintOpenApi, Violation } from './openapi-lint';
import { PUBLIC_OPERATIONS } from './public-operations';
import { createOpenApiDocuments } from './swagger.setup';

function print(label: string, violations: Violation[]): void {
  for (const v of violations) {
    const where = v.operation ? ` ${v.operation}:` : '';
    console.error(`  [${label}] ${v.rule}:${where} ${v.message}`);
  }
}

/**
 * Validates the document against the official OpenAPI 3.0 schema, which
 * catches whole classes of mistakes the structural lint does not (for example
 * JSON Schema 2020-12 constructs leaking into a 3.0 document).
 *
 * `@apidevtools/swagger-parser` is a devDependency. That is fine because this
 * file is a CLI entry point: nothing in the application imports it.
 */
async function validateAgainstSchema(doc: OpenAPIObject): Promise<Violation[]> {
  try {
    // validate() dereferences in place, so hand it a copy.
    await SwaggerParser.validate(structuredClone(doc) as never);
    return [];
  } catch (error) {
    return String((error as Error).message)
      .split('\n')
      .filter(Boolean)
      .map((message) => ({ rule: 'schema', message }));
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const outDir = resolve(args.find((arg) => !arg.startsWith('--')) ?? '.');

  const app = await NestFactory.create(AppModule, {
    preview: true,
    logger: ['error'],
  });
  const { full, integration } = createOpenApiDocuments(app);

  mkdirSync(outDir, { recursive: true });
  const targets = [
    { label: 'full', file: 'openapi.json', doc: full },
    {
      label: 'integration',
      file: 'openapi.integration.json',
      doc: integration,
    },
  ];

  for (const { file, doc } of targets) {
    writeFileSync(join(outDir, file), JSON.stringify(doc, null, 2) + '\n');
    const operations = Object.values(doc.paths).reduce(
      (count, item) => count + Object.keys(item).length,
      0,
    );
    console.log(`wrote ${join(outDir, file)} (${operations} operations)`);
  }

  if (!check) return 0;

  let failures = 0;
  for (const { label, doc } of targets) {
    // The integration view is derived from the full document, and everything
    // in it is secured by definition, so only the full one needs the allowlist.
    const violations = [
      ...lintOpenApi(doc, {
        publicOperations: label === 'full' ? PUBLIC_OPERATIONS : new Set(),
      }),
      ...(await validateAgainstSchema(doc)),
    ];
    print(label, violations);
    failures += violations.length;
  }

  if (failures > 0) {
    console.error(`\nopenapi:check failed with ${failures} violation(s).`);
    return 1;
  }
  console.log('openapi:check passed.');
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error('openapi generation failed:', error);
    process.exit(1);
  },
);
