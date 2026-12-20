// L054-types: is_array, is_boolean, is_null, is_number, is_object, is_set, is_string, type_name. Its row
// is in DESIGN.md "Leaves".
//
// OPA's type builtins (v1/topdown/type.go, type_name.go) never fail: each is_* answers whether the operand
// is of its type, and type_name answers the operand's type name, core/value.js's typeName().

import { defineBuiltin } from '../core/registry.js';
import { isArray, isBoolean, isNumber, isObject, isSet, isString, typeName } from '../core/value.js';

defineBuiltin('is_array', { fn: ([a]) => isArray(a) });
defineBuiltin('is_boolean', { fn: ([a]) => isBoolean(a) });
defineBuiltin('is_null', { fn: ([a]) => a === null });
defineBuiltin('is_number', { fn: ([a]) => isNumber(a) });
defineBuiltin('is_object', { fn: ([a]) => isObject(a) });
defineBuiltin('is_set', { fn: ([a]) => isSet(a) });
defineBuiltin('is_string', { fn: ([a]) => isString(a) });
defineBuiltin('type_name', { fn: ([a]) => typeName(a) });
