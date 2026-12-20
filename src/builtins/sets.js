// L049-sets: `&`, `|`, intersection, union. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinBinaryAnd and builtinBinaryOr (v1/topdown/binary.go) intersect and unite two sets;
// builtinSetIntersection and builtinSetUnion (v1/topdown/sets.go) take a set of sets: intersection
// answers the elements common to all of them (the empty set of sets answering the empty set), union
// the elements of any. Every operand and element is read with builtins.SetOperand, so a non-set
// element is an operand type error at position 1, the first such element in the set's sorted order.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isSet, setOf } from '../core/value.js';

function setOperand(name, pos, v) {
  if (!isSet(v)) throw operandTypeError(name, pos, v, 'set');
  return v;
}

function and([a, b]) {
  const s1 = setOperand('and', 1, a);
  const s2 = setOperand('and', 2, b);
  return setOf(s1.values().filter((v) => s2.has(v)));
}

function or([a, b]) {
  const s1 = setOperand('or', 1, a);
  const s2 = setOperand('or', 2, b);
  return setOf([...s1.values(), ...s2.values()]);
}

function intersection([a]) {
  const outer = setOperand('intersection', 1, a);
  let result = null;
  for (const elem of outer.values()) {
    const s = setOperand('intersection', 1, elem);
    result = result === null ? s : setOf(result.values().filter((v) => s.has(v)));
  }
  return result ?? setOf();
}

function union([a]) {
  const outer = setOperand('union', 1, a);
  const out = [];
  for (const elem of outer.values()) out.push(...setOperand('union', 1, elem).values());
  return setOf(out);
}

defineBuiltin('and', { fn: and });
defineBuiltin('or', { fn: or });
defineBuiltin('intersection', { fn: intersection });
defineBuiltin('union', { fn: union });
