/* ============================================================
   Rup_dev — Simulation Engine
   Wire graph, digital evaluation, edge-triggered sequentials,
   and a three-state (0/1/X/Z) net solver for transistor circuits.
   ============================================================ */

let components = new Map(); // id -> comp
let wires = new Map();      // id -> wire
let nodes = new Map();      // id -> node  {id, x, y}
let nextId = 1;

/* ---------- the connection graph ----------
   A wire joins two *endpoints*. An endpoint is either a component pin
   ({comp, key}) or a free node ({node}). A node is just a point in space that
   any number of wires can meet at, which is what makes mid-wire junctions
   possible: tapping a wire splits it into two wires meeting at a new node, and
   the tap is a third wire on that same node. A node with two wires reads as a
   bend, three or more as a junction — same entity either way, so there is no
   separate "junction" type to keep in sync. */
const isPinEnd = (ep) => !!(ep && ep.comp);
const isNodeEnd = (ep) => !!(ep && ep.node);

/* Every endpoint collapses to one string so the net solver can treat pins and
   nodes uniformly. Node keys are prefixed to keep them out of the pin namespace. */
function endKey(ep) {
  if (isPinEnd(ep)) return pinKey(ep.comp, ep.key);
  if (isNodeEnd(ep)) return 'n' + ep.node.id;
  return '?';
}

function endPos(ep) {
  if (isNodeEnd(ep)) return { x: ep.node.x, y: ep.node.y };
  if (isPinEnd(ep)) return pinWorldPos(ep.comp, ep.key);
  return { x: 0, y: 0 };
}

function endAlive(ep) {
  if (isNodeEnd(ep)) return nodes.get(ep.node.id) === ep.node;
  if (isPinEnd(ep)) return components.get(ep.comp.id) === ep.comp && hasPin(ep.comp, ep.key);
  return false;
}

function addNode(x, y) {
  const node = { id: nextId++, x, y };
  nodes.set(node.id, node);
  return node;
}

function wiresAtNode(node) {
  const out = [];
  for (const w of wires.values()) {
    if ((isNodeEnd(w.from) && w.from.node === node) || (isNodeEnd(w.to) && w.to.node === node)) out.push(w);
  }
  return out;
}

/* The other end of a wire, given one end. */
function otherEnd(w, ep) {
  return w.from === ep ? w.to : w.from;
}

let netValues = {};        // pinKey -> 0|1|x|z  (analog nets)
let lastInputValues = {};  // pinKey -> value  (value seen by each input pin)

const MAX_SIM_ITERS = 20000; // cap per simulate() call (guard against combinational loops)
let simLoopWarned = false;   // warn only once per non-converging circuit

const pinKey = (comp, key) => comp.id + ':' + key;

/* A value is only ever one of the four logic levels. Anything else (undefined,
   NaN, a stray string) is treated as X rather than being allowed to leak into
   the netlist, where it would compare unequal forever and stall convergence. */
const isLogic = (v) => v === 0 || v === 1 || v === X || v === Z;
const normLogic = (v) => (isLogic(v) ? v : X);

/* ---------- component state: one source of truth ----------
   Only sequential parts carry `state`. The shape depends on the type: counters
   and registers keep a bit array, flip-flops keep a q/qbar pair, and everything
   sequential also tracks the previous clock level for edge detection.
   addComponent, the property editor and the file loader all go through
   initComponentState, so a saved file can never disagree with the engine. */
const STATE_BITS_TYPES = ['REGISTER', 'ASYNC_COUNTER', 'SYNC_COUNTER', 'SHIFT_REGISTER', 'UP_DOWN_COUNTER', 'MOD_COUNTER'];
const STATE_FF_TYPES = ['SR_FF', 'D_FF', 'JK_FF', 'T_FF', 'LATCH'];

function stateShapeOf(type) {
  const d = DEFS[type];
  if (!d || !d.sequential) return null;
  if (STATE_BITS_TYPES.indexOf(type) !== -1) return 'bits';
  if (STATE_FF_TYPES.indexOf(type) !== -1) return 'ff';
  return 'clk';
}

