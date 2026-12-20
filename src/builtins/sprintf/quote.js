// Go strconv quoting for sprintf's %q, %#v and %U: IsPrint by Unicode category, Quote and
// QuoteRune escapes, CanBackquote, and UTF-8 encoding for %x of a string.

const PRINTABLE = /[\p{L}\p{M}\p{N}\p{P}\p{S}]/u;

/** Go unicode.IsPrint: letters, marks, numbers, punctuation, symbols and the ASCII space. */
export function isPrint(cp) {
  return cp === 0x20 || PRINTABLE.test(String.fromCodePoint(cp));
}

const ESCAPES = { 7: '\\a', 8: '\\b', 12: '\\f', 10: '\\n', 13: '\\r', 9: '\\t', 11: '\\v' };

function escapeRune(cp, quote, ascii) {
  if (cp === quote || cp === 0x5c) return '\\' + String.fromCodePoint(cp);
  if (isPrint(cp) && (!ascii || cp < 0x80)) return String.fromCodePoint(cp);
  if (ESCAPES[cp] !== undefined) return ESCAPES[cp];
  if (cp < 0x80) return '\\x' + cp.toString(16).padStart(2, '0');
  if (cp < 0x10000) return '\\u' + cp.toString(16).padStart(4, '0');
  return '\\U' + cp.toString(16).padStart(8, '0');
}

/** strconv.Quote (or QuoteToASCII when ascii): a double-quoted Go string constant. */
export function quoteGo(s, ascii) {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    out += cp >= 0xd800 && cp <= 0xdfff ? '�' : escapeRune(cp, 0x22, ascii);
  }
  return out + '"';
}

/** strconv.QuoteRune (or QuoteRuneToASCII when ascii). */
export function quoteRuneGo(cp, ascii) {
  return "'" + escapeRune(cp, 0x27, ascii) + "'";
}

/** strconv.CanBackquote: no backquote, carriage return or control character but tab. */
export function canBackquote(s) {
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp === 0x60 || cp === 0x0d) return false;
    if (cp < 0x20 && cp !== 0x09) return false;
    if (cp >= 0xd800 && cp <= 0xdfff) return false;
  }
  return true;
}

/** The string's UTF-8 bytes (a lone surrogate reads as U+FFFD, as Go's decoder leaves it). */
export function utf8Bytes(s) {
  const bytes = [];
  for (const ch of s) {
    let cp = ch.codePointAt(0);
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return bytes;
}
