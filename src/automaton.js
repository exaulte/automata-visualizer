/**
 * automaton.js — DFA/NFA engine for Automata Visualizer.
 *
 * Pure, dependency-free ES module: runs in the browser and under Node's
 * built-in test runner. No DOM access here; the UI lives in app.js.
 *
 * Automaton definition format (plain JSON-able object):
 * {
 *   name: "Ends with 01",
 *   type: "DFA" | "NFA",
 *   alphabet: ["0", "1"],
 *   states: ["q0", "q1", "q2"],
 *   start: "q0",
 *   accept: ["q2"],
 *   transitions: {
 *     q0: { "0": ["q1"], "1": ["q0"] },
 *     q1: { "0": ["q1"], "1": ["q2"], "ε": ["q0"] }   // ε = epsilon (NFA only)
 *   }
 * }
 * A transition target may be a single state string or an array of states.
 * Missing transitions are allowed: the machine simply has no move
 * (for a DFA that means an implicit dead state during minimization).
 */

export const EPSILON = "ε";
const EPSILON_ALIASES = new Set([EPSILON, "epsilon", "eps", "λ", ""]);

function asArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function sortedStates(states) {
  return [...states].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}

/**
 * Validate and normalize an automaton definition.
 * Returns { ok, errors, automaton } — never throws on bad user input,
 * so the editor UI can show every problem at once.
 */
export function validateAutomaton(def) {
  const errors = [];
  if (!def || typeof def !== "object" || Array.isArray(def)) {
    return { ok: false, errors: ["Definition must be a JSON object."], automaton: null };
  }

  const type = String(def.type ?? "NFA").toUpperCase();
  if (type !== "DFA" && type !== "NFA") errors.push(`type must be "DFA" or "NFA", got ${JSON.stringify(def.type)}.`);

  const alphabet = asArray(def.alphabet).map(String);
  if (alphabet.length === 0) errors.push("alphabet must contain at least one symbol.");
  if (new Set(alphabet).size !== alphabet.length) errors.push("alphabet contains duplicate symbols.");
  for (const sym of alphabet) {
    if (sym.length !== 1) errors.push(`alphabet symbol ${JSON.stringify(sym)} must be a single character (input is read one character at a time).`);
    if (EPSILON_ALIASES.has(sym)) errors.push(`alphabet symbol ${JSON.stringify(sym)} is reserved for epsilon transitions.`);
  }

  const states = asArray(def.states).map(String);
  if (states.length === 0) errors.push("states must contain at least one state.");
  if (new Set(states).size !== states.length) errors.push("states contains duplicates.");
  const stateSet = new Set(states);

  const start = def.start === undefined ? undefined : String(def.start);
  if (!start || !stateSet.has(start)) errors.push(`start state ${JSON.stringify(def.start)} is not in states.`);

  const accept = asArray(def.accept).map(String);
  for (const s of accept) {
    if (!stateSet.has(s)) errors.push(`accept state ${JSON.stringify(s)} is not in states.`);
  }

  const rawTransitions = def.transitions ?? {};
  if (typeof rawTransitions !== "object" || Array.isArray(rawTransitions)) {
    errors.push("transitions must be an object keyed by state.");
  }
  const transitions = {};
  for (const state of states) transitions[state] = {};
  for (const [from, bySymbol] of Object.entries(rawTransitions)) {
    if (!stateSet.has(from)) {
      errors.push(`transitions defined for unknown state ${JSON.stringify(from)}.`);
      continue;
    }
    if (!bySymbol || typeof bySymbol !== "object" || Array.isArray(bySymbol)) {
      errors.push(`transitions[${JSON.stringify(from)}] must be an object keyed by symbol.`);
      continue;
    }
    for (const [rawSymbol, rawTargets] of Object.entries(bySymbol)) {
      const symbol = EPSILON_ALIASES.has(rawSymbol) ? EPSILON : rawSymbol;
      if (symbol !== EPSILON && !alphabet.includes(symbol)) {
        errors.push(`transition from ${from} uses symbol ${JSON.stringify(rawSymbol)} which is not in the alphabet.`);
        continue;
      }
      if (symbol === EPSILON && type === "DFA") {
        errors.push(`DFA cannot have epsilon transitions (found one from ${from}). Change type to "NFA" or remove it.`);
        continue;
      }
      const targets = asArray(rawTargets).map(String);
      for (const target of targets) {
        if (!stateSet.has(target)) {
          errors.push(`transition ${from} --${rawSymbol}--> ${JSON.stringify(target)} targets an unknown state.`);
        }
      }
      if (type === "DFA" && targets.length > 1) {
        errors.push(`DFA transition ${from} --${rawSymbol}--> has ${targets.length} targets; a DFA allows exactly one.`);
      }
      const existing = transitions[from][symbol] ?? [];
      transitions[from][symbol] = [...new Set([...existing, ...targets.filter((t) => stateSet.has(t))])];
    }
  }

  if (errors.length > 0) return { ok: false, errors, automaton: null };
  return {
    ok: true,
    errors: [],
    automaton: {
      name: typeof def.name === "string" ? def.name : "Untitled automaton",
      type,
      alphabet,
      states,
      start,
      accept: [...new Set(accept)],
      transitions,
    },
  };
}

