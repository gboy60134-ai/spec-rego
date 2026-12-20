// L060-replace-substring: replace, strings.replace_n, substring. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinReplace is Go's strings.ReplaceAll, an empty old string matching at every code point
// boundary (the replacement before each code point and after the last). strings.replace_n takes an
// object of old-to-new pairs, sorted by key, and replaces simultaneously as Go's strings.Replacer
// does: at each position the first pair in that order whose old string matches wins, an empty old
// string matching everywhere; a non-string key or value is an operand error in OPA's words.
// substring reads its indices with builtins.IntOperand, counts code points, clamps the length to
// the string, answers the rest of the string for a negative length, and refuses a negative start
// with the eval_builtin_error "negative offset".

import { builtinError, operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { compare, isNumber, isObject, isString } from '../core/value.js';

function stringOperand(name, pos, v) {
  if (!isString(v)) throw operandTypeError(name, pos, v, 'string');
  return v;
}

// util.Atoi64: the int64 of the text, or null.
function atoi64(text) {
  const neg = text[0] === '-';
  const start = neg ? 1 : 0;
  if (text.length - start === 0 || text.length - start > 19) return null;
  const scan = (i, dotSeen, digits) => {
    if (i >= text.length) return digits;
    const c = text[i];
    if (c === '.') return dotSeen ? null : scan(i + 1, true, digits);
    if (c < '0' || c > '9') return null;
    if (dotSeen && c !== '0') return null;
    return scan(i + 1, dotSeen, dotSeen ? digits : digits + c);
  };
  const digits = scan(start, false, '');
  if (digits === null) return null;
  const v = (neg ? -1n : 1n) * (digits === '' ? 0n : BigInt(digits));
  return v < -9223372036854775808n || v > 9223372036854775807n ? null : v;
}

function intOperand(name, pos, v) {
  if (!isNumber(v)) throw operandTypeError(name, pos, v, 'number');
  const n = atoi64(v.text);
  if (n === null) throw operandError(name, pos, 'must be integer number but got floating-point number');
  return n;
}

function replaceAll(s, old, replacement) {
  if (old === '') return replacement + [...s].map((ch) => ch + replacement).join('');
  return s.split(old).join(replacement);
}

function replace([s, old, replacement]) {
  const text = stringOperand('replace', 1, s);
  const from = stringOperand('replace', 2, old);
  const to = stringOperand('replace', 3, replacement);
  return replaceAll(text, from, to);
}

// Go's strings.Replacer over code points: pairs in order, the first match at a position wins. An
// empty old string (always the first pair, keys being sorted) matches at every boundary without
// consuming: its replacement is written, and the position is then still tried against the other
// pairs, so {"": "X", "a": "Y"} turns "ab" into "XYXbX".
function replacer(s, pairs) {
  const runes = [...s];
  const olds = pairs.map(([old]) => [...old]);
  const emptyAt = olds.findIndex((old) => old.length === 0);
  let out = '';
  let i = 0;
  for (;;) {
    if (emptyAt >= 0) out += pairs[emptyAt][1];
    if (i >= runes.length) break;
    let matched = false;
    for (let p = 0; p < pairs.length; p++) {
      const old = olds[p];
      if (old.length > 0 && old.every((ch, j) => runes[i + j] === ch)) {
        out += pairs[p][1];
        i += old.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += runes[i];
      i++;
    }
  }
  return out;
}

function replaceN([patterns, s]) {
  if (!isObject(patterns)) throw operandTypeError('strings.replace_n', 1, patterns, 'object');
  const text = stringOperand('strings.replace_n', 2, s);
  const entries = [...patterns.entries()].sort((a, b) => compare(a[0], b[0]));
  const pairs = [];
  for (const [k, v] of entries) {
    if (!isString(k)) throw operandError('strings.replace_n', 1, 'non-string key found in pattern object');
    if (!isString(v)) throw operandError('strings.replace_n', 1, 'non-string value found in pattern object');
    pairs.push([k, v]);
  }
  if (pairs.length === 1 && pairs[0][0] !== '') return replaceAll(text, pairs[0][0], pairs[0][1]);
  return replacer(text, pairs);
}

function substring([s, start, length]) {
  const text = stringOperand('substring', 1, s);
  const from = intOperand('substring', 2, start);
  const len = intOperand('substring', 3, length);
  if (from < 0n) throw builtinError('substring', 'negative offset');
  const runes = [...text];
  if (from >= BigInt(runes.length)) return '';
  const lo = Number(from);
  if (len < 0n) return runes.slice(lo).join('');
  const hi = lo + Math.min(Number(len), runes.length - lo);
  return runes.slice(lo, hi).join('');
}

defineBuiltin('replace', { fn: replace });
defineBuiltin('strings.replace_n', { fn: replaceN });
defineBuiltin('substring', { fn: substring });
