/* ============================================================
   Rup_dev — Circuit management: save/load (JSON), export PNG/SVG
   ============================================================ */

/* ---------- serialise current circuit to plain JSON ---------- */
function serializeCircuit() {
  return {
    name: 'Rup_dev Circuit',
    created: Date.now(),
    nextId: nextId,
    components: Array.from(components.values()).map((c) => JSON.parse(JSON.stringify(c))),
    wires: Array.from(wires.values()).map((w) => ({
      id: w.id,
      fromId: w.from.comp.id, fromKey: w.from.key,
      toId: w.to.comp.id, toKey: w.to.key,
    })),
  };
}

/* ---------- restore circuit from JSON ---------- */
function loadState(data) {
  components.clear();
  wires.clear();
  netValues = {};
  lastInputValues = {};
  simLoopWarned = false;
  const compById = new Map();
  let maxId = 0;
  for (const raw of data.components) {
    const def = DEFS[raw.type];
    const c = {
      id: raw.id,
      type: raw.type,
      x: raw.x,
      y: raw.y,
      rotation: Number(raw.rotation) || 0,
      props: Object.assign({}, def.defaultProps, raw.props || {}),
      value: def.fixedValue !== undefined ? def.fixedValue : (isLogic(raw.value) ? raw.value : 0),
      values: {},
    };
    // Keep only pin values that are real logic levels on pins that still exist.
    if (raw.values && typeof raw.values === 'object') {
      for (const k of Object.keys(raw.values)) {
        if (isLogic(raw.values[k])) c.values[k] = raw.values[k];
      }
    }
    c.state = raw.state;
    initComponentState(c);
    components.set(c.id, c);
    compById.set(c.id, c);
    if (c.id > maxId) maxId = c.id;
  }
  let dropped = 0;
  for (const w of data.wires || []) {
    const from = compById.get(w.fromId);
    const to = compById.get(w.toId);
    if (from && to && hasPin(from, w.fromKey) && hasPin(to, w.toKey)) {
      const id = typeof w.id === 'number' ? w.id : ++maxId;
      wires.set(id, { id, from: { comp: from, key: w.fromKey }, to: { comp: to, key: w.toKey } });
      if (id > maxId) maxId = id;
    } else {
      dropped++;
    }
  }
  // Never trust a saved nextId below what the circuit actually uses, or new
  // components would collide with existing ones.
  nextId = Math.max(Number(data.nextId) || 1, maxId + 1);
  simulate();
  if (typeof Editor !== 'undefined') Editor.selection = null;
  if (typeof updatePaletteActive === 'function') updatePaletteActive();
  if (typeof updateStatus === 'function') updateStatus();
  if (dropped && typeof showToast === 'function') {
    showToast('Skipped ' + dropped + ' wire' + (dropped === 1 ? '' : 's') + ' connected to a pin that no longer exists');
  }
}

/* ---------- file helpers ---------- */
function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 0);
}

function saveProject() {
  const data = serializeCircuit();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob('rup_dev_circuit.json', blob);
  if (typeof showToast === 'function') showToast('Circuit saved as JSON');
}

function validateState(data) {
  if (!data || typeof data !== 'object') throw new Error('Not a Rup_dev circuit file');
  if (!Array.isArray(data.components)) throw new Error('Not a Rup_dev circuit file');
  const ids = new Set();
  for (const c of data.components) {
    if (!c || typeof c.id !== 'number') throw new Error('Corrupt file: component missing an id');
    if (ids.has(c.id)) throw new Error('Corrupt file: two components share the id ' + c.id);
    ids.add(c.id);
    if (!DEFS[c.type]) throw new Error('Unknown component type: ' + c.type);
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) {
      throw new Error('Corrupt file: ' + c.type + ' has no position');
    }
    // Only the shape of a sequential part's state matters. Missing or extra state
    // is repaired by initComponentState on load rather than rejected, so a file
    // written by an older build still opens.
    if (stateShapeOf(c.type) === 'bits' && c.state && c.state.bits !== undefined && !Array.isArray(c.state.bits)) {
      throw new Error('Corrupt file: ' + c.type + ' has an invalid bit array');
    }
  }
  if (data.wires) {
    if (!Array.isArray(data.wires)) throw new Error('Corrupt file: wire list is not a list');
    for (const w of data.wires) {
      if (!w || !ids.has(w.fromId) || !ids.has(w.toId)) throw new Error('Corrupt file: wire references a missing component');
      if (!w.fromKey || !w.toKey) throw new Error('Corrupt file: wire is missing a pin name');
    }
  }
}

