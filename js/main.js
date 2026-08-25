/* ============================================================
   Rup_dev — Main application: palette, controls, properties
   ============================================================ */

let running = false;
let simTimer = null;
let simSpeed = 2; // steps per second
let toastTimer = null;

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

function showError(msg) {
  const modal = document.getElementById('error-modal');
  const msgEl = document.getElementById('error-message');
  if (!modal || !msgEl) { alert(msg); return; }
  msgEl.textContent = msg;
  modal.classList.remove('hidden');
  modal.classList.add('show');
}

window.showError = showError;

const valStr = (v) => (v === 1 ? '1' : v === 0 ? '0' : v === X ? 'X' : 'Z');

/* ---------------- palette ---------------- */
function buildPalette() {
  const container = document.getElementById('palette-groups');
  container.innerHTML = '';
  const search = document.getElementById('palette-search');
  const render = () => {
    container.innerHTML = '';
    const q = (search.value || '').toLowerCase().trim();
    for (const cat of CATEGORIES) {
      const entries = Object.entries(DEFS).filter(([, d]) => d.cat === cat.key);
      if (q) {
        const filtered = entries.filter(([, d]) => (d.name + ' ' + d.desc).toLowerCase().includes(q));
        if (!filtered.length) continue;
        renderGroup(container, cat, filtered);
      } else {
        renderGroup(container, cat, entries);
      }
    }
  };
  search.addEventListener('input', render);
  render();
}

function renderGroup(container, cat, entries) {
  const group = document.createElement('div');
  group.className = 'pal-group';
  const h = document.createElement('div');
  h.className = 'pal-head';
  h.textContent = cat.label;
  group.appendChild(h);
   for (const [type, def] of entries) {
     const btn = document.createElement('button');
     btn.className = 'pal-item';
     btn.dataset.type = type;
     btn.textContent = def.name;
     btn.title = def.desc;
     btn.draggable = true;
     btn.onclick = () => setPlaceTool(type);
     btn.addEventListener('dragstart', (e) => onPaletteDragStart(e, type, def));
     btn.addEventListener('dragend', () => onPaletteDragEnd());
     group.appendChild(btn);
   }
  container.appendChild(group);
}

function updatePaletteActive() {
  document.querySelectorAll('.pal-item').forEach((el) => {
    el.classList.toggle('active', Editor.tool.type === 'place' && Editor.tool.ctype === el.dataset.type);
  });
}

/* ---------------- examples & toolbar ---------------- */
function buildExamplesSelect() {
  const sel = document.getElementById('examples');
  for (const ex of EXAMPLES) {
    const opt = document.createElement('option');
    opt.value = ex.id;
    opt.textContent = ex.name;
    sel.appendChild(opt);
  }
  sel.onchange = () => loadExample(sel.value);
}

function setRunning(run) {
  running = run;
  const btn = document.getElementById('btn-run');
  btn.innerHTML = run ? '⏸ Pause' : '▶ Run';
  btn.classList.toggle('on', run);
  if (run && !simTimer) startTimer();
  if (!run) stopTimer();
}

function startTimer() {
  stopTimer();
  simTimer = setInterval(() => { if (running) stepClocks(); }, Math.max(50, 1000 / simSpeed));
}
function stopTimer() {
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
}

/* ---------------- properties panel ---------------- */
function btn(label, onClick, cls) {
  const b = document.createElement('button');
  b.className = 'pbtn ' + (cls || '');
  b.textContent = label;
  b.onclick = onClick;
  return b;
}

