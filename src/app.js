import {
  EPSILON,
  minimizeDFA,
  simulate,
  subsetConstruction,
  validateAutomaton,
} from "./automaton.js";
import { PRESETS } from "./presets.js";

const $ = (id) => document.getElementById(id);
const els = {
  preset: $("preset"),
  editor: $("editor"),
  apply: $("apply"),
  errors: $("errors"),
  summary: $("machine-summary"),
  input: $("input-string"),
  tape: $("tape"),
  reset: $("reset"),
  back: $("back"),
  play: $("play"),
  forward: $("forward"),
  status: $("status"),
  diagramTitle: $("diagram-title"),
  diagram: $("diagram"),
  table: $("table"),
  subsetTable: $("subset-table"),
  minimizedNote: $("minimized-note"),
  minimizedTable: $("minimized-table"),
};

let automaton = null;
let run = null;
let stepIndex = 0;
let playTimer = null;

for (const preset of PRESETS) {
  const option = document.createElement("option");
  option.value = preset.id;
  option.textContent = preset.label;
  els.preset.append(option);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

/* ---------------- diagram ---------------- */

function layoutStates(states, width, height) {
  const cx = width / 2;
  const cy = height / 2;
  if (states.length === 1) return new Map([[states[0], { x: cx, y: cy }]]);
  const radius = Math.min(width, height) / 2 - 78;
  return new Map(states.map((state, i) => {
    const angle = (2 * Math.PI * i) / states.length - Math.PI / 2;
    return [state, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) }];
  }));
}

function renderDiagram(currentStates) {
  const width = 640;
  const height = Math.max(320, Math.min(520, 150 + automaton.states.length * 62));
  const pos = layoutStates(automaton.states, width, height);
  const R = 30;
  const current = new Set(currentStates);
  const accept = new Set(automaton.accept);

  // Group symbols by (from, to) so parallel edges become one labeled edge.
  const edges = new Map();
  for (const from of automaton.states) {
    for (const [symbol, targets] of Object.entries(automaton.transitions[from])) {
      for (const to of targets) {
        const key = `${from}→${to}`;
        if (!edges.has(key)) edges.set(key, { from, to, symbols: [] });
        edges.get(key).symbols.push(symbol);
      }
    }
  }
  const hasReverse = (from, to) => edges.has(`${to}→${from}`) && from !== to;

  let svg = `<svg viewBox="0 0 ${width} ${height}" width="${width}" role="img"
      aria-label="State diagram for ${escapeHtml(automaton.name)}">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="#9aa3c7"></path>
      </marker>
      <marker id="arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="#ffb86b"></path>
      </marker>
    </defs>`;

  // Start arrow.
  const startPos = pos.get(automaton.start);
  svg += `<line x1="${startPos.x - R - 44}" y1="${startPos.y}" x2="${startPos.x - R - 4}" y2="${startPos.y}"
      stroke="#9aa3c7" stroke-width="2" marker-end="url(#arrow)"></line>`;

  for (const { from, to, symbols } of edges.values()) {
    const a = pos.get(from);
    const b = pos.get(to);
    const hot = current.has(from);
    const stroke = hot ? "#ffb86b" : "#9aa3c7";
    const marker = hot ? "url(#arrow-hot)" : "url(#arrow)";
    const label = symbols.join(", ");
    if (from === to) {
      const loopR = 24;
      svg += `<path d="M ${a.x - 12} ${a.y - R + 4}
          C ${a.x - loopR - 16} ${a.y - R - 44}, ${a.x + loopR + 16} ${a.y - R - 44}, ${a.x + 12} ${a.y - R + 4}"
          fill="none" stroke="${stroke}" stroke-width="${hot ? 2.6 : 1.8}" marker-end="${marker}"></path>
        <text x="${a.x}" y="${a.y - R - 40}" text-anchor="middle" fill="${stroke}"
          font-size="14" font-weight="650">${escapeHtml(label)}</text>`;
    } else {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      // Curve bidirectional edges apart; keep one-way edges nearly straight.
      const bend = hasReverse(from, to) ? 34 : 10;
      const mx = (a.x + b.x) / 2 - uy * bend;
      const my = (a.y + b.y) / 2 + ux * bend;
      const x1 = a.x + ux * R;
      const y1 = a.y + uy * R;
      const x2 = b.x - ux * (R + 5);
      const y2 = b.y - uy * (R + 5);
      const lx = 0.25 * x1 + 0.5 * mx + 0.25 * x2;
      const ly = 0.25 * y1 + 0.5 * my + 0.25 * y2;
      svg += `<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none"
          stroke="${stroke}" stroke-width="${hot ? 2.6 : 1.8}" marker-end="${marker}"></path>
        <text x="${lx}" y="${ly - 5}" text-anchor="middle" fill="${stroke}"
          font-size="14" font-weight="650">${escapeHtml(label)}</text>`;
    }
  }

  for (const state of automaton.states) {
    const { x, y } = pos.get(state);
    const isCurrent = current.has(state);
    svg += `<circle cx="${x}" cy="${y}" r="${R}"
        fill="${isCurrent ? "#ffb86b" : "#1e2440"}"
        stroke="${isCurrent ? "#ffd8a8" : "#6ea8fe"}" stroke-width="2.4"></circle>`;
    if (accept.has(state)) {
      svg += `<circle cx="${x}" cy="${y}" r="${R - 6}" fill="none"
          stroke="${isCurrent ? "#0b1020" : "#6ea8fe"}" stroke-width="1.8"></circle>`;
    }
    svg += `<text x="${x}" y="${y + 5}" text-anchor="middle"
        fill="${isCurrent ? "#0b1020" : "#e8eaf6"}" font-size="15" font-weight="700">${escapeHtml(state)}</text>`;
  }
  svg += "</svg>";
  els.diagram.innerHTML = svg;
}

