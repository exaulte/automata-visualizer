# Automata Visualizer

Build a DFA or NFA and watch it accept or reject a string step by step.

Live demo: *(link coming soon)*

![Automata Visualizer showing a DFA mid-simulation](docs/screenshot.png)

Daniel Ramirez · Fordham University, Computer Science

## What it does

- Draw states, mark the start and accept states, and add labeled transitions
- Drag states, delete pieces, and switch between DFA and NFA
- Type an input string and step with next, back, or play
- Highlight the current state (or set of states) and show the remaining input
- Finish with a clear **ACCEPT** or **REJECT**
- Warn when a DFA is missing a transition or has two transitions on the same symbol
- Load examples: binary strings divisible by 3, strings ending in `ab`, and an NFA for strings containing `101`
- Convert an NFA to a DFA with subset construction
- Export or import the machine as JSON; the editor also saves to `localStorage`

## Run locally

```bash
npm install
npm run dev
```

Open `localhost:5173`.

```bash
npm test
npm run build
```

## How it works

The simulation lives in `src/automaton.ts` and does not touch the page.

A **DFA** keeps one current state. At the start that is the start state. For each input symbol the code looks up the unique transition from the current state on that symbol (`move`). If there is no transition, the run dies and the string is rejected. After the last symbol, the machine accepts only if the current state is an accept state.

An **NFA** keeps a *set* of current states, because several transitions can fire at once. Before reading anything, and after every symbol, the code takes the **ε-closure**: every state reachable by following only epsilon arrows (`epsilonClosure`). Reading a symbol is `move` on the whole set, then another ε-closure. The string is accepted if any state in the final set is accepting.

`trace` records every step of that process so the UI can go forward and back. `validate` checks DFA rules such as missing or duplicate transitions. `src/subset.ts` turns an NFA into a DFA: each DFA state is a set of NFA states, and each DFA transition is “read a symbol from every state in the set, then take the ε-closure.”

The drawing is SVG in `src/Canvas.tsx`. React state in `src/App.tsx` holds the machine, the editor mode, and the current step index into the trace.
