export const STATE_RADIUS = 28

export interface Point {
  x: number
  y: number
}

export interface DrawnEdge {
  path: string
  labelX: number
  labelY: number
  end: Point
  angle: number
}

function norm(dx: number, dy: number): Point {
  const length = Math.hypot(dx, dy) || 1
  return { x: dx / length, y: dy / length }
}

/** Circle radius that still fits the state label. */
export function radiusForLabel(label: string): number {
  return Math.max(STATE_RADIUS, 14 + label.length * 4.6)
}

/** Point on the circle around `center` toward `toward`. */
export function rimPoint(
  center: Point,
  toward: Point,
  radius = STATE_RADIUS,
): Point {
  const direction = norm(toward.x - center.x, toward.y - center.y)
  return {
    x: center.x + direction.x * radius,
    y: center.y + direction.y * radius,
  }
}

export function selfLoop(center: Point, radius = STATE_RADIUS): DrawnEdge {
  const start = { x: center.x - 12, y: center.y - radius + 2 }
  const end = { x: center.x + 12, y: center.y - radius + 2 }
  const c1 = { x: center.x - 36, y: center.y - radius - 50 }
  const c2 = { x: center.x + 36, y: center.y - radius - 50 }
  return {
    path: `M ${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`,
    labelX: center.x,
    labelY: center.y - radius - 58,
    end,
    angle: Math.PI / 2.4,
  }
}

export function straightOrCurved(
  from: Point,
  to: Point,
  curve: number,
  fromRadius = STATE_RADIUS,
  toRadius = STATE_RADIUS,
): DrawnEdge {
  if (curve === 0) {
    const start = rimPoint(from, to, fromRadius)
    const end = rimPoint(to, from, toRadius)
    return {
      path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
      labelX: (start.x + end.x) / 2,
      labelY: (start.y + end.y) / 2 - 12,
      end,
      angle: Math.atan2(end.y - start.y, end.x - start.x),
    }
  }

  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  const direction = norm(to.x - from.x, to.y - from.y)
  const offset = { x: -direction.y * curve, y: direction.x * curve }
  const control = { x: mid.x + offset.x, y: mid.y + offset.y }
  const start = rimPoint(from, control, fromRadius)
  const end = rimPoint(to, control, toRadius)
  const tangent = { x: end.x - control.x, y: end.y - control.y }

  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    labelX: (control.x + mid.x) / 2,
    labelY: (control.y + mid.y) / 2 - 8,
    end,
    angle: Math.atan2(tangent.y, tangent.x),
  }
}

export function arrowHead(end: Point, angle: number, size = 11): string {
  const left = {
    x: end.x - size * Math.cos(angle - Math.PI / 7),
    y: end.y - size * Math.sin(angle - Math.PI / 7),
  }
  const right = {
    x: end.x - size * Math.cos(angle + Math.PI / 7),
    y: end.y - size * Math.sin(angle + Math.PI / 7),
  }
  return `${end.x},${end.y} ${left.x},${left.y} ${right.x},${right.y}`
}

export function startArrow(
  center: Point,
  radius = STATE_RADIUS,
): { path: string; end: Point; angle: number } {
  const end = { x: center.x - radius, y: center.y }
  const start = { x: end.x - 36, y: end.y }
  return {
    path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
    end,
    angle: 0,
  }
}

export function curveAmount(
  fromId: string,
  toId: string,
  hasReverse: boolean,
): number {
  if (fromId === toId) return 0
  if (!hasReverse) return 0
  // Same sign for both directions: reversing the endpoints already
  // flips the perpendicular, so the two arrows land on opposite sides.
  return 52
}
