import {
  EPSILON,
  type Automaton,
  type Issue,
  type TraceStep,
  type TraceStatus,
} from './types.ts'

export function isEpsilon(symbol: string): boolean {
  const trimmed = symbol.trim()
  return trimmed === EPSILON || trimmed === '' || trimmed.toLowerCase() === 'eps'
}

export function normalizeSymbol(symbol: string): string {
  return isEpsilon(symbol) ? EPSILON : symbol.trim()
}

export function alphabetOf(machine: Automaton): string[] {
  const symbols = new Set<string>()
  for (const transition of machine.transitions) {
    const symbol = normalizeSymbol(transition.symbol)
    if (!isEpsilon(symbol)) symbols.add(symbol)
  }
  return [...symbols].sort()
}

export function startStateId(machine: Automaton): string | undefined {
  return machine.states.find((state) => state.isStart)?.id
}

export function stateById(machine: Automaton, id: string) {
  return machine.states.find((state) => state.id === id)
}

/** Follow every ε-transition from the given states, including the states themselves. */
export function epsilonClosure(machine: Automaton, ids: Iterable<string>): string[] {
  const seen = new Set<string>()
  const stack: string[] = []

  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id)
      stack.push(id)
    }
  }

  while (stack.length > 0) {
    const id = stack.pop()!
    for (const transition of machine.transitions) {
      if (transition.from === id && isEpsilon(transition.symbol) && !seen.has(transition.to)) {
        seen.add(transition.to)
        stack.push(transition.to)
      }
    }
  }

  return [...seen].sort()
}

/** States reachable from `ids` by reading exactly one copy of `symbol`. */
export function move(machine: Automaton, ids: Iterable<string>, symbol: string): string[] {
  const from = new Set(ids)
  const dest = new Set<string>()
  for (const transition of machine.transitions) {
    if (from.has(transition.from) && normalizeSymbol(transition.symbol) === symbol) {
      dest.add(transition.to)
    }
  }
  return [...dest].sort()
}

export function initialActive(machine: Automaton): string[] {
  const start = startStateId(machine)
  if (!start) return []
  if (machine.kind === 'NFA') return epsilonClosure(machine, [start])
  return [start]
}

function isAccepting(machine: Automaton, active: string[]): boolean {
  return active.some((id) => stateById(machine, id)?.isAccept)
}

function statusAfter(
  machine: Automaton,
  active: string[],
  remaining: string,
): TraceStatus {
  if (active.length === 0) return 'reject'
  if (remaining.length > 0) return 'running'
  return isAccepting(machine, active) ? 'accept' : 'reject'
}

function advance(machine: Automaton, active: string[], symbol: string): string[] {
  if (machine.kind === 'DFA') {
    const next = move(machine, active, symbol)
    // A DFA has at most one next state. Zero or many both mean the run dies.
    return next.length === 1 ? next : []
  }
  return epsilonClosure(machine, move(machine, active, symbol))
}

/**
 * Build every configuration of a run, from the start (index 0) through
 * each consumed symbol. The UI steps through this list with next/back.
 */
export function trace(machine: Automaton, input: string): TraceStep[] {
  const steps: TraceStep[] = []
  let active = initialActive(machine)

  steps.push({
    index: 0,
    current: active,
    remaining: input,
    status: statusAfter(machine, active, input),
  })

  if (active.length === 0 || input.length === 0) return steps

  for (let i = 0; i < input.length; i++) {
    active = advance(machine, active, input[i]!)
    const remaining = input.slice(i + 1)
    const status = statusAfter(machine, active, remaining)
    steps.push({
      index: i + 1,
      current: active,
      remaining,
      status,
    })
    if (active.length === 0) break
  }

  return steps
}

export function validate(machine: Automaton): Issue[] {
  const issues: Issue[] = []
  const starts = machine.states.filter((state) => state.isStart)

  if (machine.states.length === 0) {
    issues.push({ level: 'error', message: 'Add at least one state.' })
  }
  if (starts.length === 0) {
    issues.push({ level: 'error', message: 'Mark one state as the start state.' })
  }
  if (starts.length > 1) {
    issues.push({ level: 'error', message: 'Only one start state is allowed.' })
  }

  const ids = new Set(machine.states.map((state) => state.id))
  for (const transition of machine.transitions) {
    if (!ids.has(transition.from) || !ids.has(transition.to)) {
      issues.push({
        level: 'error',
        message: 'A transition points at a state that is not in the machine.',
      })
      break
    }
    if (normalizeSymbol(transition.symbol) === '') {
      issues.push({ level: 'error', message: 'Every transition needs a symbol.' })
      break
    }
  }

  if (machine.kind === 'DFA') {
    if (machine.transitions.some((transition) => isEpsilon(transition.symbol))) {
      issues.push({ level: 'error', message: 'A DFA cannot use ε-transitions.' })
    }

    const alphabet = alphabetOf(machine)
    for (const state of machine.states) {
      for (const symbol of alphabet) {
        const matches = machine.transitions.filter(
          (transition) =>
            transition.from === state.id && normalizeSymbol(transition.symbol) === symbol,
        )
        if (matches.length === 0) {
          issues.push({
            level: 'warning',
            message: `Missing transition: ${state.label} has no move on '${symbol}'.`,
          })
        } else if (matches.length > 1) {
          issues.push({
            level: 'warning',
            message: `Duplicate transitions: ${state.label} has ${matches.length} moves on '${symbol}'.`,
          })
        }
      }
    }
  }

  return issues
}

export function cloneMachine(machine: Automaton): Automaton {
  return {
    kind: machine.kind,
    states: machine.states.map((state) => ({ ...state })),
    transitions: machine.transitions.map((transition) => ({ ...transition })),
  }
}

export function nextStateLabel(machine: Automaton): string {
  const used = new Set(machine.states.map((state) => state.label))
  const numbered = machine.states
    .map((state) => state.label.match(/^([A-Za-z]+)(\d+)$/))
    .find((match) => match !== null)
  const prefix = numbered?.[1] ?? 'q'
  let n = 0
  while (used.has(`${prefix}${n}`)) n += 1
  return `${prefix}${n}`
}

export function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}
