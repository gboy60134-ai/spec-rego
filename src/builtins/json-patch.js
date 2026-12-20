// L064-json-patch: json.patch and json.pointer_escape (OPA topdown/json.go over internal/edittree).
// The document is held as an edit tree: each node keeps its base value (error messages quote it)
// plus child edits. Operations unfold to their parent path, then insert or delete one step:
// object keys set or drop, set elements set (key must equal the value) or drop, array indices
// splice in or out. Paths are JSON pointers or segment arrays (G03's parsePath).

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { textOf } from '../core/text.js';
import { equal, isObject, isString, typeName } from '../core/value.js';
import { parsePath } from './json-filter/paths.js';
import { NIL, deleteAtPath, fail, insertAtPath, makeNode, render, renderAtPath } from './json-patch/tree.js';

const NAME = 'json.patch';

function required(op, attr) {
  const v = op.get(attr);
  if (v === undefined) fail(`missing required attribute '${attr}'`);
  return v;
}

function applyOp(root, opVal) {
  if (!isObject(opVal)) fail('must be an array of JSON-Patch objects, but at least one element is not an object');
  const pathVal = required(opVal, 'path');
  const op = required(opVal, 'op');
  if (!isString(op)) fail(`attribute 'op' must be a string but found: ${typeName(op)}`);
  const path = parsePath(NAME, pathVal);
  if (op === 'add') {
    insertAtPath(root, path, required(opVal, 'value'));
  } else if (op === 'remove') {
    deleteAtPath(root, path);
  } else if (op === 'replace') {
    deleteAtPath(root, path);
    insertAtPath(root, path, required(opVal, 'value'));
  } else if (op === 'move' || op === 'copy') {
    const from = parsePath(NAME, required(opVal, 'from'));
    const chunk = renderAtPath(root, from);
    if (op === 'move') deleteAtPath(root, from);
    insertAtPath(root, path, chunk);
  } else if (op === 'test') {
    const chunk = renderAtPath(root, path);
    const value = required(opVal, 'value');
    if (chunk === NIL || !equal(chunk, value)) {
      fail(`value from EditTree != patch value.\n\nExpected: ${textOf(value)}\n\nFound: ${chunk === NIL ? '<nil>' : textOf(chunk)}`);
    }
  } else {
    fail(`unrecognized op: '${op}'`);
  }
}

function jsonPatch([doc, ops]) {
  operandOf(NAME, 2, ops, 'array');
  const root = makeNode(doc);
  for (const opVal of ops) applyOp(root, opVal);
  const result = render(root);
  if (result === NIL) fail('cannot render a deleted document');
  return result;
}

function pointerEscape([a]) {
  operandOf('json.pointer_escape', 1, a, 'string');
  return a.replaceAll('~', '~0').replaceAll('/', '~1');
}

defineBuiltin('json.patch', { fn: jsonPatch });
defineBuiltin('json.pointer_escape', { fn: pointerEscape });
