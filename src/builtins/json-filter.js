// L062-json-filter: json.filter (OPA topdown/json.go + ast Object.Filter). The paths become a
// null-leaf tree; filtering keeps only the parts of the object the tree selects: a null filter
// keeps its value whole, an object filter selects matching object keys, array indices (by their
// decimal string) and set elements, and a scalar under an object filter stands as it is.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet, objectOf, setOf } from '../core/value.js';
import { getJSONPaths, pathsToObject } from './json-filter/paths.js';

function filterValue(value, filter) {
  if (filter === null) return value;
  if (isObject(value)) {
    const pairs = [];
    for (const [k, v] of value.entries()) {
      const sub = filter.get(k);
      if (sub !== undefined) pairs.push([k, filterValue(v, sub)]);
    }
    return objectOf(pairs);
  }
  if (isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const sub = filter.get(String(i));
      if (sub !== undefined) out.push(filterValue(value[i], sub));
    }
    return arrayOf(out);
  }
  if (isSet(value)) {
    const out = [];
    for (const elem of value.values()) {
      const sub = filter.get(elem);
      if (sub !== undefined) out.push(filterValue(elem, sub));
    }
    return setOf(out);
  }
  return value;
}

function jsonFilter([a, b]) {
  operandOf('json.filter', 1, a, 'object');
  const filter = pathsToObject(getJSONPaths('json.filter', b));
  return filterValue(a, filter);
}

defineBuiltin('json.filter', { fn: jsonFilter });