function updateProps(sel) {
  const box = document.getElementById('props-content');
  box.innerHTML = '';
  if (!sel) {
    const p = document.createElement('p');
    p.className = 'props-empty';
    p.innerHTML = 'Select a component or wire.<br>Click an Input/Clock to toggle it.';
    box.appendChild(p);
    return;
  }
  if (sel.kind === 'wire') {
    const w = sel.ref;
    const p = document.createElement('p');
    p.className = 'props-name';
    p.textContent = 'Wire';
    box.appendChild(p);
    const info = document.createElement('p');
    info.className = 'props-desc';
    info.textContent = defOf(w.from.comp).name + ' → ' + defOf(w.to.comp).name;
    box.appendChild(info);
    box.appendChild(btn('Delete wire', deleteSelection, 'danger'));
    return;
  }

  const comp = sel.ref;
  const d = defOf(comp);
  const name = document.createElement('div');
  name.className = 'props-name';
  name.textContent = d.name;
  box.appendChild(name);

  const desc = document.createElement('div');
  desc.className = 'props-desc';
  desc.textContent = d.desc;
  box.appendChild(desc);

  // live values
  const live = document.createElement('div');
  live.className = 'props-live';
  live.id = 'live-values';
  box.appendChild(live);

  // type-specific controls
  const controls = document.createElement('div');
  controls.className = 'props-controls';
  controls.id = 'props-controls';
  box.appendChild(controls);
  buildControls(comp);

   // actions
   const actions = document.createElement('div');
   actions.className = 'props-actions';
   actions.appendChild(btn('↻ Rotate', rotateSelected));
   actions.appendChild(btn('⧉ Duplicate', duplicateSelected));
   actions.appendChild(btn('🗑 Delete', deleteSelection, 'danger'));
   box.appendChild(actions);

   // truth table for combinational components
   const combTypes = ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR', 'NOT', 'BUF',
     'HALF_ADDER', 'FULL_ADDER', 'HALF_SUB', 'FULL_SUB',
     'DECODER', 'ENCODER', 'MUX2', 'MUX4', 'DEMUX2', 'DEMUX4',
     'PRIORITY_ENC', 'DECODER_3x8', 'DECODER_4x16', 'MUX8', 'DEMUX8',
     'TTL_NAND', 'TTL_INVERTER'];
   if (combTypes.includes(comp.type)) {
     renderPropsTruthTable(comp);
     actions.appendChild(btn('📋 Truth Table', () => showTruthTable(comp)));
     actions.appendChild(btn('📐 Boolean', () => showBooleanExpr(comp)));
   }
}

/* Every property edit goes through here so it is undoable, so state is resized to
   match the new pin count, and so wires left hanging on pins that no longer exist
   are removed instead of staying invisible but live. */
function applyPropChange(comp, label, mutate) {
  captureHistory(label);
  mutate();
  initComponentState(comp);
  const dropped = pruneOrphanWires();
  simulate();
  updateProps(Editor.selection);
  if (dropped && typeof showToast === 'function') {
    showToast('Removed ' + dropped + ' wire' + (dropped === 1 ? '' : 's') + ' from the pins that were dropped');
  }
}

function buildControls(comp) {
  const box = document.getElementById('props-controls');
  if (!box) return;
  box.innerHTML = '';
  const d = defOf(comp);
  const varIns = ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'].includes(comp.type);

  if (varIns) {
    const row = document.createElement('div');
    row.className = 'ctl-row';
    row.innerHTML = '<span>Inputs</span>';
    const minus = btn('−', () => applyPropChange(comp, 'Inputs', () => {
      comp.props.inputs = Math.max(2, comp.props.inputs - 1);
    }));
    const plus = btn('+', () => applyPropChange(comp, 'Inputs', () => {
      comp.props.inputs = Math.min(8, comp.props.inputs + 1);
    }));
    row.appendChild(minus);
    const val = document.createElement('span');
    val.className = 'ctl-val';
    val.textContent = comp.props.inputs;
    row.appendChild(val);
    row.appendChild(plus);
    box.appendChild(row);
  }

  if (STATE_BITS_TYPES.includes(comp.type)) {
    const row = document.createElement('div');
    row.className = 'ctl-row';
    row.innerHTML = '<span>Bits</span>';
    const sel = document.createElement('select');
    for (let i = 1; i <= 8; i++) {
      const o = document.createElement('option');
      o.value = i; o.textContent = i;
      if (i === comp.props.bits) o.selected = true;
      sel.appendChild(o);
    }
    sel.onchange = () => applyPropChange(comp, 'Bits', () => {
      comp.props.bits = parseInt(sel.value, 10);
      // Keep the modulus reachable with the new width.
      if (comp.props.mod !== undefined) {
        comp.props.mod = Math.min(comp.props.mod, 1 << comp.props.bits);
      }
    });
    row.appendChild(sel);
    box.appendChild(row);
  }

  if (comp.type === 'MOD_COUNTER') {
    const row = document.createElement('div');
    row.className = 'ctl-row';
    row.innerHTML = '<span>Modulus</span>';
    const max = 1 << (comp.props.bits || 4);
    const sel = document.createElement('select');
    for (let i = 2; i <= max; i++) {
      const o = document.createElement('option');
      o.value = i; o.textContent = i;
      if (i === (comp.props.mod || 10)) o.selected = true;
      sel.appendChild(o);
    }
    sel.onchange = () => applyPropChange(comp, 'Modulus', () => {
      comp.props.mod = parseInt(sel.value, 10);
    });
    row.appendChild(sel);
    box.appendChild(row);
    const note = document.createElement('div');
    note.className = 'ctl-note';
    note.textContent = 'Counts 0 to ' + ((comp.props.mod || 10) - 1) + ', then wraps. Needs at least ' +
      Math.max(1, Math.ceil(Math.log2(comp.props.mod || 10))) + ' bits.';
    box.appendChild(note);
  }

  if (comp.type === 'RESISTOR') {
    const row = document.createElement('div');
    row.className = 'ctl-row';
    row.innerHTML = '<span>Pull</span>';
    const up = btn('Up (Vcc)', () => applyPropChange(comp, 'Pull up', () => { comp.props.mode = 'up'; }),
      comp.props.mode === 'up' ? 'active' : '');
    const down = btn('Down (GND)', () => applyPropChange(comp, 'Pull down', () => { comp.props.mode = 'down'; }),
      comp.props.mode === 'down' ? 'active' : '');
    row.appendChild(up); row.appendChild(down);
    box.appendChild(row);
  }

   if (isIOSource(comp) && comp.type !== 'POWER' && comp.type !== 'GROUND') {
      const row = document.createElement('div');
      row.className = 'ctl-row';
      if (comp.type === 'PUSH_BTN') {
        // Momentary: high only while held. Same helper the canvas click uses.
        const b = btn('Hold to press', () => {});
        const press = (on) => { pressPushButton(comp, on ? 1 : 0); updateProps(Editor.selection); };
        b.onmousedown = () => press(true);
        b.onmouseup = () => press(false);
        b.onmouseleave = () => { if (comp.value === 1) press(false); };
        row.appendChild(b);
      } else {
        const action = () => { captureHistory('Toggle'); toggleSource(comp); updateProps(Editor.selection); };
        row.appendChild(btn(comp.type === 'CLOCK' ? 'Pulse once' : 'Toggle 0/1', action));
      }
      box.appendChild(row);
   }
}

