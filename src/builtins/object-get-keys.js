// L050-object-get-keys: object.get (a key or a path), object.keys. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinObjectGet (v1/topdown/object.go): the first operand must be an object. A non-array
// second operand is a single key: the value under it, or the default. An array is a path walked with
// ast.Term.Get -- an object answers the value under the key, an array the element at a number key that
// util.Atoi64 reads as an in-range index, a set the key itself when it contains it, anything else
// nothing -- and the first step that finds nothing answers the default. An empty path answers the
// object itself. object.keys answers the set of the object's keys.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isNumber, isObject, isSet, setOf } from '../core/value.js';

function objectOperand(name, v) {
  if (!isObject(v)) throw operandTypeError(name, 1, v, 'object');
  return v;
}

// util.Atoi64 over a number's text: the int64 index, or null.
function atoi64(text) {
  const neg = text.startsWith('-');
  const body = neg ? text.slice(1) : text;
  if (body.length === 0 || body.length > 19) return null;
  const parts = body.split('.');
  if (parts.length > 2) return null;
  const whole = parts[0];
  const frac = parts.length === 2 ? parts[1] : '';
  const digitsOnly = (s, zeroOnly) => [...s].every((c) => (zeroOnly ? c === '0' : c >= '0' && c <= '9'));
  if (!digitsOnly(whole, false) || !digitsOnly(frac, true)) return null;
  const mag = whole === '' ? 0n : BigInt(whole);
  if (neg) return mag > 9223372036854775808n ? null : -mag;
  return mag > 9223372036854775807n ? null : mag;
}

// ast.Term.Get: the value `key` finds in `v`, or undefined.
function getStep(v, key) {
  if (isObject(v)) return v.get(key);
  if (isArray(v)) {
    if (!isNumber(key)) return undefined;
    const i = atoi64(key.text);
    if (i === null || i < 0n || i >= BigInt(v.length)) return undefined;
    return v[Number(i)];
  }
  if (isSet(v)) return v.has(key) ? key : undefined;
  return undefined;
}

function get([obj, path, fallback]) {
  const object = objectOperand('object.get', obj);
  if (!isArray(path)) {
    const found = object.get(path);
    return found === undefined ? fallback : found;
  }
  let curr = object;
  for (const key of path) {
    curr = getStep(curr, key);
    if (curr === undefined) return fallback;
  }
  return curr;
}

function keys([obj]) {
  return setOf(objectOperand('object.keys', obj).keys());
}

defineBuiltin('object.get', { fn: get });
defineBuiltin('object.keys', { fn: keys });
