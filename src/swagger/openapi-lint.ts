import type { OpenAPIObject } from '@nestjs/swagger';
import { findOas31Constructs, HTTP_METHODS } from './openapi-normalize';

type Json = Record<string, any>;

export interface Violation {
  rule: string;
  /** `"<METHOD> <path>"`, when the violation belongs to one operation. */
  operation?: string;
  message: string;
}

export interface LintOptions {
  /** `"<METHOD> <path>"` keys that may be unauthenticated. */
  publicOperations: ReadonlySet<string>;
}

const SCHEMA_REF = '#/components/schemas/';

function collectRefs(node: unknown, into: Set<string>): void {
  if (Array.isArray(node)) {
    node.forEach((child) => collectRefs(child, into));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') into.add(value);
      else collectRefs(value, into);
    }
  }
}

function hasSuccessSchema(operation: Json): boolean {
  return Object.entries<Json>(operation.responses ?? {}).some(
    ([status, response]) =>
      /^2\d\d$/.test(status) &&
      Object.values<Json>(response.content ?? {}).some((media) => media.schema),
  );
}

/**
 * Structural rules that keep the generated spec useful. Empty result = pass.
 */
export function lintOpenApi(
  doc: OpenAPIObject,
  options: LintOptions,
): Violation[] {
  const violations: Violation[] = [];
  const add = (rule: string, message: string, operation?: string) =>
    violations.push({ rule, message, operation });

  const schemes = new Set(Object.keys(doc.components?.securitySchemes ?? {}));
  const operationIds = new Map<string, string>();
  const seenOperations = new Set<string>();

  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = (item as Json)[method];
      if (!op) continue;

      const key = `${method.toUpperCase()} ${path}`;
      seenOperations.add(key);

      if (!op.tags?.length) add('tag', 'has no tag', key);
      if (!op.summary) add('summary', 'has no summary', key);
      if (!hasSuccessSchema(op)) {
        add('response-schema', 'has no 2xx response with a schema', key);
      }

      const secured = (op.security?.length ?? 0) > 0;
      const isPublic = options.publicOperations.has(key);
      if (!secured && !isPublic) {
        add(
          'security',
          'has no security requirement and is not listed in PUBLIC_OPERATIONS',
          key,
        );
      }
      if (secured && isPublic) {
        add(
          'security',
          'is secured but still listed in PUBLIC_OPERATIONS; remove it',
          key,
        );
      }
      for (const requirement of op.security ?? []) {
        for (const name of Object.keys(requirement)) {
          if (!schemes.has(name)) {
            add(
              'security-scheme',
              `uses undeclared security scheme "${name}"`,
              key,
            );
          }
        }
      }

      if (op.operationId) {
        const first = operationIds.get(op.operationId);
        if (first)
          add(
            'operation-id',
            `operationId "${op.operationId}" is already used by ${first}`,
            key,
          );
        else operationIds.set(op.operationId, key);
      }

      for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
        const documented = (op.parameters ?? []).some(
          (p: Json) =>
            p.in === 'path' && p.name === name && p.required === true,
        );
        if (!documented)
          add('path-params', `path parameter "${name}" is not documented`, key);
      }
    }
  }

  for (const entry of options.publicOperations) {
    if (!seenOperations.has(entry)) {
      add(
        'security',
        `PUBLIC_OPERATIONS lists "${entry}", which does not exist; remove it`,
      );
    }
  }

  const refs = new Set<string>();
  collectRefs(doc, refs);
  for (const ref of refs) {
    const name = ref.startsWith(SCHEMA_REF)
      ? ref.slice(SCHEMA_REF.length)
      : undefined;
    if (name !== undefined && !doc.components?.schemas?.[name]) {
      add('ref', `$ref ${ref} does not resolve`);
    }
  }

  for (const { where, construct } of findOas31Constructs(doc)) {
    add('oas30', `${construct} is not valid in OpenAPI 3.0`, where);
  }

  return violations;
}
