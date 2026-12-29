import { alphabetOf, epsilonClosure, initialActive, move, stateById } from './automaton.ts'
import type { Automaton, AutomatonState, Transition } from './types.ts'

function subsetKey(ids: string[]): string {
  return [...ids].sort().join(',')
}

function subsetLabel(machine: Automaton, ids: string[]): string {
  if (ids.length === 0) return '∅'
  const labels = ids
    .map((id) => stateById(machine, id)?.label ?? id)
    .sort()
  return `{${labels.join(',')}}`
}

/**
 * Convert an NFA to a DFA by subset construction.
 * Each DFA state is a set of NFA states. ε-moves are folded in with
 * epsilon closure, so the result is a plain DFA.
 */
export function nfaToDfa(nfa: Automaton): Automaton {
  const alphabet = alphabetOf(nfa)
  const startIds = initialActive({ ...nfa, kind: 'NFA' })
  const startKey = subsetKey(startIds)

  const subsets = new Map<string, string[]>()
  const queue: string[][] = [startIds]
  subsets.set(startKey, startIds)

  const rawTransitions: { from: string; to: string; symbol: string }[] = []

  while (queue.length > 0) {
    const current = queue.shift()!
    const fromKey = subsetKey(current)

    for (const symbol of alphabet) {
      const next = epsilonClosure(nfa, move(nfa, current, symbol))
      const toKey = subsetKey(next)
      if (!subsets.has(toKey)) {
        subsets.set(toKey, next)
        queue.push(next)
      }
      rawTransitions.push({ from: fromKey, to: toKey, symbol })
    }
  }

  const keys = [...subsets.keys()]
  const states: AutomatonState[] = keys.map((key, index) => {
    const ids = subsets.get(key)!
    const count = keys.length
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(count, 1)
    const ring = count <= 1 ? 0 : Math.min(190, 90 + count * 16)
    return {
      id: key === '' ? 'empty' : key,
      label: subsetLabel(nfa, ids),
      x: 400 + ring * Math.cos(angle),
      y: 280 + ring * Math.sin(angle),
      isStart: key === startKey,
      isAccept: ids.some((id) => stateById(nfa, id)?.isAccept),
    }
  })

  const idFor = (key: string) => (key === '' ? 'empty' : key)
  const transitions: Transition[] = rawTransitions.map((transition, index) => ({
    id: `t-${index}`,
    from: idFor(transition.from),
    to: idFor(transition.to),
    symbol: transition.symbol,
  }))

  return { kind: 'DFA', states, transitions }
}
