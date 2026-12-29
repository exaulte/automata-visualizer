export type MachineKind = 'DFA' | 'NFA'

export interface AutomatonState {
  id: string
  label: string
  x: number
  y: number
  isStart: boolean
  isAccept: boolean
}

export interface Transition {
  id: string
  from: string
  to: string
  /** One input symbol, or "ε" for an NFA epsilon move. */
  symbol: string
}

export interface Automaton {
  kind: MachineKind
  states: AutomatonState[]
  transitions: Transition[]
}

export type IssueLevel = 'error' | 'warning'

export interface Issue {
  level: IssueLevel
  message: string
}

export type TraceStatus = 'running' | 'accept' | 'reject'

export interface TraceStep {
  /** How many input symbols have been consumed. */
  index: number
  /** Active state ids after this step. */
  current: string[]
  remaining: string
  status: TraceStatus
}

export const EPSILON = 'ε'