/* ---------------- tables ---------------- */

function transitionTable(machine, currentStates = []) {
  const symbols = [...machine.alphabet];
  const hasEpsilon = machine.states.some((s) => (machine.transitions[s]?.[EPSILON] ?? []).length > 0);
  if (hasEpsilon) symbols.push(EPSILON);
  const current = new Set(currentStates);
  const accept = new Set(machine.accept);

  const head = `<tr><th>State</th>${symbols.map((s) => `<th>${escapeHtml(s)}</th>`).join("")}</tr>`;
  const rows = machine.states.map((state) => {
    const marker = `${state === machine.start ? "→ " : ""}${accept.has(state) ? "* " : ""}`;
    const cells = symbols.map((symbol) => {
      const targets = machine.transitions[state]?.[symbol] ?? [];
      return `<td>${targets.length ? escapeHtml(targets.join(", ")) : "—"}</td>`;
    }).join("");
    return `<tr class="${current.has(state) ? "current-row" : ""}">
      <td class="state-cell">${marker}${escapeHtml(state)}</td>${cells}</tr>`;
  }).join("");
  return `<table><thead>${head}</thead><tbody>${rows}</tbody></table>
    <p class="muted">→ start state · * accept state</p>`;
}

function renderDerived() {
  const subset = subsetConstruction(automaton);
  els.subsetTable.innerHTML = automaton.type === "DFA"
    ? `<p class="muted">Already a DFA — subset construction would just rename its states.</p>${transitionTable(subset)}`
    : transitionTable(subset);

  const { automaton: minimized, partitions } = minimizeDFA(automaton);
  const merged = partitions.filter((p) => p.merges.length > 1);
  els.minimizedNote.textContent =
    `${automaton.type === "NFA" ? "Determinized, then minimized: " : ""}` +
    `${minimized.states.length} state${minimized.states.length === 1 ? "" : "s"}` +
    (merged.length
      ? ` — merged ${merged.map((p) => `{${p.merges.join(", ")}} → ${p.state}`).join("; ")}.`
      : " — no equivalent states to merge.");
  els.minimizedTable.innerHTML = transitionTable(minimized);
}

/* ---------------- simulation stepping ---------------- */

function stopPlaying() {
  if (playTimer !== null) {
    clearInterval(playTimer);
    playTimer = null;
    els.play.textContent = "▶ Play";
  }
}

