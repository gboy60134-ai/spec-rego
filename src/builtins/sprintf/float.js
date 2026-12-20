// Go strconv.AppendFloat (ftoa.go) for float64: the exact decimal expansion of the binary
// value rounded half-even at the requested digits, or the shortest round-trip digits (which
// JavaScript's Number-to-string also produces). A digit set is {d, dp}: the significant
// digits as a string with no leading or trailing zeros (empty for zero) and the decimal
// point position, so the value is 0.d × 10^dp.

/** Decomposes x > 0 into M × 2^(e-52) with M a 53-bit integer (frexp by exact halving). */
function frexp(x) {
  let m = x;
  let e = 0;
  while (m >= 2) {
    m /= 2;
    e++;
  }
  while (m < 1) {
    m *= 2;
    e--;
  }
  return { mant: BigInt(m * 2 ** 52), exp: e };
}

function exactDigits(x) {
  if (x === 0) return { d: '', dp: 0 };
  const { mant, exp } = frexp(x);
  const exp2 = exp - 52;
  let d;
  let dp;
  if (exp2 >= 0) {
    d = (mant << BigInt(exp2)).toString();
    dp = d.length;
  } else {
    d = (mant * 5n ** BigInt(-exp2)).toString();
    dp = d.length + exp2;
  }
  return { d: d.replace(/0+$/, ''), dp };
}

function shortestDigits(x) {
  if (x === 0) return { d: '', dp: 0 };
  const s = x.toString();
  const eAt = s.indexOf('e');
  let digits;
  let dp;
  if (eAt >= 0) {
    digits = s.slice(0, eAt).replace('.', '');
    dp = Number(s.slice(eAt + 1)) + 1;
  } else {
    const dot = s.indexOf('.');
    const intPart = dot >= 0 ? s.slice(0, dot) : s;
    digits = intPart + (dot >= 0 ? s.slice(dot + 1) : '');
    dp = intPart.length;
  }
  while (digits.startsWith('0')) {
    digits = digits.slice(1);
    dp--;
  }
  return { d: digits.replace(/0+$/, ''), dp };
}

/** Rounds the digit set to nd significant digits, half-even on the exact tail (decimal.Round). */
function roundDigits(digs, nd) {
  const { d, dp } = digs;
  if (nd < 0 || nd >= d.length) return digs;
  const first = d[nd];
  const up = first === '5' && nd + 1 === d.length ? nd > 0 && (d.charCodeAt(nd - 1) - 48) % 2 === 1 : first >= '5';
  if (!up) return { d: d.slice(0, nd).replace(/0+$/, ''), dp };
  for (let i = nd - 1; i >= 0; i--) {
    if (d[i] < '9') return { d: d.slice(0, i) + String.fromCharCode(d.charCodeAt(i) + 1), dp };
  }
  return { d: '1', dp: dp + 1 };
}

function fmtE(digs, neg, prec, eChar) {
  const { d, dp } = digs;
  let out = neg ? '-' : '';
  out += d.length === 0 ? '0' : d[0];
  if (prec > 0) {
    out += '.';
    for (let i = 1; i <= prec; i++) out += i < d.length ? d[i] : '0';
  }
  let exp = d.length === 0 ? 0 : dp - 1;
  out += eChar + (exp < 0 ? '-' : '+');
  exp = Math.abs(exp);
  out += exp < 10 ? '0' + exp : String(exp);
  return out;
}

function fmtF(digs, neg, prec) {
  const { d, dp } = digs;
  let out = neg ? '-' : '';
  if (dp > 0) {
    out += d.slice(0, Math.min(d.length, dp)).padEnd(dp, '0');
  } else {
    out += '0';
  }
  if (prec > 0) {
    out += '.';
    for (let i = 0; i < prec; i++) {
      const j = dp + i;
      out += j >= 0 && j < d.length ? d[j] : '0';
    }
  }
  return out;
}

