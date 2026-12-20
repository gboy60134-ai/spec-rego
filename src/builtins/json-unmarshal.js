// L067-json-unmarshal: json.unmarshal, json.is_valid, Go's messages for a bad text. Its row is in
// DESIGN.md "Leaves".
//
// OPA's builtinJSONUnmarshal (v1/topdown/encoding.go) is util.UnmarshalJSON: encoding/json's decoder
// with UseNumber, then a Token() call to refuse trailing content, then ast.InterfaceToValue, whose
// NumberChecked bounds exponents. A bad text is an eval_builtin_error carrying Go's SyntaxError
// message ("invalid character 'x' looking for beginning of value", "unexpected end of JSON input",
// and the rest of the scanner's contexts); trailing content answers with the token OPA formats into
// its message, a trailing null token being no token at all and so no error. json.is_valid is
// json.Valid, answering false for a non-string operand rather than failing. The scanner below is
// Go's encoding/json scanner over the text's UTF-8 bytes, nesting past 10000 included.

import { parseJSON } from '../core/json.js';
import { builtinError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isString } from '../core/value.js';
import { isDigit, isSpace, quoteChar, utf8Bytes, utf8Decode } from './json-unmarshal/bytes.js';
import { Scanner } from './json-unmarshal/scanner.js';

function unquoteString(bytes, start) {
  // bytes[start] is the opening quote; the scanner has already validated the string.
  let out = '';
  let i = start + 1;
  let chunk = i;
  const flush = (to) => {
    out += utf8Decode(bytes.slice(chunk, to));
  };
  while (bytes[i] !== 0x22) {
    if (bytes[i] !== 0x5c) {
      i++;
      continue;
    }
    flush(i);
    const e = bytes[i + 1];
    if (e === 0x75) {
      out += String.fromCharCode(parseInt(utf8Decode(bytes.slice(i + 2, i + 6)), 16));
      i += 6;
    } else {
      out += { 34: '"', 92: '\\', 47: '/', 98: '\b', 102: '\f', 110: '\n', 114: '\r', 116: '\t' }[e];
      i += 2;
    }
    chunk = i;
  }
  flush(i);
  return { value: out.toWellFormed(), end: i + 1 };
}

// The Token() call after the first value: its SyntaxError message, OPA's trailing-token message, or
// null (only whitespace, or a null token, which Token returns as no token).
function trailingToken(bytes, from) {
  let i = from;
  while (i < bytes.length && isSpace(bytes[i])) i++;
  if (i >= bytes.length) return null;
  const c = bytes[i];
  if (c === 0x7b || c === 0x5b || c === 0x7d || c === 0x5d) {
    return `error: invalid character '${String.fromCharCode(c)}' after top-level value`;
  }
  const sc = new Scanner(bytes.slice(i));
  if (c === 0x22) {
    const err = sc.scanValue();
    if (err !== null) return err;
    return `error: invalid character '${unquoteString(bytes, i).value}' after top-level value`;
  }
  if (c === 0x74 || c === 0x66 || c === 0x6e) {
    const err = sc.scanValue();
    if (err !== null) return err;
    if (c === 0x6e) return null;
    return `error: invalid character '%!s(bool=${c === 0x74})' after top-level value`;
  }
  if (c === 0x2d || isDigit(c)) {
    const err = sc.scanValue();
    if (err !== null) return err;
    return `error: invalid character '${sc.numbers[0]}' after top-level value`;
  }
  return `invalid character ${quoteChar(c)} after top-level value`;
}

// ast.NumberChecked over one JSON number text: its error message, or null.
function numberChecked(text) {
  let at = -1;
  for (let j = 0; j < text.length; j++) {
    if (text[j] === 'e' || text[j] === 'E') {
      at = j;
      break;
    }
  }
  if (at < 0) return null;
  const expText = text.slice(at + 1);
  if (/^[+-]?[0-9]+$/.test(expText)) {
    const e = BigInt(expText);
    if (e <= 9223372036854775807n && e >= -9223372036854775808n && at + Number(e < 0n ? -e : e) <= 25000) return null;
    if (e > 2147483647n || e < -2147483647n) return 'invalid number: invalid float';
  }
  const m = /^-?([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(text);
  const digits = (m[1] + (m[2] ?? '')).replace(/^0+/, '');
  if (digits === '') return null;
  const exp10 = Number(m[3] ?? '0') - (m[2] ?? '').length;
  const d = BigInt(digits);
  const bl = d.toString(2).length;
  const approx = bl + exp10 * 3.321928094887362;
  if (approx > 100003) return 'invalid number: number too big';
  if (approx < -100004) return 'invalid number: number too big';
  // Exact: the binary exponent floor(log2(v))+1 must lie within [-100000, 100000].
  const cmpPow2 = (e) => {
    const lhs = d * 10n ** BigInt(Math.max(exp10, 0)) * 2n ** BigInt(Math.max(-e, 0));
    const rhs = 10n ** BigInt(Math.max(-exp10, 0)) * 2n ** BigInt(Math.max(e, 0));
    return lhs < rhs ? -1 : lhs > rhs ? 1 : 0;
  };
  if (cmpPow2(100000) >= 0) return 'invalid number: number too big';
  if (cmpPow2(-100001) < 0) return 'invalid number: number too big';
  return null;
}

/** unmarshal(name, text): the value of the JSON `text`; throws the eval_builtin_error of the builtin `name`. */
export function unmarshal(name, text) {
  const bytes = utf8Bytes(text);
  const sc = new Scanner(bytes);
  const err = sc.scanValue() ?? trailingToken(bytes, sc.endByte);
  if (err !== null) throw builtinError(name, err);
  for (const n of sc.numbers) {
    const bad = numberChecked(n);
    if (bad !== null) throw builtinError(name, bad);
  }
  return parseJSON(utf8Decode(bytes.slice(0, sc.endByte)));
}

function jsonUnmarshal([a]) {
  if (!isString(a)) throw operandTypeError('json.unmarshal', 1, a, 'string');
  return unmarshal('json.unmarshal', a);
}

function jsonIsValid([a]) {
  if (!isString(a)) return false;
  const sc = new Scanner(utf8Bytes(a));
  if (sc.scanValue() !== null) return false;
  return sc.bytes.slice(sc.endByte).every(isSpace);
}

defineBuiltin('json.unmarshal', { fn: jsonUnmarshal });
defineBuiltin('json.is_valid', { fn: jsonIsValid });