function initComponentState(comp) {
  const shape = stateShapeOf(comp.type);
  if (!shape) {
    // Combinational and analog parts have nothing to remember between steps.
    if (comp.state !== undefined) delete comp.state;
    return comp;
  }
  const st = comp.state && typeof comp.state === 'object' ? comp.state : {};
  if (st.prevClk !== 0 && st.prevClk !== 1) st.prevClk = 1;
  if (shape === 'bits') {
    const n = Math.max(1, Number((comp.props && comp.props.bits) || 4));
    if (!Array.isArray(st.bits)) st.bits = new Array(n).fill(0);
    else {
      // Keep the bits we already have when the width changes; pad or trim the rest.
      const old = st.bits;
      st.bits = new Array(n);
      for (let i = 0; i < n; i++) st.bits[i] = isLogic(old[i]) ? old[i] : 0;
    }
  } else if (shape === 'ff') {
    if (!isLogic(st.q)) st.q = 0;
    if (!isLogic(st.qbar)) st.qbar = st.q === 0 ? 1 : st.q === 1 ? 0 : X;
  }
  comp.state = st;
  return comp;
}

const isIOSource = (comp) =>
  comp.type === 'INPUT' || comp.type === 'CLOCK' || comp.type === 'POWER' || comp.type === 'GROUND' ||
  comp.type === 'TOGGLE' || comp.type === 'PUSH_BTN' || comp.type === 'SWITCH';

function ioValue(comp) {
  return comp.value;
}

function isOutPin(comp, key) {
  if (isIOSource(comp)) return key === 'out';
  const d = defOf(comp);
  const p = d.pins(comp);
  return p.outs.some((x) => x.key === key);
}

function isInPin(comp, key) {
  const d = defOf(comp);
  const p = d.pins(comp);
  return p.ins.some((x) => x.key === key);
}

function hasPin(comp, key) {
  const d = defOf(comp);
  if (!d) return false;
  const p = d.pins(comp);
  return p.ins.some((x) => x.key === key) || p.outs.some((x) => x.key === key);
}

/* Drop wires whose endpoint no longer exists. Pin counts are editable, so
   narrowing a gate from 4 inputs to 2 orphans the wires on i2/i3 — they become
   invisible but still drive the net, and widening the gate again would silently
   bring them back to life. Called after any change to a pin-count property. */
function pruneOrphanWires() {
  let removed = 0;
  for (const w of Array.from(wires.values())) {
    if (!components.has(w.from.comp.id) || !components.has(w.to.comp.id) ||
        !hasPin(w.from.comp, w.from.key) || !hasPin(w.to.comp, w.to.key)) {
      wires.delete(w.id);
      removed++;
    }
  }
  return removed;
}

function wireValue(w) {
  if (isOutPin(w.from.comp, w.from.key)) return driverValue(w.from.comp, w.from.key);
  return readValue(w.from.comp, w.from.key);
}

function analogOutKeys(comp) {
  const d = defOf(comp);
  if (d && d.analog) return d.analogOutKeys;
  return null;
}

function driverValue(comp, key) {
  if (isIOSource(comp)) return ioValue(comp);
  const ak = analogOutKeys(comp);
  if (ak && ak.includes(key)) return netValues[pinKey(comp, key)] !== undefined ? netValues[pinKey(comp, key)] : Z;
  return comp.values[key] !== undefined ? comp.values[key] : 0;
}

/* ---------- one net solver for the whole circuit ----------
   Every wire unions its two endpoints into a net. Then each net collects its
   drivers and resolves to a single value, which every endpoint on the net reads
   back. Digital pins, transistor nodes and free junction nodes all go through
   this same pass, so a value crosses a junction exactly as it crosses a wire.

   This is also what fixes the old "tie two inputs together" bug: an input-to-input
   wire is no longer a special case that copies one value onto another, it just
   merges both pins into one net that the real driver already feeds. */

