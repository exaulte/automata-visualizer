import { describe, expect, it } from 'vitest'
import { trace, validate } from './automaton.ts'
import { EXAMPLES } from './examples.ts'
import { nfaToDfa } from './subset.ts'
import type { Automaton } from './types.ts'

const nfa101 = EXAMPLES[2]!.machine

function lastStatus(machine: Automaton, input: string) {
  const steps = trace(machine, input)
  return steps[steps.length - 1]!.status
}

describe('nfaToDfa', () => {
  const dfa = nfaToDfa(nfa101)

  it('produces a DFA with one start state', () => {
    expect(dfa.kind).toBe('DFA')
    expect(dfa.states.filter((state) => state.isStart)).toHaveLength(1)
    expect(validate(dfa)).toEqual([])
  })

  it('accepts the same strings as the original NFA', () => {
    const samples = ['', '0', '1', '10', '11', '101', '0101', '100', '11011', '000', '1010']
    for (const input of samples) {
      expect(lastStatus(dfa, input)).toBe(lastStatus(nfa101, input))
    }
  })

  it('closes epsilon moves while converting', () => {
    const nfa: Automaton = {
      kind: 'NFA',
      states: [
        { id: 's', label: 's', x: 0, y: 0, isStart: true, isAccept: false },
        { id: 'a', label: 'a', x: 0, y: 0, isStart: false, isAccept: true },
      ],
      transitions: [{ id: 'e', from: 's', to: 'a', symbol: 'ε' }],
    }
    const converted = nfaToDfa(nfa)
    expect(lastStatus(converted, '')).toBe('accept')
    expect(converted.states[0]!.label).toBe('{a,s}')
  })
})
