// L046-sort: sort. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinSort (v1/topdown/aggregates.go): an array or a set answers its elements as an array in OPA's
// total order, core/value.js's compare(); any other operand is an operand type error.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, compare, isArray, isSet } from '../core/value.js';

function sort([a]) {
  if (isArray(a)) return arrayOf([...a].sort(compare));
  if (isSet(a)) return arrayOf(a.values());
  throw operandTypeError('sort', 1, a, 'set', 'array');
}

defineBuiltin('sort', { fn: sort });