function loadProjectPrompt() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        validateState(data);
        if (confirm('Replace the current circuit with this project?')) {
          captureHistory('Before load');
          loadState(data);
          if (typeof showToast === 'function') showToast('Circuit loaded');
        }
      } catch (err) {
        if (typeof showError === 'function') showError('Could not load file: ' + err.message);
        else alert('Could not load file: ' + err.message);
      }
    };
    reader.readAsText(f);
  };
  input.click();
}

/* ---------- PNG export (raster from canvas) ---------- */
function exportPNG() {
  const canvas = Editor.canvas;
  if (!canvas) return;
  canvas.toBlob((blob) => {
    if (blob) downloadBlob('rup_dev_circuit.png', blob);
    if (typeof showToast === 'function') showToast('Exported PNG');
  }, 'image/png');
}

/* ---------- SVG export (vector scene) ---------- */
function wirePath(w) {
  const a = pinWorldPos(w.from.comp, w.from.key);
  const b = pinWorldPos(w.to.comp, w.to.key);
  const v = wireValue(w);
  let color = '#5c6779';
  if (v === 1) color = '#34d399';
  else if (v === X) color = '#fb923c';
  else if (v === Z) color = '#475069';
  const mx = (a.x + b.x) / 2;
  const c1x = mx, c1y = a.y, c2x = mx, c2y = b.y;
  return { d: 'M ' + a.x + ' ' + a.y + ' C ' + c1x + ' ' + c1y + ', ' + c2x + ' ' + c2y + ', ' + b.x + ' ' + b.y, color };
}

function exportSVG() {
  const bounds = circuitBounds();
  const pad = 20;
  const minX = bounds.minX - pad, minY = bounds.minY - pad;
  const maxX = bounds.maxX + pad, maxY = bounds.maxY + pad;
  const w = maxX - minX, h = maxY - minY;

  let path = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.ceil(w) + '" height="' + Math.ceil(h) + '" viewBox="' + minX + ' ' + minY + ' ' + w + ' ' + h + '" style="background:#0b0e14">';
  // grid
  path += '<rect x="' + minX + '" y="' + minY + '" width="' + w + '" height="' + h + '" fill="#0b0e14"/>';
  const step = 25;
  path += '<path d="';
  for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) path += 'M' + x + ',' + minY + 'L' + x + ',' + maxY;
  for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) path += 'M' + minX + ',' + y + 'L' + maxX + ',' + y;
  path += '" stroke="rgba(148,163,184,0.06)" fill="none"/>';

  // wires
  for (const wr of wires.values()) {
    const p = wirePath(wr);
    path += '<path d="' + p.d + '" stroke="' + p.color + '" stroke-width="2" fill="none" stroke-linecap="round"/>';
  }

  // components
  for (const comp of components.values()) {
    const { ww, hh, cx, cy, label } = svgCompBox(comp);
    path += '<rect x="' + (cx - ww / 2) + '" y="' + (cy - hh / 2) + '" width="' + ww + '" height="' + hh + '" rx="6" fill="rgba(255,255,255,0.05)" stroke="#7d8aa3"/>';
    path += '<text x="' + cx + '" y="' + (cy - 2) + '" fill="#cdd6e4" font-family="Segoe UI" font-size="9" text-anchor="middle">' + label + '</text>';
  }
  path += '</svg>';

  const blob = new Blob([path], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob('rup_dev_circuit.svg', blob);
  if (typeof showToast === 'function') showToast('Exported SVG');
}

function svgCompBox(comp) {
  const d = defOf(comp);
  const { w: ww, h: hh } = d.size(comp);
  const cx = comp.x + ww / 2;
  const cy = comp.y + hh / 2;
  const label = (d.name || comp.type).replace(/ /g, '');
  return { ww, hh, cx, cy, label };
}

function circuitBounds() {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const comp of components.values()) {
    const bb = compBBox(comp);
    minX = Math.min(minX, bb.x); minY = Math.min(minY, bb.y);
    maxX = Math.max(maxX, bb.x + bb.w); maxY = Math.max(maxY, bb.y + bb.h);
  }
  // include wire endpoints
  for (const w of wires.values()) {
    const a = pinWorldPos(w.from.comp, w.from.key);
    const b = pinWorldPos(w.to.comp, w.to.key);
    minX = Math.min(minX, a.x, b.x); minY = Math.min(minY, a.y, b.y);
    maxX = Math.max(maxX, a.x, b.x); maxY = Math.max(maxY, a.y, b.y);
  }
  if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 800; maxY = 600; }
  return { minX, minY, maxX, maxY };
}

window.saveProject = saveProject;
window.loadProjectPrompt = loadProjectPrompt;
window.exportPNG = exportPNG;
window.exportSVG = exportSVG;
