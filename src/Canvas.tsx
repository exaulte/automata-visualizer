import { useMemo, useRef, type PointerEvent } from 'react'
import type { Automaton, AutomatonState } from './types.ts'
import {
  arrowHead,
  curveAmount,
  radiusForLabel,
  selfLoop,
  startArrow,
  straightOrCurved,
  type Point,
} from './geometry.ts'

export type EditorMode = 'select' | 'state' | 'transition' | 'delete'

export type Selection =
  | { type: 'state'; id: string }
  | { type: 'edge'; from: string; to: string }
  | null

interface EdgeGroup {
  from: string
  to: string
  symbols: string[]
}

interface CanvasProps {
  machine: Automaton
  mode: EditorMode
  selection: Selection
  pendingFrom: string | null
  activeIds: string[]
  onCanvasClick: (point: Point) => void
  onStateClick: (id: string) => void
  onEdgeClick: (from: string, to: string) => void
  onMoveState: (id: string, point: Point) => void
}

function groupEdges(machine: Automaton): EdgeGroup[] {
  const groups = new Map<string, EdgeGroup>()
  for (const transition of machine.transitions) {
    const key = `${transition.from}→${transition.to}`
    const existing = groups.get(key)
    if (existing) {
      if (!existing.symbols.includes(transition.symbol)) {
        existing.symbols.push(transition.symbol)
      }
    } else {
      groups.set(key, {
        from: transition.from,
        to: transition.to,
        symbols: [transition.symbol],
      })
    }
  }
  return [...groups.values()]
}

function viewBoxFor(states: AutomatonState[]): string {
  if (states.length === 0) return '0 0 840 560'
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const state of states) {
    const radius = radiusForLabel(state.label)
    minX = Math.min(minX, state.x - radius - 56)
    minY = Math.min(minY, state.y - radius - 78)
    maxX = Math.max(maxX, state.x + radius + 40)
    maxY = Math.max(maxY, state.y + radius + 40)
  }
  const width = Math.max(420, maxX - minX)
  const height = Math.max(280, maxY - minY)
  return `${minX} ${minY} ${width} ${height}`
}

function svgPoint(svg: SVGSVGElement, event: PointerEvent): Point {
  const point = svg.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: event.clientX, y: event.clientY }
  const mapped = point.matrixTransform(ctm.inverse())
  return { x: mapped.x, y: mapped.y }
}

export default function Canvas({
  machine,
  mode,
  selection,
  pendingFrom,
  activeIds,
  onCanvasClick,
  onStateClick,
  onEdgeClick,
  onMoveState,
}: CanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const dragId = useRef<string | null>(null)
  const moved = useRef(false)

  const statesById = useMemo(() => {
    const map = new Map<string, AutomatonState>()
    for (const state of machine.states) map.set(state.id, state)
    return map
  }, [machine.states])

  const edges = useMemo(() => groupEdges(machine), [machine])
  const reverseKeys = useMemo(() => {
    const keys = new Set(edges.map((edge) => `${edge.from}→${edge.to}`))
    return keys
  }, [edges])
  const viewBox = useMemo(() => viewBoxFor(machine.states), [machine.states])
  const [vbX, vbY, vbW, vbH] = viewBox.split(' ').map(Number)

  const active = new Set(activeIds)

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg) return
    const target = event.target as Element
    const stateNode = target.closest('[data-state-id]')
    if (stateNode) {
      const id = stateNode.getAttribute('data-state-id')!
      dragId.current = id
      moved.current = false
      svg.setPointerCapture(event.pointerId)
      return
    }
    const edgeNode = target.closest('[data-edge]')
    if (edgeNode) {
      const [from, to] = edgeNode.getAttribute('data-edge')!.split('→')
      onEdgeClick(from!, to!)
      return
    }
    onCanvasClick(svgPoint(svg, event))
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg || !dragId.current || mode !== 'select') return
    moved.current = true
    onMoveState(dragId.current, svgPoint(svg, event))
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    const id = dragId.current
    dragId.current = null
    if (!id) return
    if (!moved.current) onStateClick(id)
    svgRef.current?.releasePointerCapture(event.pointerId)
  }

  return (
    <svg
      ref={svgRef}
      className="canvas"
      viewBox={viewBox}
      role="img"
      aria-label="Automaton diagram"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <defs>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e4ddd0" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#grid)" />

      {edges.map((edge) => {
        const from = statesById.get(edge.from)
        const to = statesById.get(edge.to)
        if (!from || !to) return null
        const loop = edge.from === edge.to
        const hasReverse = reverseKeys.has(`${edge.to}→${edge.from}`) && !loop
        const fromRadius = radiusForLabel(from.label)
        const toRadius = radiusForLabel(to.label)
        const drawn = loop
          ? selfLoop(from, fromRadius)
          : straightOrCurved(
              from,
              to,
              curveAmount(edge.from, edge.to, hasReverse),
              fromRadius,
              toRadius,
            )
        const selected =
          selection?.type === 'edge' && selection.from === edge.from && selection.to === edge.to
        return (
          <g
            key={`${edge.from}→${edge.to}`}
            data-edge={`${edge.from}→${edge.to}`}
            className={selected ? 'edge selected' : 'edge'}
          >
            <path d={drawn.path} className="edge-hit" />
            <path d={drawn.path} className="edge-line" />
            <polygon points={arrowHead(drawn.end, drawn.angle)} className="edge-arrow" />
            <text x={drawn.labelX} y={drawn.labelY} className="edge-label">
              {edge.symbols.join(', ')}
            </text>
          </g>
        )
      })}

      {machine.states.map((state) => {
        const isActive = active.has(state.id)
        const isSelected = selection?.type === 'state' && selection.id === state.id
        const isPending = pendingFrom === state.id
        const classes = [
          'state',
          isActive ? 'active' : '',
          isSelected ? 'selected' : '',
          isPending ? 'pending' : '',
          state.isAccept ? 'accept' : '',
        ]
          .filter(Boolean)
          .join(' ')
        const radius = radiusForLabel(state.label)
        const arrow = state.isStart ? startArrow(state, radius) : null
        return (
          <g key={state.id} data-state-id={state.id} className={classes}>
            {arrow && (
              <>
                <path d={arrow.path} className="start-arrow" />
                <polygon points={arrowHead(arrow.end, arrow.angle)} className="start-head" />
              </>
            )}
            <circle cx={state.x} cy={state.y} r={radius} className="state-body" />
            {state.isAccept && (
              <circle cx={state.x} cy={state.y} r={radius - 5} className="state-accept" />
            )}
            <text x={state.x} y={state.y + 5} className="state-label">
              {state.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
