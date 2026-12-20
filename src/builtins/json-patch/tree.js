// The edit tree behind json.patch (OPA internal/edittree): each node keeps its base value,
// which error messages quote, plus child edits. render answers the effective value (or NIL
// for a deleted document), unfold materializes the node at a path, and insert/deleteKey
// change one step of it.

import { builtinError } from '../../core/operands.js';
import { textOf } from '../../core/text.js';
import { arrayOf, equal, isArray, isNumber, isObject, isSet, isString, keyOf, objectOf, setOf } from '../../core/value.js';

const NAME = 'json.patch';
export const DELETED = Symbol('deleted');
export const NIL = Symbol('nil');

export function fail(message) {
  throw builtinError(NAME, message);
}

function isComposite(v) {
  return isArray(v) || isObject(v) || isSet(v);
}

function goType(v) {
  if (v === null) return 'ast.Null';
  if (typeof v === 'boolean') return 'ast.Boolean';
  if (isNumber(v)) return 'ast.Number';
  if (isString(v)) return 'ast.String';
  if (isArray(v)) return '*ast.Array';
  if (isObject(v)) return 'ast.Object';
  return 'ast.Set';
}

/** OPA util.Atoi64: optional sign, at most 19 chars after it, one dot allowed with only zeros after. */
function atoi64(s) {
  // util.Atoi64 as a two-state scan: whole digits, then a dot and only zeros.
  let state = 'whole';
  let digits = '';
  let i = 0;
  let negative = false;
  if (s[0] === '-') {
    negative = true;
    i = 1;
  }
  if (s.length - i === 0 || s.length - i > 19) return null;
  for (; i < s.length; i++) {
    const c = s[i];
    switch (state) {
      case 'whole':
        if (c === '.') state = 'frac';
        else if (c >= '0' && c <= '9') digits += c;
        else return null;
        break;
      default:
        if (c !== '0') return null;
    }
  }
  if (digits === '') return null;
  const value = BigInt(digits);
  if (value > (negative ? 9223372036854775808n : 9223372036854775807n)) return null;
  return Number(negative ? -value : value);
}

/** OPA edittree toIndex: a number or numeric string ("-" appends) as an array index. */
function toIndex(length, seg) {
  if (isNumber(seg)) {
    const idx = atoi64(seg.text);
    if (idx === null) fail('invalid number type for indexing');
    return idx;
  }
  if (isString(seg)) {
    if (seg === '-') return length;
    const idx = atoi64(seg);
    if (idx === null) fail('invalid string for indexing');
    if (seg !== '0' && seg.startsWith('0')) fail('leading zeros are not allowed in JSON paths');
    return idx;
  }
  fail('invalid type for indexing');
}

export function makeNode(base) {
  return { base, kids: null, slots: null };
}

function kidsOf(node) {
  if (node.kids === null) node.kids = new Map();
  return node.kids;
}

function slotsOf(node) {
  if (node.slots === null) node.slots = node.base.map((v) => ({ node: null, val: v }));
  return node.slots;
}

function kidValue(kid) {
  return kid.node ? render(kid.node) : kid.scalar;
}

function renderObject(node) {
  const pairs = [];
  const seen = new Set();
  for (const [k, v] of node.base.entries()) {
    seen.add(keyOf(k));
    const kid = node.kids?.get(keyOf(k));
    if (kid === undefined) pairs.push([k, v]);
    else if (!kid.deleted) pairs.push([k, kidValue(kid)]);
  }
  if (node.kids !== null) {
    for (const kid of node.kids.values()) {
      if (!seen.has(keyOf(kid.key)) && !kid.deleted) pairs.push([kid.key, kidValue(kid)]);
    }
  }
  return objectOf(pairs);
}

function renderSet(node) {
  const out = [];
  const seen = new Set();
  for (const elem of node.base.values()) {
    seen.add(keyOf(elem));
    const kid = node.kids?.get(keyOf(elem));
    if (kid === undefined) out.push(elem);
    else if (!kid.deleted) out.push(kidValue(kid));
  }
  if (node.kids !== null) {
    for (const kid of node.kids.values()) {
      if (!seen.has(keyOf(kid.key)) && !kid.deleted) out.push(kidValue(kid));
    }
  }
  return setOf(out);
}

export function render(node) {
  const base = node.base;
  if (base === DELETED) return NIL;
  if (isObject(base)) return renderObject(node);
  if (isSet(base)) return renderSet(node);
  if (isArray(base)) return arrayOf(slotsOf(node).map((s) => (s.node !== null ? render(s.node) : s.val)));
  return base;
}

/** Sets collapse into their rendered value before a composite key is looked up or deleted. */
function collapseSet(node) {
  node.base = render(node);
  node.kids = new Map();
}

function scalarChild(kid, rest) {
  if (rest.length === 0) return makeNode(kid.scalar);
  fail(`expected composite type for path ${textOf(rest[0])}, found value: ${textOf(kid.scalar)} (type: ${goType(kid.scalar)})`);
}

function unfoldObject(node, seg, rest) {
  const kids = kidsOf(node);
  let kid = kids.get(keyOf(seg));
  if (kid !== undefined && kid.deleted) {
    fail(`cannot unfold the already deleted ${kid.composite ? 'composite' : 'scalar'} node for key ${textOf(seg)}`);
  }
  if (kid === undefined) {
    if (!node.base.has(seg)) fail(`path ${textOf(seg)} does not exist in object term ${textOf(node.base)}`);
    const v = node.base.get(seg);
    kid = isComposite(v) ? { key: seg, node: makeNode(v), composite: true } : { key: seg, scalar: v, composite: false };
    kids.set(keyOf(seg), kid);
  }
  if (kid.node) return unfold(kid.node, rest);
  return scalarChild(kid, rest);
}

