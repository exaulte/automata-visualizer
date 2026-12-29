import { describe, expect, it } from 'vitest'
import {
  alphabetOf,
  epsilonClosure,
  initialActive,
  nextStateLabel,
  trace,
  validate,
} from './automaton.ts'
import { EXAMPLES } from './examples.ts'
import type { Automaton } from './types.ts'

const div3 = EXAMPLES[0]!.machine
const endsAb = EXAMPLES[1]!.machine
const nfa101 = EXAMPLES[2]!.machine

function lastStatus(machine: Automaton, input: string) {
  const steps = trace(machine, input)
  return steps[steps.length - 1]!.status
}

describe('alphabetOf', () => {
  it('collects unique non-epsilon symbols', () => {
    expect(alphabetOf(div3)).toEqual(['0', '1'])
    expect(alphabetOf(endsAb)).toEqual(['a', 'b'])
  })
})

describe('nextStateLabel', () => {
  it('continues the numbering already used in the machine', () => {
    expect(nextStateLabel(div3)).toBe('r3')
    expect(nextStateLabel(endsAb)).toBe('q3')
  })
})

describe('DFA simulation', () => {
  it('accepts binary strings divisible by 3, including the empty string', () => {
    expect(lastStatus(div3, '')).toBe('accept')
    expect(lastStatus(div3, '0')).toBe('accept')
    expect(lastStatus(div3, '11')).toBe('accept')
    expect(lastStatus(div3, '110')).toBe('accept')
    expect(lastStatus(div3, '1001')).toBe('accept')
  })

  it('rejects binary strings not divisible by 3', () => {
    expect(lastStatus(div3, '1')).toBe('reject')
    expect(lastStatus(div3, '10')).toBe('reject')
    expect(lastStatus(div3, '100')).toBe('reject')
  })

  it('accepts strings that end in ab', () => {
    expect(lastStatus(endsAb, 'ab')).toBe('accept')
    expect(lastStatus(endsAb, 'aab')).toBe('accept')
    expect(lastStatus(endsAb, 'bab')).toBe('accept')
  })

  it('rejects strings that do not end in ab', () => {
    expect(lastStatus(endsAb, '')).toBe('reject')
    expect(lastStatus(endsAb, 'a')).toBe('reject')
    expect(lastStatus(endsAb, 'ba')).toBe('reject')
    expect(lastStatus(endsAb, 'aba')).toBe('reject')
  })

  it('records remaining input at each step', () => {
    const steps = trace(endsAb, 'ab')
    expect(steps.map((step) => step.remaining)).toEqual(['ab', 'b', ''])
    expect(steps[1]!.current).toEqual(['q1'])
    expect(steps[2]!.status).toBe('accept')
  })

  it('rejects as soon as a DFA has no transition', () => {
    const broken: Automaton = {
      kind: 'DFA',
      states: [{ id: 'q0', label: 'q0', x: 0, y: 0, isStart: true, isAccept: true }],
      transitions: [],
    }
    const steps = trace(broken, 'a')
    expect(steps[steps.length - 1]!.status).toBe('reject')
    expect(steps[steps.length - 1]!.current).toEqual([])
  })
})

describe('NFA simulation', () => {
  it('accepts strings that contain 101', () => {
    expect(lastStatus(nfa101, '101')).toBe('accept')
    expect(lastStatus(nfa101, '0101')).toBe('accept')
    expect(lastStatus(nfa101, '1010')).toBe('accept')
    expect(lastStatus(nfa101, '11011')).toBe('accept')
  })

  it('rejects strings that do not contain 101', () => {
    expect(lastStatus(nfa101, '')).toBe('reject')
    expect(lastStatus(nfa101, '11')).toBe('reject')
    expect(lastStatus(nfa101, '100')).toBe('reject')
    expect(lastStatus(nfa101, '000')).toBe('reject')
  })

  it('keeps every live branch while reading', () => {
    const steps = trace(nfa101, '1')
    expect(steps[1]!.current).toEqual(['n0', 'n1'])
  })

  it('follows epsilon transitions before and after a symbol', () => {
    const machine: Automaton = {
      kind: 'NFA',
      states: [
        { id: 's', label: 's', x: 0, y: 0, isStart: true, isAccept: false },
        { id: 'a', label: 'a', x: 0, y: 0, isStart: false, isAccept: false },
        { id: 'b', label: 'b', x: 0, y: 0, isStart: false, isAccept: true },
      ],
      transitions: [
        { id: 't1', from: 's', to: 'a', symbol: 'ε' },
        { id: 't2', from: 'a', to: 'b', symbol: '0' },
      ],
    }
    expect(initialActive(machine)).toEqual(['a', 's'])
    expect(epsilonClosure(machine, ['s'])).toEqual(['a', 's'])
    expect(lastStatus(machine, '0')).toBe('accept')
    expect(lastStatus(machine, '1')).toBe('reject')
  })
})

describe('validate', () => {
  it('warns when a DFA is missing a transition', () => {
    const incomplete: Automaton = {
      ...div3,
      transitions: div3.transitions.filter((transition) => transition.id !== 'd6'),
    }
    const messages = validate(incomplete).map((issue) => issue.message)
    expect(messages.some((message) => message.includes("Missing transition: r2"))).toBe(true)
  })

  it('warns when a DFA has duplicate transitions', () => {
    const duplicate: Automaton = {
      ...div3,
      transitions: [
        ...div3.transitions,
        { id: 'dup', from: 'r0', to: 'r1', symbol: '0' },
      ],
    }
    const messages = validate(duplicate).map((issue) => issue.message)
    expect(messages.some((message) => message.includes('Duplicate transitions: r0'))).toBe(true)
  })

  it('errors when there is no start state', () => {
    const noStart: Automaton = {
      ...endsAb,
      states: endsAb.states.map((state) => ({ ...state, isStart: false })),
    }
    expect(validate(noStart).some((issue) => issue.level === 'error')).toBe(true)
  })

  it('reports a complete example DFA as valid', () => {
    expect(validate(div3)).toEqual([])
    expect(validate(endsAb)).toEqual([])
  })
})
