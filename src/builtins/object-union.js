// L052-object-union: object.union, object.union_n (the recursive merge). Its row is in DESIGN.md
// "Leaves".
//
// OPA's mergeWithOverwrite (v1/topdown/object.go): two objects merge key by key; a key in both whose
// values are both objects merges recursively, and any other key in both takes the right-hand value.
// object.union_n merges its array of objects in order the same way (OPA's back-to-front pass with
// frozen keys answers the same object), an empty array answering {}; a non-object element is an
// operand element error, as a non-object operand of object.union is a type error.

import { operandElementError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isObject, objectOf } from '../core/value.js';

function objectOperand(name, pos, v) {
  if (!isObject(v)) throw operandTypeError(name, pos, v, 'object');
  return v;
}

function merge(a, b) {
  const pairs = [];
  for (const [k, v] of a.entries()) {
    const other = b.get(k);
    if (other === undefined) pairs.push([k, v]);
    else if (isObject(v) && isObject(other)) pairs.push([k, merge(v, other)]);
    else pairs.push([k, other]);
  }
  for (const [k, v] of b.entries()) {
    if (!a.has(k)) pairs.push([k, v]);
  }
  return objectOf(pairs);
}

function union([a, b]) {
  return merge(objectOperand('object.union', 1, a), objectOperand('object.union', 2, b));
}

function unionN([a]) {
  if (!isArray(a)) throw operandTypeError('object.union_n', 1, a, 'array');
  let result = objectOf();
  for (const elem of a) {
    if (!isObject(elem)) throw operandElementError('object.union_n', 1, a, elem, 'object');
    result = merge(result, elem);
  }
  return result;
}

defineBuiltin('object.union', { fn: union });
defineBuiltin('object.union_n', { fn: unionN });
