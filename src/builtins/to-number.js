// L041-to-number: to_number, format_int. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinToNumber (v1/topdown/casts.go): null and false are 0, true is 1, a number is itself, and
// a string is read as Go's strconv.ParseFloat reads it (decimal and hexadecimal forms, underscores
// between digits), answering the number of that exact text. A string whose trimmed, lowered form is
// inf, infinity or nan is an operand type error ("valid number string"); a ParseFloat failure is an
// eval_builtin_error carrying strconv's message; ast.NumberChecked then bounds the exponent, as OPA
// does. Any other operand is an operand type error.
//
// OPA's builtinFormatInt (v1/topdown/strings.go): the base is the number whose text is 2, 8, 10 or 16
// (16.0 is not), else an operand enum error. An integer literal is formatted exactly; any other number
// is read as a big.Float of 64 bits and truncated toward zero first, so format_int(15.9, 16) is "f".

import { isNumberText, num } from '../core/number.js';
import { builtinError, operandEnumError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { quote } from '../core/text.js';
import { isBoolean, isNumber, isString } from '../core/value.js';
import { parseFloat } from './arith/bigfloat.js';

const DEC_TEXT = /^[+-]?([0-9_]+(\.[0-9_]*)?|\.[0-9_]+)([eE][+-]?[0-9_]+)?$/;
const HEX_TEXT = /^[+-]?0[xX]([0-9a-fA-F_]+(\.[0-9a-fA-F_]*)?|\.[0-9a-fA-F_]+)[pP][+-]?[0-9_]+$/;
const HEX_DIGIT = /[0-9a-fA-F]/;

// Go's underscore rule for float literals: an underscore stands between digits, or after the 0x prefix.
function underscoresOk(s) {
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '_') continue;
    const prev = s[i - 1] ?? '';
    const next = s[i + 1] ?? '';
    if (!HEX_DIGIT.test(next)) return false;
    if (!HEX_DIGIT.test(prev) && prev !== 'x' && prev !== 'X') return false;
  }
  return true;
}

function parseError(s, what) {
  return builtinError('to_number', `strconv.ParseFloat: parsing ${quote(s)}: ${what}`);
}

// The exact value of a hex float text as {neg, mant, exp2}: value = mant x 2^exp2.
function hexValue(s) {
  const neg = s[0] === '-';
  const body = s.replace(/^[+-]/, '').slice(2).replaceAll('_', '');
  const pAt = body.search(/[pP]/);
  const mantText = body.slice(0, pAt);
  const pExp = Number(body.slice(pAt + 1));
  const dot = mantText.indexOf('.');
  const digits = dot < 0 ? mantText : mantText.slice(0, dot) + mantText.slice(dot + 1);
  const fracDigits = dot < 0 ? 0 : mantText.length - dot - 1;
  return { neg, mant: BigInt(`0x${digits}`), exp2: pExp - 4 * fracDigits };
}

// Whether the float64 nearest the exact value mant x 2^exp2 overflows or underflows to zero.
function floatRange(mant, exp2) {
  if (mant === 0n) return 'ok';
  const bl = mant.toString(2).length;
  // Round the mantissa to 53 bits to find the float64 exponent of the rounded value.
  let e2 = exp2 + bl;
  if (bl > 53) {
    const k = BigInt(bl - 53);
    let q = mant >> k;
    const r = mant & ((1n << k) - 1n);
    const half = 1n << (k - 1n);
    if (r > half || (r === half && (q & 1n) === 1n)) q += 1n;
    if (q >> 53n !== 0n) e2 += 1;
  }
  if (e2 > 1024) return 'range';
  // Underflow: the value is at most half the smallest denormal, 2^-1075.
  const lhs = exp2 + 1075 >= 0 ? mant << BigInt(exp2 + 1075) : mant;
  const rhs = exp2 + 1075 >= 0 ? 1n : 1n << BigInt(-(exp2 + 1075));
  return lhs <= rhs ? 'range' : 'ok';
}

// The JSON number text of the exact decimal value digits x 10^exp10 (digits without leading zeros).
function decimalText(neg, digits, exp10) {
  if (digits === '0') return '0';
  let text;
  if (exp10 >= 0) text = digits + '0'.repeat(exp10);
  else if (digits.length > -exp10) text = `${digits.slice(0, digits.length + exp10)}.${digits.slice(digits.length + exp10)}`;
  else text = `0.${'0'.repeat(-exp10 - digits.length)}${digits}`;
  return neg ? `-${text}` : text;
}

function hexText({ neg, mant, exp2 }) {
  if (mant === 0n) return '0';
  if (exp2 >= 0) return decimalText(neg, (mant << BigInt(exp2)).toString(), 0);
  const scaled = (mant * 5n ** BigInt(-exp2)).toString();
  return decimalText(neg, scaled, exp2);
}

