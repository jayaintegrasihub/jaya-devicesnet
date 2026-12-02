import type { OpenAPIObject } from '@nestjs/swagger';
import { HTTP_METHODS } from './openapi-normalize';

type Json = Record<string, any>;

const SCHEMA_REF = '#/components/schemas/';

function collectSchemaRefs(node: unknown, into: Set<string>): void {
  if (Array.isArray(node)) {
    node.forEach((child) => collectSchemaRefs(child, into));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (
        key === '$ref' &&
        typeof value === 'string' &&
        value.startsWith(SCHEMA_REF)
      ) {
        into.add(value.slice(SCHEMA_REF.length));
      } else {
        collectSchemaRefs(value, into);
      }
    }
  }
}

/** Drops component schemas that no remaining operation can reach. */
function pruneSchemas(doc: OpenAPIObject): void {
  const all = doc.components?.schemas;
  if (!all) return;

  const reachable = new Set<string>();
  collectSchemaRefs(doc.paths, reachable);

  // Schemas can reference one another, so follow refs to a fixed point.
  const queue = [...reachable];
  while (queue.length > 0) {
    const schema = all[queue.pop() as string];
    if (!schema) continue;
    const found = new Set<string>();
    collectSchemaRefs(schema, found);
    for (const name of found) {
      if (!reachable.has(name)) {
        reachable.add(name);
        queue.push(name);
      }
    }
  }

  for (const name of Object.keys(all)) {
    if (!reachable.has(name)) delete all[name];
  }
}

/**
 * Returns a copy of `doc` that only contains the operations `keep` accepts,
 * minus every tag, security scheme and component schema left unused.
 */
export function pickOperations(
  doc: OpenAPIObject,
  keep: (operation: Json, method: string, path: string) => boolean,
): OpenAPIObject {
  const out: OpenAPIObject = structuredClone(doc);

  const usedTags = new Set<string>();
  const usedSchemes = new Set<string>();

  for (const [path, item] of Object.entries(out.paths)) {
    for (const method of HTTP_METHODS) {
      const op = (item as Json)[method];
      if (!op) continue;

      if (!keep(op, method, path)) {
        delete (item as Json)[method];
        continue;
      }
      (op.tags ?? []).forEach((t: string) => usedTags.add(t));
      for (const requirement of op.security ?? []) {
        Object.keys(requirement).forEach((name) => usedSchemes.add(name));
      }
    }
    if (!HTTP_METHODS.some((method) => (item as Json)[method])) {
      delete out.paths[path];
    }
  }

  out.tags = (out.tags ?? []).filter((tag) => usedTags.has(tag.name));

  const schemes = out.components?.securitySchemes;
  if (schemes) {
    for (const name of Object.keys(schemes)) {
      if (!usedSchemes.has(name)) delete schemes[name];
    }
  }

  pruneSchemas(out);
  return out;
}