function formatDigits(shortest, neg, digs, prec, verb) {
  if (verb === 'e' || verb === 'E') return fmtE(digs, neg, prec, verb);
  if (verb === 'f') return fmtF(digs, neg, prec);
  const nd = digs.d.length;
  let eprec = prec;
  if (eprec > nd && nd >= digs.dp) eprec = nd;
  if (shortest) eprec = 6;
  const exp = digs.dp - 1;
  if (exp < -4 || exp >= eprec) {
    return fmtE(digs, neg, Math.min(prec, nd) - 1, verb === 'g' ? 'e' : 'E');
  }
  const fprec = prec > digs.dp ? nd : prec;
  return fmtF(digs, neg, Math.max(fprec - digs.dp, 0));
}

function fmtB(x, neg) {
  let mant;
  let exp;
  if (x === 0) {
    mant = 0n;
    exp = -1074;
  } else if (x >= 2 ** -1022) {
    const f = frexp(x);
    mant = f.mant;
    exp = f.exp - 52;
  } else {
    const f = frexp(x);
    mant = f.mant >> BigInt(-(f.exp + 1022));
    exp = -1074;
  }
  return (neg ? '-' : '') + mant.toString() + 'p' + (exp >= 0 ? '+' : '') + exp;
}

function fmtX(x, prec, upper, neg) {
  let mant;
  let exp;
  if (x === 0) {
    mant = 0n;
    exp = 0;
  } else if (x >= 2 ** -1022) {
    const f = frexp(x);
    mant = f.mant << 8n;
    exp = f.exp;
  } else {
    const f = frexp(x);
    mant = (f.mant >> BigInt(-(f.exp + 1022))) << 8n;
    exp = -1022;
    while (mant !== 0n && (mant >> 60n) === 0n) {
      mant <<= 1n;
      exp--;
    }
  }
  if (prec >= 0 && prec < 15) {
    const shift = BigInt(prec * 4);
    const extra = (mant << shift) & ((1n << 60n) - 1n);
    mant >>= 60n - shift;
    if ((extra | (mant & 1n)) > 1n << 59n) mant++;
    mant <<= 60n - shift;
    if ((mant & (1n << 61n)) !== 0n) {
      mant >>= 1n;
      exp++;
    }
  }
  const hex = upper ? '0123456789ABCDEF' : '0123456789abcdef';
  let out = (neg ? '-' : '') + '0' + (upper ? 'X' : 'x') + ((mant >> 60n) & 1n).toString();
  mant = (mant << 4n) & ((1n << 64n) - 1n);
  if (prec < 0 && mant !== 0n) {
    out += '.';
    while (mant !== 0n) {
      out += hex[Number((mant >> 60n) & 15n)];
      mant = (mant << 4n) & ((1n << 64n) - 1n);
    }
  } else if (prec > 0) {
    out += '.';
    for (let i = 0; i < prec; i++) {
      out += hex[Number((mant >> 60n) & 15n)];
      mant = (mant << 4n) & ((1n << 64n) - 1n);
    }
  }
  out += (upper ? 'P' : 'p') + (exp < 0 ? '-' : '+') + String(Math.abs(exp)).padStart(2, '0');
  return out;
}

/** strconv.AppendFloat for float64: verb 'e', 'E', 'f', 'g', 'G', 'b', 'x' or 'X'. */
export function formatFloat(f, verb, prec) {
  if (Number.isNaN(f)) return 'NaN';
  if (f === Infinity) return '+Inf';
  if (f === -Infinity) return '-Inf';
  const neg = f < 0 || Object.is(f, -0);
  const x = Math.abs(f);
  if (verb === 'b') return fmtB(x, neg);
  if (verb === 'x' || verb === 'X') return fmtX(x, prec, verb === 'X', neg);
  const shortest = prec < 0;
  let digs;
  let p = prec;
  if (shortest) {
    digs = shortestDigits(x);
    if (verb === 'e' || verb === 'E') p = Math.max(digs.d.length - 1, 0);
    else if (verb === 'f') p = Math.max(digs.d.length - digs.dp, 0);
    else p = digs.d.length;
  } else {
    digs = exactDigits(x);
    if (verb === 'e' || verb === 'E') digs = roundDigits(digs, p + 1);
    else if (verb === 'f') digs = roundDigits(digs, digs.dp + p);
    else {
      if (p === 0) p = 1;
      digs = roundDigits(digs, p);
    }
  }
  return formatDigits(shortest, neg, digs, p, verb);
}
