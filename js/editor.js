/* ============================================================
   Rup_dev — Canvas editor: pan, zoom, select, place, wire, menu
   ============================================================ */

const Editor = {
  camera: { zoom: 1, panX: 80, panY: 60, dpr: 1, w: 800, h: 600 },
  tool: { type: 'select' },
  selection: null,
  hoverComp: null,
  wireStart: null,
  wireEnd: null,
  tieStart: null,
  tieEnd: null,
  dragging: null,
  panning: null,
  spaceDown: false,
  ghostPos: null,
  dragGhost: null,   // type being dragged from the palette onto the canvas
  canvas: null,
  ctx: null,
};

/* ---------------- palette drag & drop ---------------- */
function onPaletteDragStart(e, type, def) {
  e.dataTransfer.setData('application/x-rup-component', type);
  e.dataTransfer.setData('text/plain', type);
  e.dataTransfer.effectAllowed = 'copy';
  Editor.dragGhost = type;
  Editor.ghostPos = null;
}

function onPaletteDragEnd() {
  Editor.dragGhost = null;
  Editor.ghostPos = null;
}

function onCanvasDragOver(e) {
  e.preventDefault();
  if (!Editor.dragGhost) return;
  e.dataTransfer.dropEffect = 'copy';
  const rect = Editor.canvas.getBoundingClientRect();
  const pos = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  Editor.ghostPos = { x: snap(pos.x), y: snap(pos.y) };
}

function onCanvasDrop(e) {
  e.preventDefault();
  const type = e.dataTransfer.getData('application/x-rup-component') || e.dataTransfer.getData('text/plain');
  if (type && DEFS[type]) {
    const pos = Editor.ghostPos || { x: 0, y: 0 };
    captureHistory('Place ' + type);
    const comp = addComponent(type, pos.x, pos.y);
    Editor.selection = { kind: 'comp', ref: comp };
    simulate();
  }
  Editor.dragGhost = null;
  Editor.ghostPos = null;
}

function screenToWorld(sx, sy) {
  const cam = Editor.camera;
  return { x: (sx - cam.panX) / cam.zoom, y: (sy - cam.panY) / cam.zoom };
}