/** Epsilon-closure: all states reachable from `states` via ε-transitions. */
export function epsilonClosure(automaton, states) {
  const closure = new Set(states);
  const stack = [...closure];
  while (stack.length > 0) {
    const state = stack.pop();
    for (const target of automaton.transitions[state]?.[EPSILON] ?? []) {
      if (!closure.has(target)) {
        closure.add(target);
        stack.push(target);
      }
    }
  }
  return closure;
}

/** All states reachable from any of `states` by consuming `symbol` (no ε-closure). */
export function move(automaton, states, symbol) {
  const reached = new Set();
  for (const state of states) {
    for (const target of automaton.transitions[state]?.[symbol] ?? []) {
      reached.add(target);
    }
  }
  return reached;
}

/**
 * Simulate the automaton on an input string, one character at a time.
 * Returns every intermediate set of current states so the UI can step
 * forward/backward:
 *   steps[0]   = ε-closure of {start}, before consuming anything
 *   steps[i+1] = ε-closure(move(steps[i], input[i]))
 * `accepted` is true iff some state in the final set is an accept state.
 * Characters outside the alphabet stop the machine (empty state set)
 * and are reported via `invalidSymbol`.
 */
export function simulate(automaton, input) {
  const text = String(input ?? "");
  let current = epsilonClosure(automaton, [automaton.start]);
  const steps = [{ index: 0, symbol: null, states: sortedStates(current) }];
  let invalidSymbol = null;

  for (let i = 0; i < text.length; i += 1) {
    const symbol = text[i];
    if (!automaton.alphabet.includes(symbol)) {
      invalidSymbol = { symbol, index: i };
      current = new Set();
      steps.push({ index: i + 1, symbol, states: [] });
      // Remaining characters keep the machine dead.
      for (let j = i + 1; j < text.length; j += 1) {
        steps.push({ index: j + 1, symbol: text[j], states: [] });
      }
      break;
    }
    current = epsilonClosure(automaton, move(automaton, current, symbol));
    steps.push({ index: i + 1, symbol, states: sortedStates(current) });
  }

  const acceptSet = new Set(automaton.accept);
  const accepted = invalidSymbol === null && [...current].some((s) => acceptSet.has(s));
  return { input: text, steps, accepted, invalidSymbol, finalStates: sortedStates(current) };
}

export function accepts(automaton, input) {
  return simulate(automaton, input).accepted;
}

function subsetName(subset) {
  return subset.length === 0 ? "∅" : `{${sortedStates(subset).join(",")}}`;
}

/**
 * NFA -> DFA via subset construction. Only reachable subsets are built.
 * The result is a complete DFA: missing moves go to the dead state ∅,
 * which is included only if some transition actually needs it.
 * Each DFA state is named after the NFA subset it represents, e.g. "{q0,q2}".
 */
export function subsetConstruction(automaton) {
  const startSubset = sortedStates(epsilonClosure(automaton, [automaton.start]));
  const acceptSet = new Set(automaton.accept);

  const subsets = new Map(); // name -> sorted array of NFA states
  const queue = [startSubset];
  subsets.set(subsetName(startSubset), startSubset);
  const transitions = {};

  while (queue.length > 0) {
    const subset = queue.shift();
    const name = subsetName(subset);
    transitions[name] = {};
    for (const symbol of automaton.alphabet) {
      const next = sortedStates(epsilonClosure(automaton, move(automaton, subset, symbol)));
      const nextName = subsetName(next);
      transitions[name][symbol] = [nextName];
      if (!subsets.has(nextName)) {
        subsets.set(nextName, next);
        queue.push(next);
      }
    }
  }

  const states = [...subsets.keys()];
  return {
    name: `${automaton.name} (subset construction)`,
    type: "DFA",
    alphabet: [...automaton.alphabet],
    states,
    start: subsetName(startSubset),
    accept: states.filter((name) => subsets.get(name).some((s) => acceptSet.has(s))),
    transitions,
    subsets: Object.fromEntries([...subsets.entries()].map(([k, v]) => [k, [...v]])),
  };
}

