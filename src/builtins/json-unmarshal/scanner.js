// Go's encoding/json scanner over UTF-8 bytes (L067-json-unmarshal): the state machine that
// validates one JSON value and words its SyntaxErrors, with Go's 10000 nesting cap. scanValue
// answers the error message or null, recording the first value's end byte and its number texts.

const MAX_DEPTH = 10000;
import { isDigit, isHex, isSpace, quoteChar, utf8Decode } from './bytes.js';

export class Scanner {
  constructor(bytes) {
    this.bytes = bytes;
    this.i = 0;
    this.state = 'beginValue';
    this.stack = [];
    this.error = null;
    this.numbers = [];
    this.numberStart = -1;
    this.endByte = -1;
    this.literal = null;
    this.literalAt = 0;
  }

  fail(c, context) {
    this.error = `invalid character ${quoteChar(c)} ${context}`;
    return false;
  }

  // A value has ended: the next byte is read against the enclosing context.
  valueEnded() {
    const top = this.stack[this.stack.length - 1];
    if (top === undefined) this.state = 'afterTop';
    else if (top === 'key') this.state = 'colon';
    else this.state = 'afterValue';
  }

  push(kind, c) {
    this.stack.push(kind);
    if (this.stack.length > MAX_DEPTH) return this.fail(c, 'exceeded max depth');
    return true;
  }

  beginValueByte(c) {
    if (isSpace(c)) return true;
    if (c === 0x7b) {
      if (!this.push('key', c)) return false;
      this.state = 'beginKeyOrEmpty';
      return true;
    }
    if (c === 0x5b) {
      if (!this.push('array', c)) return false;
      this.state = 'beginValueOrEmpty';
      return true;
    }
    if (c === 0x22) {
      this.state = 'inString';
      return true;
    }
    if (c === 0x2d) {
      this.numberStart = this.i;
      this.state = 'neg';
      return true;
    }
    if (c === 0x30) {
      this.numberStart = this.i;
      this.state = 'zero';
      return true;
    }
    if (c >= 0x31 && c <= 0x39) {
      this.numberStart = this.i;
      this.state = 'one';
      return true;
    }
    if (c === 0x74) {
      this.literal = 'true';
      this.literalAt = 1;
      this.state = 'literal';
      return true;
    }
    if (c === 0x66) {
      this.literal = 'false';
      this.literalAt = 1;
      this.state = 'literal';
      return true;
    }
    if (c === 0x6e) {
      this.literal = 'null';
      this.literalAt = 1;
      this.state = 'literal';
      return true;
    }
    return this.fail(c, 'looking for beginning of value');
  }

  afterValueByte(c) {
    if (isSpace(c)) return true;
    const top = this.stack[this.stack.length - 1];
    if (top === 'value') {
      if (c === 0x2c) {
        this.stack[this.stack.length - 1] = 'key';
        this.state = 'beginKey';
        return true;
      }
      if (c === 0x7d) return this.closeByte();
      return this.fail(c, 'after object key:value pair');
    }
    if (c === 0x2c) {
      this.state = 'beginValue';
      return true;
    }
    if (c === 0x5d) return this.closeByte();
    return this.fail(c, 'after array element');
  }

  numberTail(c) {
    const st = this.state;
    if (isDigit(c)) {
      if (st === 'zero') return this.fail(c, 'in numeric literal');
      return true;
    }
    if (c === 0x2e && (st === 'zero' || st === 'one')) {
      this.state = 'dot';
      return true;
    }
    if ((c === 0x65 || c === 0x45) && st !== 'exp0') {
      this.state = 'exp';
      return true;
    }
    this.numbers.push(utf8Decode(this.bytes.slice(this.numberStart, this.i)));
    this.valueEnded();
    if (this.state === 'afterTop') {
      this.endByte = this.i;
      return 'done';
    }
    return this.afterValueByte(c);
  }

