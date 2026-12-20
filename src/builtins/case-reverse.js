// L058-case-reverse: lower, upper (Go's per-rune case maps), strings.reverse. Its row is in
// DESIGN.md "Leaves".
//
// OPA's builtinLower and builtinUpper are Go's strings.ToLower and ToUpper: each code point is mapped
// by Unicode's simple case mapping, one code point to one -- so ß stays ß under upper (never SS), İ
// stays İ under lower, and a final Σ lowers to σ, never ς. JavaScript's case conversion is the full
// mapping, so a code point is taken only when its full mapping is a single code point, which is
// exactly when the simple mapping exists and agrees. strings.reverse answers the code points in
// reverse order.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isString } from '../core/value.js';

function stringOperand(name, v) {
  if (!isString(v)) throw operandTypeError(name, 1, v, 'string');
  return v;
}

function mapCase(s, convert) {
  let out = '';
  for (const ch of s) {
    const mapped = convert(ch);
    out += [...mapped].length === 1 ? mapped : ch;
  }
  return out;
}

defineBuiltin('lower', { fn: ([s]) => mapCase(stringOperand('lower', s), (ch) => ch.toLowerCase()) });
defineBuiltin('upper', { fn: ([s]) => mapCase(stringOperand('upper', s), (ch) => ch.toUpperCase()) });
defineBuiltin('strings.reverse', { fn: ([s]) => [...stringOperand('strings.reverse', s)].reverse().join('') });
