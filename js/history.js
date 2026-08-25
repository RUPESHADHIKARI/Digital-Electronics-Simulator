/* ============================================================
   Rup_dev — History (undo/redo) + clipboard
   Snapshots the full circuit state so every user action is reversible.

   The stack holds *states*, not actions, and HISTORY.pointer always indexes the
   state currently on screen. Every call site calls captureHistory() just before
   it mutates the circuit, so the resulting state is committed lazily — on the
   next captureHistory, undo or redo. A commit whose snapshot is identical to the
   current one is dropped, which is what keeps abandoned drags and other no-op
   gestures out of the stack.
   ============================================================ */

const HISTORY = {
  stack: [],
  pointer: -1,
  capturing: false,
  pending: null,   // label of an action whose result has not been committed yet
  clipboard: null,
  limit: 200,      // cap memory on long editing sessions
};

/* ---------- snapshot / restore ---------- */
function snapshotCircuit(label) {
  return {
    label: label || 'action',
    nextId,
    comps: Array.from(components.values()).map((c) => JSON.parse(JSON.stringify(c))),
    wires: Array.from(wires.values()).map((w) => ({
      id: w.id,
      fromId: w.from.comp.id, fromKey: w.from.key,
      toId: w.to.comp.id, toKey: w.to.key,
    })),
  };
}

/* Identity ignores the label and the derived simulation values: only the circuit
   itself decides whether something worth undoing happened. */
function snapshotIdentity(snap) {
  return JSON.stringify({ n: snap.nextId, c: snap.comps, w: snap.wires });
}

function pushSnapshot(snap) {
  HISTORY.stack = HISTORY.stack.slice(0, HISTORY.pointer + 1);
  HISTORY.stack.push(snap);
  HISTORY.pointer++;
  if (HISTORY.stack.length > HISTORY.limit) {
    const drop = HISTORY.stack.length - HISTORY.limit;
    HISTORY.stack = HISTORY.stack.slice(drop);
    HISTORY.pointer -= drop;
  }
}

/* Commit the result of the action announced by the last captureHistory(). */
function commitHistory() {
  if (HISTORY.pending === null || HISTORY.capturing) return false;
  const label = HISTORY.pending;
  HISTORY.pending = null;
  const snap = snapshotCircuit(label);
  const cur = HISTORY.stack[HISTORY.pointer];
  if (cur && snapshotIdentity(cur) === snapshotIdentity(snap)) return false; // nothing changed
  pushSnapshot(snap);
  return true;
}

function captureHistory(label) {
  if (HISTORY.capturing) return;
  commitHistory();
  if (HISTORY.stack.length === 0) {
    // Seed the stack with the state we are about to leave, so the first undo
    // has somewhere to go back to.
    pushSnapshot(snapshotCircuit('Initial'));
  }
  HISTORY.pending = label || 'action';
}

function restoreHistory(snap) {
  HISTORY.capturing = true;
  components.clear();
  wires.clear();
  for (const c of snap.comps) {
    const comp = JSON.parse(JSON.stringify(c));
    initComponentState(comp);
    components.set(comp.id, comp);
  }
  for (const w of snap.wires) {
    const from = components.get(w.fromId);
    const to = components.get(w.toId);
    if (from && to && hasPin(from, w.fromKey) && hasPin(to, w.toKey)) {
      wires.set(w.id, { id: w.id, from: { comp: from, key: w.fromKey }, to: { comp: to, key: w.toKey } });
    }
  }
  nextId = snap.nextId;
  netValues = {};
  lastInputValues = {};
  HISTORY.capturing = false;
  if (typeof Editor !== 'undefined') Editor.selection = null;
  simulate();
  if (typeof updatePaletteActive === 'function') updatePaletteActive();
  if (typeof updateStatus === 'function') updateStatus();
}

function historyCanUndo() {
  // A pending change counts: it can be undone even before it is committed.
  if (HISTORY.pending !== null) return true;
  return HISTORY.pointer > 0;
}

function historyCanRedo() {
  if (HISTORY.pending !== null) return false; // a new change clears the redo tail
  return HISTORY.pointer < HISTORY.stack.length - 1;
}

function undo() {
  commitHistory();
  if (HISTORY.pointer <= 0) return false;
  HISTORY.pointer--;
  restoreHistory(HISTORY.stack[HISTORY.pointer]);
  return true;
}

function redo() {
  commitHistory();
  if (HISTORY.pointer >= HISTORY.stack.length - 1) return false;
  HISTORY.pointer++;
  restoreHistory(HISTORY.stack[HISTORY.pointer]);
  return true;
}

function resetHistory() {
  HISTORY.stack = [];
  HISTORY.pointer = -1;
  HISTORY.pending = null;
}

/* ---------- clipboard ---------- */
function copySelection() {
  const sel = Editor.selection;
  if (!sel) return;
  if (sel.kind !== 'comp') {
    // A wire on its own cannot be duplicated — it only means something in terms of
    // the two pins it already joins. Wires travel with a multi-component copy.
    if (typeof showToast === 'function') showToast('Select a component to copy');
    return;
  }
  const c = sel.ref;
  HISTORY.clipboard = {
    kind: 'comp', type: c.type, props: JSON.parse(JSON.stringify(c.props)), rotation: c.rotation,
    value: c.value, state: c.state ? JSON.parse(JSON.stringify(c.state)) : null,
  };
  if (typeof showToast === 'function') showToast('Copied: ' + (defOf(c).name || c.type));
}

function pasteClipboard() {
  if (!HISTORY.clipboard || HISTORY.clipboard.kind !== 'comp') return;
  const cam = Editor.camera;
  const pos = screenToWorld(cam.w / 2, cam.h / 2);
  captureHistory('Paste ' + HISTORY.clipboard.type);
  const comp = addComponent(HISTORY.clipboard.type, snap(pos.x), snap(pos.y), JSON.parse(JSON.stringify(HISTORY.clipboard.props)));
  comp.rotation = HISTORY.clipboard.rotation || 0;
  applyClipboardState(comp);
  Editor.selection = { kind: 'comp', ref: comp };
}

function applyClipboardState(comp) {
  const cl = HISTORY.clipboard;
  if (!cl || cl.kind !== 'comp') return;
  if (cl.value !== undefined) comp.value = cl.value;
  if (cl.state && typeof cl.state === 'object') comp.state = JSON.parse(JSON.stringify(cl.state));
  initComponentState(comp);
  simulate();
}

/* expose to main.js */
window.undo = undo;
window.redo = redo;
window.copySelection = copySelection;
window.pasteClipboard = pasteClipboard;
window.captureHistory = captureHistory;
window.commitHistory = commitHistory;
window.historyCanUndo = historyCanUndo;
window.historyCanRedo = historyCanRedo;
window.resetHistory = resetHistory;
