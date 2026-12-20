// L045-min-max: max, min over arrays and sets. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinMax and builtinMin (v1/topdown/aggregates.go): an empty array or set is undefined; an array
// answers its extreme element by OPA's total order, the last of equal extremes standing (the scan replaces
// on <= and >=); a set answers its extreme element, sets iterating in that same order. Any other operand
// is an operand type error.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { compare, isArray, isSet } from '../core/value.js';

function extreme(name, a, sign) {
  if (isSet(a)) {
    if (a.size === 0) return undefined;
    const values = a.values();
    return sign > 0 ? values[values.length - 1] : values[0];
  }
  if (isArray(a)) {
    if (a.length === 0) return undefined;
    let best = a[0];
    for (let i = 1; i < a.length; i++) {
      if (sign * compare(best, a[i]) <= 0) best = a[i];
    }
    return best;
  }
  throw operandTypeError(name, 1, a, 'set', 'array');
}

defineBuiltin('max', { fn: ([a]) => extreme('max', a, 1) });
defineBuiltin('min', { fn: ([a]) => extreme('min', a, -1) });
