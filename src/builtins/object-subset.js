// L053-object-subset: object.subset. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinObjectSubset (v1/topdown/subset.go): object.subset(super, sub) recurses where it can.
// Two objects: every key of sub is in super, and its value is equal, or both values are objects,
// sets or arrays and the subset test holds between them. Two sets: every element of sub is in super.
// Two arrays: sub appears in super as a contiguous run. An array and a set: OPA counts down from the
// set's size for each element of the array found in the set -- duplicates in the array counting more
// than once, and an empty array answering false even for an empty set. Any other pair is an operand
// error in OPA's words.

import { CODES, regoError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { equal, isArray, isObject, isSet } from '../core/value.js';

function setSubset(superSet, subSet) {
  return subSet.values().every((v) => superSet.has(v));
}

function arraySubset(superArr, subArr) {
  if (subArr.length > superArr.length) return false;
  let superCursor = 0;
  let subCursor = 0;
  for (;;) {
    if (subCursor === subArr.length) return true;
    if (superCursor + subCursor === superArr.length) return false;
    if (equal(superArr[superCursor + subCursor], subArr[subCursor])) subCursor++;
    else {
      superCursor++;
      subCursor = 0;
    }
  }
}

function arraySetSubset(superArr, subSet) {
  let unmatched = subSet.size;
  for (const elem of superArr) {
    if (subSet.has(elem)) unmatched--;
    if (unmatched === 0) return true;
  }
  return false;
}

function valueSubset(superVal, subVal) {
  if (equal(superVal, subVal)) return true;
  if (isObject(superVal) && isObject(subVal)) return objectSubset(superVal, subVal);
  if (isSet(superVal) && isSet(subVal)) return setSubset(superVal, subVal);
  if (isArray(superVal) && isArray(subVal)) return arraySubset(superVal, subVal);
  return false;
}

function objectSubset(superObj, subObj) {
  for (const [k, subVal] of subObj.entries()) {
    const superVal = superObj.get(k);
    if (superVal === undefined) return false;
    if (!valueSubset(superVal, subVal)) return false;
  }
  return true;
}

function subset([a, b]) {
  if (isObject(a) && isObject(b)) return objectSubset(a, b);
  if (isSet(a) && isSet(b)) return setSubset(a, b);
  if (isArray(a) && isArray(b)) return arraySubset(a, b);
  if (isArray(a) && isSet(b)) return arraySetSubset(a, b);
  throw regoError(
    CODES.evalType,
    'object.subset: both arguments object.subset must be of the same type or array and set',
  );
}

defineBuiltin('object.subset', { fn: subset });
