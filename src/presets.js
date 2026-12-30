/** Preset automata shown in the UI. Each is a plain definition object
 *  accepted by validateAutomaton() in automaton.js. */

export const PRESETS = [
  {
    id: "ends-with-01",
    label: "DFA — ends with 01",
    sampleInput: "1101",
    definition: {
      name: "Ends with 01",
      type: "DFA",
      alphabet: ["0", "1"],
      states: ["q0", "q1", "q2"],
      start: "q0",
      accept: ["q2"],
      transitions: {
        q0: { "0": ["q1"], "1": ["q0"] },
        q1: { "0": ["q1"], "1": ["q2"] },
        q2: { "0": ["q1"], "1": ["q0"] },
      },
    },
  },
  {
    id: "contains-101",
    label: "NFA — contains 101 (with ε)",
    sampleInput: "01011",
    definition: {
      name: "Contains 101",
      type: "NFA",
      alphabet: ["0", "1"],
      states: ["q0", "q1", "q2", "q3", "q4"],
      start: "q0",
      accept: ["q4"],
      transitions: {
        // ε lets the machine "guess" where the 101 starts, then q4 loops
        // so trailing symbols don't un-accept the string.
        q0: { "0": ["q0"], "1": ["q0"], "ε": ["q1"] },
        q1: { "1": ["q2"] },
        q2: { "0": ["q3"] },
        q3: { "1": ["q4"] },
        q4: { "1": ["q4"], "0": ["q4"] },
      },
    },
  },
  {
    id: "even-a",
    label: "DFA — even number of a's",
    sampleInput: "ababa",
    definition: {
      name: "Even number of a's",
      type: "DFA",
      alphabet: ["a", "b"],
      states: ["even", "odd"],
      start: "even",
      accept: ["even"],
      transitions: {
        even: { a: ["odd"], b: ["even"] },
        odd: { a: ["even"], b: ["odd"] },
      },
    },
  },
  {
    id: "abb",
    label: "NFA — (a|b)*abb",
    sampleInput: "ababb",
    definition: {
      name: "(a|b)*abb",
      type: "NFA",
      alphabet: ["a", "b"],
      states: ["q0", "q1", "q2", "q3"],
      start: "q0",
      accept: ["q3"],
      transitions: {
        q0: { a: ["q0", "q1"], b: ["q0"] },
        q1: { b: ["q2"] },
        q2: { b: ["q3"] },
        q3: {},
      },
    },
  },
  {
    id: "divisible-by-3",
    label: "DFA — binary divisible by 3 (minimizes)",
    sampleInput: "110",
    definition: {
      name: "Binary divisible by 3",
      type: "DFA",
      alphabet: ["0", "1"],
      // r0/r1/r2 track the remainder; r0b is a redundant copy of r0 so
      // minimization visibly merges states.
      states: ["r0", "r1", "r2", "r0b"],
      start: "r0",
      accept: ["r0", "r0b"],
      transitions: {
        r0: { "0": ["r0b"], "1": ["r1"] },
        r0b: { "0": ["r0"], "1": ["r1"] },
        r1: { "0": ["r2"], "1": ["r0"] },
        r2: { "0": ["r1"], "1": ["r2"] },
      },
    },
  },
];
