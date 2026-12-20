// L042-bits: bits.and, bits.or, bits.xor, bits.negate, bits.lsh, bits.rsh over arbitrary-precision
// integers. Its row is in DESIGN.md "Leaves".
//
// OPA's bits builtins (v1/topdown/bits.go) read each operand with builtins.BigIntOperand: a non-number
// is "must be integer but got <type>", a number that is not an integer (builtins.NumberToInt, exact, so
// 1e3 is one) is "must be integer number but got floating-point number". The operations are big.Int's
// two's-complement operations; a shift count is uint(b.Uint64()), the low 64 bits of the count, and a
// negative count is an operand error in OPA's words.

import { decimalOf, num } from '../core/number.js';
import { operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isNumber } from '../core/value.js';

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

function binary(name, op) {
  return ([a, b]) => num(op(bigIntOperand(name, 1, a), bigIntOperand(name, 2, b)));
}

function shift(name, left) {
  return ([a, b]) => {
    const x = bigIntOperand(name, 1, a);
    const count = bigIntOperand(name, 2, b);
    if (count < 0n) {
      throw operandError(name, 2, 'must be an unsigned integer number but got a negative integer');
    }
    const n = BigInt.asUintN(64, count);
    if (left) return num(x << n);
    if (n > 2000000n) return num(x < 0n ? -1n : 0n);
    return num(x >> n);
  };
}

defineBuiltin('bits.and', { fn: binary('bits.and', (x, y) => x & y) });
defineBuiltin('bits.or', { fn: binary('bits.or', (x, y) => x | y) });
defineBuiltin('bits.xor', { fn: binary('bits.xor', (x, y) => x ^ y) });
defineBuiltin('bits.negate', { fn: ([a]) => num(~bigIntOperand('bits.negate', 1, a)) });
defineBuiltin('bits.lsh', { fn: shift('bits.lsh', true) });
defineBuiltin('bits.rsh', { fn: shift('bits.rsh', false) });
