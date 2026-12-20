// L040-numbers-range: numbers.range, numbers.range_step. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinNumbersRange and builtinNumbersRangeStep (v1/topdown/numbers.go) read their operands with
// builtins.BigIntOperand (a non-number is "must be integer but got <type>", a non-integer number is
// "must be integer number but got floating-point number") and answer the integers from the first bound
// to the second inclusive, stepping towards it. A step that is not positive is an eval_builtin_error
// whose message carries the builtin's name twice, as OPA's error wrapper prefixes the already-prefixed
// error text.

import { decimalOf, num } from '../core/number.js';
import { builtinError, operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isNumber } from '../core/value.js';

// builtins.NumberToInt: the exact integer of n, or null when n is not an integer.
function bigIntOf(n) {
  const d = decimalOf(n);
  if (d.sign === 0) return 0n;
  const zeros = d.exp - BigInt(d.digits.length);
  if (zeros < 0n || d.exp > 1000000n) return null;
  return BigInt(d.sign) * BigInt(d.digits) * 10n ** zeros;
}

function bigIntOperand(name, pos, v) {
  if (!isNumber(v)) throw operandTypeError(name, pos, v, 'integer');
  const i = bigIntOf(v);
  if (i === null) throw operandError(name, pos, 'must be integer number but got floating-point number');
  return i;
}

function generate(x, y, step) {
  const out = [];
  if (x <= y) {
    for (let i = x; i <= y; i += step) out.push(num(i));
  } else {
    for (let i = x; i >= y; i -= step) out.push(num(i));
  }
  return arrayOf(out);
}

function range([a, b]) {
  const x = bigIntOperand('numbers.range', 1, a);
  const y = bigIntOperand('numbers.range', 2, b);
  return generate(x, y, 1n);
}

function rangeStep([a, b, s]) {
  const x = bigIntOperand('numbers.range_step', 1, a);
  const y = bigIntOperand('numbers.range_step', 2, b);
  const step = bigIntOperand('numbers.range_step', 3, s);
  if (step <= 0n) {
    throw builtinError('numbers.range_step', 'numbers.range_step: step must be a positive integer');
  }
  return generate(x, y, step);
}

defineBuiltin('numbers.range', { fn: range });
defineBuiltin('numbers.range_step', { fn: rangeStep });
