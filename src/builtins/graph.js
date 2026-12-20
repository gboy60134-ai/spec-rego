// L069-graph: graph.reachable, graph.reachable_paths. Its row is in DESIGN.md "Leaves".
//
// OPA's builtinReachable and builtinReachablePaths (v1/topdown/reachable.go) over a graph object
// mapping nodes to their neighbours (an array or a set; any other value has no neighbours). The
// initial nodes are an array or a set. reachable answers the set of nodes reachable from them,
// counting an initial node only when the graph holds it. reachable_paths answers the set of paths:
// from each initial node in the graph, every maximal path that never revisits a node, a path ending
// where a neighbour is outside the graph, has no neighbours, or is already on the path; an initial
// node outside the graph contributes nothing, and one with no neighbours contributes its own path.

import { operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet, keyOf, setOf } from '../core/value.js';

function graphOf(name, v) {
  if (!isObject(v)) throw operandTypeError(name, 1, v, 'object');
  return v;
}

function initialOf(name, v) {
  if (isArray(v)) return v;
  if (isSet(v)) return v.values();
  throw operandTypeError(name, 2, v, '{array, set}');
}

function neighboursOf(graph, node) {
  const edges = graph.get(node);
  if (edges === undefined) return null;
  if (isArray(edges)) return edges;
  if (isSet(edges)) return edges.values();
  return [];
}

function reachable([g, initial]) {
  const graph = graphOf('graph.reachable', g);
  const queue = [...initialOf('graph.reachable', initial)];
  const reached = new Set();
  const reachedValues = [];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    const neighbours = neighboursOf(graph, node);
    if (neighbours === null) continue;
    for (const next of neighbours) {
      if (!reached.has(keyOf(next))) queue.push(next);
    }
    if (!reached.has(keyOf(node))) {
      reached.add(keyOf(node));
      reachedValues.push(node);
    }
  }
  return setOf(reachedValues);
}

function buildPaths(graph, root, path, reached, out) {
  const neighbours = neighboursOf(graph, root);
  if (neighbours === null) {
    out.push(arrayOf(path));
    return;
  }
  const nextPath = [...path, root];
  if (neighbours.length === 0) {
    out.push(arrayOf(nextPath));
    return;
  }
  const nextReached = new Set(reached);
  nextReached.add(keyOf(root));
  for (const next of neighbours) {
    if (nextReached.has(keyOf(next))) out.push(arrayOf(nextPath));
    else buildPaths(graph, next, nextPath, nextReached, out);
  }
}

function reachablePaths([g, initial]) {
  const graph = graphOf('graph.reachable_paths', g);
  const out = [];
  for (const node of initialOf('graph.reachable_paths', initial)) {
    const neighbours = neighboursOf(graph, node);
    if (neighbours === null) continue;
    if (neighbours.length === 0) {
      out.push(arrayOf([node]));
      continue;
    }
    for (const next of neighbours) {
      buildPaths(graph, next, [node], new Set([keyOf(node)]), out);
    }
  }
  return setOf(out);
}

defineBuiltin('graph.reachable', { fn: reachable });
defineBuiltin('graph.reachable_paths', { fn: reachablePaths });
