import assert from "node:assert/strict";
import test from "node:test";

import {
  accepts,
  epsilonClosure,
  minimizeDFA,
  simulate,
  subsetConstruction,
  validateAutomaton,
} from "../src/automaton.js";
import { PRESETS } from "../src/presets.js";

function load(id) {
  const preset = PRESETS.find((p) => p.id === id);
  const { ok, errors, automaton } = validateAutomaton(preset.definition);
  assert.ok(ok, errors.join("; "));
  return automaton;
}

function allStrings(alphabet, maxLength) {
  const result = [""];
  let frontier = [""];
  for (let len = 1; len <= maxLength; len += 1) {
    frontier = frontier.flatMap((s) => alphabet.map((c) => s + c));
    result.push(...frontier);
  }
  return result;
}

test("all presets validate", () => {
  for (const preset of PRESETS) {
    const { ok, errors } = validateAutomaton(preset.definition);
    assert.ok(ok, `${preset.id}: ${errors.join("; ")}`);
  }
});

test("validation reports editor mistakes instead of throwing", () => {
  const bad = validateAutomaton({
    type: "DFA",
    alphabet: ["0", "1"],
    states: ["q0"],
    start: "nope",
    accept: ["ghost"],
    transitions: { q0: { "0": ["q0", "q0"], "2": ["q0"], "ε": ["q0"] } },
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes("start state")));
  assert.ok(bad.errors.some((e) => e.includes("accept state")));
  assert.ok(bad.errors.some((e) => e.includes("not in the alphabet")));
  assert.ok(bad.errors.some((e) => e.includes("epsilon")));
});

test("epsilon-closure follows chains and cycles", () => {
  const { automaton } = validateAutomaton({
    type: "NFA",
    alphabet: ["a"],
    states: ["q0", "q1", "q2", "q3"],
    start: "q0",
    accept: ["q3"],
    transitions: {
      q0: { "ε": ["q1"] },
      q1: { "ε": ["q2", "q0"] }, // cycle back to q0 must not loop forever
      q2: { a: ["q3"] },
      q3: {},
    },
  });
  assert.deepEqual([...epsilonClosure(automaton, ["q0"])].sort(), ["q0", "q1", "q2"]);
  assert.equal(accepts(automaton, "a"), true);
  assert.equal(accepts(automaton, ""), false);
});

test("DFA ends-with-01 accept/reject", () => {
  const dfa = load("ends-with-01");
  for (const s of ["01", "101", "1101", "001"]) assert.equal(accepts(dfa, s), true, s);
  for (const s of ["", "0", "10", "110", "010"]) assert.equal(accepts(dfa, s), false, s);
});

test("NFA contains-101 uses epsilon guessing", () => {
  const nfa = load("contains-101");
  for (const s of ["101", "0101", "1011", "11010"]) assert.equal(accepts(nfa, s), true, s);
  for (const s of ["", "10", "100", "010", "111000"]) assert.equal(accepts(nfa, s), false, s);
  // The start step already contains q1 via the ε-transition.
  const run = simulate(nfa, "101");
  assert.deepEqual(run.steps[0].states, ["q0", "q1"]);
  assert.equal(run.steps.length, 4);
});

test("NFA (a|b)*abb accept/reject", () => {
  const nfa = load("abb");
  for (const s of ["abb", "aabb", "babb", "ababb"]) assert.equal(accepts(nfa, s), true, s);
  for (const s of ["", "ab", "aba", "abba"]) assert.equal(accepts(nfa, s), false, s);
});

test("symbols outside the alphabet reject and are reported", () => {
  const dfa = load("ends-with-01");
  const run = simulate(dfa, "01x1");
  assert.equal(run.accepted, false);
  assert.deepEqual(run.invalidSymbol, { symbol: "x", index: 2 });
  assert.deepEqual(run.finalStates, []);
});

test("subset construction is equivalent to the NFA on all short strings", () => {
  for (const id of ["contains-101", "abb"]) {
    const nfa = load(id);
    const dfa = subsetConstruction(nfa);
    assert.equal(dfa.type, "DFA");
    for (const s of allStrings(nfa.alphabet, 7)) {
      assert.equal(accepts(dfa, s), accepts(nfa, s), `${id} on ${JSON.stringify(s)}`);
    }
    // Complete DFA: exactly one target per state/symbol.
    for (const state of dfa.states) {
      for (const symbol of dfa.alphabet) {
        assert.equal(dfa.transitions[state][symbol].length, 1);
      }
    }
  }
});

test("minimization merges redundant states (divisible-by-3: 4 -> 3)", () => {
  const dfa = load("divisible-by-3");
  const { automaton: minimized, partitions } = minimizeDFA(dfa);
  assert.equal(minimized.states.length, 3);
  const merged = partitions.find((p) => p.merges.length > 1);
  assert.deepEqual(merged.merges, ["r0", "r0b"]);
  for (const s of allStrings(dfa.alphabet, 8)) {
    const value = s === "" ? 0 : Number.parseInt(s, 2);
    assert.equal(accepts(minimized, s), value % 3 === 0, s);
    assert.equal(accepts(minimized, s), accepts(dfa, s), s);
  }
});

test("minimizing an NFA determinizes first and stays equivalent", () => {
  const nfa = load("abb");
  const { automaton: minimized } = minimizeDFA(nfa);
  // (a|b)*abb has a 4-state minimal DFA (longest matched prefix of "abb").
  assert.equal(minimized.states.length, 4);
  for (const s of allStrings(nfa.alphabet, 7)) {
    assert.equal(accepts(minimized, s), accepts(nfa, s), s);
  }
});

test("already-minimal DFA keeps its state count", () => {
  const dfa = load("even-a");
  const { automaton: minimized } = minimizeDFA(dfa);
  assert.equal(minimized.states.length, 2);
  assert.equal(accepts(minimized, "ababa"), false); // three a's
  assert.equal(accepts(minimized, "aab"), true);
});
