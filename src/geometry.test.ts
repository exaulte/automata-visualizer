import { describe, expect, it } from 'vitest'
import { curveAmount, straightOrCurved } from './geometry.ts'

describe('reverse transitions', () => {
  it('draws the two directions on opposite curves', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 120, y: 0 }
    const forward = straightOrCurved(a, b, curveAmount('a', 'b', true))
    const back = straightOrCurved(b, a, curveAmount('b', 'a', true))
    expect(forward.path).not.toBe(back.path)
    expect(forward.labelY).not.toBe(back.labelY)
  })
})
