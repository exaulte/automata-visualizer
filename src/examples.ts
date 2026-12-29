import type { Automaton } from './types.ts'

export interface Example {
  id: string
  name: string
  blurb: string
  machine: Automaton
}

/** Remainder modulo 3 while reading a binary number from the left. */
const divisibleBy3: Automaton = {
  kind: 'DFA',
  states: [
    { id: 'r0', label: 'r0', x: 180, y: 240, isStart: true, isAccept: true },
    { id: 'r1', label: 'r1', x: 420, y: 130, isStart: false, isAccept: false },
    { id: 'r2', label: 'r2', x: 420, y: 350, isStart: false, isAccept: false },
  ],
  transitions: [
    { id: 'd1', from: 'r0', to: 'r0', symbol: '0' },
    { id: 'd2', from: 'r0', to: 'r1', symbol: '1' },
    { id: 'd3', from: 'r1', to: 'r2', symbol: '0' },
    { id: 'd4', from: 'r1', to: 'r0', symbol: '1' },
    { id: 'd5', from: 'r2', to: 'r1', symbol: '0' },
    { id: 'd6', from: 'r2', to: 'r2', symbol: '1' },
  ],
}

const endsWithAb: Automaton = {
  kind: 'DFA',
  states: [
    { id: 'q0', label: 'q0', x: 160, y: 240, isStart: true, isAccept: false },
    { id: 'q1', label: 'q1', x: 360, y: 240, isStart: false, isAccept: false },
    { id: 'q2', label: 'q2', x: 560, y: 240, isStart: false, isAccept: true },
  ],
  transitions: [
    { id: 'e1', from: 'q0', to: 'q1', symbol: 'a' },
    { id: 'e2', from: 'q0', to: 'q0', symbol: 'b' },
    { id: 'e3', from: 'q1', to: 'q1', symbol: 'a' },
    { id: 'e4', from: 'q1', to: 'q2', symbol: 'b' },
    { id: 'e5', from: 'q2', to: 'q1', symbol: 'a' },
    { id: 'e6', from: 'q2', to: 'q0', symbol: 'b' },
  ],
}

const contains101: Automaton = {
  kind: 'NFA',
  states: [
    { id: 'n0', label: 'q0', x: 140, y: 240, isStart: true, isAccept: false },
    { id: 'n1', label: 'q1', x: 320, y: 240, isStart: false, isAccept: false },
    { id: 'n2', label: 'q2', x: 500, y: 240, isStart: false, isAccept: false },
    { id: 'n3', label: 'q3', x: 680, y: 240, isStart: false, isAccept: true },
  ],
  transitions: [
    { id: 'c1', from: 'n0', to: 'n0', symbol: '0' },
    { id: 'c2', from: 'n0', to: 'n0', symbol: '1' },
    { id: 'c3', from: 'n0', to: 'n1', symbol: '1' },
    { id: 'c4', from: 'n1', to: 'n2', symbol: '0' },
    { id: 'c5', from: 'n2', to: 'n3', symbol: '1' },
    { id: 'c6', from: 'n3', to: 'n3', symbol: '0' },
    { id: 'c7', from: 'n3', to: 'n3', symbol: '1' },
  ],
}

export const EXAMPLES: Example[] = [
  {
    id: 'div3',
    name: 'Binary divisible by 3',
    blurb: 'DFA whose state is the number read so far, modulo 3.',
    machine: divisibleBy3,
  },
  {
    id: 'ends-ab',
    name: "Strings ending in 'ab'",
    blurb: 'DFA that remembers whether it just saw a, or ab.',
    machine: endsWithAb,
  },
  {
    id: 'nfa-101',
    name: "NFA: contains '101'",
    blurb: 'NFA that guesses where the substring 101 begins.',
    machine: contains101,
  },
]

export function exampleById(id: string): Example | undefined {
  return EXAMPLES.find((example) => example.id === id)
}
