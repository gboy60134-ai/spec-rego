// L057-trim: trim, trim_left, trim_right, trim_prefix, trim_suffix, trim_space (Go's
// unicode.IsSpace). Its row is in DESIGN.md "Leaves".
//
// OPA's trim builtins (v1/topdown/strings.go) are Go's strings.Trim, TrimLeft and TrimRight, which
// strip leading and trailing code points found in the cutset string; TrimPrefix and TrimSuffix strip
// one affix; TrimSpace strips Go's unicode.IsSpace runes: the ASCII spaces, U+0085, U+00A0 and the
// Unicode White_Space characters.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isString } from '../core/value.js';

function stringOperand(name, pos, v) {
  if (!isString(v)) throw operandTypeError(name, pos, v, 'string');
  return v;
}

function trimCut(name, s, cut, left, right) {
  const runes = [...stringOperand(name, 1, s)];
  const cutset = new Set([...stringOperand(name, 2, cut)]);
  let lo = 0;
  let hi = runes.length;
  if (left) while (lo < hi && cutset.has(runes[lo])) lo++;
  if (right) while (hi > lo && cutset.has(runes[hi - 1])) hi--;
  return runes.slice(lo, hi).join('');
}

const SPACE = new Set([
  '\t', '\n', '\v', '\f', '\r', ' ', '\u0085', '\u00a0', '\u1680',
  '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007',
  '\u2008', '\u2009', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000',
]);

function trimSpace([s]) {
  const runes = [...stringOperand('trim_space', 1, s)];
  let lo = 0;
  let hi = runes.length;
  while (lo < hi && SPACE.has(runes[lo])) lo++;
  while (hi > lo && SPACE.has(runes[hi - 1])) hi--;
  return runes.slice(lo, hi).join('');
}

function trimPrefix([s, p]) {
  const text = stringOperand('trim_prefix', 1, s);
  const prefix = stringOperand('trim_prefix', 2, p);
  return text.startsWith(prefix) ? text.slice(prefix.length) : text;
}

function trimSuffix([s, p]) {
  const text = stringOperand('trim_suffix', 1, s);
  const suffix = stringOperand('trim_suffix', 2, p);
  return suffix !== '' && text.endsWith(suffix) ? text.slice(0, text.length - suffix.length) : text;
}

defineBuiltin('trim', { fn: ([s, c]) => trimCut('trim', s, c, true, true) });
defineBuiltin('trim_left', { fn: ([s, c]) => trimCut('trim_left', s, c, true, false) });
defineBuiltin('trim_right', { fn: ([s, c]) => trimCut('trim_right', s, c, false, true) });
defineBuiltin('trim_prefix', { fn: trimPrefix });
defineBuiltin('trim_suffix', { fn: trimSuffix });
defineBuiltin('trim_space', { fn: trimSpace });