function renderStep() {
  const step = run.steps[stepIndex];
  const atEnd = stepIndex === run.steps.length - 1;
  renderDiagram(step.states);
  els.table.innerHTML = transitionTable(automaton, step.states);

  const input = run.input;
  els.tape.innerHTML = input.length === 0
    ? `<span class="empty">(empty string ε)</span>`
    : [...input].map((ch, i) =>
        `<span class="cell ${i < stepIndex ? "consumed" : i === stepIndex ? "next" : ""}">${escapeHtml(ch)}</span>`,
      ).join("");

  els.back.disabled = stepIndex === 0;
  els.forward.disabled = atEnd;
  els.reset.disabled = stepIndex === 0;

  const statesText = step.states.length ? `{${step.states.join(", ")}}` : "∅ (dead — no live states)";
  els.status.className = "status";
  if (run.invalidSymbol && stepIndex > run.invalidSymbol.index) {
    els.status.textContent =
      `Symbol ${JSON.stringify(run.invalidSymbol.symbol)} at position ${run.invalidSymbol.index + 1} ` +
      `is not in the alphabet {${automaton.alphabet.join(", ")}} — rejected.`;
    els.status.classList.add("rejected");
  } else if (atEnd) {
    els.status.textContent = run.accepted
      ? `✓ Accepted — ended in ${statesText}, which contains an accept state.`
      : `✗ Rejected — ended in ${statesText}, no accept state.`;
    els.status.classList.add(run.accepted ? "accepted" : "rejected");
  } else if (stepIndex === 0) {
    els.status.textContent = `Start: ε-closure of {${automaton.start}} = ${statesText}. Step forward to consume input.`;
  } else {
    els.status.textContent =
      `After consuming ${JSON.stringify(input.slice(0, stepIndex))}: current states ${statesText}.`;
  }
}

function rerun() {
  stopPlaying();
  run = simulate(automaton, els.input.value);
  stepIndex = 0;
  renderStep();
}

function applyDefinition(definition) {
  const { ok, errors, automaton: parsed } = validateAutomaton(definition);
  if (!ok) {
    els.errors.hidden = false;
    els.errors.innerHTML = errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("");
    return false;
  }
  els.errors.hidden = true;
  els.errors.innerHTML = "";
  automaton = parsed;
  els.diagramTitle.textContent = `${automaton.name} (${automaton.type})`;
  els.summary.textContent =
    `${automaton.states.length} states · alphabet {${automaton.alphabet.join(", ")}}`;
  renderDerived();
  rerun();
  return true;
}

function loadPreset(preset) {
  els.editor.value = JSON.stringify(preset.definition, null, 2);
  els.input.value = preset.sampleInput;
  applyDefinition(preset.definition);
}

/* ---------------- events ---------------- */

els.preset.addEventListener("change", () => {
  loadPreset(PRESETS.find((p) => p.id === els.preset.value));
});

els.apply.addEventListener("click", () => {
  let definition;
  try {
    definition = JSON.parse(els.editor.value);
  } catch (err) {
    els.errors.hidden = false;
    els.errors.innerHTML = `<li>JSON parse error: ${escapeHtml(err.message)}</li>`;
    return;
  }
  applyDefinition(definition);
});

els.input.addEventListener("input", rerun);
els.reset.addEventListener("click", () => { stopPlaying(); stepIndex = 0; renderStep(); });
els.back.addEventListener("click", () => { stopPlaying(); stepIndex = Math.max(0, stepIndex - 1); renderStep(); });
els.forward.addEventListener("click", () => {
  stopPlaying();
  stepIndex = Math.min(run.steps.length - 1, stepIndex + 1);
  renderStep();
});
els.play.addEventListener("click", () => {
  if (playTimer !== null) { stopPlaying(); return; }
  if (stepIndex >= run.steps.length - 1) stepIndex = 0;
  els.play.textContent = "⏸ Pause";
  renderStep();
  playTimer = setInterval(() => {
    if (stepIndex >= run.steps.length - 1) { stopPlaying(); return; }
    stepIndex += 1;
    renderStep();
    if (stepIndex >= run.steps.length - 1) stopPlaying();
  }, 900);
});

loadPreset(PRESETS[0]);
