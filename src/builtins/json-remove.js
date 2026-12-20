// L063-json-remove: json.remove (OPA topdown/json.go). The paths become a null-leaf tree;
// removing walks the object and omits every part the tree reaches with a null leaf: object keys
// drop out, set elements drop out, array elements drop out and the rest shift left. A scalar
// under a subtree stands, and a part the tree does not reach stands.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet, objectOf, setOf } from '../core/value.js';
import { getJSONPaths, pathsToObject } from './json-filter/paths.js';

const REMOVED = Symbol('removed');

function removeValue(value, tree) {
  if (tree === undefined) return value;
  if (tree === null) return REMOVED;
  if (isObject(value)) {
    const pairs = [];
    for (const [k, v] of value.entries()) {
      const kept = removeValue(v, tree.get(k));
      if (kept !== REMOVED) pairs.push([k, kept]);
    }
    return objectOf(pairs);
  }
  if (isSet(value)) {
    const out = [];
    for (const elem of value.values()) {
      const kept = removeValue(elem, tree.get(elem));
      if (kept !== REMOVED) out.push(kept);
    }
    return setOf(out);
  }
  if (isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const kept = removeValue(value[i], tree.get(String(i)));
      if (kept !== REMOVED) out.push(kept);
    }
    return arrayOf(out);
  }
  return value;
}

function jsonRemove([a, b]) {
  operandOf('json.remove', 1, a, 'object');
  const tree = pathsToObject(getJSONPaths('json.remove', b));
  return removeValue(a, tree);
}

defineBuiltin('json.remove', { fn: jsonRemove });
