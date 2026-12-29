import { describe, expect, it } from 'vitest'
import { EXAMPLES } from './examples.ts'
import { parseMachine, serializeMachine } from './storage.ts'

describe('machine JSON', () => {
  it('round-trips an example machine', () => {
    const original = EXAMPLES[0]!.machine
    const parsed = parseMachine(serializeMachine(original))
    expect(parsed).toEqual(original)
  })

  it('rejects JSON that is not a machine', () => {
    expect(() => parseMachine('{"kind":"PDA"}')).toThrow(/DFA/)
    expect(() => parseMachine('[]')).toThrow(/machine object/)
  })
})