function canvasPos(e) {
  const rect = Editor.canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

const snap = (v) => Math.round(v / 10) * 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function resizeCanvas() {
  const canvas = Editor.canvas;
  const cam = Editor.camera;
  const dpr = window.devicePixelRatio || 1;
  cam.dpr = dpr;
  cam.w = canvas.clientWidth;
  cam.h = canvas.clientHeight;
  canvas.width = Math.floor(cam.w * dpr);
  canvas.height = Math.floor(cam.h * dpr);
}

/* ---------------- hit tests ---------------- */
function hitTestPin(pos) {
  let best = null, bestD = Infinity;
  for (const comp of components.values()) {
    const d = defOf(comp);
    const p = d.pins(comp);
    for (const pin of p.ins) {
      const w = pinWorldPos(comp, pin.key);
      const dist = Math.hypot(w.x - pos.x, w.y - pos.y);
      if (dist < bestD) { bestD = dist; best = { comp, key: pin.key, kind: 'in' }; }
    }
    for (const pin of p.outs) {
      const w = pinWorldPos(comp, pin.key);
      const dist = Math.hypot(w.x - pos.x, w.y - pos.y);
      if (dist < bestD) { bestD = dist; best = { comp, key: pin.key, kind: 'out' }; }
    }
  }
  const thr = 9 / Editor.camera.zoom;
  return bestD < thr ? best : null;
}

function hitTestComp(pos) {
  const arr = Array.from(components.values());
  for (let i = arr.length - 1; i >= 0; i--) {
    const comp = arr[i];
    const { w, h } = getSize(comp);
    const l = worldToLocal(comp, pos.x, pos.y);
    if (Math.abs(l.x) <= w / 2 && Math.abs(l.y) <= h / 2) return comp;
  }
  return null;
}

function hitTestWire(pos) {
  for (const w of wires.values()) if (hitWire(w, pos.x, pos.y)) return w;
  return null;
}

/* ---------------- tool selection ---------------- */
function setSelectTool() {
  Editor.tool = { type: 'select' };
  Editor.wireStart = null;
  Editor.wireEnd = null;
  Editor.ghostPos = null;
  updatePaletteActive();
}

function setPlaceTool(ctype) {
  Editor.tool = { type: 'place', ctype };
  Editor.selection = null;
  updatePaletteActive();
}

function placeAt(pos) {
  const comp = addComponent(Editor.tool.ctype, snap(pos.x), snap(pos.y));
  Editor.selection = { kind: 'comp', ref: comp };
  return comp;
}

/* ---------------- mouse handlers ---------------- */
function onMouseDown(e) {
  if (e.button === 1) { e.preventDefault(); startPan(e); return; }
  if (e.button === 2) return;
  const c = canvasPos(e);
  const pos = screenToWorld(c.x, c.y);

  if (Editor.spaceDown) { startPan(e); return; }

   if (Editor.tool.type === 'place') {
      captureHistory('Place ' + Editor.tool.ctype);
      placeAt(pos);
      return;
   }

   const pin = hitTestPin(pos);
   if (pin && pin.kind === 'out') {
      captureHistory('Wire');
      Editor.wireStart = { comp: pin.comp, key: pin.key };
      Editor.wireEnd = { x: pos.x, y: pos.y };
      Editor.selection = null;
      return;
   }

   if (pin && pin.kind === 'in') {
      // dragging from an input pin creates a "tie" (short) to another input pin,
      // e.g. NAND as NOT. Also lets you start a normal wire from the far end.
      Editor.selection = { kind: 'comp', ref: pin.comp };
      Editor.tieStart = { comp: pin.comp, key: pin.key };
      Editor.tieEnd = { x: pos.x, y: pos.y };
      return;
   }

   const comp = hitTestComp(pos);
   if (comp) {
      Editor.selection = { kind: 'comp', ref: comp };
      Editor.dragging = { comp, startX: e.clientX, startY: e.clientY, moved: false, offX: pos.x - comp.x, offY: pos.y - comp.y, capturePending: true };
      // A push button is momentary: it goes high while held and drops on release,
      // so the press happens here rather than on mouseup like a latching toggle.
      if (comp.type === 'PUSH_BTN') pressPushButton(comp, 1);
      return;
   }

  const w = hitTestWire(pos);
  if (w) {
    Editor.selection = { kind: 'wire', ref: w };
    Editor.dragging = null;
    return;
  }

  // empty canvas — deselect and allow left-drag to pan the workspace
  Editor.selection = null;
  startPan(e);
}

function startPan(e) {
  Editor.panning = { x: e.clientX, y: e.clientY, panX: Editor.camera.panX, panY: Editor.camera.panY };
}

function onMouseMove(e) {
  const cam = Editor.camera;
  const c = canvasPos(e);
  const pos = screenToWorld(c.x, c.y);
  Editor.mouseScreen = { x: c.x, y: c.y };

  if (Editor.panning) {
    cam.panX = Editor.panning.panX + (e.clientX - Editor.panning.x);
    cam.panY = Editor.panning.panY + (e.clientY - Editor.panning.y);
    return;
  }

  if (Editor.wireStart) {
    Editor.wireEnd = { x: pos.x, y: pos.y };
    return;
  }

  if (Editor.tieStart) {
    Editor.tieEnd = { x: pos.x, y: pos.y };
    return;
  }

   if (Editor.dragging) {
      const d = Editor.dragging;
      const nx = snap(pos.x - d.offX);
      const ny = snap(pos.y - d.offY);
      if (!d.moved && (Math.abs(pos.x - (d.comp.x + d.offX)) > 3 || Math.abs(pos.y - (d.comp.y + d.offY)) > 3)) {
         d.moved = true;
         if (d.capturePending) { captureHistory('Move'); d.capturePending = false; }
      }
      d.comp.x = nx;
      d.comp.y = ny;
      return;
   }

  if (Editor.tool.type === 'place') {
    Editor.ghostPos = { x: pos.x, y: pos.y };
    return;
  }

  Editor.hoverComp = hitTestComp(pos);
}

function onMouseUp(e) {
  if (Editor.panning) { Editor.panning = null; return; }

  if (Editor.wireStart) {
    const c = canvasPos(e);
    const pos = screenToWorld(c.x, c.y);
    const hit = hitTestPin(pos);
    if (hit && hit.kind === 'in') {
      addWire(Editor.wireStart.comp, Editor.wireStart.key, hit.comp, hit.key);
    } else if (hit && hit.kind === 'out') {
      const fromAnalog = analogOutKeys(Editor.wireStart.comp) && analogOutKeys(Editor.wireStart.comp).includes(Editor.wireStart.key);
      const toAnalog = analogOutKeys(hit.comp) && analogOutKeys(hit.comp).includes(hit.key);
      if (fromAnalog && toAnalog) addWire(Editor.wireStart.comp, Editor.wireStart.key, hit.comp, hit.key);
    }
    Editor.wireStart = null;
    Editor.wireEnd = null;
    return;
  }

  if (Editor.tieStart) {
    const c = canvasPos(e);
    const pos = screenToWorld(c.x, c.y);
    const hit = hitTestPin(pos);
    if (hit && hit.kind === 'out') {
      // dropped on an output pin: create a normal wire from that output
      captureHistory('Wire');
      addWire(hit.comp, hit.key, Editor.tieStart.comp, Editor.tieStart.key);
    } else if (hit && hit.kind === 'in' && !(hit.comp === Editor.tieStart.comp && hit.key === Editor.tieStart.key)) {
      captureHistory('Tie inputs');
      addWire(Editor.tieStart.comp, Editor.tieStart.key, hit.comp, hit.key);
    }
    Editor.tieStart = null;
    Editor.tieEnd = null;
    return;
  }

   if (Editor.dragging) {
      const comp = Editor.dragging.comp;
      if (comp && comp.type === 'PUSH_BTN') {
         // Momentary: high only while held. Released here whether or not the
         // pointer moved, so dragging off the button never leaves it stuck high.
         pressPushButton(comp, 0);
      } else if (!Editor.dragging.moved && isIOSource(comp)) {
         captureHistory('Toggle');
         toggleSource(comp);
      } else if (Editor.dragging.capturePending) {
         Editor.dragging.capturePending = false;
      }
      Editor.dragging = null;
   }
}

function onWheel(e) {
  e.preventDefault();
  const cam = Editor.camera;
  const factor = Math.exp(-e.deltaY * 0.0012);
  const nz = clamp(cam.zoom * factor, 0.25, 3);
  const sx = e.offsetX, sy = e.offsetY;
  const wx = (sx - cam.panX) / cam.zoom, wy = (sy - cam.panY) / cam.zoom;
  cam.panX = sx - wx * nz;
  cam.panY = sy - wy * nz;
  cam.zoom = nz;
}

function zoomView(factor) {
  const cam = Editor.camera;
  const nz = clamp(cam.zoom * factor, 0.25, 3);
  const sx = cam.w / 2, sy = cam.h / 2;
  const wx = (sx - cam.panX) / cam.zoom, wy = (sy - cam.panY) / cam.zoom;
  cam.panX = sx - wx * nz;
  cam.panY = sy - wy * nz;
  cam.zoom = nz;
}

function rotateSelected() {
   const sel = Editor.selection;
   if (sel && sel.kind === 'comp') {
      captureHistory('Rotate ' + sel.ref.type);
      sel.ref.rotation = (sel.ref.rotation + 1) % 4;
      simulate();
   }
}

function duplicateSelected() {
   const sel = Editor.selection;
   if (sel && sel.kind === 'comp') {
      captureHistory('Duplicate');
      const src = sel.ref;
      const copy = addComponent(src.type, src.x + 30, src.y + 30, JSON.parse(JSON.stringify(src.props)));
      copy.rotation = src.rotation;
      copy.value = src.value;
      if (src.state && typeof src.state === 'object') {
        copy.state = JSON.parse(JSON.stringify(src.state));
        initComponentState(copy);
      }
      simulate();
      Editor.selection = { kind: 'comp', ref: copy };
   }
}

function deleteSelection() {
   const sel = Editor.selection;
   if (!sel) return;
   captureHistory('Delete');
   if (sel.kind === 'comp') removeComponent(sel.ref);
   else if (sel.kind === 'wire') removeWire(sel.ref);
   Editor.selection = null;
}

/* ---------------- context menu ---------------- */
let menuEl = null;
function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }

