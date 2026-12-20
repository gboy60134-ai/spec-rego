// L068-walk: walk: every [path, value] of a document, as a relation. Its row is in DESIGN.md
// "Leaves".
//
// OPA's evalWalk (v1/topdown/walk.go) yields [path, value] for the document itself and every value
// inside it, depth first: an array's elements by index, an object's values by key in compare order,
// a set's elements in compare order with the element itself as the path step. The path is the array
// of steps from the root, [] for the root itself.

import { num } from '../core/number.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet } from '../core/value.js';

function* walkRelation([root]) {
  const stack = [{ path: [], value: root, child: 0 }];
  yield arrayOf([arrayOf([]), root]);
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const v = frame.value;
    let step;
    let child;
    if (isArray(v)) {
      if (frame.child >= v.length) {
        stack.pop();
        continue;
      }
      step = num(frame.child);
      child = v[frame.child];
    } else if (isObject(v)) {
      const entries = v.entries();
      if (frame.child >= entries.length) {
        stack.pop();
        continue;
      }
      step = entries[frame.child][0];
      child = entries[frame.child][1];
    } else if (isSet(v)) {
      const values = v.values();
      if (frame.child >= values.length) {
        stack.pop();
        continue;
      }
      step = values[frame.child];
      child = step;
    } else {
      stack.pop();
      continue;
    }
    frame.child++;
    const path = [...frame.path, step];
    yield arrayOf([arrayOf(path), child]);
    stack.push({ path, value: child, child: 0 });
  }
}

defineBuiltin('walk', { relation: walkRelation });