function makeUnionFind() {
  const parent = new Map();
  function find(a) {
    if (!parent.has(a)) { parent.set(a, a); return a; }
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(a) !== r) { const nx = parent.get(a); parent.set(a, r); a = nx; }
    return r;
  }
  function union(a, b) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }
  return { find, union, parent };
}

/* Driver strengths, weakest to strongest. A strong driver beats a pull resistor;
   two equal-strength drivers disagreeing gives X. */
const DRIVE_NONE = 0, DRIVE_WEAK = 1, DRIVE_STRONG = 2;

function solveNets() {
  const uf = makeUnionFind();

  // 1. wires merge their endpoints
  for (const w of wires.values()) uf.union(endKey(w.from), endKey(w.to));

  // 2. conducting switches merge the two nets they straddle
  const uncertain = [];
  for (const comp of components.values()) {
    const d = defOf(comp);
    if (!d || d.analogKind !== 'switch') continue;
    const gk = pinKey(comp, d.gatePin);
    const gv = lastInputValues[gk] !== undefined ? lastInputValues[gk] : 0;
    const a = pinKey(comp, d.switchPins[0]), b = pinKey(comp, d.switchPins[1]);
    if (gv === d.conductsWhen) uf.union(a, b);
    else if (gv === X || gv === Z) { uf.union(a, b); uncertain.push(a); }
  }

  // 3. collect drivers per net
  const nets = new Map(); // root -> {strength, ones, zeros, xs}
  const bump = (key, strength, v) => {
    const root = uf.find(key);
    let n = nets.get(root);
    if (!n) { n = { strength: DRIVE_NONE, ones: 0, zeros: 0, xs: 0 }; nets.set(root, n); }
    if (strength > n.strength) { n.strength = strength; n.ones = 0; n.zeros = 0; n.xs = 0; }
    if (strength < n.strength) return; // outranked, ignore
    if (v === 1) n.ones++;
    else if (v === 0) n.zeros++;
    else if (v === X) n.xs++;
  };

  for (const comp of components.values()) {
    const d = defOf(comp);
    if (isIOSource(comp)) {
      bump(pinKey(comp, 'out'), DRIVE_STRONG, ioValue(comp));
    } else if (d && d.analogKind === 'pull') {
      bump(pinKey(comp, d.pullPin), DRIVE_WEAK, pullDirection(comp));
    } else if (d && d.evaluate && !d.analog) {
      d.pins(comp).outs.forEach((p) => {
        const v = comp.values[p.key];
        bump(pinKey(comp, p.key), DRIVE_STRONG, v !== undefined ? v : Z);
      });
    }
  }
  for (const key of uncertain) bump(key, DRIVE_STRONG, X);

  // 4. resolve each net to one value
  const resolved = new Map(); // root -> value
  for (const [root, n] of nets) {
    let v;
    if (n.xs) v = X;                        // an unknown driver poisons the net
    else if (n.ones && n.zeros) v = X;      // contention
    else if (n.ones) v = 1;
    else if (n.zeros) v = 0;
    else v = Z;
    resolved.set(root, v);
  }
  const netOf = (key) => {
    const r = uf.find(key);
    return resolved.has(r) ? resolved.get(r) : Z;
  };

  // 5. read the resolved value back onto every input pin and every analog node.
  //    A pin no wire touches is left out of `iv` entirely: evaluateDigital reads a
  //    missing input as 0, so an unconnected gate leg behaves like a grounded one
  //    instead of poisoning the circuit with Z.
  const iv = {};
  const touched = (key) => uf.parent.has(key);
  for (const comp of components.values()) {
    const d = defOf(comp);
    if (!d) continue;
    for (const pin of d.pins(comp).ins) {
      const k = pinKey(comp, pin.key);
      if (touched(k)) iv[k] = netOf(k);
    }
  }

  // analog output nodes (transistor drains/sources, resistor legs) hold the net value
  const nextNet = {};
  for (const comp of components.values()) {
    const ak = analogOutKeys(comp);
    if (!ak) continue;
    for (const k of ak) {
      const key = pinKey(comp, k);
      nextNet[key] = netOf(key);
    }
  }
  // free nodes get one too, so the renderer can colour a junction correctly
  for (const node of nodes.values()) {
    nextNet['n' + node.id] = netOf('n' + node.id);
  }

  let changed = false;
  const allKeys = new Set([...Object.keys(netValues), ...Object.keys(nextNet)]);
  for (const k of allKeys) {
    const a = netValues[k] !== undefined ? netValues[k] : Z;
    const b = nextNet[k] !== undefined ? nextNet[k] : Z;
    if (a !== b) { changed = true; break; }
  }
  netValues = nextNet;
  lastInputValues = iv;
  return changed;
}