function showMenu(x, y, items) {
  closeMenu();
  menuEl = document.createElement('div');
  menuEl.className = 'ctx-menu';
  items.forEach((it) => {
    const b = document.createElement('button');
    b.textContent = it.label;
    b.onclick = () => { closeMenu(); it.action(); };
    if (it.disabled) b.disabled = true;
    menuEl.appendChild(b);
  });
  document.body.appendChild(menuEl);
  const r = menuEl.getBoundingClientRect();
  menuEl.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
  menuEl.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
}

function onContextMenu(e) {
  e.preventDefault();
  const pos = screenToWorld(e.offsetX, e.offsetY);
  closeMenu();
  if (Editor.tool.type === 'place') { setSelectTool(); return; }
  const pin = hitTestPin(pos);
  const comp = hitTestComp(pos);
  const wire = hitTestWire(pos);
  if (pin && pin.kind === 'in') {
    // start wiring backwards: connect from this input
  }
  if (comp) {
    Editor.selection = { kind: 'comp', ref: comp };
    const items = [];
    if (comp.type === 'PUSH_BTN') {
      // momentary, so a menu "toggle" would latch it — offer a single pulse instead
      items.push({ label: 'Pulse (press and release)', action: () => {
        pressPushButton(comp, 1);
        setTimeout(() => pressPushButton(comp, 0), 150);
      } });
    } else if (isIOSource(comp) && comp.type !== 'POWER' && comp.type !== 'GROUND') {
      items.push({ label: 'Toggle value (0/1)', action: () => { captureHistory('Toggle'); toggleSource(comp); } });
    }
    items.push({ label: 'Rotate', action: () => rotateSelected() });
    items.push({ label: 'Duplicate', action: () => duplicateSelected() });
    items.push({ label: 'Delete', action: () => deleteSelection() });
    showMenu(e.clientX, e.clientY, items);
  } else if (wire) {
    Editor.selection = { kind: 'wire', ref: wire };
    showMenu(e.clientX, e.clientY, [{ label: 'Delete wire', action: () => deleteSelection() }]);
  }
}

