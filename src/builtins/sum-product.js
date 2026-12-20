// L044-sum-product: sum, product. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinSum and builtinProduct (v1/topdown/aggregates.go) over an array or a set: when every
// element is an integer (builtins.NumberToInt, exact through big.Rat, so 1e3 and 2.0 are integers) the
// accumulation is exact on big integers; otherwise it accumulates on a big.Float -- sum at 64 bits,
// product at the 53 bits of big.NewFloat(1) -- reading each element with NumberToFloat, and answers
// FloatToNumber's text. A non-number element is an operand element error; any other operand a type error.

import { decimalOf, num } from '../core/number.js';
import { operandElementError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isNumber, isSet } from '../core/value.js';
import { add, fromParts, mul, parseFloat } from './arith/bigfloat.js';
import { floatText } from './arith/format.js';

// builtins.NumberToInt: the exact integer of n, or null when n is not an integer.
function bigIntOf(n) {
  const d = decimalOf(n);
  if (d.sign === 0) return 0n;
  const zeros = d.exp - BigInt(d.digits.length);
  if (zeros < 0n) return null;
  if (d.exp > 1000000n) return null;
  return BigInt(d.sign) * BigInt(d.digits) * 10n ** zeros;
}

function elementsOf(name, a) {
  if (isArray(a)) return a;
  if (isSet(a)) return a.values();
  throw operandTypeError(name, 1, a, 'set', 'array');
}

function accumulate(name, a, init, exactOp, floatOp) {
  const elems = elementsOf(name, a);
  let exact = init;
  let allInt = true;
  for (const x of elems) {
    if (!isNumber(x)) {
      allInt = false;
      break;
    }
    const i = bigIntOf(x);
    if (i === null) {
      allInt = false;
      break;
    }
    exact = exactOp(exact, i);
  }
  if (allInt) return num(exact);
  let acc = floatOp.seed;
  for (const x of elems) {
    if (!isNumber(x)) throw operandElementError(name, 1, a, x, 'number');
    acc = floatOp.step(acc, parseFloat(x.text));
  }
  return num(floatText(acc));
}

function sum([a]) {
  return accumulate('sum', a, 0n, (x, y) => x + y, {
    seed: fromParts(0n, 0, 64),
    step: (acc, x) => add(acc, x),
  });
}

function product([a]) {
  return accumulate('product', a, 1n, (x, y) => x * y, {
    seed: fromParts(1n, 0, 53),
    step: (acc, x) => mul(acc, x, 53),
  });
}

defineBuiltin('sum', { fn: sum });
defineBuiltin('product', { fn: product });
