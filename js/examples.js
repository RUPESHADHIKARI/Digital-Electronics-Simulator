/* ============================================================
   Rup_dev — Pre-built example circuits
   ============================================================ */

function C(type, x, y, props) { return addComponent(type, x, y, props); }
function W(a, ak, b, bk) { addWire(a, ak, b, bk); }

const EXAMPLES = [
  { id: 'gates', name: 'Logic Gate Demo', build: () => {
    const A = C('INPUT', 0, 20), B = C('INPUT', 0, 160);
    const rows = [['AND', 0], ['OR', 110], ['NAND', 220], ['NOR', 330], ['XOR', 440], ['XNOR', 550]];
    rows.forEach(([type, yy]) => {
      const g = C(type, 160, yy);
      const o = C('OUTPUT', 360, yy + 15);
      W(A, 'out', g, 'i0'); W(B, 'out', g, 'i1'); W(g, 'out', o, 'in');
    });
    const NOT = C('NOT', 160, 660);
    const no = C('OUTPUT', 360, 675);
    W(A, 'out', NOT, 'i0'); W(NOT, 'out', no, 'in');
    const t1 = C('INPUT', 0, 760), t2 = C('INPUT', 0, 860);
    const half = C('HALF_ADDER', 160, 760);
    const hs = C('HALF_SUB', 340, 760);
    const sOut = C('OUTPUT', 560, 740), cOut = C('OUTPUT', 560, 810);
    const dOut = C('OUTPUT', 720, 740), bOut = C('OUTPUT', 720, 810);
    W(t1, 'out', half, 'a'); W(t2, 'out', half, 'b');
    W(t1, 'out', hs, 'a'); W(t2, 'out', hs, 'b');
    W(half, 'sum', sOut, 'in'); W(half, 'cout', cOut, 'in');
    W(hs, 'diff', dOut, 'in'); W(hs, 'borr', bOut, 'in');
  }},

  { id: 'halfAdder', name: 'Half Adder', build: () => {
    const A = C('INPUT', 0, 0), B = C('INPUT', 0, 120);
    const XOR = C('XOR', 160, 0), AND = C('AND', 160, 120);
    const Sum = C('OUTPUT', 340, 0), Cout = C('OUTPUT', 340, 120);
    W(A, 'out', XOR, 'i0'); W(A, 'out', AND, 'i0');
    W(B, 'out', XOR, 'i1'); W(B, 'out', AND, 'i1');
    W(XOR, 'out', Sum, 'in'); W(AND, 'out', Cout, 'in');
  }},

  { id: 'fullAdder', name: 'Full Adder', build: () => {
    const A = C('INPUT', 0, 20), B = C('INPUT', 0, 200), Cin = C('INPUT', 0, 380);
    const XOR1 = C('XOR', 160, 20), AND1 = C('AND', 160, 200);
    const XOR2 = C('XOR', 340, 20), AND2 = C('AND', 340, 200);
    const OR = C('OR', 340, 380);
    const Sum = C('OUTPUT', 540, 20), Cout = C('OUTPUT', 540, 380);
    W(A, 'out', XOR1, 'i0'); W(A, 'out', AND1, 'i0');
    W(B, 'out', XOR1, 'i1'); W(B, 'out', AND1, 'i1');
    W(XOR1, 'out', XOR2, 'i0'); W(XOR1, 'out', AND2, 'i0');
    W(Cin, 'out', XOR2, 'i1'); W(Cin, 'out', AND2, 'i1');
    W(AND1, 'out', OR, 'i0'); W(AND2, 'out', OR, 'i1');
    W(XOR2, 'out', Sum, 'in'); W(OR, 'out', Cout, 'in');
  }},

  { id: 'halfSub', name: 'Half Subtractor', build: () => {
    const A = C('INPUT', 0, 0), B = C('INPUT', 0, 120);
    const XOR = C('XOR', 160, 0), NOT = C('NOT', 160, 120), AND = C('AND', 300, 120);
    const Diff = C('OUTPUT', 470, 0), Borr = C('OUTPUT', 470, 120);
    W(A, 'out', XOR, 'i0'); W(A, 'out', NOT, 'i0');
    W(B, 'out', XOR, 'i1'); W(B, 'out', AND, 'i1');
    W(NOT, 'out', AND, 'i0');
    W(XOR, 'out', Diff, 'in'); W(AND, 'out', Borr, 'in');
  }},

  { id: 'fullSub', name: 'Full Subtractor', build: () => {
    const A = C('INPUT', 0, 20), B = C('INPUT', 0, 220), Bin = C('INPUT', 0, 420);
    const XOR1 = C('XOR', 160, 20), NOT = C('NOT', 160, 220);
    const XOR2 = C('XOR', 340, 20);
    const AND1 = C('AND', 340, 220), AND2 = C('AND', 340, 400), AND3 = C('AND', 340, 580);
    const OR = C('OR', 340, 700, { inputs: 3 });
    const Diff = C('OUTPUT', 540, 20), Borr = C('OUTPUT', 540, 700);
    W(A, 'out', XOR1, 'i0'); W(A, 'out', NOT, 'i0');
    W(B, 'out', XOR1, 'i1'); W(B, 'out', AND1, 'i1');
    W(NOT, 'out', AND1, 'i0');
    W(XOR1, 'out', XOR2, 'i0'); W(Bin, 'out', XOR2, 'i1');
    W(NOT, 'out', AND2, 'i0'); W(Bin, 'out', AND2, 'i1');
    W(B, 'out', AND3, 'i0'); W(Bin, 'out', AND3, 'i1');
    W(AND1, 'out', OR, 'i0'); W(AND2, 'out', OR, 'i1'); W(AND3, 'out', OR, 'i2');
    W(XOR2, 'out', Diff, 'in'); W(OR, 'out', Borr, 'in');
  }},

  { id: 'srFF', name: 'SR Flip-Flop', build: () => {
    const S = C('INPUT', 0, 0), Clk = C('CLOCK', 0, 90), R = C('INPUT', 0, 180);
    const ff = C('SR_FF', 180, 45);
    const Q = C('OUTPUT', 400, 20), Qb = C('OUTPUT', 400, 110);
    W(S, 'out', ff, 's'); W(Clk, 'out', ff, 'clk'); W(R, 'out', ff, 'r');
    W(ff, 'q', Q, 'in'); W(ff, 'qbar', Qb, 'in');
  }},

  { id: 'dFF', name: 'D Flip-Flop', build: () => {
    const D = C('INPUT', 0, 0), Clk = C('CLOCK', 0, 100);
    const ff = C('D_FF', 180, 50);
    const Q = C('OUTPUT', 400, 20), Qb = C('OUTPUT', 400, 110);
    W(D, 'out', ff, 'd'); W(Clk, 'out', ff, 'clk');
    W(ff, 'q', Q, 'in'); W(ff, 'qbar', Qb, 'in');
  }},

  { id: 'jkFF', name: 'JK Flip-Flop', build: () => {
    const J = C('INPUT', 0, 0), Clk = C('CLOCK', 0, 90), K = C('INPUT', 0, 180);
    const ff = C('JK_FF', 180, 45);
    const Q = C('OUTPUT', 400, 20), Qb = C('OUTPUT', 400, 110);
    W(J, 'out', ff, 'j'); W(Clk, 'out', ff, 'clk'); W(K, 'out', ff, 'k');
    W(ff, 'q', Q, 'in'); W(ff, 'qbar', Qb, 'in');
  }},

  { id: 'tFF', name: 'T Flip-Flop', build: () => {
    const T = C('INPUT', 0, 0), Clk = C('CLOCK', 0, 100);
    const ff = C('T_FF', 180, 50);
    const Q = C('OUTPUT', 400, 20), Qb = C('OUTPUT', 400, 110);
    W(T, 'out', ff, 't'); W(Clk, 'out', ff, 'clk');
    W(ff, 'q', Q, 'in'); W(ff, 'qbar', Qb, 'in');
  }},

  { id: 'register', name: '4-bit Register', build: () => {
    const D0 = C('INPUT', 0, 0), D1 = C('INPUT', 0, 80), D2 = C('INPUT', 0, 160), D3 = C('INPUT', 0, 240);
    const Clk = C('CLOCK', 0, 340), Load = C('INPUT', 0, 430);
    const reg = C('REGISTER', 220, 40);
    const Q0 = C('OUTPUT', 520, 0), Q1 = C('OUTPUT', 520, 80), Q2 = C('OUTPUT', 520, 160), Q3 = C('OUTPUT', 520, 240);
    W(D0, 'out', reg, 'd0'); W(D1, 'out', reg, 'd1'); W(D2, 'out', reg, 'd2'); W(D3, 'out', reg, 'd3');
    W(Clk, 'out', reg, 'clk'); W(Load, 'out', reg, 'load');
    W(reg, 'q0', Q0, 'in'); W(reg, 'q1', Q1, 'in'); W(reg, 'q2', Q2, 'in'); W(reg, 'q3', Q3, 'in');
  }},

  { id: 'asyncCounter', name: 'Asynchronous (Ripple) Counter', build: () => {
    const Clk = C('CLOCK', 0, 0), Reset = C('INPUT', 0, 90);
    const cnt = C('ASYNC_COUNTER', 180, 0);
    const Q0 = C('OUTPUT', 420, 0), Q1 = C('OUTPUT', 420, 70), Q2 = C('OUTPUT', 420, 140), Q3 = C('OUTPUT', 420, 210);
    W(Clk, 'out', cnt, 'clk'); W(Reset, 'out', cnt, 'reset');
    W(cnt, 'q0', Q0, 'in'); W(cnt, 'q1', Q1, 'in'); W(cnt, 'q2', Q2, 'in'); W(cnt, 'q3', Q3, 'in');
  }},

  { id: 'syncCounter', name: 'Synchronous Counter', build: () => {
    const Clk = C('CLOCK', 0, 0), Reset = C('INPUT', 0, 90), Enable = C('INPUT', 0, 180);
    const cnt = C('SYNC_COUNTER', 180, 0);
    const Q0 = C('OUTPUT', 430, 0), Q1 = C('OUTPUT', 430, 70), Q2 = C('OUTPUT', 430, 140), Q3 = C('OUTPUT', 430, 210);
    W(Clk, 'out', cnt, 'clk'); W(Reset, 'out', cnt, 'reset'); W(Enable, 'out', cnt, 'enable');
    W(cnt, 'q0', Q0, 'in'); W(cnt, 'q1', Q1, 'in'); W(cnt, 'q2', Q2, 'in'); W(cnt, 'q3', Q3, 'in');
  }},

  { id: 'mux4', name: '4-to-1 Multiplexer', build: () => {
    const D0 = C('INPUT', 0, 0), D1 = C('INPUT', 0, 80), D2 = C('INPUT', 0, 160), D3 = C('INPUT', 0, 240);
    const S0 = C('INPUT', 0, 340), S1 = C('INPUT', 0, 430);
    const mux = C('MUX4', 200, 40);
    const Y = C('OUTPUT', 440, 160);
    W(D0, 'out', mux, 'd0'); W(D1, 'out', mux, 'd1'); W(D2, 'out', mux, 'd2'); W(D3, 'out', mux, 'd3');
    W(S0, 'out', mux, 's0'); W(S1, 'out', mux, 's1');
    W(mux, 'out', Y, 'in');
  }},

  { id: 'demux4', name: '1-to-4 Demultiplexer', build: () => {
    const Din = C('INPUT', 0, 0), S0 = C('INPUT', 0, 100), S1 = C('INPUT', 0, 200);
    const dm = C('DEMUX4', 180, 20);
    const O0 = C('OUTPUT', 420, 0), O1 = C('OUTPUT', 420, 80), O2 = C('OUTPUT', 420, 160), O3 = C('OUTPUT', 420, 240);
    W(Din, 'out', dm, 'din'); W(S0, 'out', dm, 's0'); W(S1, 'out', dm, 's1');
    W(dm, 'o0', O0, 'in'); W(dm, 'o1', O1, 'in'); W(dm, 'o2', O2, 'in'); W(dm, 'o3', O3, 'in');
  }},

  { id: 'decoder', name: '2-to-4 Decoder', build: () => {
    const E = C('INPUT', 0, 0), A0 = C('INPUT', 0, 90), A1 = C('INPUT', 0, 180);
    const dec = C('DECODER', 180, 0);
    const O0 = C('OUTPUT', 430, 0), O1 = C('OUTPUT', 430, 80), O2 = C('OUTPUT', 430, 160), O3 = C('OUTPUT', 430, 240);
    W(E, 'out', dec, 'e'); W(A0, 'out', dec, 'a0'); W(A1, 'out', dec, 'a1');
    W(dec, 'o0', O0, 'in'); W(dec, 'o1', O1, 'in'); W(dec, 'o2', O2, 'in'); W(dec, 'o3', O3, 'in');
  }},

  { id: 'encoder', name: '4-to-2 Encoder', build: () => {
    const I0 = C('INPUT', 0, 0), I1 = C('INPUT', 0, 90), I2 = C('INPUT', 0, 180), I3 = C('INPUT', 0, 270);
    const enc = C('ENCODER', 160, 0);
    const Y0 = C('OUTPUT', 390, 70), Y1 = C('OUTPUT', 390, 150);
    W(I0, 'out', enc, 'i0'); W(I1, 'out', enc, 'i1'); W(I2, 'out', enc, 'i2'); W(I3, 'out', enc, 'i3');
    W(enc, 'y0', Y0, 'in'); W(enc, 'y1', Y1, 'in');
  }},

  { id: 'cmos', name: 'CMOS Inverter (transistors)', build: () => {
    const Vcc = C('POWER', 0, 0), In = C('INPUT', 0, 140), Gnd = C('GROUND', 0, 280);
    const PM = C('PMOS', 170, 0), NM = C('NMOS', 170, 140);
    const Out = C('OUTPUT', 420, 60);
    W(Vcc, 'out', PM, 'd');
    W(In, 'out', PM, 'g'); W(In, 'out', NM, 'g');
    W(Gnd, 'out', NM, 's');
    W(PM, 's', Out, 'in');
    W(NM, 'd', PM, 's');
  }},

  { id: 'rtlNand', name: 'NMOS NAND (real transistor logic)', build: () => {
    const A = C('INPUT', 0, 0), B = C('INPUT', 0, 120), Gnd = C('GROUND', 0, 240);
    const M1 = C('NMOS', 140, 0), M2 = C('NMOS', 140, 120);
    const R = C('RESISTOR', 300, 0);
    const Out = C('OUTPUT', 460, 0);
    W(A, 'out', M1, 'g'); W(B, 'out', M2, 'g');
    W(R, 'a', M1, 'd');
    W(M1, 's', M2, 'd');
    W(M2, 's', Gnd, 'out');
    W(M1, 'd', Out, 'in');
  }},

  { id: 'ttlNand', name: 'TTL NAND Gate', build: () => {
    const A = C('INPUT', 0, 0), B = C('INPUT', 0, 90);
    const g = C('TTL_NAND', 180, 0);
    const Y = C('OUTPUT', 380, 45);
    W(A, 'out', g, 'a'); W(B, 'out', g, 'b');
    W(g, 'out', Y, 'in');
  }},
];

function loadExample(id) {
  const ex = EXAMPLES.find((e) => e.id === id);
  if (!ex) return;
  captureHistory('Load example: ' + ex.name);
  clearCircuit();
  ex.build();
  simulate();
  fitView();
  setSelectTool();
  Editor.selection = null;
}