function onDblClick(e) {
  const pos = screenToWorld(e.offsetX, e.offsetY);
  const comp = hitTestComp(pos);
  if (comp) {
    Editor.selection = { kind: 'comp', ref: comp };
    rotateSelected();
  }
}

/* Single source of truth for "this keystroke is not meant for the canvas".
   Without it, typing "nor" into the palette search box rotates the selection and
   Backspace deletes it. Both key handlers and main.js's shortcuts use this. */
function isTypingTarget(e) {
  const t = e.target;
  if (!t) return false;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'OPTION') return true;
  return t.isContentEditable === true;
}

function isModalOpen() {
  return !!(typeof document !== 'undefined' && document.querySelector && document.querySelector('.modal.show'));
}

function shouldIgnoreKey(e) {
  return isTypingTarget(e) || isModalOpen();
}

function onKeyDown(e) {
  if (shouldIgnoreKey(e)) return;
  // Leave browser/OS combos alone; main.js owns the Ctrl/Cmd shortcuts.
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' || e.code === 'Space') { Editor.spaceDown = true; e.preventDefault(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
  if (e.key === 'r' || e.key === 'R') { rotateSelected(); return; }
  if (e.key === 'Escape') {
    if (Editor.tool.type === 'place') { setSelectTool(); }
    else if (Editor.wireStart) { Editor.wireStart = null; Editor.wireEnd = null; }
    else if (Editor.tieStart) { Editor.tieStart = null; Editor.tieEnd = null; }
    else Editor.selection = null;
  }
}

function onKeyUp(e) {
  // Space must always clear, even if it was released over a text box, or the
  // canvas would be stuck in pan mode.
  if (e.key === ' ' || e.code === 'Space') Editor.spaceDown = false;
}

function fitView() {
  const cam = Editor.camera;
  if (components.size === 0) { cam.zoom = 1; cam.panX = 60; cam.panY = 60; return; }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const comp of components.values()) {
    const bb = compBBox(comp);
    minX = Math.min(minX, bb.x); minY = Math.min(minY, bb.y);
    maxX = Math.max(maxX, bb.x + bb.w); maxY = Math.max(maxY, bb.y + bb.h);
  }
  const pad = 50;
  const w = maxX - minX + pad * 2, h = maxY - minY + pad * 2;
  cam.zoom = clamp(Math.min(cam.w / w, cam.h / h), 0.25, 1.6);
  cam.panX = cam.w / 2 - (minX - pad) * cam.zoom;
  cam.panY = cam.h / 2 - (minY - pad) * cam.zoom;
}

/* ---------------- init ---------------- */
function initEditor(canvas) {
  Editor.canvas = canvas;
  Editor.ctx = canvas.getContext('2d');
  resizeCanvas();
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('mouseleave', () => { Editor.hoverComp = null; });
  canvas.addEventListener('dragover', onCanvasDragOver);
  canvas.addEventListener('drop', onCanvasDrop);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('click', () => { if (menuEl) closeMenu(); });
}
