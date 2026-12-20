// L061-sprintf: sprintf (OPA topdown/strings.go over Go fmt.Sprintf). Arguments convert as
// OPA converts them: a float-text number to float64 (a range error leaves the text a string),
// an integer to int64 or *big.Int, a string as it stands, and every other value to its Rego
// text. The format walk follows Go's doPrintf: flags, explicit [n] indices, width and
// precision (each possibly a * argument), then one verb; bad verbs, missing and extra
// arguments print Go's %! forms.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { textOf } from '../core/text.js';
import { isNumber, isString } from '../core/value.js';
import { fmtBigVerb, fmtFloatVerb, fmtIntVerb, fmtStringVerb, freshState, padString } from './sprintf/format.js';

const TYPE_NAMES = { int: 'int64', big: '*big.Int', float: 'float64', string: 'string' };

/** OPA util.Atoi64: optional sign, at most 19 chars after it, one dot allowed with only zeros after. */
function atoi64(s) {
  let rest = s;
  let negative = false;
  if (rest.startsWith('-')) {
    negative = true;
    rest = rest.slice(1);
  }
  if (rest.length === 0 || rest.length > 19) return null;
  let pastDot = false;
  let digits = '';
  for (const ch of rest) {
    if (ch === '.') {
      if (pastDot) return null;
      pastDot = true;
    } else if (ch < '0' || ch > '9') {
      return null;
    } else if (pastDot) {
      if (ch !== '0') return null;
    } else {
      digits += ch;
    }
  }
  if (digits === '') return null;
  const value = BigInt(digits);
  if (value > (negative ? 9223372036854775808n : 9223372036854775807n)) return null;
  return negative ? -value : value;
}

function convertArg(v) {
  if (isNumber(v)) {
    const t = v.text;
    if (/[.eE]/.test(t)) {
      const f = Number(t);
      const inRange = Number.isFinite(f) && !(f === 0 && /[1-9]/.test(t));
      return inRange ? { kind: 'float', v: f } : { kind: 'string', v: t };
    }
    const i = atoi64(t);
    return i !== null ? { kind: 'int', v: i } : { kind: 'big', v: BigInt(t) };
  }
  if (isString(v)) return { kind: 'string', v };
  return { kind: 'string', v: textOf(v) };
}

function badVerb(st, arg, verb) {
  return '%!' + verb + '(' + TYPE_NAMES[arg.kind] + '=' + printArg(st, arg, 'v') + ')';
}

function printArg(st, arg, verb) {
  if (verb === 'T') return padString(st, TYPE_NAMES[arg.kind]);
  if (verb === 'p') {
    // A *big.Int prints its address, which no case can pin down; other kinds refuse the verb.
    if (arg.kind !== 'big') return badVerb(st, arg, verb);
    const hexState = { ...st, sharp: true };
    return fmtIntVerb(hexState, 0n, 'x');
  }
  if (arg.kind === 'big') {
    if (verb === 'w') return badVerb(st, arg, verb);
    const out = fmtBigVerb(st, arg.v, verb);
    return out === null ? '%!' + verb + '(big.Int=' + arg.v.toString() + ')' : out;
  }
  let out;
  if (arg.kind === 'int') out = fmtIntVerb(st, arg.v, verb);
  else if (arg.kind === 'float') out = fmtFloatVerb(st, arg.v, verb);
  else out = fmtStringVerb(st, arg.v, verb);
  return out === null ? badVerb(st, arg, verb) : out;
}

function tooLarge(x) {
  return x > 1000000 || x < -1000000;
}

/** Go parsenum: an ASCII number, or (0, false, end) when absent or overflowing. */
function parsenum(s, i) {
  let num = 0;
  let isnum = false;
  while (i < s.length && s[i] >= '0' && s[i] <= '9') {
    if (tooLarge(num)) return { num: 0, isnum: false, newi: s.length };
    num = num * 10 + (s.charCodeAt(i) - 48);
    isnum = true;
    i++;
  }
  return { num, isnum, newi: i };
}

/** Go parseArgNumber on a string starting at '[': the 0-based index, bytes used, and success. */
function parseArgNumber(s) {
  if (s.length < 3) return { index: 0, wid: 1, ok: false };
  for (let i = 1; i < s.length; i++) {
    if (s[i] === ']') {
      const p = parsenum(s.slice(0, i), 1);
      if (!p.isnum || p.newi !== i) return { index: 0, wid: i + 1, ok: false };
      return { index: p.num - 1, wid: i + 1, ok: true };
    }
  }
  return { index: 0, wid: 1, ok: false };
}

function intFromArg(args, argNum) {
  if (argNum >= args.length) return { num: 0, isInt: false, newArgNum: argNum };
  const a = args[argNum];
  const ok = a.kind === 'int' && a.v >= -1000000n && a.v <= 1000000n;
  return { num: ok ? Number(a.v) : 0, isInt: ok, newArgNum: argNum + 1 };
}