function buildInputValues() {
  solveNets();
  return lastInputValues;
}

function evaluateDigital(comp, iv) {
  const d = defOf(comp);
  if (!d || d.analog || !d.evaluate) return false;
  if (d.sequential && !comp.state) initComponentState(comp);
  const pins = d.pins(comp);
  const vals = pins.ins.map((p) => (iv[pinKey(comp, p.key)] !== undefined ? iv[pinKey(comp, p.key)] : 0));
  const outs = d.evaluate(comp, vals);
  let changed = false;
  pins.outs.forEach((p, i) => {
    // normLogic guards against an evaluate() that returns too few values: an
    // undefined output would never compare equal and the sim would never settle.
    const v = normLogic(outs ? outs[i] : undefined);
    if ((comp.values[p.key] !== undefined ? comp.values[p.key] : Z) !== v) {
      comp.values[p.key] = v;
      changed = true;
    }
  });
  return changed;
}

/* ---------- Analog (transistor) net solver ---------- */
function solveAnalog() {
  const nodeSet = new Set();
  for (const comp of components.values()) {
    const ak = analogOutKeys(comp);
    if (ak) ak.forEach((k) => nodeSet.add(pinKey(comp, k)));
  }
  if (nodeSet.size === 0) {
    let changed = false;
    if (Object.keys(netValues).length) { netValues = {}; changed = true; }
    return changed;
  }

  const parent = new Map();
  const find = (a) => {
    if (!parent.has(a)) parent.set(a, a);
    if (parent.get(a) !== a) parent.set(a, find(parent.get(a)));
    return parent.get(a);
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const w of wires.values()) {
    union(pinKey(w.from.comp, w.from.key), pinKey(w.to.comp, w.to.key));
  }
  // Conducting switches (MOSFETs and bipolar transistors) merge the two nets they
  // straddle. Which pins and which gate level are declared by the component, so
  // adding a transistor type needs no engine change.
  const uncertain = []; // nets shorted by a switch whose gate level is unknown
  for (const comp of components.values()) {
    const d = defOf(comp);
    if (!d || d.analogKind !== 'switch') continue;
    const g = lastInputValues[pinKey(comp, d.gatePin)];
    const gv = g !== undefined ? g : 0;
    const a = pinKey(comp, d.switchPins[0]), b2 = pinKey(comp, d.switchPins[1]);
    if (gv === d.conductsWhen) union(a, b2);
    else if (gv === X || gv === Z) {
      // We cannot say whether this device conducts, so neither can we say what
      // its net settles at. Short it and mark the result unknown.
      union(a, b2);
      uncertain.push(a);
    }
  }

  // strong vs weak drivers per net
  const strong = new Map(); // root -> {ones, zeros, xs}
  const weak = new Map();
  const add = (map, root, v) => {
    if (!map.has(root)) map.set(root, { ones: 0, zeros: 0, xs: 0 });
    const c = map.get(root);
    if (v === 1) c.ones++;
    else if (v === 0) c.zeros++;
    else if (v === X) c.xs++;
  };

  // build set of roots that contain an analog node
  const analogRoots = new Set();
  for (const node of nodeSet) analogRoots.add(find(node));
  const hasRoot = (root) => analogRoots.has(root);

  for (const comp of components.values()) {
    const d = defOf(comp);
    if (isIOSource(comp)) {
      const r = find(pinKey(comp, 'out'));
      if (hasRoot(r)) add(strong, r, ioValue(comp));
    } else if (d && d.analogKind === 'pull') {
      const r = find(pinKey(comp, d.pullPin));
      if (hasRoot(r)) add(weak, r, pullDirection(comp));
    } else if (d && d.evaluate && !d.analog) {
      d.pins(comp).outs.forEach((p) => {
        const r = find(pinKey(comp, p.key));
        if (hasRoot(r)) add(strong, r, comp.values[p.key] !== undefined ? comp.values[p.key] : Z);
      });
    }
  }
  for (const node of uncertain) {
    const r = find(node);
    if (hasRoot(r)) add(strong, r, X);
  }

  const next = {};
  for (const root of analogRoots) {
    const s = strong.get(root) || { ones: 0, zeros: 0, xs: 0 };
    const w = weak.get(root) || { ones: 0, zeros: 0, xs: 0 };
    let v;
    if (s.ones && s.zeros) v = X;   // two strong drivers fighting
    else if (s.xs) v = X;           // a strong driver of unknown level
    else if (s.ones) v = 1;
    else if (s.zeros) v = 0;
    else if (w.ones && w.zeros) v = X;
    else if (w.xs) v = X;
    else if (w.ones) v = 1;
    else if (w.zeros) v = 0;
    else v = Z;                     // nothing drives this net at all
    for (const node of nodeSet) if (find(node) === root) next[node] = v;
  }

  let changed = false;
  const allKeys = new Set([...Object.keys(netValues), ...Object.keys(next)]);
  for (const k of allKeys) {
    const a = netValues[k] !== undefined ? netValues[k] : Z;
    const b = next[k] !== undefined ? next[k] : Z;
    if (a !== b) { changed = true; break; }
  }
  netValues = next;
  return changed;
}

