/* ============================================================
   Rup_dev — Digital Logic Circuit Simulator
   Component definitions: metadata, pin layout, and logic
   ============================================================ */

const X = 'x'; // undefined / conflict / unknown
const Z = 'z'; // high impedance / floating
const isX = (v) => v !== 0 && v !== 1;
const b = (c) => (c ? 1 : 0);

const CATEGORIES = [
  { key: 'io',         label: 'Input & Output' },
  { key: 'gates',      label: 'Logic Gates' },
  { key: 'universal',  label: 'Universal Gates' },
  { key: 'arith',      label: 'Arithmetic' },
  { key: 'code',       label: 'Encoders & Decoders' },
  { key: 'mux',        label: 'Mux / Demux' },
  { key: 'flipflop',   label: 'Flip Flops' },
  { key: 'seq',        label: 'Registers & Counters' },
  { key: 'transistor', label: 'Transistors & TTL' },
];

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function makeGateIns(n) {
  const a = [];
  for (let i = 0; i < n; i++) a.push({ key: 'i' + i, label: LETTERS[i] || 'I' + i });
  return a;
}

function bitPins(prefix, n, labelFn) {
  const a = [];
  for (let i = 0; i < n; i++) a.push({ key: prefix + i, label: labelFn ? labelFn(i) : prefix + i });
  return a;
}

/* ---------- combinational helpers ---------- */
function gateAND(comp, vals) {
  if (vals.some((v) => v === 0)) return [0];
  if (vals.some(isX)) return [X];
  return [1];
}
function gateNAND(comp, vals) {
  if (vals.some((v) => v === 0)) return [1];
  if (vals.some(isX)) return [X];
  return [0];
}
function gateOR(comp, vals) {
  if (vals.some((v) => v === 1)) return [1];
  if (vals.some(isX)) return [X];
  return [0];
}
function gateNOR(comp, vals) {
  if (vals.some((v) => v === 1)) return [0];
  if (vals.some(isX)) return [X];
  return [1];
}
function gateXOR(comp, vals) {
  if (vals.some(isX)) return [X];
  return [vals.reduce((a, v) => a ^ v, 0)];
}
function gateXNOR(comp, vals) {
  if (vals.some(isX)) return [X];
  return [vals.reduce((a, v) => a ^ v, 0) ^ 1];
}
function gateNOT(comp, vals) {
  const v = vals[0];
  return [v === 0 ? 1 : v === 1 ? 0 : X];
}
function gateBUF(comp, vals) {
  const v = vals[0];
  return [v === 0 || v === 1 ? v : X];
}

