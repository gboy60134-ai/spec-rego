// L066-json-marshal-options: json.marshal_with_options (OPA topdown/encoding.go). Options are
// read in key order; "prefix" and "indent" take strings (either one implies pretty printing),
// "pretty" takes a boolean and overrides the implication. Pretty output is Go's MarshalIndent
// over the compact marshal, with the prefix also standing before the first line. Option errors
// keep OPA's wording, including the 0-based key index inside the nested operand message.

import { operandError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { quote, textOf } from '../core/text.js';
import { isBoolean, isString, typeName } from '../core/value.js';
import { marshal } from './json-marshal.js';

const NAME = 'json.marshal_with_options';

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
  const compact = marshal(a);
  if (!pretty) return compact;
  return prefixWith + indentJSON(compact, prefixWith, indentWith);
}

defineBuiltin('json.marshal_with_options', { fn: marshalWithOptions });