/** Go argNumber: an explicit [n] at ctx.i, setting reordered and goodArgNum as Go does. */
function argNumber(ctx) {
  const { format } = ctx;
  if (format[ctx.i] !== '[') return false;
  ctx.reordered = true;
  const p = parseArgNumber(format.slice(ctx.i));
  ctx.i += p.wid;
  if (p.ok && p.index >= 0 && p.index < ctx.args.length) {
    ctx.argNum = p.index;
    return true;
  }
  ctx.goodArgNum = false;
  return p.ok;
}

function parseFlags(ctx, st) {
  const { format } = ctx;
  for (; ctx.i < format.length; ctx.i++) {
    const c = format[ctx.i];
    if (c === '#') st.sharp = true;
    else if (c === '0') st.zero = true;
    else if (c === '+') st.plus = true;
    else if (c === '-') st.minus = true;
    else if (c === ' ') st.space = true;
    else break;
  }
}

/** The width of a directive: a * argument or a number; answers whether an index stood before it. */
function parseWidth(ctx, st, afterIndex) {
  const { format } = ctx;
  if (ctx.i < format.length && format[ctx.i] === '*') {
    ctx.i++;
    const w = intFromArg(ctx.args, ctx.argNum);
    st.wid = w.num;
    st.widPresent = w.isInt;
    ctx.argNum = w.newArgNum;
    if (!st.widPresent) ctx.out += '%!(BADWIDTH)';
    if (st.wid < 0) {
      st.wid = -st.wid;
      st.minus = true;
      st.zero = false;
    }
    return false;
  }
  const p = parsenum(format, ctx.i);
  st.wid = p.num;
  st.widPresent = p.isnum;
  ctx.i = p.newi;
  if (afterIndex && st.widPresent) ctx.goodArgNum = false;
  return afterIndex;
}

/** The precision of a directive, when a dot stands; answers the afterIndex state. */
function parsePrecision(ctx, st, afterIndex) {
  const { format } = ctx;
  if (!(ctx.i + 1 < format.length && format[ctx.i] === '.')) return afterIndex;
  ctx.i++;
  if (afterIndex) ctx.goodArgNum = false;
  let after = argNumber(ctx);
  if (ctx.i < format.length && format[ctx.i] === '*') {
    ctx.i++;
    const pr = intFromArg(ctx.args, ctx.argNum);
    st.prec = pr.num;
    st.precPresent = pr.isInt;
    ctx.argNum = pr.newArgNum;
    if (st.prec < 0) {
      st.prec = 0;
      st.precPresent = false;
    }
    if (!st.precPresent) ctx.out += '%!(BADPREC)';
    after = false;
  } else {
    const p = parsenum(format, ctx.i);
    st.prec = p.num;
    st.precPresent = p.isnum;
    ctx.i = p.newi;
    if (!st.precPresent) {
      st.prec = 0;
      st.precPresent = true;
    }
  }
  return after;
}

/** One directive after its '%': flags, indices, width, precision, then the verb. */
function doDirective(ctx) {
  const { format } = ctx;
  const st = freshState();
  ctx.goodArgNum = true;
  parseFlags(ctx, st);
  let afterIndex = argNumber(ctx);
  afterIndex = parseWidth(ctx, st, afterIndex);
  afterIndex = parsePrecision(ctx, st, afterIndex);
  if (!afterIndex) argNumber(ctx);
  if (ctx.i >= format.length) {
    ctx.out += '%!(NOVERB)';
    return false;
  }
  const verb = String.fromCodePoint(format.codePointAt(ctx.i));
  ctx.i += verb.length;
  if (verb === '%') {
    ctx.out += '%';
  } else if (!ctx.goodArgNum) {
    ctx.out += '%!' + verb + '(BADINDEX)';
  } else if (ctx.argNum >= ctx.args.length) {
    ctx.out += '%!' + verb + '(MISSING)';
  } else {
    if (verb === 'v' || verb === 'w') {
      st.sharpV = st.sharp;
      st.sharp = false;
      st.plusV = st.plus;
      st.plus = false;
    }
    ctx.out += printArg(st, ctx.args[ctx.argNum], verb);
    ctx.argNum++;
  }
  return true;
}

function doPrintf(format, args) {
  const ctx = { format, args, out: '', argNum: 0, reordered: false, goodArgNum: true, i: 0 };
  while (ctx.i < format.length) {
    const lasti = ctx.i;
    while (ctx.i < format.length && format[ctx.i] !== '%') ctx.i++;
    ctx.out += format.slice(lasti, ctx.i);
    if (ctx.i >= format.length) break;
    ctx.i++;
    if (!doDirective(ctx)) break;
  }
  if (!ctx.reordered && ctx.argNum < args.length) {
    ctx.out += '%!(EXTRA ';
    for (let k = ctx.argNum; k < args.length; k++) {
      if (k > ctx.argNum) ctx.out += ', ';
      ctx.out += TYPE_NAMES[args[k].kind] + '=' + printArg(freshState(), args[k], 'v');
    }
    ctx.out += ')';
  }
  return ctx.out;
}

function sprintf([format, args]) {
  operandOf('sprintf', 1, format, 'string');
  operandOf('sprintf', 2, args, 'array');
  return doPrintf(format, args.map(convertArg));
}

defineBuiltin('sprintf', { fn: sprintf });
