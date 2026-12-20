// G03-json-paths shared path handling (OPA topdown/json.go): a path is a JSON pointer string
// or an array of segment values; a list of paths becomes a tree object whose leaves are null.

import { operandError, operandTypeError } from '../../core/operands.js';
import { isArray, isSet, isString, keyOf, objectOf, typeName } from '../../core/value.js';

/** One path operand element as a list of segment values (OPA parsePath). */
export function parsePath(name, path) {
  if (isString(path)) {
    if (path === '') return [];
    const trimmed = path.replace(/^\/+/, '');
    return trimmed.split('/').map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  }
  if (isArray(path)) return [...path];
  throw operandError(
    name,
    2,
    'must be one of {set, array} containing string paths or array of path segments but got ' + typeName(path),
  );
}

/** Operand 2 of json.filter/json.remove as a list of paths (OPA getJSONPaths). */
export function getJSONPaths(name, operand) {
  if (isArray(operand)) return operand.map((p) => parsePath(name, p));
  if (isSet(operand)) return operand.values().map((p) => parsePath(name, p));
  throw operandTypeError(name, 2, operand, 'set', 'array');
}

// A tree node is a Map from keyOf(segment) to [segment, child], where child is a node or null (a leaf).
function insertPath(root, path) {
  let node = root;
  for (let i = 0; i < path.length - 1; i++) {
    const id = keyOf(path[i]);
    const existing = node.get(id);
    if (existing === undefined) {
      const child = new Map();
      node.set(id, [path[i], child]);
      node = child;
    } else if (existing[1] === null) {
      return; // a shorter path already ends here; the deeper one adds nothing
    } else {
      node = existing[1];
    }
  }
  if (path.length > 0) node.set(keyOf(path[path.length - 1]), [path[path.length - 1], null]);
}

function nodeToObject(node) {
  const pairs = [];
  for (const [segment, child] of node.values()) {
    pairs.push([segment, child === null ? null : nodeToObject(child)]);
  }
  return objectOf(pairs);
}

/** The paths as a nested object with null leaves (OPA pathsToObject); the empty path is skipped. */
export function pathsToObject(paths) {
  const root = new Map();
  for (const path of paths) insertPath(root, path);
  return nodeToObject(root);
}
