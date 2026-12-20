// L047-array-concat-slice: array.concat, array.slice. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinArrayConcat and builtinArraySlice (v1/topdown/array.go). An index is builtins.IntOperand:
// util.Atoi64 over the number's text (digits, a decimal point only with zeros after it, at most 19
// characters after the sign), so 2.0 is an index and 2e0 is not; a non-integer is an operand error in
// OPA's words. Slice checks its start first and answers [] for a start past the end without reading the
// stop at all; both indices are then clamped into the array.

import { operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isNumber } from '../core/value.js';

function arrayOperand(name, pos, v) {
  if (!isArray(v)) throw operandTypeError(name, pos, v, 'array');
  return v;
}

// util.Atoi64: the int64 of the text, or null. Within 19 characters after the sign the wrapping
// accumulation overflows exactly past the int64 bounds, so an exact range check decides it.
function atoi64(text) {
  const m = /^(-?)(\d+)(?:\.0*)?$/.exec(text);
  if (m === null || text.length - m[1].length > 19) return null;
  const mag = BigInt(m[2]);
  if (m[1] === '-') return mag <= 9223372036854775808n ? -mag : null;
  return mag <= 9223372036854775807n ? mag : null;
}

function intOperand(name, pos, v) {
  if (!isNumber(v)) throw operandTypeError(name, pos, v, 'number');
  const n = atoi64(v.text);
  if (n === null) throw operandError(name, pos, 'must be integer number but got floating-point number');
  return n;
}

function concat([a, b]) {
  const left = arrayOperand('array.concat', 1, a);
  const right = arrayOperand('array.concat', 2, b);
  return arrayOf([...left, ...right]);
}

function slice([a, start, stop]) {
  const arr = arrayOperand('array.slice', 1, a);
  const len = BigInt(arr.length);
  const from = intOperand('array.slice', 2, start);
  if (from >= len) return arrayOf([]);
  let to = intOperand('array.slice', 3, stop);
  if (to < 0n) to = 0n;
  else if (to > len) to = len;
  let lo = from;
  if (lo < 0n) lo = 0n;
  else if (lo > to) lo = to;
  return arrayOf(arr.slice(Number(lo), Number(to)));
}

defineBuiltin('array.concat', { fn: concat });
defineBuiltin('array.slice', { fn: slice });
