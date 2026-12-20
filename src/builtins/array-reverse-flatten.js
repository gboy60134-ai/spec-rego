// L048-array-reverse-flatten: array.reverse, array.flatten. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinArrayReverse and builtinArrayFlatten (v1/topdown/array.go): reverse answers the array
// backwards; flatten splices each nested array's elements in place, one level deep, other elements as
// they are. A non-array operand is an operand type error.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray } from '../core/value.js';

function arrayOperand(name, v) {
  if (!isArray(v)) throw operandTypeError(name, 1, v, 'array');
  return v;
}

function reverse([a]) {
  return arrayOf([...arrayOperand('array.reverse', a)].reverse());
}

function flatten([a]) {
  const out = [];
  for (const elem of arrayOperand('array.flatten', a)) {
    if (isArray(elem)) out.push(...elem);
    else out.push(elem);
  }
  return arrayOf(out);
}

defineBuiltin('array.reverse', { fn: reverse });
defineBuiltin('array.flatten', { fn: flatten });