function unfoldSet(node, seg, rest) {
  if (isComposite(seg)) collapseSet(node);
  const kids = kidsOf(node);
  let kid = kids.get(keyOf(seg));
  if (kid !== undefined && kid.deleted) {
    if (rest.length === 0) return makeNode(DELETED);
    fail('nil value encountered where composite value was expected');
  }
  if (kid === undefined) {
    if (!node.base.has(seg)) fail(`path ${textOf(seg)} does not exist in set term ${textOf(node.base)}`);
    kid = isComposite(seg) ? { key: seg, node: makeNode(seg), composite: true } : { key: seg, scalar: seg, composite: false };
    kids.set(keyOf(seg), kid);
  }
  if (kid.node) return unfold(kid.node, rest);
  return scalarChild(kid, rest);
}

function unfoldArray(node, seg, rest) {
  const slots = slotsOf(node);
  const idx = toIndex(slots.length, seg);
  if (idx < 0 || idx >= slots.length) fail(`path ${idx} does not exist in array term ${textOf(node.base)}`);
  const slot = slots[idx];
  if (slot.node === null) slot.node = makeNode(slot.val);
  return unfold(slot.node, rest);
}

/** OPA edittree Unfold: the node at `path`, materializing children along the way. */
function unfold(node, path) {
  if (path.length === 0) return node;
  if (node.base === DELETED) fail('nil value encountered where composite value was expected');
  const seg = path[0];
  const rest = path.slice(1);
  if (isObject(node.base)) return unfoldObject(node, seg, rest);
  if (isSet(node.base)) return unfoldSet(node, seg, rest);
  if (isArray(node.base)) return unfoldArray(node, seg, rest);
  fail(`expected composite type for path ${textOf(seg)}, found value: ${textOf(node.base)} (type: ${goType(node.base)})`);
}

function insertKid(node, seg, value) {
  const kid = isComposite(value)
    ? { key: seg, node: makeNode(value), composite: true }
    : { key: seg, scalar: value, composite: false };
  kidsOf(node).set(keyOf(seg), kid);
}

function insert(node, seg, value) {
  if (node.base === DELETED) fail('deleted node encountered during insert operation');
  if (isObject(node.base)) {
    insertKid(node, seg, value);
  } else if (isSet(node.base)) {
    if (!equal(seg, value)) fail(`set key ${textOf(seg)} does not equal value to be inserted ${textOf(value)}`);
    if (isComposite(seg)) collapseSet(node);
    insertKid(node, seg, value);
  } else if (isArray(node.base)) {
    const slots = slotsOf(node);
    const idx = toIndex(slots.length, seg);
    if (idx < 0 || idx > slots.length) fail('index for array insertion out of bounds');
    slots.splice(idx, 0, { node: makeNode(value), val: value });
  } else {
    fail(`expected composite type, found value: ${textOf(node.base)} (type: ${goType(node.base)})`);
  }
}

function deleteKid(node, seg) {
  const kids = kidsOf(node);
  const kid = kids.get(keyOf(seg));
  if (kid !== undefined) {
    if (kid.deleted) fail(`cannot delete the already deleted ${kid.composite ? 'composite' : 'scalar'} node for key ${textOf(seg)}`);
    kid.deleted = true;
    return;
  }
  if (!node.base.has(seg)) fail(`cannot delete child key ${textOf(seg)} that does not exist`);
  const was = isObject(node.base) ? node.base.get(seg) : seg;
  kids.set(keyOf(seg), { key: seg, deleted: true, composite: isComposite(was) });
}

function deleteKey(node, seg) {
  if (node.base === DELETED) fail('deleted node encountered during delete operation');
  if (isObject(node.base)) {
    deleteKid(node, seg);
  } else if (isSet(node.base)) {
    if (isComposite(seg)) {
      collapseSet(node);
      deleteKid(node, seg);
    } else {
      const kid = kidsOf(node).get(keyOf(seg));
      if (kid !== undefined && kid.deleted) fail(`cannot delete the already deleted scalar node for key ${textOf(seg)}`);
      if (kid !== undefined) kid.deleted = true;
      else deleteKid(node, seg);
    }
  } else if (isArray(node.base)) {
    const slots = slotsOf(node);
    const idx = toIndex(slots.length, seg);
    if (idx < 0 || idx > slots.length - 1) fail('index for array delete out of bounds');
    slots.splice(idx, 1);
  } else {
    fail(`expected composite type, found value: ${textOf(node.base)} (type: ${goType(node.base)})`);
  }
}

export function insertAtPath(root, path, value) {
  if (value === NIL) fail('cannot insert nil value into EditTree');
  if (path.length === 0) {
    root.base = value;
    root.kids = null;
    root.slots = null;
    return;
  }
  insert(unfold(root, path.slice(0, -1)), path[path.length - 1], value);
}

export function deleteAtPath(root, path) {
  if (path.length === 0) {
    if (root.base === DELETED) fail('deleted node encountered during delete operation');
    root.base = DELETED;
    root.kids = null;
    root.slots = null;
    return;
  }
  deleteKey(unfold(root, path.slice(0, -1)), path[path.length - 1]);
}

export function renderAtPath(root, path) {
  return render(unfold(root, path));
}