/* ---------- edge-triggered / level-sensitive sequentials ---------- */
function applyEdges() {
  const iv = buildInputValues();
  let anyEdge = false;
  for (const comp of components.values()) {
    const d = defOf(comp);
    if (!d || !d.sequential) continue;
    if (!comp.state) initComponentState(comp);
    const pins = d.pins(comp);
    const clkPin = pins.ins.find((p) => p.key === 'clk');
    if (!clkPin) {
      // level-sensitive component (e.g. SR Latch with an Enable pin)
      if (d.applyEdge && d.applyEdge(comp, iv)) anyEdge = true;
      continue;
    }
    const cur = iv[pinKey(comp, 'clk')] !== undefined ? iv[pinKey(comp, 'clk')] : 0;
    const prev = comp.state.prevClk;
    if (prev === 0 && cur === 1) {
      if (d.applyEdge) d.applyEdge(comp, iv);
      anyEdge = true;
    }
    comp.state.prevClk = cur;
  }
  return anyEdge;
}

function simulate() {
  let iterations = 0;
  let stopped = false;
  for (let pass = 0; pass < 400 && !stopped; pass++) {
    let changed = true;
    for (let it = 0; it < 400 && changed; it++) {
      buildInputValues();
      let c = solveAnalog();
      buildInputValues();
      for (const comp of components.values()) {
        c = evaluateDigital(comp, lastInputValues) || c;
      }
      changed = c;
      if (++iterations > MAX_SIM_ITERS) { stopped = true; break; }
    }
    if (changed && !stopped) {
      // inner loop ran its full budget without converging -> combinational loop
      stopped = true;
    }
    if (!applyEdges()) break;
  }
  if (stopped && !simLoopWarned) {
    simLoopWarned = true;
    console.warn('Simulation: circuit did not converge — possible combinational loop.');
    if (typeof showToast === 'function') showToast('⚠ Combinational loop detected — output may be unstable');
  }
  buildInputValues();
}

/* ---------- manual stepping / toggling ---------- */
function stepClocks() {
  for (const comp of components.values()) {
    if (comp.type === 'CLOCK') comp.value ^= 1;
  }
  simulate();
}