function refreshLiveValues() {
  const live = document.getElementById('live-values');
  const sel = Editor.selection;
  if (!live || !sel || sel.kind !== 'comp') return;
  const comp = sel.ref;
  const d = defOf(comp);
  const parts = [];
  if (isIOSource(comp)) parts.push(span('value', valStr(comp.value)));
  d.pins(comp).ins.forEach((p) => parts.push(span(p.label || p.key, valStr(readValue(comp, p.key)))));
  d.pins(comp).outs.forEach((p) => parts.push(span(p.label || p.key, valStr(readValue(comp, p.key)))));
  if (comp.state && comp.state.bits !== undefined) {
    const v = comp.state.bits.map((x) => x).reverse().join('');
    parts.push(span('count', '0b' + v));
  }
  if (comp.state && comp.state.q !== undefined) {
    parts.push(span('Q', valStr(comp.state.q)));
    parts.push(span('Q̄', valStr(comp.state.qbar)));
  }
  live.innerHTML = '';
  parts.forEach((el) => live.appendChild(el));
}

function span(label, value) {
  const el = document.createElement('span');
  el.className = 'live-chip';
  el.innerHTML = '<b>' + label + '</b> ' + value;
  return el;
}

/* ---------------- status bar ---------------- */
function updateStatus() {
  const el = document.getElementById('status');
  if (!el) return;
  const cam = Editor.camera;
  let pos = '—';
  if (Editor.mouseScreen) {
    const w = screenToWorld(Editor.mouseScreen.x, Editor.mouseScreen.y);
    pos = 'x:' + Math.round(w.x) + '  y:' + Math.round(w.y);
  }
  el.innerHTML = pos + '  •  zoom: ' + Math.round(cam.zoom * 100) + '%  •  components: ' + components.size + '  •  wires: ' + wires.size +
    '  •  ' + (running ? '<span class="ok">RUNNING</span>' : '<span class="muted">paused</span>');
}

/* ---------------- main loop ---------------- */
let lastSelKey = '';

/* A selection can be invalidated behind our back — the component it points at may
   have been deleted by an undo, or a wire pruned when a pin count shrank. Left
   alone, the properties panel keeps showing a live Delete button for something
   that no longer exists. */
function validateSelection() {
  const sel = Editor.selection;
  if (!sel || !sel.ref) return;
  const alive = sel.kind === 'comp' ? components.get(sel.ref.id) === sel.ref
                                    : wires.get(sel.ref.id) === sel.ref;
  if (!alive) Editor.selection = null;
}

