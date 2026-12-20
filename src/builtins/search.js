// L059-search: contains, indexof, indexof_n, strings.count (code point indices). Its row is in
// DESIGN.md "Leaves".
//
// OPA's search builtins (v1/topdown/strings.go): contains is Go's strings.Contains; strings.count is
// strings.Count, non-overlapping occurrences, an empty search counting the code points plus one.
// indexof and indexof_n answer code point indices (the first match, and every match including
// overlapping ones), -1 and [] when there is none; an empty search string is an eval_builtin_error,
// "empty search character".

import { num } from '../core/number.js';
import { builtinError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isString } from '../core/value.js';

function stringOperand(name, pos, v) {
  if (!isString(v)) throw operandTypeError(name, pos, v, 'string');
  return v;
}

function indicesOf(base, search) {
  const b = [...base];
  const s = [...search];
  const out = [];
  for (let i = 0; i + s.length <= b.length; i++) {
    let match = true;
    for (let j = 0; j < s.length; j++) {
      if (b[i + j] !== s[j]) {
        match = false;
        break;
      }
    }
    if (match) out.push(i);
  }
  return out;
}

function searched(name, s, sub) {
  const base = stringOperand(name, 1, s);
  const search = stringOperand(name, 2, sub);
  if (search === '') throw builtinError(name, 'empty search character');
  return indicesOf(base, search);
}

function count([s, sub]) {
  const base = stringOperand('strings.count', 1, s);
  const search = stringOperand('strings.count', 2, sub);
  if (search === '') return num([...base].length + 1);
  let n = 0;
  let at = 0;
  for (;;) {
    const i = base.indexOf(search, at);
    if (i < 0) return num(n);
    n++;
    at = i + search.length;
  }
}

defineBuiltin('contains', {
  fn: ([s, sub]) => stringOperand('contains', 1, s).includes(stringOperand('contains', 2, sub)),
});
defineBuiltin('indexof', { fn: ([s, sub]) => num(searched('indexof', s, sub)[0] ?? -1) });
defineBuiltin('indexof_n', { fn: ([s, sub]) => arrayOf(searched('indexof_n', s, sub).map((i) => num(i))) });
defineBuiltin('strings.count', { fn: count });