function toggleSource(comp) {
  if (comp.type === 'POWER' || comp.type === 'GROUND') return;
  if (isIOSource(comp)) {
    comp.value = comp.value === 1 ? 0 : 1;
    simulate();
  }
}

/* A push button is momentary, not latching: it reads 1 only while it is held.
   Callers pass 1 on press and 0 on release. Deliberately no history capture —
   holding a button is a transient probe, not an edit to the circuit. */
function pressPushButton(comp, level) {
  if (!comp || comp.type !== 'PUSH_BTN') return;
  const v = level ? 1 : 0;
  if (comp.value === v) return;
  comp.value = v;
  simulate();
}

/* ---------- display helper ---------- */
function readValue(comp, key) {
  const d = defOf(comp);
  if (isIOSource(comp) && key === 'out') return ioValue(comp);
  const ak = analogOutKeys(comp);
  if (ak && ak.includes(key)) return netValues[pinKey(comp, key)] !== undefined ? netValues[pinKey(comp, key)] : Z;
  if (comp.values[key] !== undefined) return comp.values[key];
  return lastInputValues[pinKey(comp, key)] !== undefined ? lastInputValues[pinKey(comp, key)] : 0;
}

/* ---------- construction ---------- */
function addComponent(type, x, y, props) {
  const def = defOf({ type });
  const comp = {
    id: nextId++,
    type,
    x,
    y,
    rotation: 0,
    props: Object.assign({}, def.defaultProps, props || {}),
    value: def.fixedValue !== undefined ? def.fixedValue : 0,
    values: {},
  };
  initComponentState(comp);
  components.set(comp.id, comp);
  simulate();
  return comp;
}

function removeComponent(comp) {
  for (const w of Array.from(wires.values())) {
    if (w.from.comp === comp || w.to.comp === comp) wires.delete(w.id);
  }
  components.delete(comp.id);
  simulate();
}

function wireFeeding(comp, key) {
  for (const w of wires.values()) if (w.to.comp === comp && w.to.key === key) return w;
  return null;
}

function addWire(fromComp, fromKey, toComp, toKey) {
  const fromDef = defOf(fromComp), toDef = defOf(toComp);
  const fromOut = fromDef.pins(fromComp).outs.find((p) => p.key === fromKey);
  const fromIn = fromDef.pins(fromComp).ins.find((p) => p.key === fromKey);
  const toIn = toDef.pins(toComp).ins.find((p) => p.key === toKey);
  const toOut = toDef.pins(toComp).outs.find((p) => p.key === toKey);
  if (fromIn && toIn) {
    // input -> input "tie": short two inputs together into one net (e.g. NAND as NOT)
    if (fromComp === toComp && fromKey === toKey) return false;
    const old = wireFeeding(toComp, toKey);
    if (old) wires.delete(old.id);
    const wire = {
      id: nextId++,
      from: { comp: fromComp, key: fromKey },
      to: { comp: toComp, key: toKey },
    };
    wires.set(wire.id, wire);
    simulate();
    return true;
  }
  if (!fromOut) return false;
  const fromAnalog = analogOutKeys(fromComp) && analogOutKeys(fromComp).includes(fromKey);
  const toAnalog = analogOutKeys(toComp) && analogOutKeys(toComp).includes(toKey);
  if (!toIn) {
    // allow output->output only when at least one side is an analog node (transistor net)
    if (!toOut || !(fromAnalog || toAnalog)) return false;
  }
  if (toIn) {
    const old = wireFeeding(toComp, toKey);
    if (old) wires.delete(old.id);
  }
  const wire = {
    id: nextId++,
    from: { comp: fromComp, key: fromKey },
    to: { comp: toComp, key: toKey },
  };
  wires.set(wire.id, wire);
  simulate();
  return true;
}

function removeWire(wire) {
  wires.delete(wire.id);
  simulate();
}

function clearCircuit() {
  components.clear();
  wires.clear();
  nextId = 1;
  netValues = {};
  lastInputValues = {};
  simLoopWarned = false;
  simulate();
}