function loop() {
  validateSelection();
  const ctx = Editor.ctx;
  if (ctx) {
    drawScene(ctx, Editor.camera, {
      selection: Editor.selection,
      hoverComp: Editor.hoverComp,
      wireStart: Editor.wireStart,
      wireEnd: Editor.wireEnd,
      tieStart: Editor.tieStart,
      tieEnd: Editor.tieEnd,
      ghost: Editor.tool.type === 'place' ? { type: Editor.tool.ctype, pos: Editor.ghostPos } :
             Editor.dragGhost ? { type: Editor.dragGhost, pos: Editor.ghostPos } : null,
    });
    if (typeof drawMinimap === 'function') drawMinimap();
  }
  const selKey = Editor.selection ? (Editor.selection.kind === 'comp' ? 'c' + Editor.selection.ref.id : 'w' + Editor.selection.ref.id) : '';
  if (selKey !== lastSelKey) {
    lastSelKey = selKey;
    updateProps(Editor.selection);
  }
  refreshLiveValues();
  highlightTruthTableRow();
  updateStatus();
  requestAnimationFrame(loop);
}

/* ---------------- init ---------------- */
function initApp() {
  buildPalette();  buildExamplesSelect();

   const canvas = document.getElementById('canvas');
   initEditor(canvas);
   if (typeof initMinimap === 'function') initMinimap();

  document.getElementById('btn-run').onclick = () => setRunning(!running);
  document.getElementById('btn-step').onclick = () => stepClocks();
   document.getElementById('btn-clear').onclick = () => {
      if (confirm('Clear the entire circuit?')) { captureHistory('Clear'); clearCircuit(); Editor.selection = null; lastSelKey = ''; }
   };
   document.getElementById('btn-fit').onclick = () => fitView();
   document.getElementById('btn-zoom-out').onclick = () => zoomView(0.8);
   document.getElementById('btn-zoom-in').onclick = () => zoomView(1.25);
   document.getElementById('btn-select').onclick = () => setSelectTool();
   document.getElementById('btn-rotate').onclick = () => rotateSelected();
   document.getElementById('btn-delete').onclick = () => deleteSelection();
   document.getElementById('btn-undo').onclick = () => undo();
   document.getElementById('btn-redo').onclick = () => redo();
   document.getElementById('btn-save').onclick = () => saveProject();
   document.getElementById('btn-load').onclick = () => loadProjectPrompt();
   document.getElementById('btn-png').onclick = () => exportPNG();
   document.getElementById('btn-svg').onclick = () => exportSVG();
   const speedSel = document.getElementById('speed');
   speedSel.onchange = () => { simSpeed = parseFloat(speedSel.value); startTimer(); };
   window.addEventListener('keydown', onKeyDownGlobal);

   setRunning(false);
   loadExample('halfAdder');
   const exSel = document.getElementById('examples');
   if (exSel) exSel.value = 'halfAdder';
   loop();
}

window.addEventListener('DOMContentLoaded', initApp);

/* ---------------- global keyboard shortcuts ---------------- */
function onKeyDownGlobal(e) {
   const sim = document.getElementById('simulator');
   if (sim && sim.classList.contains('hidden')) return;
   if (isTypingTarget(e)) return;
   if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); redo(); return; }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); saveProject(); return; }
      if (e.key === 'o' || e.key === 'O') { e.preventDefault(); loadProjectPrompt(); return; }
      if (e.key === 'c' || e.key === 'C') { e.preventDefault(); copySelection(); return; }
      if (e.key === 'v' || e.key === 'V') { e.preventDefault(); pasteClipboard(); return; }
   }
}

/* ---------------- truth table modal ---------------- */
/* One limit for both the inline table and the modal. They used to disagree — the
   panel offered up to 8 inputs (256 rows) while the modal refused above 6, so the
   note telling you to press 📋 pointed at the one path guaranteed to fail. */
const TT_MAX_INPUTS = 8;
const TT_INLINE_MAX_INPUTS = 4; // keep the sidebar readable

function computeTruthTable(comp) {
  const d = defOf(comp);
  const pins = d.pins(comp);
  const inPins = pins.ins.filter((p) => p.key !== 'clk' && p.key !== 'load' && p.key !== 'reset' && p.key !== 'enable');
  const n = inPins.length;
  if (n === 0) return null;
  // Don't build the rows at all past the limit — 2^n gets expensive fast.
  if (n > TT_MAX_INPUTS) return { inPins, outs: pins.outs, rows: null, tooLarge: true };
  const rows = [];
  for (let i = 0; i < (1 << n); i++) {
    const vals = inPins.map((p, idx) => (i >> (n - 1 - idx)) & 1);
    rows.push({ ins: vals, outs: d.evaluate(comp, vals.slice()) });
  }
  return { inPins, outs: pins.outs, rows, tooLarge: false };
}

