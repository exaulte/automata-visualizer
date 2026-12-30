# Automata Visualizer

Build a DFA or NFA and watch it accept or reject a string step by step.

A dependency-free static web app (HTML/CSS/vanilla JS, no build step) for
the finite-automata material from theory of computation: define a machine,
feed it a string, and step through the set of current states while the
diagram highlights where you are. It also computes the equivalent DFA via
subset construction and the minimized DFA via partition refinement, so you
can see *why* the textbook constructions work, not just that they do.

> Screenshot: TODO — add a screenshot/GIF of the simulator here once deployed.
> (Placeholder on purpose; no fake screenshot.)

## Features

- **Presets**: DFA "ends with 01", NFA "contains 101" (ε-transitions),
  DFA "even number of a's", NFA `(a|b)*abb`, and a binary-divisible-by-3
  DFA with a redundant state so minimization visibly merges states.
- **Editable definitions**: paste your own automaton as JSON; validation
  errors (unknown states, DFA with ε-transitions, symbols outside the
  alphabet, …) are listed instead of crashing.
- **Step simulation**: step forward/back, play, reset; input tape shows
  consumed vs. next symbol; current states are highlighted in the SVG
  diagram and transition table; accept states are double-circled.
- **Subset construction**: the equivalent DFA, with each state named after
  the NFA subset it represents (e.g. `{q0,q2}`), including the dead state
  `∅` when a move is missing.
- **DFA minimization**: partition refinement (Moore's algorithm), with a
  note showing which original states merged into each minimized state.
- Dark, responsive UI; no dependencies, no build step — deployable to
  Vercel or GitHub Pages as-is.

## Run it

```bash
# any static server works; ES modules need http(s), not file://
python3 -m http.server 8000
# then open http://localhost:8000
```

## Tests

```bash
node --test   # Node's built-in runner, no install needed
```

The suite covers ε-closure (including cycles), NFA/DFA accept–reject
cases, subset-construction equivalence against the original NFA on every
string up to length 7, and minimization (state counts and equivalence,
including determinizing an NFA first).

## Architecture

| File | Role |
| --- | --- |
| `src/automaton.js` | Pure engine: validation, ε-closure, simulation, subset construction, minimization. No DOM; runs in browser and Node. |
| `src/presets.js` | The five preset machine definitions. |
| `src/app.js` | UI wiring: SVG diagram rendering, tables, stepper. |
| `index.html`, `styles.css` | Page shell and dark theme. |
| `tests/automaton.test.js` | Engine tests (`node --test`). |

Automaton definition format:

```json
{
  "name": "Ends with 01",
  "type": "DFA",
  "alphabet": ["0", "1"],
  "states": ["q0", "q1", "q2"],
  "start": "q0",
  "accept": ["q2"],
  "transitions": {
    "q0": { "0": ["q1"], "1": ["q0"] },
    "q1": { "0": ["q1"], "1": ["q2"] },
    "q2": { "0": ["q1"], "1": ["q0"] }
  }
}
```

Use `"ε"` as a transition symbol for epsilon moves (NFA only). Input is
read one character at a time, so alphabet symbols are single characters.

## Algorithms, briefly

- **Simulation**: current states start as the ε-closure of `{start}`;
  each input symbol applies `move` then ε-closure again. Accept iff the
  final set contains an accept state. For a DFA every set is a singleton.
- **Subset construction**: each DFA state is a set of NFA states; only
  reachable subsets are built, and missing moves route to the dead state
  `∅`, giving a complete DFA equivalent to the NFA.
- **Minimization**: unreachable states are dropped, then partition
  refinement repeatedly splits blocks of states that disagree on which
  block a symbol leads to, starting from {accept, non-accept}. The stable
  partition is the minimal DFA (up to renaming).

## Status / roadmap

Working: simulator, editor with validation, subset construction,
minimization, tests. Not yet: shareable URLs encoding the machine,
regex → NFA (Thompson's construction), PDA/Turing machine modes, and a
deployed demo link + screenshot.

## License

MIT — see [LICENSE](LICENSE).
