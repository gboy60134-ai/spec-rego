// L056-affixes: startswith, endswith, strings.any_prefix_match, strings.any_suffix_match. Its row is
// in DESIGN.md "Leaves".
//
// OPA's builtinStartsWith and builtinEndsWith are Go's strings.HasPrefix and HasSuffix. The
// any_*_match builtins (anyAffixMatch) take a string or a collection of strings on each side: the
// first operand is checked first (a string, or an array or set whose elements are all strings), then
// the second, and the answer is whether any string of the first side carries any affix of the second.

import { operandElementError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isSet, isString } from '../core/value.js';

function stringOperand(name, pos, v) {
  if (!isString(v)) throw operandTypeError(name, pos, v, 'string');
  return v;
}

// The strings of an any_*_match operand: a string alone, or an array's or set's elements, each
// checked a string before any matching happens.
function stringsOf(name, pos, v) {
  if (isString(v)) return [v];
  if (!isArray(v) && !isSet(v)) throw operandTypeError(name, pos, v, 'string', 'set', 'array');
  const elems = isArray(v) ? v : v.values();
  for (const elem of elems) {
    if (!isString(elem)) throw operandElementError(name, pos, v, elem, 'string');
  }
  return elems;
}

function anyMatch(name, a, base, matches) {
  const strs = stringsOf(name, 1, a);
  const affixes = stringsOf(name, 2, base);
  return strs.some((s) => affixes.some((affix) => matches(s, affix)));
}

defineBuiltin('startswith', {
  fn: ([s, p]) => stringOperand('startswith', 1, s).startsWith(stringOperand('startswith', 2, p)),
});
defineBuiltin('endswith', {
  fn: ([s, p]) => stringOperand('endswith', 1, s).endsWith(stringOperand('endswith', 2, p)),
});
defineBuiltin('strings.any_prefix_match', {
  fn: ([a, b]) => anyMatch('strings.any_prefix_match', a, b, (s, p) => s.startsWith(p)),
});
defineBuiltin('strings.any_suffix_match', {
  fn: ([a, b]) => anyMatch('strings.any_suffix_match', a, b, (s, p) => s.endsWith(p)),
});