function truthTableHTML(comp, table) {
  let html = '<table class="tt-table"><thead><tr>';
  table.inPins.forEach((p) => { html += '<th>' + (p.label || p.key) + '</th>'; });
  table.outs.forEach((p) => { html += '<th>' + (p.label || p.key) + '</th>'; });
  html += '</tr></thead><tbody>';
  table.rows.forEach((r) => {
    html += '<tr>';
    r.ins.forEach((v) => { html += '<td>' + v + '</td>'; });
    r.outs.forEach((v) => { html += '<td>' + valStr(v) + '</td>'; });
    html += '</tr>';
  });
  html += '</tbody></table>';
  return html;
}

function showTruthTable(comp) {
  const d = defOf(comp);
  const table = computeTruthTable(comp);
  if (!table) return;
  const n = table.inPins.length;
  if (table.tooLarge) {
    if (typeof showToast === 'function') {
      showToast('Truth table would need ' + (1 << n) + ' rows (' + n + ' inputs) — too large to show');
    }
    return;
  }

  const modal = document.getElementById('tt-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('show');

  let html = '<h2>Truth Table — ' + d.name + '</h2><div class="tt-wrap">' + truthTableHTML(comp, table) + '</div>';

  const body = document.getElementById('tt-body');
  if (body) body.innerHTML = html;
}

/* ---------------- live truth table (properties panel) ---------------- */
let truthTableInfo = null; // { compId, inPins }

function renderPropsTruthTable(comp) {
  const box = document.getElementById('props-content');
  const d = defOf(comp);
  const table = computeTruthTable(comp);
  if (!table) { truthTableInfo = null; return; }
  const n = table.inPins.length;
  if (n > TT_INLINE_MAX_INPUTS) {
    const note = document.createElement('p');
    note.className = 'props-desc';
    note.textContent = n <= TT_MAX_INPUTS
      ? 'Truth table has ' + (1 << n) + ' rows (' + n + ' inputs) — use 📋 to view it.'
      : 'Truth table would need ' + (1 << n) + ' rows (' + n + ' inputs) — too large to display.';
    box.appendChild(note);
    truthTableInfo = null;
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'props-tt';
  wrap.id = 'props-tt';
  const title = document.createElement('div');
  title.className = 'props-tt-title';
  title.textContent = 'Truth Table';
  wrap.appendChild(title);
  const tbodyWrap = document.createElement('div');
  tbodyWrap.className = 'props-tt-body';
  tbodyWrap.innerHTML = truthTableHTML(comp, table);
  wrap.appendChild(tbodyWrap);
  box.appendChild(wrap);
  truthTableInfo = { compId: comp.id, inPins: table.inPins };
  highlightTruthTableRow();
}

function currentTruthRow(comp, inPins) {
  let idx = 0;
  for (const p of inPins) {
    const v = readValue(comp, p.key);
    if (v !== 0 && v !== 1) return null;
    idx = idx * 2 + v;
  }
  return idx;
}

function highlightTruthTableRow() {
  const info = truthTableInfo;
  const sel = Editor.selection;
  if (!info || !sel || sel.kind !== 'comp' || sel.ref.id !== info.compId) { return; }
  const rowEls = document.querySelectorAll('#props-tt tbody tr');
  if (!rowEls.length) return;
  let current = currentTruthRow(sel.ref, info.inPins);
  for (let i = 0; i < rowEls.length; i++) rowEls[i].classList.toggle('tt-curr', i === current);
}

/* ---------------- boolean expression ---------------- */
function showBooleanExpr(comp) {
  const d = defOf(comp);
  const name = d.name;
  let expr = '';
  switch (comp.type) {
    case 'AND': expr = 'Y = A·B' + (comp.props.inputs > 2 ? '·C…' : ''); break;
    case 'OR': expr = 'Y = A + B' + (comp.props.inputs > 2 ? ' + C…' : ''); break;
    case 'NAND': expr = 'Y = (A·B)' + (comp.props.inputs > 2 ? '·C…' : '') + '̄'; break;
    case 'NOR': expr = 'Y = (A + B)' + (comp.props.inputs > 2 ? ' + C…' : '') + '̄'; break;
    case 'XOR': expr = 'Y = A ⊕ B'; break;
    case 'XNOR': expr = 'Y = (A ⊕ B)̄'; break;
    case 'NOT': expr = 'Y = Ā'; break;
    case 'BUF': expr = 'Y = A'; break;
    default: expr = name;
  }
  if (typeof showToast === 'function') showToast('Boolean: ' + expr);
}
