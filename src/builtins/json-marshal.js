// L065-json-marshal: json.marshal: Go's encoding of a value. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinJSONMarshal (v1/topdown/encoding.go) is ast.JSON then encoding/json.Marshal: a set is
// an array in compare order; an object is a JSON object whose keys are the string keys themselves and
// every other key's own JSON text (so 1 and "1" land on one key, the later in compare order standing),
// written in byte order of those key strings. Strings are Go's JSON string encoding: the short escapes
// for quote, backslash, newline, carriage return and tab, \u00XX for the other control characters,
// \u003c, \u003e and \u0026 for <, > and &, and \u2028 and \u2029 for the line and paragraph
// separators. Numbers keep their text.

import { RegoNumber } from '../core/number.js';
import { defineBuiltin } from '../core/registry.js';
import { RegoSet, compareStrings, isString } from '../core/value.js';

const SHORT = { 34: '\\"', 92: '\\\\', 10: '\\n', 13: '\\r', 9: '\\t', 60: '\\u003c', 62: '\\u003e', 38: '\\u0026' };

function encodeString(s) {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (SHORT[cp] !== undefined) out += SHORT[cp];
    else if (cp < 0x20) out += `\\u${cp.toString(16).padStart(4, '0')}`;
    else if (cp === 0x2028 || cp === 0x2029) out += `\\u${cp.toString(16)}`;
    else out += ch;
  }
  return `${out}"`;
}

function scalarText(v) {
  if (v === null) return 'null';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (v instanceof RegoNumber) return v.text;
  if (typeof v === 'string') return encodeString(v);
  return null;
}

/** Opens a composite: writes its bracket and answers the frame that walks its children. */
function openFrame(v, out) {
  if (Array.isArray(v)) {
    out.push('[');
    return { items: v, keys: null, index: 0, close: ']' };
  }
  if (v instanceof RegoSet) {
    out.push('[');
    return { items: v.values(), keys: null, index: 0, close: ']' };
  }
  const byKey = new Map();
  for (const [k, val] of v.entries()) byKey.set(isString(k) ? k : marshal(k), val);
  const pairs = [...byKey.entries()].sort((a, b) => compareStrings(a[0], b[0]));
  out.push('{');
  return { items: pairs.map((p) => p[1]), keys: pairs.map((p) => p[0]), index: 0, close: '}' };
}

/** marshal(value): the JSON text json.marshal writes for `value`, walked frame by frame. */
export function marshal(value) {
  const fast = scalarText(value);
  if (fast !== null) return fast;
  const out = [];
  const frames = [openFrame(value, out)];
  while (frames.length > 0) {
    const frame = frames[frames.length - 1];
    if (frame.index >= frame.items.length) {
      out.push(frame.close);
      frames.pop();
      continue;
    }
    if (frame.index > 0) out.push(',');
    const item = frame.items[frame.index];
    if (frame.keys !== null) out.push(encodeString(frame.keys[frame.index]) + ':');
    frame.index++;
    const s = scalarText(item);
    if (s !== null) out.push(s);
    else frames.push(openFrame(item, out));
  }
  return out.join('');
}

defineBuiltin('json.marshal', { fn: ([a]) => marshal(a) });