// The JSON number text of a decimal float text, its exact value kept.
function normalizeDecimal(s) {
  const neg = s[0] === '-';
  const body = s.replace(/^[+-]/, '').replaceAll('_', '');
  const eAt = body.search(/[eE]/);
  const mantText = eAt < 0 ? body : body.slice(0, eAt);
  const exp10 = eAt < 0 ? 0 : Number(body.slice(eAt + 1));
  const dot = mantText.indexOf('.');
  const digits = (dot < 0 ? mantText : mantText.slice(0, dot) + mantText.slice(dot + 1)).replace(/^0+/, '');
  const fracDigits = dot < 0 ? 0 : mantText.length - dot - 1;
  if (digits === '') return '0';
  const trimmed = digits.replace(/0+$/, '');
  return decimalText(neg, trimmed, exp10 - fracDigits + (digits.length - trimmed.length));
}

// ast.NumberChecked: an exponent form whose exponent is not certainly small is bounded by
// validateNumber: the binary exponent of the value must lie within 100000.
function checkExponent(s, value) {
  let i = -1;
  for (let j = 0; j < s.length; j++) {
    if (s[j] === 'e' || s[j] === 'E') {
      i = j;
      break;
    }
  }
  if (i < 0) return;
  const expText = s.slice(i + 1);
  if (/^[+-]?[0-9]+$/.test(expText)) {
    const e = Number(expText);
    if (Number.isSafeInteger(e) && i + Math.abs(e) <= 25000) return;
  }
  // validateNumber: |value| < 2^100000 and >= 2^-100000 (a zero value has exponent 0).
  const { mant, exp2 } = value;
  if (mant === 0n) return;
  const bl = mant.toString(2).length;
  const e2 = exp2 + bl;
  if (e2 > 100000 || e2 <= -100000) {
    throw builtinError('to_number', 'invalid number: number too big');
  }
}

function stringToNumber(s) {
  const trimmed = s.replace(/^[+-]+/, '').toLowerCase();
  if (trimmed === 'inf' || trimmed === 'infinity' || trimmed === 'nan') {
    throw operandTypeError('to_number', 1, s, 'valid number string');
  }
  const hex = HEX_TEXT.test(s);
  if (!hex && !DEC_TEXT.test(s)) throw parseError(s, 'invalid syntax');
  if (!underscoresOk(s)) throw parseError(s, 'invalid syntax');
  let value;
  if (hex) {
    value = hexValue(s);
    if (floatRange(value.mant, value.exp2) === 'range') throw parseError(s, 'value out of range');
  } else {
    const cleaned = s.replaceAll('_', '');
    const f = Number(cleaned);
    const nonzero = /[1-9]/.test(cleaned);
    if (!Number.isFinite(f) || (f === 0 && nonzero)) throw parseError(s, 'value out of range');
    value = decimalValue(normalizeDecimal(s));
  }
  checkExponent(s, value);
  return num(isNumberText(s) ? s : hex ? hexText(value) : normalizeDecimal(s));
}

// The exact value of a JSON number text as {mant, exp2} with value = mant x 2^exp2 approximated by
// mant x 10^exp10 converted exactly: mant holds the digits scaled to an integer times a power of two
// only when exp10 is 0; otherwise the pair {mant, exp2} carries mant = digits x 5^|exp10| shifted.
function decimalValue(text) {
  const m = /^-?([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(text);
  const digits = (m[1] + (m[2] ?? '')).replace(/^0+/, '');
  if (digits === '') return { mant: 0n, exp2: 0 };
  const exp10 = Number(m[3] ?? '0') - (m[2] ?? '').length;
  const d = BigInt(digits);
  if (exp10 >= 0) return { mant: d * 5n ** BigInt(exp10), exp2: exp10 };
  return { mant: d, exp2: exp10 };
}

function toNumber([a]) {
  if (a === null) return num(0);
  if (isBoolean(a)) return num(a ? 1 : 0);
  if (isNumber(a)) return a;
  if (isString(a)) return stringToNumber(a);
  throw operandTypeError('to_number', 1, a, 'null', 'boolean', 'number', 'string');
}

function truncateFloat(f) {
  if (f.m === 0n) return 0n;
  const mag = f.e >= 0 ? f.m << BigInt(f.e) : f.m >> BigInt(-f.e);
  return f.neg ? -mag : mag;
}

function formatInt([a, b]) {
  if (!isNumber(a)) throw operandTypeError('format_int', 1, a, 'number');
  if (!isNumber(b)) throw operandTypeError('format_int', 2, b, 'number');
  const radix = { 2: 2, 8: 8, 10: 10, 16: 16 }[b.text];
  if (radix === undefined) throw operandEnumError('format_int', 2, '2', '8', '10', '16');
  if (/^-?[0-9]+$/.test(a.text)) return BigInt(a.text).toString(radix);
  return truncateFloat(parseFloat(a.text)).toString(radix);
}

defineBuiltin('to_number', { fn: toNumber });
defineBuiltin('format_int', { fn: formatInt });
