import { useEffect, useMemo, useRef, useState } from 'react'
import Canvas, { type EditorMode, type Selection } from './Canvas.tsx'
import {
  cloneMachine,
  makeId,
  nextStateLabel,
  normalizeSymbol,
  trace,
  validate,
} from './automaton.ts'
import { EXAMPLES } from './examples.ts'
import { nfaToDfa } from './subset.ts'
import {
  downloadMachine,
  loadMachine,
  parseMachine,
  saveMachine,
} from './storage.ts'
import type { Automaton, MachineKind } from './types.ts'
import { EPSILON } from './types.ts'
import type { Point } from './geometry.ts'

function startingMachine(): Automaton {
  return loadMachine() ?? cloneMachine(EXAMPLES[0]!.machine)
}

export default function App() {
  const [machine, setMachine] = useState<Automaton>(startingMachine)
  const [mode, setMode] = useState<EditorMode>('select')
  const [selection, setSelection] = useState<Selection>(null)
  const [pendingFrom, setPendingFrom] = useState<string | null>(null)
  const [symbolDraft, setSymbolDraft] = useState('0')
  const [pendingTo, setPendingTo] = useState<string | null>(null)
  const [input, setInput] = useState('110')
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const issues = useMemo(() => validate(machine), [machine])
  const steps = useMemo(() => trace(machine, input), [machine, input])
  const step = steps[Math.min(stepIndex, steps.length - 1)] ?? steps[0]!
  const finished = step.status !== 'running'
  const simKey = useMemo(
    () =>
      JSON.stringify({
        kind: machine.kind,
        states: machine.states.map((state) => [state.id, state.isStart, state.isAccept]),
        transitions: machine.transitions,
      }),
    [machine],
  )

  useEffect(() => {
    saveMachine(machine)
  }, [machine])

  useEffect(() => {
    setStepIndex(0)
    setPlaying(false)
  }, [simKey, input])

  useEffect(() => {
    if (!playing) return
    if (stepIndex >= steps.length - 1) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStepIndex((index) => index + 1), 650)
    return () => window.clearTimeout(timer)
  }, [playing, stepIndex, steps.length])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPendingFrom(null)
        setPendingTo(null)
        setMode('select')
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selection) {
        const tag = (event.target as HTMLElement).tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA') return
        event.preventDefault()
        deleteSelection()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function updateMachine(next: Automaton) {
    setMachine(next)
    setNotice(null)
  }

  function loadExample(id: string) {
    const example = EXAMPLES.find((item) => item.id === id)
    if (!example) return
    updateMachine(cloneMachine(example.machine))
    setSelection(null)
    setPendingFrom(null)
    setPendingTo(null)
    setInput(example.machine.kind === 'NFA' ? '0101' : example.id === 'div3' ? '110' : 'bab')
  }

  function setKind(kind: MachineKind) {
    updateMachine({ ...machine, kind })
  }

  function addState(point: Point) {
    const id = makeId('q')
    const state = {
      id,
      label: nextStateLabel(machine),
      x: point.x,
      y: point.y,
      isStart: machine.states.length === 0,
      isAccept: false,
    }
    updateMachine({ ...machine, states: [...machine.states, state] })
    setSelection({ type: 'state', id })
  }

  function deleteState(id: string) {
    updateMachine({
      ...machine,
      states: machine.states.filter((state) => state.id !== id),
      transitions: machine.transitions.filter(
        (transition) => transition.from !== id && transition.to !== id,
      ),
    })
    setSelection(null)
  }

  function deleteEdge(from: string, to: string) {
    updateMachine({
      ...machine,
      transitions: machine.transitions.filter(
        (transition) => !(transition.from === from && transition.to === to),
      ),
    })
    setSelection(null)
  }

  function deleteSelection() {
    if (!selection) return
    if (selection.type === 'state') deleteState(selection.id)
    else deleteEdge(selection.from, selection.to)
  }

  function handleCanvasClick(point: Point) {
    if (mode === 'state') {
      addState(point)
      return
    }
    setSelection(null)
    setPendingFrom(null)
    setPendingTo(null)
  }

  function handleStateClick(id: string) {
    if (mode === 'delete') {
      deleteState(id)
      return
    }
    if (mode === 'transition') {
      if (!pendingFrom) {
        setPendingFrom(id)
        setSelection({ type: 'state', id })
        return
      }
      setPendingTo(id)
      setSymbolDraft(machine.kind === 'NFA' ? '0' : alphabetHint())
      return
    }
    setSelection({ type: 'state', id })
  }

  function alphabetHint(): string {
    const symbols = machine.transitions.map((transition) => transition.symbol)
    return symbols[0] ?? '0'
  }

  function handleEdgeClick(from: string, to: string) {
    if (mode === 'delete') {
      deleteEdge(from, to)
      return
    }
    setSelection({ type: 'edge', from, to })
  }

  function confirmTransition() {
    if (!pendingFrom || !pendingTo) return
    const symbol = normalizeSymbol(symbolDraft)
    if (!symbol) return
    if (machine.kind === 'DFA' && symbol === EPSILON) {
      setNotice('A DFA cannot use ε-transitions.')
      return
    }
    updateMachine({
      ...machine,
      transitions: [
        ...machine.transitions,
        { id: makeId('t'), from: pendingFrom, to: pendingTo, symbol },
      ],
    })
    setPendingFrom(null)
    setPendingTo(null)
    setSelection(null)
    setMode('select')
  }

  function markStart(id: string) {
    updateMachine({
      ...machine,
      states: machine.states.map((state) => ({ ...state, isStart: state.id === id })),
    })
  }

  function toggleAccept(id: string) {
    updateMachine({
      ...machine,
      states: machine.states.map((state) =>
        state.id === id ? { ...state, isAccept: !state.isAccept } : state,
      ),
    })
  }

  function renameState(id: string, label: string) {
    updateMachine({
      ...machine,
      states: machine.states.map((state) => (state.id === id ? { ...state, label } : state)),
    })
  }

  function convertToDfa() {
    if (machine.kind !== 'NFA') return
    updateMachine(nfaToDfa(machine))
    setSelection(null)
    setNotice('Converted with subset construction. Each DFA state is a set of NFA states.')
  }

  async function importFile(file: File) {
    try {
      const parsed = parseMachine(await file.text())
      updateMachine(parsed)
      setSelection(null)
      setNotice('Imported machine from JSON.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import that file.')
    }
  }

  const selectedState =
    selection?.type === 'state'
      ? machine.states.find((state) => state.id === selection.id)
      : undefined
  const selectedEdges =
    selection?.type === 'edge'
      ? machine.transitions.filter(
          (transition) =>
            transition.from === selection.from && transition.to === selection.to,
        )
      : []

  const consumed = input.slice(0, step.index)
  const currentSymbol = step.remaining[0]

  return (
    <div className="app">
      <header className="top">
        <div>
          <p className="eyebrow">Daniel Ramirez · Theory of Computation</p>
          <h1>Automata Visualizer</h1>
          <p className="lede">Build a DFA or NFA, then step through a string until it accepts or rejects.</p>
        </div>
        <div className="kind-toggle" role="group" aria-label="Machine type">
          <button className={machine.kind === 'DFA' ? 'on' : ''} onClick={() => setKind('DFA')}>
            DFA
          </button>
          <button className={machine.kind === 'NFA' ? 'on' : ''} onClick={() => setKind('NFA')}>
            NFA
          </button>
        </div>
      </header>

      <div className="toolbar">
        {(
          [
            ['select', 'Select'],
            ['state', 'Add state'],
            ['transition', 'Add transition'],
            ['delete', 'Delete'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={mode === value ? 'on' : ''}
            onClick={() => {
              setMode(value)
              setPendingFrom(null)
              setPendingTo(null)
            }}
          >
            {label}
          </button>
        ))}
        <label className="example-picker">
          Example
          <select
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) loadExample(event.target.value)
              event.target.value = ''
            }}
          >
            <option value="" disabled>
              Load…
            </option>
            {EXAMPLES.map((example) => (
              <option key={example.id} value={example.id}>
                {example.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <main className="layout">
        <section className="stage">
          <Canvas
            machine={machine}
            mode={mode}
            selection={selection}
            pendingFrom={pendingFrom}
            activeIds={step.current}
            onCanvasClick={handleCanvasClick}
            onStateClick={handleStateClick}
            onEdgeClick={handleEdgeClick}
            onMoveState={(id, point) => {
              setMachine((current) => ({
                ...current,
                states: current.states.map((state) =>
                  state.id === id ? { ...state, x: point.x, y: point.y } : state,
                ),
              }))
            }}
          />
          <p className="hint">
            {mode === 'select' && 'Drag a state to move it. Click a state or arrow to edit it.'}
            {mode === 'state' && 'Click the canvas to place a new state.'}
            {mode === 'transition' &&
              (pendingFrom
                ? 'Click the destination state, then enter the symbol.'
                : 'Click the source state.')}
            {mode === 'delete' && 'Click a state or transition to remove it.'}
          </p>
        </section>

        <aside className="panel">
          <section>
            <h2>Simulate</h2>
            <label className="field">
              Input string
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
            </label>
            <div className="tape" aria-live="polite">
              <span className="consumed">{consumed || '·'}</span>
              {currentSymbol && <span className="head">{currentSymbol}</span>}
              <span className="rest">{step.remaining.slice(currentSymbol ? 1 : 0)}</span>
            </div>
            <p className="active-states">
              Current:{' '}
              {step.current.length === 0
                ? 'none'
                : step.current
                    .map((id) => machine.states.find((state) => state.id === id)?.label ?? id)
                    .join(', ')}
            </p>
            <div className="sim-buttons">
              <button onClick={() => setStepIndex(0)} disabled={stepIndex === 0}>
                Reset
              </button>
              <button
                onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
                disabled={stepIndex === 0}
              >
                Back
              </button>
              <button
                onClick={() => setStepIndex((index) => Math.min(steps.length - 1, index + 1))}
                disabled={stepIndex >= steps.length - 1}
              >
                Next
              </button>
              <button
                className="primary"
                onClick={() => setPlaying((value) => !value)}
                disabled={finished && !playing}
              >
                {playing ? 'Pause' : 'Play'}
              </button>
            </div>
            {finished && (
              <p className={step.status === 'accept' ? 'verdict accept' : 'verdict reject'}>
                {step.status === 'accept' ? 'ACCEPT' : 'REJECT'}
              </p>
            )}
          </section>

          <section>
            <h2>Selection</h2>
            {!selection && <p className="muted">Nothing selected.</p>}
            {selectedState && (
              <div className="stack">
                <label className="field">
                  Label
                  <input
                    value={selectedState.label}
                    onChange={(event) => renameState(selectedState.id, event.target.value)}
                  />
                </label>
                <div className="row">
                  <button onClick={() => markStart(selectedState.id)}>Make start</button>
                  <button onClick={() => toggleAccept(selectedState.id)}>
                    {selectedState.isAccept ? 'Unmark accept' : 'Mark accept'}
                  </button>
                </div>
                <button className="danger" onClick={() => deleteState(selectedState.id)}>
                  Delete state
                </button>
              </div>
            )}
            {selection?.type === 'edge' && (
              <div className="stack">
                <p>
                  Transitions {machine.states.find((s) => s.id === selection.from)?.label} →{' '}
                  {machine.states.find((s) => s.id === selection.to)?.label}
                </p>
                <ul className="plain">
                  {selectedEdges.map((transition) => (
                    <li key={transition.id}>
                      <code>{transition.symbol}</code>
                      <button
                        onClick={() =>
                          updateMachine({
                            ...machine,
                            transitions: machine.transitions.filter(
                              (item) => item.id !== transition.id,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section>
            <h2>Checks</h2>
            {issues.length === 0 ? (
              <p className="ok">No problems found.</p>
            ) : (
              <ul className="issues">
                {issues.map((issue, index) => (
                  <li key={index} className={issue.level}>
                    {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>Machine</h2>
            <div className="row wrap">
              <button onClick={() => downloadMachine(machine)}>Export JSON</button>
              <button onClick={() => fileRef.current?.click()}>Import JSON</button>
              {machine.kind === 'NFA' && (
                <button className="primary" onClick={convertToDfa}>
                  Convert to DFA
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void importFile(file)
                event.target.value = ''
              }}
            />
            <p className="muted">The current machine is saved in this browser automatically.</p>
            {notice && <p className="notice">{notice}</p>}
          </section>
        </aside>
      </main>

      {pendingFrom && pendingTo && (
        <div className="dialog-backdrop">
          <form
            className="dialog"
            onSubmit={(event) => {
              event.preventDefault()
              confirmTransition()
            }}
          >
            <h2>Transition symbol</h2>
            <p>
              {machine.states.find((state) => state.id === pendingFrom)?.label} →{' '}
              {machine.states.find((state) => state.id === pendingTo)?.label}
            </p>
            <label className="field">
              Symbol {machine.kind === 'NFA' ? '(use ε for epsilon)' : ''}
              <input
                value={symbolDraft}
                onChange={(event) => setSymbolDraft(event.target.value)}
                autoFocus
              />
            </label>
            <div className="row">
              <button type="submit" className="primary">
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingFrom(null)
                  setPendingTo(null)
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