/** Make a DFA complete by routing missing transitions to a dead state. */
function completeDFA(automaton) {
  const transitions = {};
  let needsDead = false;
  for (const state of automaton.states) {
    transitions[state] = {};
    for (const symbol of automaton.alphabet) {
      const targets = automaton.transitions[state]?.[symbol] ?? [];
      if (targets.length === 0) {
        needsDead = true;
        transitions[state][symbol] = ["∅"];
      } else {
        transitions[state][symbol] = [targets[0]];
      }
    }
  }
  const states = needsDead && !automaton.states.includes("∅")
    ? [...automaton.states, "∅"]
    : [...automaton.states];
  if (needsDead) {
    transitions["∅"] = Object.fromEntries(automaton.alphabet.map((s) => [s, ["∅"]]));
  }
  return { ...automaton, states, transitions };
}

function reachableStates(automaton) {
  const seen = new Set([automaton.start]);
  const queue = [automaton.start];
  while (queue.length > 0) {
    const state = queue.shift();
    for (const symbol of automaton.alphabet) {
      for (const target of automaton.transitions[state]?.[symbol] ?? []) {
        if (!seen.has(target)) {
          seen.add(target);
          queue.push(target);
        }
      }
    }
  }
  return seen;
}

/**
 * DFA minimization by partition refinement (Moore's algorithm):
 * start from {accept, non-accept}, repeatedly split blocks whose states
 * disagree on which block a symbol leads to, until stable. Unreachable
 * states are dropped first; NFAs are determinized before minimizing.
 * Returns { automaton, partitions } where partitions lists the blocks
 * of original states that merged into each minimized state.
 */
export function minimizeDFA(input) {
  const dfa = completeDFA(input.type === "DFA" ? input : subsetConstruction(input));
  const reachable = reachableStates(dfa);
  const states = dfa.states.filter((s) => reachable.has(s));
  const acceptSet = new Set(dfa.accept);

  let partition = [
    states.filter((s) => acceptSet.has(s)),
    states.filter((s) => !acceptSet.has(s)),
  ].filter((block) => block.length > 0);

  const blockIndexOf = (blocks, state) => blocks.findIndex((block) => block.includes(state));

  for (;;) {
    const next = [];
    let split = false;
    for (const block of partition) {
      const groups = new Map();
      for (const state of block) {
        const signature = dfa.alphabet
          .map((symbol) => blockIndexOf(partition, dfa.transitions[state][symbol][0]))
          .join("|");
        if (!groups.has(signature)) groups.set(signature, []);
        groups.get(signature).push(state);
      }
      if (groups.size > 1) split = true;
      next.push(...groups.values());
    }
    partition = next;
    if (!split) break;
  }

  // Name blocks M0, M1, ... with the start block first for readability.
  const startBlock = blockIndexOf(partition, dfa.start);
  const ordered = [partition[startBlock], ...partition.filter((_, i) => i !== startBlock)];
  const names = ordered.map((_, i) => `M${i}`);
  const nameOf = (state) => names[ordered.findIndex((block) => block.includes(state))];

  const transitions = {};
  ordered.forEach((block, i) => {
    const representative = block[0];
    transitions[names[i]] = Object.fromEntries(
      dfa.alphabet.map((symbol) => [symbol, [nameOf(dfa.transitions[representative][symbol][0])]]),
    );
  });

  return {
    automaton: {
      name: `${input.name} (minimized)`,
      type: "DFA",
      alphabet: [...dfa.alphabet],
      states: names,
      start: names[0],
      accept: ordered
        .map((block, i) => (block.some((s) => acceptSet.has(s)) ? names[i] : null))
        .filter(Boolean),
      transitions,
    },
    partitions: ordered.map((block, i) => ({ state: names[i], merges: sortedStates(block) })),
  };
}
