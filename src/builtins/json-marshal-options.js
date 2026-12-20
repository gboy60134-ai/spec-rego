// L066-json-marshal-options: json.marshal_with_options (OPA topdown/encoding.go). Options are
// read in key order; "prefix" and "indent" take strings (either one implies pretty printing),
// "pretty" takes a boolean and overrides the implication. Pretty output is Go's MarshalIndent
// over the compact marshal, with the prefix also standing before the first line. Option errors
// keep OPA's wording, including the 0-based key index inside the nested operand message.

import { operandError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { quote, textOf } from '../core/text.js';
import { RegoSet, compareStrings, isBoolean, isString, typeName } from '../core/value.js';
import { RegoNumber } from '../core/number.js';

const NAME = 'json.marshal_with_options';

// Compact encoding (json.marshal semantics), kept local: the landed L065 file
// exports nothing for this leaf to reuse.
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
  for (const [k, val] of v.entries()) byKey.set(isString(k) ? k : compactJSON(k), val);
  const pairs = [...byKey.entries()].sort((a, b) => compareStrings(a[0], b[0]));
  out.push('{');
  return { items: pairs.map((p) => p[1]), keys: pairs.map((p) => p[0]), index: 0, close: '}' };
}

/** marshal(value): the JSON text json.marshal writes for `value`, walked frame by frame. */
function compactJSON(value) {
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


function stringOption(key, val, idx) {
  if (!isString(val)) {
    throw operandError(NAME, 2, `key ${quote(key)} failed cast to string: operand ${idx} must be string but got ${typeName(val)}`);
  }
  return val;
}

/** Go encoding/json appendIndent over compact JSON text. */
function indentJSON(compact, prefix, indent) {
  let out = '';
  let depth = 0;
  let i = 0;
  const newline = (d) => '\n' + prefix + indent.repeat(d);
  while (i < compact.length) {
    const c = compact[i];
    if (c === '"') {
      let j = i + 1;
      while (compact[j] !== '"') j += compact[j] === '\\' ? 2 : 1;
      out += compact.slice(i, j + 1);
      i = j + 1;
    } else if (c === '{' || c === '[') {
      const close = c === '{' ? '}' : ']';
      if (compact[i + 1] === close) {
        out += c + close;
        i += 2;
      } else {
        depth++;
        out += c + newline(depth);
        i++;
      }
    } else if (c === '}' || c === ']') {
      depth--;
      out += newline(depth) + c;
      i++;
    } else if (c === ',') {
      out += c + newline(depth);
      i++;
    } else if (c === ':') {
      out += ': ';
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function marshalWithOptions([a, b]) {
  operandOf(NAME, 2, b, 'object');
  let indentWith = '\t';
  let prefixWith = '';
  let implicitPretty = false;
  let explicitPretty = null;
  let idx = 0;
  for (const [k, val] of b.entries()) {
    if (!isString(k)) {
      throw operandError(
        NAME,
        2,
        `failed to stringify key ${textOf(k)} at index ${idx}: operand ${idx} must be string but got ${typeName(k)}`,
      );
    }
    if (k === 'prefix') {
      prefixWith = stringOption(k, val, idx);
      implicitPretty = true;
    } else if (k === 'indent') {
      indentWith = stringOption(k, val, idx);
      implicitPretty = true;
    } else if (k === 'pretty') {
      if (!isBoolean(val)) throw operandError(NAME, 2, `key ${quote(k)} failed cast to bool`);
      explicitPretty = val;
    } else {
      throw operandError(NAME, 2, `object contained unknown key ${quote(k)}`);
    }
    idx++;
  }
  const pretty = explicitPretty === null ? implicitPretty : explicitPretty;
  const compact = compactJSON(a);
  if (!pretty) return compact;
  return prefixWith + indentJSON(compact, prefixWith, indentWith);
}

defineBuiltin('json.marshal_with_options', { fn: marshalWithOptions });