/* ---------- component definitions ---------- */
const DEFS = {
  /* ==================== INPUT & OUTPUT ==================== */
  INPUT: {
    name: 'Input',
    cat: 'io',
    desc: 'A toggleable digital source. Drives logic 0 or 1 onto a wire. Click the component in the editor to flip its value.',
    defaultProps: {},
    source: true,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },

  CLOCK: {
    name: 'Clock',
    cat: 'io',
    desc: 'A 0/1 signal that oscillates. While Run is on, every clock toggles once per step. While paused, click it to pulse one half-cycle.',
    defaultProps: {},
    source: true,
    size: () => ({ w: 72, h: 48 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },

  POWER: {
    name: 'Power (Vcc)',
    cat: 'io',
    desc: 'A constant logic 1 source (+5 V). Used to supply transistor and TTL circuits.',
    defaultProps: {},
    source: true,
    fixedValue: 1,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },

  GROUND: {
    name: 'Ground (0 V)',
    cat: 'io',
    desc: 'A constant logic 0 source. Reference node for transistor / TTL circuits.',
    defaultProps: {},
    source: true,
    fixedValue: 0,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },

  OUTPUT: {
    name: 'Output (LED)',
    cat: 'io',
    desc: 'A display that lights up when its input is logic 1 and stays dark for logic 0.',
    defaultProps: {},
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [{ key: 'in', label: 'in' }], outs: [] }),
  },

  DISPLAY7: {
    name: '7-Segment Display',
    cat: 'io',
    desc: 'Shows a digit. Pins a–g (top, upper-right, lower-right, bottom, lower-left, upper-left, middle) are active-high segments.',
    defaultProps: {},
    size: () => ({ w: 100, h: 132 }),
    pins: () => ({
      ins: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => ({ key: k, label: k })),
      outs: [],
    }),
  },

  /* ==================== LOGIC GATES ==================== */
  AND: {
    name: 'AND Gate',
    cat: 'gates',
    desc: 'Output is 1 only when ALL inputs are 1. Y = A·B·C…',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateAND,
  },
  OR: {
    name: 'OR Gate',
    cat: 'gates',
    desc: 'Output is 1 when ANY input is 1. Y = A + B + C…',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateOR,
  },
  NOT: {
    name: 'NOT Gate (Inverter)',
    cat: 'gates',
    desc: 'Inverts its input. Y = Ā',
    defaultProps: { inputs: 1 },
    size: () => ({ w: 88, h: 56 }),
    pins: () => ({ ins: [{ key: 'i0', label: 'A' }], outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateNOT,
  },
  BUF: {
    name: 'Buffer',
    cat: 'gates',
    desc: 'A driver that passes its input through unchanged (Y = A). Useful for fan-out.',
    defaultProps: { inputs: 1 },
    size: () => ({ w: 88, h: 56 }),
    pins: () => ({ ins: [{ key: 'i0', label: 'A' }], outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateBUF,
  },
  XOR: {
    name: 'XOR Gate',
    cat: 'gates',
    desc: 'Exclusive-OR: output is 1 when the number of 1 inputs is odd. Y = A ⊕ B.',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateXOR,
  },
  XNOR: {
    name: 'XNOR Gate',
    cat: 'gates',
    desc: 'Exclusive-NOR: output is 1 when the number of 1 inputs is even. Y = (A ⊕ B)̄',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateXNOR,
  },

  /* ==================== UNIVERSAL GATES ==================== */
  NAND: {
    name: 'NAND Gate',
    cat: 'universal',
    desc: 'Universal gate. Output is 0 only when ALL inputs are 1. Y = (A·B)̄. Any circuit can be built from NAND gates alone.',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateNAND,
  },
  NOR: {
    name: 'NOR Gate',
    cat: 'universal',
    desc: 'Universal gate. Output is 1 only when ALL inputs are 0. Y = (A + B)̄. Any circuit can be built from NOR gates alone.',
    defaultProps: { inputs: 2 },
    size: (c) => gateSize(c),
    pins: (c) => ({ ins: makeGateIns(c.props.inputs || 2), outs: [{ key: 'out', label: 'Y' }] }),
    evaluate: gateNOR,
  },

  /* ==================== ARITHMETIC ==================== */
  HALF_ADDER: {
    name: 'Half Adder',
    cat: 'arith',
    desc: 'Adds two 1-bit numbers. Sum = A ⊕ B, Carry = A·B. Built from one XOR and one AND.',
    defaultProps: {},
    size: () => ({ w: 112, h: 86 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
      outs: [{ key: 'sum', label: 'Sum' }, { key: 'cout', label: 'Cout' }],
    }),
    evaluate: (c, v) => {
      if (isX(v[0]) || isX(v[1])) return [X, X];
      return [v[0] ^ v[1], v[0] & v[1]];
    },
  },
  FULL_ADDER: {
    name: 'Full Adder',
    cat: 'arith',
    desc: 'Adds two bits plus a carry-in. Sum = A ⊕ B ⊕ Cin, Cout = AB + ACin + BCin. Built from two half adders and an OR.',
    defaultProps: {},
    size: () => ({ w: 112, h: 96 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'cin', label: 'Cin' }],
      outs: [{ key: 'sum', label: 'Sum' }, { key: 'cout', label: 'Cout' }],
    }),
    evaluate: (c, v) => {
      if (v.some(isX)) return [X, X];
      const s = v[0] ^ v[1] ^ v[2];
      const co = (v[0] & v[1]) | (v[0] & v[2]) | (v[1] & v[2]);
      return [s, co];
    },
  },
  HALF_SUB: {
    name: 'Half Subtractor',
    cat: 'arith',
    desc: 'Subtracts B from A. Difference = A ⊕ B, Borrow = Ā·B.',
    defaultProps: {},
    size: () => ({ w: 112, h: 86 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
      outs: [{ key: 'diff', label: 'Diff' }, { key: 'borr', label: 'Borrow' }],
    }),
    evaluate: (c, v) => {
      if (isX(v[0]) || isX(v[1])) return [X, X];
      return [v[0] ^ v[1], v[0] === 0 && v[1] === 1 ? 1 : 0];
    },
  },
  FULL_SUB: {
    name: 'Full Subtractor',
    cat: 'arith',
    desc: 'Subtracts B and a borrow-in from A. Diff = A ⊕ B ⊕ Bin, Borrow = ĀB + ĀBin + BBin.',
    defaultProps: {},
    size: () => ({ w: 112, h: 96 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'bin', label: 'Bin' }],
      outs: [{ key: 'diff', label: 'Diff' }, { key: 'borr', label: 'Borrow' }],
    }),
    evaluate: (c, v) => {
      if (v.some(isX)) return [X, X];
      const d = v[0] ^ v[1] ^ v[2];
      const bo = (v[0] === 0 && v[1] === 1) || (v[0] === 0 && v[2] === 1) || (v[1] === 1 && v[2] === 1) ? 1 : 0;
      return [d, bo];
    },
  },

  /* ==================== ENCODERS & DECODERS ==================== */
  DECODER: {
    name: 'Decoder 2-to-4',
    cat: 'code',
    desc: 'Converts a 2-bit select to 4 outputs. Exactly one output (selected by A1A0) is 1 when Enable is high; all 0 when Enable is 0.',
    defaultProps: {},
    size: () => ({ w: 118, h: 104 }),
    pins: () => ({
      ins: [{ key: 'e', label: 'En' }, { key: 'a0', label: 'A0' }, { key: 'a1', label: 'A1' }],
      outs: bitPins('o', 4, (i) => 'O' + i),
    }),
    evaluate: (c, v) => {
      const e = v[0];
      if (isX(e)) return [X, X, X, X];
      if (e === 0) return [0, 0, 0, 0];
      if (isX(v[1]) || isX(v[2])) return [X, X, X, X];
      const idx = v[1] + v[2] * 2;
      return [0, 0, 0, 0].map((_, i) => (i === idx ? 1 : 0));
    },
  },
  ENCODER: {
    name: 'Encoder 4-to-2',
    cat: 'code',
    desc: 'Compresses 4 lines to a 2-bit binary code. Outputs the index of the HIGHEST active input. Y1 = I3 + I2, Y0 = I3 + I1·Ī2.',
    defaultProps: {},
    size: () => ({ w: 118, h: 116 }),
    pins: () => ({
      ins: bitPins('i', 4, (i) => 'I' + i),
      outs: [{ key: 'y0', label: 'Y0' }, { key: 'y1', label: 'Y1' }],
    }),
    evaluate: (c, v) => {
      if (v.some(isX)) return [X, X];
      let idx = 0;
      for (let i = 3; i >= 0; i--) if (v[i] === 1) { idx = i; break; }
      return [idx & 1, (idx >> 1) & 1];
    },
  },

  /* ==================== MUX / DEMUX ==================== */
  MUX2: {
    name: 'Multiplexer 2-to-1',
    cat: 'mux',
    desc: 'Routes one of two data inputs to the output based on select S. Y = D0 when S=0, D1 when S=1. Active-low Enable: EN=1 drives Y to high-impedance (Z).',
    defaultProps: {},
    size: () => ({ w: 116, h: 84 }),
    pins: () => ({
      ins: [{ key: 'd0', label: 'D0' }, { key: 'd1', label: 'D1' }, { key: 's', label: 'S' }, { key: 'en', label: 'En' }],
      outs: [{ key: 'out', label: 'Y' }],
    }),
    evaluate: (c, v) => {
      if (v[3] === 1) return [Z];
      if (isX(v[2])) return [X];
      return [v[v[2]]];
    },
  },
  MUX4: {
    name: 'Multiplexer 4-to-1',
    cat: 'mux',
    desc: 'Routes one of four data inputs to the output. Select lines S1S0 choose the index. Active-low Enable: EN=1 drives Y to high-impedance (Z).',
    defaultProps: {},
    size: () => ({ w: 126, h: 128 }),
    pins: () => ({
      ins: [{ key: 'd0', label: 'D0' }, { key: 'd1', label: 'D1' }, { key: 'd2', label: 'D2' }, { key: 'd3', label: 'D3' }, { key: 's0', label: 'S0' }, { key: 's1', label: 'S1' }, { key: 'en', label: 'En' }],
      outs: [{ key: 'out', label: 'Y' }],
    }),
    evaluate: (c, v) => {
      if (v[6] === 1) return [Z];
      if (isX(v[4]) || isX(v[5])) return [X];
      const idx = v[4] + v[5] * 2;
      return [v[idx]];
    },
  },
  DEMUX2: {
    name: 'Demultiplexer 1-to-2',
    cat: 'mux',
    desc: 'Sends the single data input to one of two outputs. O0 gets D when S=0, O1 when S=1.',
    defaultProps: {},
    size: () => ({ w: 116, h: 84 }),
    pins: () => ({
      ins: [{ key: 'din', label: 'D' }, { key: 's', label: 'S' }],
      outs: [{ key: 'o0', label: 'O0' }, { key: 'o1', label: 'O1' }],
    }),
    evaluate: (c, v) => {
      if (isX(v[1])) return [X, X];
      return v[1] === 0 ? [v[0], 0] : [0, v[0]];
    },
  },
  DEMUX4: {
    name: 'Demultiplexer 1-to-4',
    cat: 'mux',
    desc: 'Sends the data input to the output selected by S1S0. Other outputs are 0.',
    defaultProps: {},
    size: () => ({ w: 126, h: 132 }),
    pins: () => ({
      ins: [{ key: 'din', label: 'D' }, { key: 's0', label: 'S0' }, { key: 's1', label: 'S1' }],
      outs: bitPins('o', 4, (i) => 'O' + i),
    }),
    evaluate: (c, v) => {
      if (isX(v[1]) || isX(v[2])) return [X, X, X, X];
      const idx = v[1] + v[2] * 2;
      return [0, 0, 0, 0].map((_, i) => (i === idx ? v[0] : 0));
    },
  },

  /* ==================== FLIP FLOPS ==================== */
  SR_FF: {
    name: 'SR Flip-Flop',
    cat: 'flipflop',
    desc: 'Set/Reset, edge-triggered on a rising Clk. S=1 → Q=1, R=1 → Q=0, S=R=0 → hold, S=R=1 → undefined (Q=Qbar=X).',
    defaultProps: {},
    sequential: true,
    size: () => ({ w: 122, h: 84 }),
    pins: () => ({
      ins: [{ key: 's', label: 'S' }, { key: 'clk', label: 'Clk' }, { key: 'r', label: 'R' }],
      outs: [{ key: 'q', label: 'Q' }, { key: 'qbar', label: 'Qbar' }],
    }),
    evaluate: (c) => [c.state.q, c.state.qbar],
    applyEdge: (comp, iv) => {
      const s = iv[comp.id + ':s'], r = iv[comp.id + ':r'];
      const q = comp.state.q, qbar = comp.state.qbar;
      if (s === 1 && r === 1) { comp.state.q = X; comp.state.qbar = X; }
      else if (s === 1) { comp.state.q = 1; comp.state.qbar = 0; }
      else if (r === 1) { comp.state.q = 0; comp.state.qbar = 1; }
      return comp.state.q !== q || comp.state.qbar !== qbar;
    },
  },
  D_FF: {
    name: 'D Flip-Flop',
    cat: 'flipflop',
    desc: 'Data flip-flop. On the rising edge of Clk, Q copies D. Async Set=1 forces Q=1, Reset=1 forces Q=0 (both override the clock); Set=Reset=1 is undefined.',
    defaultProps: {},
    sequential: true,
    size: () => ({ w: 122, h: 84 }),
    pins: () => ({
      ins: [{ key: 'd', label: 'D' }, { key: 'clk', label: 'Clk' }, { key: 'set', label: 'Set' }, { key: 'reset', label: 'Reset' }],
      outs: [{ key: 'q', label: 'Q' }, { key: 'qbar', label: 'Qbar' }],
    }),
    evaluate: (c, v) => {
      const set = v[2], rst = v[3];
      if (set === 1 && rst === 1) { c.state.q = X; c.state.qbar = X; }
      else if (set === 1) { c.state.q = 1; c.state.qbar = 0; }
      else if (rst === 1) { c.state.q = 0; c.state.qbar = 1; }
      return [c.state.q, c.state.qbar];
    },
    applyEdge: (comp, iv) => {
      if (iv[comp.id + ':set'] === 1 || iv[comp.id + ':reset'] === 1) return;
      const d = iv[comp.id + ':d'];
      if (d === 0 || d === 1) { comp.state.q = d; comp.state.qbar = 1 - d; }
    },
  },
  JK_FF: {
    name: 'JK Flip-Flop',
    cat: 'flipflop',
    desc: 'Universal flip-flop. On the rising edge: J=K=0 hold, J=1 set, K=1 reset, J=K=1 toggle. Async Set/Reset override the clock.',
    defaultProps: {},
    sequential: true,
    size: () => ({ w: 122, h: 84 }),
    pins: () => ({
      ins: [{ key: 'j', label: 'J' }, { key: 'clk', label: 'Clk' }, { key: 'k', label: 'K' }, { key: 'set', label: 'Set' }, { key: 'reset', label: 'Reset' }],
      outs: [{ key: 'q', label: 'Q' }, { key: 'qbar', label: 'Qbar' }],
    }),
    evaluate: (c, v) => {
      const set = v[3], rst = v[4];
      if (set === 1 && rst === 1) { c.state.q = X; c.state.qbar = X; }
      else if (set === 1) { c.state.q = 1; c.state.qbar = 0; }
      else if (rst === 1) { c.state.q = 0; c.state.qbar = 1; }
      return [c.state.q, c.state.qbar];
    },
    applyEdge: (comp, iv) => {
      if (iv[comp.id + ':set'] === 1 || iv[comp.id + ':reset'] === 1) return;
      const j = iv[comp.id + ':j'], k = iv[comp.id + ':k'];
      if (j === 1 && k === 1) { comp.state.q = 1 - comp.state.q; comp.state.qbar = 1 - comp.state.qbar; }
      else if (j === 1) { comp.state.q = 1; comp.state.qbar = 0; }
      else if (k === 1) { comp.state.q = 0; comp.state.qbar = 1; }
    },
  },
  T_FF: {
    name: 'T Flip-Flop',
    cat: 'flipflop',
    desc: 'Toggle flip-flop. On the rising edge: T=0 hold, T=1 toggle. Async Set/Reset override the clock. The building block of counters.',
    defaultProps: {},
    sequential: true,
    size: () => ({ w: 122, h: 84 }),
    pins: () => ({
      ins: [{ key: 't', label: 'T' }, { key: 'clk', label: 'Clk' }, { key: 'set', label: 'Set' }, { key: 'reset', label: 'Reset' }],
      outs: [{ key: 'q', label: 'Q' }, { key: 'qbar', label: 'Qbar' }],
    }),
    evaluate: (c, v) => {
      const set = v[2], rst = v[3];
      if (set === 1 && rst === 1) { c.state.q = X; c.state.qbar = X; }
      else if (set === 1) { c.state.q = 1; c.state.qbar = 0; }
      else if (rst === 1) { c.state.q = 0; c.state.qbar = 1; }
      return [c.state.q, c.state.qbar];
    },
    applyEdge: (comp, iv) => {
      if (iv[comp.id + ':set'] === 1 || iv[comp.id + ':reset'] === 1) return;
      const t = iv[comp.id + ':t'];
      if (t === 1) { comp.state.q = 1 - comp.state.q; comp.state.qbar = 1 - comp.state.qbar; }
    },
  },

  /* ==================== REGISTERS & COUNTERS ==================== */
  REGISTER: {
    name: 'Register',
    cat: 'seq',
    desc: 'Stores an n-bit word. On the rising edge of Clk, if Load is 1, Q copies D. Otherwise it holds its value.',
    defaultProps: { bits: 4 },
    sequential: true,
    size: (c) => regSize(c),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'load', label: 'Load' }].concat(bitPins('d', n, (i) => 'D' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i),
      };
    },
    evaluate: (c) => c.state.bits.slice(),
    applyEdge: (comp, iv) => {
      const load = iv[comp.id + ':load'];
      if (load !== 1) return;
      const n = comp.props.bits || 4;
      for (let i = 0; i < n; i++) {
        const d = iv[comp.id + ':d' + i];
        if (d === 0 || d === 1) comp.state.bits[i] = d;
      }
    },
  },
  ASYNC_COUNTER: {
    name: 'Asynchronous Counter',
    cat: 'seq',
    desc: 'Ripple counter. Each Clk edge toggles bit 0; each falling of bit 0 ripples into bit 1, and so on — bits update one stage at a time. Reset clears all bits. Load=1 loads the P inputs on the next Clk edge. CO (carry-out) is 1 at the terminal (all-ones) count.',
    defaultProps: { bits: 4 },
    sequential: true,
    size: (c) => regSize(c, 2),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'reset', label: 'Reset' }, { key: 'load', label: 'Load' }].concat(bitPins('p', n, (i) => 'P' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i).concat([{ key: 'co', label: 'CO' }]),
      };
    },
    evaluate: (c, v) => {
      if (v[1] === 1) c.state.bits.fill(0);
      const co = c.state.bits.every((x) => x === 1) ? 1 : 0;
      return c.state.bits.slice().concat([co]);
    },
    applyEdge: (comp, iv) => {
      const bits = comp.state.bits;
      if (iv[comp.id + ':reset'] === 1) { bits.fill(0); return; }
      if (iv[comp.id + ':load'] === 1) {
        const n = comp.props.bits || 4;
        for (let i = 0; i < n; i++) {
          const d = iv[comp.id + ':p' + i];
          if (d === 0 || d === 1) bits[i] = d;
        }
        return;
      }
      bits[0] ^= 1;
      let carry = bits[0] === 0 ? 1 : 0;
      for (let i = 1; i < bits.length && carry; i++) {
        bits[i] ^= 1;
        carry = bits[i] === 0 ? 1 : 0;
      }
    },
  },
  SYNC_COUNTER: {
    name: 'Synchronous Counter',
    cat: 'seq',
    desc: 'All bits update simultaneously on the same Clk edge. Enable=1 advances the count; Reset clears. Load=1 loads the P inputs on the next Clk edge. CO is 1 at the terminal (all-ones) count.',
    defaultProps: { bits: 4 },
    sequential: true,
    size: (c) => regSize(c, 2),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'reset', label: 'Reset' }, { key: 'enable', label: 'Enable' }, { key: 'load', label: 'Load' }].concat(bitPins('p', n, (i) => 'P' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i).concat([{ key: 'co', label: 'CO' }]),
      };
    },
    evaluate: (c, v) => {
      if (v[1] === 1) c.state.bits.fill(0);
      const co = c.state.bits.every((x) => x === 1) ? 1 : 0;
      return c.state.bits.slice().concat([co]);
    },
    applyEdge: (comp, iv) => {
      const bits = comp.state.bits;
      if (iv[comp.id + ':reset'] === 1) { bits.fill(0); return; }
      if (iv[comp.id + ':load'] === 1) {
        const n = comp.props.bits || 4;
        for (let i = 0; i < n; i++) {
          const d = iv[comp.id + ':p' + i];
          if (d === 0 || d === 1) bits[i] = d;
        }
        return;
      }
      if (iv[comp.id + ':enable'] !== 1) return;
      for (let i = 0; i < bits.length; i++) {
        if (bits[i] === 0) { bits[i] = 1; break; }
        bits[i] = 0;
      }
    },
  },

  /* ==================== TRANSISTORS & TTL ==================== */
  NMOS: {
    name: 'NMOS Transistor',
    cat: 'transistor',
    desc: 'n-channel MOSFET used as a switch. When the gate G is 1 the channel conducts, connecting D and S. When G is 0 the channel is open (high impedance).',
    defaultProps: {},
    analog: true,
    analogOutKeys: ['d', 's'],
    analogKind: 'switch',
    switchPins: ['d', 's'],
    gatePin: 'g',
    conductsWhen: 1,
    size: () => ({ w: 76, h: 100 }),
    pins: () => ({
      ins: [{ key: 'g', label: 'G' }],
      outs: [{ key: 'd', label: 'D' }, { key: 's', label: 'S' }],
    }),
  },
  PMOS: {
    name: 'PMOS Transistor',
    cat: 'transistor',
    desc: 'p-channel MOSFET. When the gate G is 0 the channel conducts, connecting D and S. When G is 1 the channel is open. Complementary to NMOS (used in CMOS).',
    defaultProps: {},
    analog: true,
    analogOutKeys: ['d', 's'],
    analogKind: 'switch',
    switchPins: ['d', 's'],
    gatePin: 'g',
    conductsWhen: 0,
    size: () => ({ w: 76, h: 100 }),
    pins: () => ({
      ins: [{ key: 'g', label: 'G' }],
      outs: [{ key: 'd', label: 'D' }, { key: 's', label: 'S' }],
    }),
  },
  RESISTOR: {
    name: 'Resistor (Pull)',
    cat: 'transistor',
    desc: 'A weak pull resistor. In Pull-up mode (Vcc) it drives its node weakly toward 1; in Pull-down mode (GND) toward 0. A conducting transistor or a strong driver overrides it.',
    defaultProps: { mode: 'up' },
    analog: true,
    analogOutKeys: ['a'],
    analogKind: 'pull',
    pullPin: 'a',
    size: () => ({ w: 88, h: 66 }),
    pins: () => ({ ins: [], outs: [{ key: 'a', label: 'A' }] }),
  },
  TTL_NAND: {
    name: 'TTL NAND Gate',
    cat: 'transistor',
    desc: 'Classic 7400 transistor–transistor logic NAND: a multi-emitter input stage feeds a phase-splitter, driving a totem-pole output. Behaves as Y = (A·B)̄.',
    defaultProps: {},
    size: () => ({ w: 116, h: 78 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
      outs: [{ key: 'out', label: 'Y' }],
    }),
    evaluate: gateNAND,
  },

  /* ==================== INPUT VARIANTS ==================== */
  TOGGLE: {
    name: 'Toggle Switch',
    cat: 'io',
    desc: 'A bistable input. Each click toggles between 0 and 1. Holds its state until clicked again.',
    defaultProps: {},
    source: true,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },
  PUSH_BTN: {
    name: 'Push Button',
    cat: 'io',
    desc: 'Momentary input. Stays HIGH only while the button is held (click to pulse once).',
    defaultProps: {},
    source: true,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },
  SWITCH: {
    name: 'Slide Switch',
    cat: 'io',
    desc: 'A toggleable source like Input, but visually styled as a slide switch.',
    defaultProps: {},
    source: true,
    size: () => ({ w: 66, h: 44 }),
    pins: () => ({ ins: [], outs: [{ key: 'out', label: 'out' }] }),
  },

  /* ==================== OUTPUT VARIANTS ==================== */
  LAMP: {
    name: 'Lamp',
    cat: 'io',
    desc: 'A lamp output. Lights up brightly when input is HIGH. Useful for power-indication and indicator panels.',
    defaultProps: {},
    size: () => ({ w: 72, h: 56 }),
    pins: () => ({ ins: [{ key: 'in', label: 'in' }], outs: [] }),
  },
  PROBE: {
    name: 'Probe',
    cat: 'io',
    desc: 'A wire probe that displays the logic level of the net it is connected to. Does not load the net (high impedance).',
    defaultProps: {},
    size: () => ({ w: 60, h: 36 }),
    pins: () => ({ ins: [{ key: 'in', label: 'in' }], outs: [] }),
  },

  /* ==================== PRIORITY ENCODER ==================== */
  PRIORITY_ENC: {
    name: 'Priority Encoder 8-to-3',
    cat: 'code',
    desc: '8 inputs encoded to 3-bit binary. Highest-index active input wins. Output Y2Y1Y0 = index of highest active I. Valid output indicates any input is active.',
    defaultProps: {},
    size: () => ({ w: 130, h: 160 }),
    pins: () => ({
      ins: bitPins('i', 8, (i) => 'I' + i),
      outs: [{ key: 'y0', label: 'Y0' }, { key: 'y1', label: 'Y1' }, { key: 'y2', label: 'Y2' }, { key: 'v', label: 'V' }],
    }),
    evaluate: (c, v) => {
      if (v.some(isX)) return [X, X, X, X];
      let idx = -1;
      for (let i = 7; i >= 0; i--) if (v[i] === 1) { idx = i; break; }
      if (idx < 0) return [0, 0, 0, 0];
      return [idx & 1, (idx >> 1) & 1, (idx >> 2) & 1, 1];
    },
  },

  /* ==================== DECODERS ==================== */
  DECODER_3x8: {
    name: 'Decoder 3-to-8',
    cat: 'code',
    desc: 'Converts a 3-bit select (A2 A1 A0) to 8 active-high outputs — the selected line goes HIGH, the rest stay LOW. Enable must be HIGH for decoding.',
    defaultProps: {},
    size: () => ({ w: 130, h: 180 }),
    pins: () => ({
      ins: [{ key: 'e', label: 'En' }, { key: 'a0', label: 'A0' }, { key: 'a1', label: 'A1' }, { key: 'a2', label: 'A2' }],
      outs: bitPins('o', 8, (i) => 'O' + i),
    }),
    evaluate: (c, v) => {
      const e = v[0];
      if (isX(e)) return [X, X, X, X, X, X, X, X];
      if (e === 0) return [0, 0, 0, 0, 0, 0, 0, 0];
      if (v.slice(1).some(isX)) return [X, X, X, X, X, X, X, X];
      const idx = v[1] + v[2] * 2 + v[3] * 4;
      return [0, 0, 0, 0, 0, 0, 0, 0].map((_, i) => (i === idx ? 1 : 0));
    },
  },
  DECODER_4x16: {
    name: 'Decoder 4-to-16',
    cat: 'code',
    desc: 'Converts a 4-bit select to 16 active-high outputs — the selected line goes HIGH, the rest stay LOW. Enable must be HIGH.',
    defaultProps: {},
    size: () => ({ w: 140, h: 200 }),
    pins: () => ({
      ins: [{ key: 'e', label: 'En' }, { key: 'a0', label: 'A0' }, { key: 'a1', label: 'A1' }, { key: 'a2', label: 'A2' }, { key: 'a3', label: 'A3' }],
      outs: bitPins('o', 16, (i) => 'O' + i),
    }),
    evaluate: (c, v) => {
      const e = v[0];
      if (isX(e)) return new Array(16).fill(X);
      if (e === 0) return new Array(16).fill(0);
      if (v.slice(1).some(isX)) return new Array(16).fill(X);
      const idx = v[1] + v[2] * 2 + v[3] * 4 + v[4] * 8;
      return new Array(16).fill(0).map((_, i) => (i === idx ? 1 : 0));
    },
  },

  /* ==================== MUX 8:1 ==================== */
  MUX8: {
    name: 'Multiplexer 8-to-1',
    cat: 'mux',
    desc: 'Routes one of eight data inputs to the output based on 3-bit select S2S1S0. Active-low Enable: EN=1 drives Y to high-impedance (Z).',
    defaultProps: {},
    size: () => ({ w: 140, h: 180 }),
    pins: () => ({
      ins: [{ key: 'd0', label: 'D0' }, { key: 'd1', label: 'D1' }, { key: 'd2', label: 'D2' }, { key: 'd3', label: 'D3' },
            { key: 'd4', label: 'D4' }, { key: 'd5', label: 'D5' }, { key: 'd6', label: 'D6' }, { key: 'd7', label: 'D7' },
            { key: 's0', label: 'S0' }, { key: 's1', label: 'S1' }, { key: 's2', label: 'S2' }, { key: 'en', label: 'En' }],
      outs: [{ key: 'out', label: 'Y' }],
    }),
    evaluate: (c, v) => {
      if (v[11] === 1) return [Z];
      const s = v[8] + v[9] * 2 + v[10] * 4;
      if (isX(v[8]) || isX(v[9]) || isX(v[10])) return [X];
      return [v[s]];
    },
  },

  /* ==================== DEMUX 1:8 ==================== */
  DEMUX8: {
    name: 'Demultiplexer 1-to-8',
    cat: 'mux',
    desc: 'Routes the data input to one of 8 outputs selected by S2S1S0.',
    defaultProps: {},
    size: () => ({ w: 140, h: 180 }),
    pins: () => ({
      ins: [{ key: 'din', label: 'D' }, { key: 's0', label: 'S0' }, { key: 's1', label: 'S1' }, { key: 's2', label: 'S2' }],
      outs: bitPins('o', 8, (i) => 'O' + i),
    }),
    evaluate: (c, v) => {
      const s = v[1] + v[2] * 2 + v[3] * 4;
      if (isX(v[1]) || isX(v[2]) || isX(v[3])) return new Array(8).fill(X);
      return new Array(8).fill(0).map((_, i) => (i === s ? v[0] : 0));
    },
  },

  /* ==================== SHIFT REGISTER ==================== */
  SHIFT_REGISTER: {
    name: 'Shift Register',
    cat: 'seq',
    desc: 'Serial-in parallel-out shift register. On each rising Clk edge, D is shifted in at bit 0 and all bits shift left. Load parallel data when Load=1.',
    defaultProps: { bits: 4 },
    sequential: true,
    size: (c) => regSize(c, 3),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'load', label: 'Load' }, { key: 'd', label: 'D' }].concat(bitPins('p', n, (i) => 'P' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i),
      };
    },
    evaluate: (c) => c.state.bits.slice(),
    applyEdge: (comp, iv) => {
      const load = iv[comp.id + ':load'];
      const n = comp.props.bits || 4;
      if (load === 1) {
        for (let i = 0; i < n; i++) {
          const d = iv[comp.id + ':p' + i];
          if (d === 0 || d === 1) comp.state.bits[i] = d;
        }
        return;
      }
      const d = iv[comp.id + ':d'];
      if (d !== 0 && d !== 1) return;
      for (let i = n - 1; i > 0; i--) comp.state.bits[i] = comp.state.bits[i - 1];
      comp.state.bits[0] = d;
    },
  },

  /* ==================== UP/DOWN COUNTER ==================== */
  UP_DOWN_COUNTER: {
    name: 'Up/Down Counter',
    cat: 'seq',
    desc: 'Synchronous counter that counts up or down based on the Dir input. Enable=1 advances; Reset clears; Load=1 loads the P inputs on the next Clk edge. CO is 1 at the top (up) or bottom (down) of the range.',
    defaultProps: { bits: 4 },
    sequential: true,
    size: (c) => regSize(c, 3),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'reset', label: 'Reset' }, { key: 'enable', label: 'En' }, { key: 'dir', label: 'Dir' }, { key: 'load', label: 'Load' }].concat(bitPins('p', n, (i) => 'P' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i).concat([{ key: 'co', label: 'CO' }]),
      };
    },
    evaluate: (c, v) => {
      if (v[1] === 1) c.state.bits.fill(0);
      const max = (1 << (c.props.bits || 4)) - 1;
      const val = c.state.bits.reduce((s, x, i) => s + (x === 1 ? (1 << i) : 0), 0);
      const co = (v[3] === 1) ? (val === max ? 1 : 0) : (val === 0 ? 1 : 0);
      return c.state.bits.slice().concat([co]);
    },
    applyEdge: (comp, iv) => {
      const bits = comp.state.bits;
      if (iv[comp.id + ':reset'] === 1) { bits.fill(0); return; }
      if (iv[comp.id + ':load'] === 1) {
        const n = comp.props.bits || 4;
        for (let i = 0; i < n; i++) {
          const d = iv[comp.id + ':p' + i];
          if (d === 0 || d === 1) bits[i] = d;
        }
        return;
      }
      if (iv[comp.id + ':enable'] !== 1) return;
      const dir = iv[comp.id + ':dir'];
      if (dir === 1) {
        for (let i = 0; i < bits.length; i++) { if (bits[i] === 0) { bits[i] = 1; break; } bits[i] = 0; }
      } else {
        for (let i = 0; i < bits.length; i++) { if (bits[i] === 1) { bits[i] = 0; break; } bits[i] = 1; }
      }
    },
  },

  /* ==================== MOD COUNTER ==================== */
  MOD_COUNTER: {
    name: 'Mod-N Counter',
    cat: 'seq',
    desc: 'Synchronous counter that wraps at a user-defined modulus. Counts 0..Mod-1 then resets. Enable=1 advances; Reset clears; Load=1 loads the P inputs on the next Clk edge. CO is 1 at the last count (Mod-1).',
    defaultProps: { bits: 4, mod: 10 },
    sequential: true,
    size: (c) => regSize(c, 4),
    pins: (c) => {
      const n = c.props.bits || 4;
      return {
        ins: [{ key: 'clk', label: 'Clk' }, { key: 'reset', label: 'Reset' }, { key: 'enable', label: 'En' }, { key: 'load', label: 'Load' }].concat(bitPins('p', n, (i) => 'P' + i)),
        outs: bitPins('q', n, (i) => 'Q' + i).concat([{ key: 'co', label: 'CO' }]),
      };
    },
    evaluate: (c, v) => {
      if (v[1] === 1) c.state.bits.fill(0);
      const mod = c.props.mod || 10;
      const val = c.state.bits.reduce((s, x, i) => s + (x === 1 ? (1 << i) : 0), 0);
      const co = (mod > 1 && val === mod - 1) ? 1 : 0;
      return c.state.bits.slice().concat([co]);
    },
    applyEdge: (comp, iv) => {
      const bits = comp.state.bits;
      const n = comp.props.bits || 4;
      const mod = comp.props.mod || 10;
      if (iv[comp.id + ':reset'] === 1) { bits.fill(0); return; }
      if (iv[comp.id + ':load'] === 1) {
        for (let i = 0; i < n; i++) {
          const d = iv[comp.id + ':p' + i];
          if (d === 0 || d === 1) bits[i] = d;
        }
        return;
      }
      if (iv[comp.id + ':enable'] !== 1) return;
      let carry = 1;
      for (let i = 0; i < n && carry; i++) {
        bits[i] ^= 1;
        carry = bits[i] === 0 ? 1 : 0;
      }
      // wrap at mod
      let val = 0;
      for (let i = 0; i < n; i++) val += bits[i] * (1 << i);
      if (val >= mod) { bits.fill(0); }
    },
  },

  /* ==================== LATCH ==================== */
  LATCH: {
    name: 'SR Latch',
    cat: 'flipflop',
    desc: 'Level-sensitive SR latch. When Enable is HIGH, S sets Q=1 and R clears Q=0. S=R=1 is undefined (Q=Qbar=X). Unlike flip-flops, the latch responds while Enable is held high.',
    defaultProps: {},
    sequential: true,
    size: () => ({ w: 122, h: 84 }),
    pins: () => ({
      ins: [{ key: 's', label: 'S' }, { key: 'e', label: 'En' }, { key: 'r', label: 'R' }],
      outs: [{ key: 'q', label: 'Q' }, { key: 'qbar', label: 'Qbar' }],
    }),
    evaluate: (c) => [c.state.q, c.state.qbar],
    applyEdge: (comp, iv) => {
      const e = iv[comp.id + ':e'];
      if (e !== 1) return false;
      const s = iv[comp.id + ':s'], r = iv[comp.id + ':r'];
      const q = comp.state.q, qbar = comp.state.qbar;
      if (s === 1 && r === 1) { comp.state.q = X; comp.state.qbar = X; }
      else if (s === 1) { comp.state.q = 1; comp.state.qbar = 0; }
      else if (r === 1) { comp.state.q = 0; comp.state.qbar = 1; }
      return comp.state.q !== q || comp.state.qbar !== qbar;
    },
  },

  /* ==================== TTL VARIANTS ==================== */
  TTL_INVERTER: {
    name: 'TTL Inverter',
    cat: 'transistor',
    desc: 'Classic 7404 TTL inverter: a phase-splitter drives a totem-pole output. Behaves as Y = Ā.',
    defaultProps: {},
    size: () => ({ w: 116, h: 78 }),
    pins: () => ({
      ins: [{ key: 'a', label: 'A' }],
      outs: [{ key: 'out', label: 'Y' }],
    }),
    evaluate: gateNOT,
  },
  NPN_TTL: {
    name: 'NPN Transistor (TTL)',
    cat: 'transistor',
    desc: 'NPN bipolar junction transistor used in TTL logic stages. When the base B is HIGH the collector-emitter path conducts, pulling the collector toward whatever the emitter sits at (usually GND).',
    defaultProps: {},
    analog: true,
    analogOutKeys: ['c', 'e'],
    analogKind: 'switch',
    switchPins: ['c', 'e'],
    gatePin: 'b',
    conductsWhen: 1,
    bipolar: 'npn',
    size: () => ({ w: 76, h: 100 }),
    pins: () => ({
      ins: [{ key: 'b', label: 'B' }],
      outs: [{ key: 'c', label: 'C' }, { key: 'e', label: 'E' }],
    }),
  },
  PNP_TTL: {
    name: 'PNP Transistor (TTL)',
    cat: 'transistor',
    desc: 'PNP bipolar junction transistor. When the base B is LOW the collector-emitter path conducts, pulling the collector toward whatever the emitter sits at (usually Vcc).',
    defaultProps: {},
    analog: true,
    analogOutKeys: ['c', 'e'],
    analogKind: 'switch',
    switchPins: ['c', 'e'],
    gatePin: 'b',
    conductsWhen: 0,
    bipolar: 'pnp',
    size: () => ({ w: 76, h: 100 }),
    pins: () => ({
      ins: [{ key: 'b', label: 'B' }],
      outs: [{ key: 'c', label: 'C' }, { key: 'e', label: 'E' }],
    }),
  },
  PULL_UP_TTL: {
    name: 'Pull-Up Resistor (TTL)',
    cat: 'transistor',
    desc: 'Weak pull-up resistor for TTL circuits. Drives its node toward Vcc (logic 1) unless overridden by a stronger driver.',
    defaultProps: { mode: 'up' },
    analog: true,
    analogOutKeys: ['a'],
    analogKind: 'pull',
    pullPin: 'a',
    size: () => ({ w: 88, h: 66 }),
    pins: () => ({ ins: [], outs: [{ key: 'a', label: 'A' }] }),
  },
  PULL_DOWN_TTL: {
    name: 'Pull-Down Resistor (TTL)',
    cat: 'transistor',
    desc: 'Weak pull-down resistor for TTL circuits. Drives its node toward GND (logic 0) unless overridden by a stronger driver.',
    defaultProps: { mode: 'down' },
    analog: true,
    analogOutKeys: ['a'],
    analogKind: 'pull',
    pullPin: 'a',
    size: () => ({ w: 88, h: 66 }),
    pins: () => ({ ins: [], outs: [{ key: 'a', label: 'A' }] }),
  },
};

/* Which way a weak pull resistor drags its net. */
function pullDirection(comp) {
  return comp.props && comp.props.mode === 'down' ? 0 : 1;
}

function gateSize(c) {
  const n = c.props.inputs || 2;
  return { w: 96, h: Math.max(56, n * 18 + 28) };
}
function regSize(c, extraPins) {
  const n = c.props.bits || 4;
  return { w: 152, h: Math.max(84, n * 24 + (extraPins || 2) * 26) };
}

function defOf(comp) {
  return DEFS[comp.type];
}
