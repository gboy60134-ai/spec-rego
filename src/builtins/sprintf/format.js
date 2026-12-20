// Go fmt's per-verb formatting (fmt/format.go and math/big's Int.Format) over the argument
// kinds OPA's sprintf produces: int64, *big.Int, float64 and string. A state is the flags,
// width and precision of one format directive.

import { formatFloat } from './float.js';
import { canBackquote, isPrint, quoteGo, quoteRuneGo, utf8Bytes } from './quote.js';

export function freshState() {
  return {
    widPresent: false,
    precPresent: false,
    minus: false,
    plus: false,
    sharp: false,
    space: false,
    zero: false,
    plusV: false,
    sharpV: false,
    wid: 0,
    prec: 0,
  };
}

function runeCount(s) {
  return [...s].length;
}

function truncateRunes(s, n) {
  return [...s].slice(0, n).join('');
}

function padWith(st, s, zeroPad) {
  if (!st.widPresent || st.wid === 0) return s;
  const width = st.wid - runeCount(s);
  if (width <= 0) return s;
  const pad = (zeroPad && st.zero && !st.minus ? '0' : ' ').repeat(width);
  return st.minus ? s + pad : pad + s;
}

/** fmt padString: zero padding applies when the 0 flag stands without the - flag. */
export function padString(st, s) {
  return padWith(st, s, true);
}

function padSpaces(st, s) {
  return padWith(st, s, false);
}

/** fmt fmtInteger for a signed 64-bit value (bigint) in base 2, 8, 10 or 16. */
function fmtInteger(st, v, base, verb) {
  const negative = v < 0n;
  const u = negative ? -v : v;
  let prec = 0;
  if (st.precPresent) {
    prec = st.prec;
    if (prec === 0 && u === 0n) return ' '.repeat(st.wid);
  } else if (st.zero && !st.minus && st.widPresent) {
    prec = st.wid - (negative || st.plus || st.space ? 1 : 0);
  }
  let digits = u.toString(base);
  if (verb === 'X') digits = digits.toUpperCase();
  if (digits.length < prec) digits = '0'.repeat(prec - digits.length) + digits;
  digits = intPrefix(st, base, verb, digits) + digits;
  const sign = negative ? '-' : st.plus ? '+' : st.space ? ' ' : '';
  return padSpaces(st, sign + digits);
}

/** The sharp base prefix (0b, 0, 0x) and verb O's 0o, in fmtInteger's order. */
function intPrefix(st, base, verb, digits) {
  let prefix = '';
  if (st.sharp) {
    if (base === 2) prefix = '0b';
    else if (base === 8 && digits[0] !== '0') prefix = '0';
    else if (base === 16) prefix = verb === 'X' ? '0X' : '0x';
  }
  if (verb === 'O') prefix = '0o' + prefix;
  return prefix;
}

function uint64Of(v) {
  return v < 0n ? v + 2n ** 64n : v;
}

function runeOf(v) {
  const u = uint64Of(v);
  if (u > 0x10ffffn) return 0xfffd;
  const r = Number(u);
  return r >= 0xd800 && r <= 0xdfff ? 0xfffd : r;
}

function fmtUnicode(st, v) {
  const u = uint64Of(v);
  const prec = st.precPresent && st.prec > 4 ? st.prec : 4;
  let out = 'U+' + u.toString(16).toUpperCase().padStart(prec, '0');
  if (st.sharp && u <= 0x10ffffn && isPrint(Number(u))) out += " '" + String.fromCodePoint(Number(u)) + "'";
  return padSpaces(st, out);
}

/** The integer verbs; returns null for a verb fmtInteger refuses (the caller makes a badVerb). */
export function fmtIntVerb(st, v, verb) {
  switch (verb) {
    case 'v':
    case 'd':
      return fmtInteger(st, v, 10, verb);
    case 'b':
      return fmtInteger(st, v, 2, verb);
    case 'o':
    case 'O':
      return fmtInteger(st, v, 8, verb);
    case 'x':
    case 'X':
      return fmtInteger(st, v, 16, verb);
    case 'c':
      return padString(st, String.fromCodePoint(runeOf(v)));
    case 'q':
      return padString(st, quoteRuneGo(runeOf(v), st.plus));
    case 'U':
      return fmtUnicode(st, v);
    default:
      return null;
  }
}

function fmtS(st, s) {
  return padString(st, st.precPresent ? truncateRunes(s, st.prec) : s);
}

function fmtQ(st, s, sharp) {
  const t = st.precPresent ? truncateRunes(s, st.prec) : s;
  if (sharp && canBackquote(t)) return padString(st, '`' + t + '`');
  return padString(st, quoteGo(t, st.plus));
}

function fmtSx(st, s, upper) {
  const bytes = utf8Bytes(s);
  const length = st.precPresent && st.prec < bytes.length ? st.prec : bytes.length;
  if (length === 0) return st.widPresent ? padString(st, '') : '';
  const width = sxWidth(st, length);
  const hex = upper ? '0123456789ABCDEF' : '0123456789abcdef';
  const lead = '0' + (upper ? 'X' : 'x');
  let out = st.sharp ? lead : '';
  for (let i = 0; i < length; i++) {
    if (st.space && i > 0) out += ' ' + (st.sharp ? lead : '');
    out += hex[bytes[i] >> 4] + hex[bytes[i] & 15];
  }
  if (st.widPresent && st.wid > width) {
    const pad = (st.zero && !st.minus ? '0' : ' ').repeat(st.wid - width);
    out = st.minus ? out + pad : pad + out;
  }
  return out;
}

