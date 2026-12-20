// L055-concat-split: concat, split, strings.split_n. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinConcat, builtinSplit and builtinSplitN (v1/topdown/strings.go) over Go's strings
// package: concat joins an array's or a set's strings (in the set's sorted order) with the separator;
// split is strings.Split, an empty delimiter splitting after each code point and split("", "") the
// empty array. strings.split_n(s, d, n) reads n with builtins.IntOperand: for n >= 0 it answers the
// first n parts of strings.SplitN(s, d, n+1), dropping any remainder; for n < 0 the last -n parts of
// the full split.

import { operandElementError, operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isNumber, isSet, isString } from '../core/value.js';

function stringOperand(name, pos, v) {
  if (!isString(v)) throw operandTypeError(name, pos, v, 'string');
  return v;
}

// util.Atoi64: the int64 of the text, or null.
function atoi64(text) {
  let i = 0;
  let sign = 1n;
  if (text[0] === '-') {
    sign = -1n;
    i = 1;
  }
  if (text.length - i === 0 || text.length - i > 19) return null;
  let dot = -1;
  for (let j = i; j < text.length; j++) {
    const code = text.charCodeAt(j);
    if (code === 46) {
      if (dot >= 0) return null;
      dot = j;
    } else if (code < 48 || code > 57) return null;
    else if (dot >= 0 && code !== 48) return null;
  }
  const digits = text.slice(i, dot >= 0 ? dot : text.length);
  const v = sign * (digits === '' ? 0n : BigInt(digits));
  return v >= -9223372036854775808n && v <= 9223372036854775807n ? v : null;
}

function intOperand(name, pos, v) {
  if (!isNumber(v)) throw operandTypeError(name, pos, v, 'number');
  const n = atoi64(v.text);
  if (n === null) throw operandError(name, pos, 'must be integer number but got floating-point number');
  return n;
}

function concat([join, coll]) {
  const sep = stringOperand('concat', 1, join);
  if (!isArray(coll) && !isSet(coll)) throw operandTypeError('concat', 2, coll, 'set', 'array');
  const elems = isArray(coll) ? coll : coll.values();
  for (const elem of elems) {
    if (!isString(elem)) throw operandElementError('concat', 2, coll, elem, 'string');
  }
  return elems.join(sep);
}

// strings.SplitN with a positive limit: at most `limit` parts, the last holding the remainder.
function splitN(s, delim, limit) {
  if (limit === 1) return [s];
  if (delim === '') {
    const runes = [...s];
    if (runes.length <= limit - 1) return runes;
    return [...runes.slice(0, limit - 1), runes.slice(limit - 1).join('')];
  }
  const parts = [];
  let rest = s;
  while (parts.length < limit - 1) {
    const i = rest.indexOf(delim);
    if (i < 0) break;
    parts.push(rest.slice(0, i));
    rest = rest.slice(i + delim.length);
  }
  parts.push(rest);
  return parts;
}

function splitAll(s, delim) {
  return delim === '' ? [...s] : s.split(delim);
}

function split([s, d]) {
  const text = stringOperand('split', 1, s);
  const delim = stringOperand('split', 2, d);
  if (!text.includes(delim)) return arrayOf([text]);
  return arrayOf(splitAll(text, delim));
}

function splitNBuiltin([s, d, n]) {
  const text = stringOperand('strings.split_n', 1, s);
  const delim = stringOperand('strings.split_n', 2, d);
  const count = intOperand('strings.split_n', 3, n);
  if (count >= 0n) {
    const limit = count > 1000000000n ? Infinity : Number(count) + 1;
    const parts = limit === Infinity ? splitAll(text, delim) : splitN(text, delim, limit);
    return arrayOf(parts.slice(0, Number(count > BigInt(parts.length) ? BigInt(parts.length) : count)));
  }
  const parts = splitAll(text, delim);
  const start = Math.max(parts.length + Number(count), 0);
  return arrayOf(parts.slice(start));
}

defineBuiltin('concat', { fn: concat });
defineBuiltin('split', { fn: split });
defineBuiltin('strings.split_n', { fn: splitNBuiltin });