  numberByte(c) {
    const st = this.state;
    if (st === 'zero' || st === 'one' || st === 'dot0' || st === 'exp0') return this.numberTail(c);
    if (st === 'neg') {
      if (c === 0x30) this.state = 'zero';
      else if (c >= 0x31 && c <= 0x39) this.state = 'one';
      else return this.fail(c, 'in numeric literal');
      return true;
    }
    if (st === 'dot') {
      if (!isDigit(c)) return this.fail(c, 'after decimal point in numeric literal');
      this.state = 'dot0';
      return true;
    }
    if (st === 'exp' && (c === 0x2b || c === 0x2d)) {
      this.state = 'expSign';
      return true;
    }
    if (!isDigit(c)) return this.fail(c, 'in exponent of numeric literal');
    this.state = 'exp0';
    return true;
  }

  stringByte(c) {
    if (this.state === 'inString') {
      if (c === 0x22) {
        this.valueEnded();
        if (this.state === 'afterTop') this.endByte = this.i + 1;
        return true;
      }
      if (c === 0x5c) {
        this.state = 'esc';
        return true;
      }
      if (c < 0x20) return this.fail(c, 'in string literal');
      return true;
    }
    if (this.state === 'esc') {
      if (c === 0x75) {
        this.state = 'escU';
        this.literalAt = 0;
        return true;
      }
      if ([0x22, 0x5c, 0x2f, 0x62, 0x66, 0x6e, 0x72, 0x74].includes(c)) {
        this.state = 'inString';
        return true;
      }
      return this.fail(c, 'in string escape code');
    }
    if (!isHex(c)) return this.fail(c, 'in \\u hexadecimal character escape');
    this.literalAt++;
    if (this.literalAt === 4) this.state = 'inString';
    return true;
  }

  closeByte() {
    this.stack.pop();
    this.valueEnded();
    if (this.state === 'afterTop') this.endByte = this.i + 1;
    return true;
  }

  beginKeyByte(c, orEmpty) {
    if (isSpace(c)) return true;
    if (orEmpty && c === 0x7d) return this.closeByte();
    if (c === 0x22) {
      this.state = 'inString';
      return true;
    }
    return this.fail(c, 'looking for beginning of object key string');
  }

  stepBegin(c) {
    switch (this.state) {
      case 'beginValue':
        return this.beginValueByte(c);
      case 'beginValueOrEmpty':
        if (isSpace(c)) return true;
        if (c === 0x5d) return this.closeByte();
        return this.beginValueByte(c);
      case 'beginKeyOrEmpty':
        return this.beginKeyByte(c, true);
      case 'beginKey':
        return this.beginKeyByte(c, false);
      default: // colon
        if (isSpace(c)) return true;
        if (c === 0x3a) {
          this.stack[this.stack.length - 1] = 'value';
          this.state = 'beginValue';
          return true;
        }
        return this.fail(c, 'after object key');
    }
  }

  literalByte(c) {
    const want = this.literal.charCodeAt(this.literalAt);
    if (c !== want) return this.fail(c, `in literal ${this.literal} (expecting '${this.literal[this.literalAt]}')`);
    this.literalAt++;
    if (this.literalAt === this.literal.length) {
      this.valueEnded();
      if (this.state === 'afterTop') this.endByte = this.i + 1;
    }
    return true;
  }

  step(c) {
    switch (this.state) {
      case 'beginValue':
      case 'beginValueOrEmpty':
      case 'beginKeyOrEmpty':
      case 'beginKey':
      case 'colon':
        return this.stepBegin(c);
      case 'afterValue':
        return this.afterValueByte(c);
      case 'afterTop':
        if (isSpace(c)) return true;
        return this.fail(c, 'after top-level value');
      case 'inString':
      case 'esc':
      case 'escU':
        return this.stringByte(c);
      case 'literal':
        return this.literalByte(c);
      default:
        return this.numberByte(c);
    }
  }

  // Scans the first value. Returns its SyntaxError message, or null with endByte set.
  scanValue() {
    for (this.i = 0; this.i < this.bytes.length; this.i++) {
      const r = this.step(this.bytes[this.i]);
      if (r === false) return this.error;
      if (r === 'done' || this.endByte >= 0) return null;
    }
    if (this.state === 'afterTop') return null;
    if (['zero', 'one', 'dot0', 'exp0'].includes(this.state)) {
      this.numbers.push(utf8Decode(this.bytes.slice(this.numberStart, this.i)));
      if (this.stack.length === 0) {
        this.endByte = this.i;
        return null;
      }
    }
    return 'unexpected end of JSON input';
  }
}

