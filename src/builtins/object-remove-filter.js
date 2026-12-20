// L051-object-remove-filter: object.remove, object.filter. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinObjectRemove and builtinObjectFilter (v1/topdown/object.go): the first operand must be
// an object; the second names keys as an array (its elements), a set (its elements) or an object (its
// keys), anything else being an operand type error. remove answers the object without those keys;
// filter answers the object with only those keys, values unchanged (the filter object OPA builds maps
// each key to null, which filterObject answers with the value itself).

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isObject, isSet, objectOf, setOf } from '../core/value.js';

function keysParam(name, v) {
  if (isArray(v)) return setOf(v);
  if (isSet(v)) return v;
  if (isObject(v)) return setOf(v.keys());
  throw operandTypeError(name, 2, v, 'object', 'set', 'array');
}

function pick(name, obj, keys, keep) {
  if (!isObject(obj)) throw operandTypeError(name, 1, obj, 'object');
  const wanted = keysParam(name, keys);
  return objectOf(obj.entries().filter(([k]) => wanted.has(k) === keep));
}

defineBuiltin('object.remove', { fn: ([obj, keys]) => pick('object.remove', obj, keys, false) });
defineBuiltin('object.filter', { fn: ([obj, keys]) => pick('object.filter', obj, keys, true) });
