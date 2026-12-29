import type { Automaton, AutomatonState, MachineKind, Transition } from './types.ts'

const STORAGE_KEY = 'automata-visualizer.machine'

function isKind(value: unknown): value is MachineKind {
  return value === 'DFA' || value === 'NFA'
}

function isState(value: unknown): value is AutomatonState {
  if (!value || typeof value !== 'object') return false
  const state = value as Record<string, unknown>
  return (
    typeof state.id === 'string' &&
    typeof state.label === 'string' &&
    typeof state.x === 'number' &&
    typeof state.y === 'number' &&
    typeof state.isStart === 'boolean' &&
    typeof state.isAccept === 'boolean'
  )
}

function isTransition(value: unknown): value is Transition {
  if (!value || typeof value !== 'object') return false
  const transition = value as Record<string, unknown>
  return (
    typeof transition.id === 'string' &&
    typeof transition.from === 'string' &&
    typeof transition.to === 'string' &&
    typeof transition.symbol === 'string'
  )
}

export function parseMachine(raw: string): Automaton {
  const data: unknown = JSON.parse(raw)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON must describe a machine object.')
  }
  const machine = data as Record<string, unknown>
  if (!isKind(machine.kind)) {
    throw new Error('Machine kind must be "DFA" or "NFA".')
  }
  if (!Array.isArray(machine.states) || !machine.states.every(isState)) {
    throw new Error('Machine states are missing or malformed.')
  }
  if (!Array.isArray(machine.transitions) || !machine.transitions.every(isTransition)) {
    throw new Error('Machine transitions are missing or malformed.')
  }
  return {
    kind: machine.kind,
    states: machine.states,
    transitions: machine.transitions,
  }
}

export function serializeMachine(machine: Automaton): string {
  return JSON.stringify(machine, null, 2)
}

export function saveMachine(machine: Automaton): void {
  localStorage.setItem(STORAGE_KEY, serializeMachine(machine))
}

export function loadMachine(): Automaton | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    return parseMachine(raw)
  } catch {
    return null
  }
}

export function downloadMachine(machine: Automaton): void {
  const blob = new Blob([serializeMachine(machine)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${machine.kind.toLowerCase()}.json`
  link.click()
  URL.revokeObjectURL(url)
}