/** The encoded width fmtSbx computes from the sharp and space flags. */
function sxWidth(st, length) {
  let width = 2 * length;
  if (st.space) width = (st.sharp ? width * 2 : width) + length - 1;
  else if (st.sharp) width += 2;
  return width;
}

/** The string verbs; returns null for a refused verb. */
export function fmtStringVerb(st, s, verb) {
  switch (verb) {
    case 'v':
      return st.sharpV ? fmtQ(st, s, false) : fmtS(st, s);
    case 's':
      return fmtS(st, s);
    case 'x':
      return fmtSx(st, s, false);
    case 'X':
      return fmtSx(st, s, true);
    case 'q':
      return fmtQ(st, s, st.sharp);
    default:
      return null;
  }
}

/** math/big Int.Format; returns null for a refused verb (its message names big.Int, not *big.Int). */
export function fmtBigVerb(st, v, verb) {
  const bases = { b: 2, o: 8, O: 8, d: 10, s: 10, v: 10, x: 16, X: 16 };
  const base = bases[verb];
  if (base === undefined) return null;
  const sign = v < 0n ? '-' : st.plus || st.plusV ? '+' : st.space ? ' ' : '';
  const prefix = bigPrefix(st, verb);
  let digits = (v < 0n ? -v : v).toString(base);
  if (verb === 'X') digits = digits.toUpperCase();
  const pad = bigPadding(st, sign, prefix, digits);
  if (pad === null) return '';
  return ' '.repeat(pad.left) + sign + prefix + '0'.repeat(pad.zeros) + digits + ' '.repeat(pad.right);
}

function bigPrefix(st, verb) {
  if (verb === 'O') return '0o';
  if (!(st.sharp || st.sharpV)) return '';
  if (verb === 'b') return '0b';
  if (verb === 'o') return '0';
  if (verb === 'x') return '0x';
  if (verb === 'X') return '0X';
  return '';
}

/** big.Int's three paddings; null when zero at zero precision prints nothing at all. */
function bigPadding(st, sign, prefix, digits) {
  let zeros = 0;
  if (st.precPresent) {
    if (digits.length < st.prec) zeros = st.prec - digits.length;
    else if (digits === '0' && st.prec === 0) return null;
  }
  let left = 0;
  let right = 0;
  const length = sign.length + prefix.length + zeros + digits.length;
  if (st.widPresent && length < st.wid) {
    const d = st.wid - length;
    if (st.minus) right = d;
    else if (st.zero && !st.precPresent) zeros = d;
    else left = d;
  }
  return { left, zeros, right };
}

function sharpFloat(st, verb, prec, sign, rest) {
  let digits = 0;
  if (verb === 'v' || verb === 'g' || verb === 'G' || verb === 'x') digits = prec === -1 ? 6 : prec;
  let num = sign + rest;
  let tail = '';
  let hasPoint = false;
  let sawNonzero = false;
  for (let i = 1; i < num.length; i++) {
    const c = num[i];
    if (c === '.') {
      hasPoint = true;
    } else if (c === 'p' || c === 'P' || ((c === 'e' || c === 'E') && verb !== 'x' && verb !== 'X')) {
      tail = num.slice(i);
      num = num.slice(0, i);
      break;
    } else {
      if (c !== '0') sawNonzero = true;
      if (sawNonzero) digits--;
    }
  }
  if (!hasPoint) {
    if (num.length === 2 && num[1] === '0') digits--;
    num += '.';
  }
  if (digits > 0) num += '0'.repeat(digits);
  return num + tail;
}

/** The strconv verb and default precision fmtFloat assigns a float verb, or null. */
function floatVerbOf(verb) {
  if (verb === 'v') return { v: 'g', defPrec: -1 };
  if (verb === 'F') return { v: 'f', defPrec: 6 };
  if (verb === 'b' || verb === 'g' || verb === 'G' || verb === 'x' || verb === 'X') return { v: verb, defPrec: -1 };
  if (verb === 'f' || verb === 'e' || verb === 'E') return { v: verb, defPrec: 6 };
  return null;
}

/** Splits strconv's number into its sign character and the rest, space flag applied. */
function floatSign(st, num) {
  let sign = '+';
  let rest = num;
  if (num[0] === '-' || num[0] === '+') {
    sign = num[0];
    rest = num.slice(1);
  }
  if (st.space && sign === '+' && !st.plus) sign = ' ';
  return { sign, rest };
}

/** fmt fmtFloat: sign, sharp and padding around strconv's digits; null for a refused verb. */
export function fmtFloatVerb(st, f, verb) {
  const fv = floatVerbOf(verb);
  if (fv === null) return null;
  const prec = st.precPresent ? st.prec : fv.defPrec;
  const { sign, rest } = floatSign(st, formatFloat(f, fv.v, prec));
  if (rest[0] === 'I' || rest[0] === 'N') {
    if (rest[0] === 'N' && !st.space && !st.plus) return padSpaces(st, rest);
    return padSpaces(st, sign + rest);
  }
  let full = sign + rest;
  if (st.sharp && fv.v !== 'b') full = sharpFloat(st, fv.v, prec, sign, rest);
  if (st.plus || full[0] !== '+') {
    if (st.zero && !st.minus && st.widPresent && st.wid > full.length) {
      return full[0] + '0'.repeat(st.wid - full.length) + full.slice(1);
    }
    return padString(st, full);
  }
  return padString(st, full.slice(1));
}
