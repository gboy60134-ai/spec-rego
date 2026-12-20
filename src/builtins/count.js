// L043-count: count over arrays, objects, sets and strings (code points). Its row is in DESIGN.md "Leaves".
//
// OPA's builtinCount (v1/topdown/aggregates.go): an array, object or set answers its length, a string the
// number of its runes (code points, as Go counts them); any other operand is an operand type error naming
// the four types in OPA's order.
//
// L005-eval answers count inside the evaluator (eval/eval/builtins.js SIMPLE_BUILTINS) until this leaf
// lands -- counting a string in UTF-16 units and leaving a bad operand undefined with no error recorded --
// so this module retires the name there, as L015-compare and L038-arith retired theirs.

import { SIMPLE_BUILTINS } from '../eval/eval/builtins.js';
import { num } from '../core/number.js';
import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isObject, isSet, isString } from '../core/value.js';

SIMPLE_BUILTINS.delete('count');

function count([a]) {
  if (isArray(a)) return num(a.length);
  if (isObject(a)) return num(a.size);
  if (isSet(a)) return num(a.size);
  if (isString(a)) return num([...a].length);
  throw operandTypeError('count', 1, a, 'array', 'object', 'set', 'string');
}

defineBuiltin('count', { fn: count });
