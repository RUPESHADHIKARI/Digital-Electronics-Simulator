/* ============================================================
   Rup_dev — Canvas renderer
   Draws components, wires, pins and the grid.
   ============================================================ */

const COLORS = {
  bg: '#0b0e14',
  grid: 'rgba(148,163,184,0.055)',
  gridMajor: 'rgba(148,163,184,0.11)',
  shapeFill: 'rgba(255,255,255,0.05)',
  shapeFillActive: 'rgba(52,211,153,0.10)',
  shapeStroke: '#7d8aa3',
  pinOff: '#2a3040',
  pinOn: '#34d399',
  wire0: '#5c6779',
  wire1: '#34d399',
  wireX: '#fb923c',
  wireZ: '#475069',
  glow1: 'rgba(52,211,153,0.35)',
  glowRed: 'rgba(255,95,86,0.45)',
  text: '#cdd6e4',
  muted: '#7e8aa0',
  ledOn: '#ff5f56',
  segOn: '#ffd166',
  segOff: '#232a39',
  accent: '#818cf8',
  select: '#e2e8f0',
};

const TWO_PI = Math.PI * 2;

function getSize(comp) {
  return defOf(comp).size(comp);
}

function pinLocalPos(comp, key) {
  const d = defOf(comp);
  const { w, h } = getSize(comp);
  const p = d.pins(comp);
  const iIn = p.ins.findIndex((x) => x.key === key);
  if (iIn >= 0) {
    let x = -w / 2;
    if (comp.type === 'XOR' || comp.type === 'XNOR') x = -w / 2 - 8;
    return { x, y: -h / 2 + (h * (iIn + 1)) / (p.ins.length + 1) };
  }
  const iOut = p.outs.findIndex((x) => x.key === key);
  if (iOut >= 0) {
    return { x: w / 2, y: -h / 2 + (h * (iOut + 1)) / (p.outs.length + 1) };
  }
  return { x: 0, y: 0 };
}

function pinWorldPos(comp, key) {
  const { w, h } = getSize(comp);
  const cx = comp.x + w / 2, cy = comp.y + h / 2;
  const l = pinLocalPos(comp, key);
  const a = comp.rotation * Math.PI / 2;
  const rx = l.x * Math.cos(a) - l.y * Math.sin(a);
  const ry = l.x * Math.sin(a) + l.y * Math.cos(a);
  return { x: cx + rx, y: cy + ry };
}

function worldToLocal(comp, wx, wy) {
  const { w, h } = getSize(comp);
  const cx = comp.x + w / 2, cy = comp.y + h / 2;
  const a = -(comp.rotation * Math.PI) / 2;
  const dx = wx - cx, dy = wy - cy;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

function compBBox(comp) {
  const { w, h } = getSize(comp);
  const cx = comp.x + w / 2, cy = comp.y + h / 2;
  const a = comp.rotation * Math.PI / 2;
  const cos = Math.cos(a), sin = Math.sin(a);
  const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [lx, ly] of corners) {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/* ---------------- wire routing (smooth Bezier) ---------------- */
function wireOffset(w) {
  // small deterministic perpendicular offset so parallel wires from one pin
  // don't visually overlap — gives a premium, hand-sketched routing feel.
  let h = 0;
  if (w.id) {
    h = (w.id * 2654435761) % 13 - 6;
  }
  return h;
}

function bezierCtrl(w) {
  const a = pinWorldPos(w.from.comp, w.from.key);
  const b = pinWorldPos(w.to.comp, w.to.key);
  const off = wireOffset(w);
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 0;
  const n = len ? { x: -dy / len, y: dx / len } : { x: 0, y: 1 };
  const aoff = { x: a.x + n.x * off, y: a.y + n.y * off };
  const boff = { x: b.x + n.x * off, y: b.y + n.y * off };
  const mx = (aoff.x + boff.x) / 2;
  const c1 = { x: mx, y: aoff.y };
  const c2 = { x: mx, y: boff.y };
  return { a: aoff, b: boff, c1, c2, off };
}

function drawWire(ctx, w, selected) {
  const bc = bezierCtrl(w);
  const v = wireValue(w);
  let color, dash = false;
  if (v === 1) color = COLORS.wire1;
  else if (v === X || v === Z) { color = v === X ? COLORS.wireX : COLORS.wireZ; dash = v === Z; }
  else color = COLORS.wire0;
  ctx.strokeStyle = selected ? '#ffffff' : color;
  ctx.lineWidth = selected ? 2.8 : 2.0;
  ctx.setLineDash(dash ? [5, 4] : []);
  if (v === 1) { ctx.shadowColor = COLORS.glow1; ctx.shadowBlur = 7; }
  ctx.beginPath();
  ctx.moveTo(bc.a.x, bc.a.y);
  ctx.bezierCurveTo(bc.c1.x, bc.c1.y, bc.c2.x, bc.c2.y, bc.b.x, bc.b.y);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
}

function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function hitWire(w, wx, wy) {
  const bc = bezierCtrl(w);
  const n = 16;
  let lx = bc.a.x, ly = bc.a.y;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const ix = bezier(bc.a.x, bc.c1.x, bc.c2.x, bc.b.x, t);
    const iy = bezier(bc.a.y, bc.c1.y, bc.c2.y, bc.b.y, t);
    if (distPointToSeg(wx, wy, lx, ly, ix, iy) < 7) return true;
    lx = ix; ly = iy;
  }
  return false;
}

function bezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

/* ---------------- component shapes ---------------- */
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShape(ctx, comp) {
  const t = comp.type;
  const { w, h } = getSize(comp);
  ctx.lineWidth = 1.6;
  ctx.font = '10px "Segoe UI", sans-serif';
  switch (t) {
    case 'AND': case 'NAND': case 'OR': case 'NOR': case 'XOR': case 'XNOR': case 'NOT': case 'BUF':
      drawGate(ctx, comp, t, w, h); break;
    case 'INPUT': drawInput(ctx, comp, w, h); break;
    case 'CLOCK': drawClock(ctx, comp, w, h); break;
    case 'POWER': drawPower(ctx, w, h); break;
    case 'GROUND': drawGround(ctx, w, h); break;
    case 'OUTPUT': drawLed(ctx, comp, w, h); break;
    case 'DISPLAY7': draw7seg(ctx, comp, w, h); break;
    case 'HALF_ADDER': drawRectSym(ctx, comp, w, h, 'HA', 'Sum · Cout', { sigma: true }); break;
    case 'FULL_ADDER': drawRectSym(ctx, comp, w, h, 'FA', 'Sum · Cout', { sigma: true }); break;
    case 'HALF_SUB': drawRectSym(ctx, comp, w, h, 'HS', 'Diff · Borrow', { sigma: true }); break;
    case 'FULL_SUB': drawRectSym(ctx, comp, w, h, 'FS', 'Diff · Borrow', { sigma: true }); break;
    case 'DECODER': drawRectSym(ctx, comp, w, h, 'BIN/DEC', '2 → 4'); break;
    case 'ENCODER': drawRectSym(ctx, comp, w, h, 'DEC/BIN', '4 → 2'); break;
    case 'PRIORITY_ENC': drawRectSym(ctx, comp, w, h, 'PRI/ENC', '8 → 3'); break;
    case 'DECODER_3x8': drawRectSym(ctx, comp, w, h, 'BIN/DEC', '3 → 8'); break;
    case 'DECODER_4x16': drawRectSym(ctx, comp, w, h, 'BIN/DEC', '4 → 16'); break;
    case 'MUX2': drawMux(ctx, comp, w, h, 'MUX', '2 → 1'); break;
    case 'MUX4': drawMux(ctx, comp, w, h, 'MUX', '4 → 1'); break;
    case 'MUX8': drawMux(ctx, comp, w, h, 'MUX', '8 → 1'); break;
    case 'DEMUX2': drawDemux(ctx, comp, w, h, 'DEMUX', '1 → 2'); break;
    case 'DEMUX4': drawDemux(ctx, comp, w, h, 'DEMUX', '1 → 4'); break;
    case 'DEMUX8': drawDemux(ctx, comp, w, h, 'DEMUX', '1 → 8'); break;
    case 'SR_FF': drawFF(ctx, comp, w, h, 'SR', 'edge'); break;
    case 'D_FF': drawFF(ctx, comp, w, h, 'D', 'edge'); break;
    case 'JK_FF': drawFF(ctx, comp, w, h, 'JK', 'edge'); break;
    case 'T_FF': drawFF(ctx, comp, w, h, 'T', 'edge'); break;
    case 'LATCH': drawRectSym(ctx, comp, w, h, 'SR LATCH', 'level'); break;
    case 'REGISTER': drawRectSym(ctx, comp, w, h, 'REG ' + (comp.props.bits || 4), 'Load on Clk↑', { clk: true }); break;
    case 'ASYNC_COUNTER': drawRectSym(ctx, comp, w, h, 'CTR ' + (comp.props.bits || 4), 'ripple Clk↑', { clk: true }); break;
    case 'SYNC_COUNTER': drawRectSym(ctx, comp, w, h, 'CTR ' + (comp.props.bits || 4), 'sync Clk↑', { clk: true }); break;
    case 'UP_DOWN_COUNTER': drawRectSym(ctx, comp, w, h, 'CTR U/D ' + (comp.props.bits || 4), 'Dir counts', { clk: true }); break;
    case 'MOD_COUNTER': drawRectSym(ctx, comp, w, h, 'CTR DIV ' + (comp.props.mod || 10), 'mod wrap', { clk: true }); break;
    case 'SHIFT_REGISTER': drawRectSym(ctx, comp, w, h, 'SRG ' + (comp.props.bits || 4), 'Load / Serial', { clk: true }); break;
    case 'NMOS': case 'PMOS': drawMosfet(ctx, comp, w, h); break;
    case 'RESISTOR': drawResistor(ctx, comp, w, h); break;
     case 'TTL_NAND': drawGate(ctx, comp, 'NAND', w, h); break;
     case 'TTL_INVERTER': drawGate(ctx, comp, 'NOT', w, h); break;
     case 'TOGGLE': case 'PUSH_BTN': case 'SWITCH': drawToggle(ctx, comp, w, h); break;
     case 'LAMP': drawLamp(ctx, comp, w, h); break;
     case 'PROBE': drawProbe(ctx, comp, w, h); break;
     case 'NPN_TTL': case 'PNP_TTL': drawBjt(ctx, comp, w, h); break;
     case 'PULL_UP_TTL': case 'PULL_DOWN_TTL': drawResistor(ctx, comp, w, h); break;
     default: drawBox(ctx, t, '', w, h);
  }
}

function drawGate(ctx, comp, type, w, h) {
  const on = readValue(comp, 'out') === 1;
  const xoff = (type === 'XOR' || type === 'XNOR') ? 9 : 0;
  const bubble = type === 'NAND' || type === 'NOR' || type === 'XNOR' || type === 'NOT';
  const ww = w / 2, hh = h / 2;
  const frontX = bubble ? ww - 11 : ww;
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  ctx.lineWidth = 1.8;
  if (on) { ctx.shadowColor = COLORS.glow1; ctx.shadowBlur = 10; }

  ctx.beginPath();
  if (type === 'AND' || type === 'NAND') {
    ctx.moveTo(-ww + xoff, -hh);
    ctx.lineTo(xoff, -hh);
    ctx.lineTo(frontX * 0.5, -hh);
    ctx.quadraticCurveTo(frontX, -hh * 0.15, frontX, 0);
    ctx.quadraticCurveTo(frontX, hh * 0.15, frontX * 0.5, hh);
    ctx.lineTo(xoff, hh);
    ctx.lineTo(-ww + xoff, hh);
    ctx.closePath();
  } else if (type === 'OR' || type === 'NOR' || type === 'XOR' || type === 'XNOR') {
    ctx.moveTo(-ww + xoff, -hh);
    ctx.quadraticCurveTo(-ww * 0.45 + xoff, -hh * 0.5, -ww * 0.18 + xoff, 0);
    ctx.quadraticCurveTo(-ww * 0.45 + xoff, hh * 0.5, -ww + xoff, hh);
    ctx.quadraticCurveTo(-ww * 0.05 + xoff, hh, frontX, 0);
    ctx.quadraticCurveTo(-ww * 0.05 + xoff, -hh, -ww + xoff, -hh);
    ctx.closePath();
  } else {
    ctx.moveTo(-ww + xoff, -hh);
    ctx.lineTo(frontX, 0);
    ctx.lineTo(-ww + xoff, hh);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;

  if (type === 'XOR' || type === 'XNOR') {
    ctx.beginPath();
    ctx.moveTo(-ww + xoff - 16, -hh);
    ctx.quadraticCurveTo(-ww * 0.55 + xoff - 16, -hh * 0.5, -ww * 0.35 + xoff - 16, 0);
    ctx.quadraticCurveTo(-ww * 0.55 + xoff - 16, hh * 0.5, -ww + xoff - 16, hh);
    ctx.stroke();
  }
  if (bubble) {
    ctx.beginPath();
    ctx.arc(frontX + 5.5, 0, 5.5, 0, TWO_PI);
    ctx.fillStyle = COLORS.shapeFill;
    ctx.fill();
    ctx.stroke();
  }
}

function drawInput(ctx, comp, w, h) {
  const on = comp.value === 1;
  ctx.fillStyle = on ? 'rgba(52,211,153,0.12)' : COLORS.shapeFill;
  ctx.strokeStyle = on ? COLORS.pinOn : COLORS.shapeStroke;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('IN', -w / 2 + 8, 0);
  if (on) { ctx.shadowColor = COLORS.glow1; ctx.shadowBlur = 8; }
  ctx.beginPath();
  ctx.arc(w / 2 - 10, 0, 4.5, 0, TWO_PI);
  ctx.fillStyle = on ? COLORS.pinOn : COLORS.pinOff;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = on ? '#a7f3d0' : COLORS.muted;
  ctx.textAlign = 'center';
  ctx.fillText(String(comp.value), w / 2 - 10, 16);
}

function drawClock(ctx, comp, w, h) {
  const on = comp.value === 1;
  ctx.fillStyle = on ? 'rgba(129,140,248,0.14)' : COLORS.shapeFill;
  ctx.strokeStyle = on ? COLORS.accent : COLORS.shapeStroke;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CLK', -w / 2 + 8, 0);
  ctx.strokeStyle = on ? COLORS.accent : COLORS.muted;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const x = w / 2 - 18, y = 0;
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x - 2, y);
  ctx.lineTo(x, y - 4);
  ctx.lineTo(x + 4, y + 4);
  ctx.lineTo(x + 6, y);
  ctx.lineTo(x + 10, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2 - 10, 0, 4.5, 0, TWO_PI);
  ctx.fillStyle = on ? COLORS.accent : COLORS.pinOff;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawPower(ctx, w, h) {
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = 'rgba(52,211,153,0.10)';
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 8, h / 2 - 4);
  ctx.lineTo(-w / 2 + 8, -4);
  ctx.lineTo(w / 2 - 8, -4);
  ctx.lineTo(w / 2 - 8, h / 2 - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#86efac';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '9px "Segoe UI", sans-serif';
  ctx.fillText('+5V', 0, -h / 2 + 10);
  ctx.beginPath();
  ctx.arc(w / 2 - 8, 0, 4.5, 0, TWO_PI);
  ctx.fillStyle = COLORS.pinOn;
  ctx.fill();
}

function drawGround(ctx, w, h) {
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(-8, 4);
  ctx.lineTo(-16, 12);
  ctx.moveTo(-8, 4);
  ctx.lineTo(-1, 12);
  ctx.moveTo(-8, 4);
  ctx.lineTo(6, 8);
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GND', 12, 2);
  ctx.beginPath();
  ctx.arc(w / 2 - 10, 0, 4.5, 0, TWO_PI);
  ctx.fillStyle = COLORS.pinOff;
  ctx.fill();
}

function drawLed(ctx, comp, w, h) {
  const v = readValue(comp, 'in');
  const on = v === 1;
  ctx.strokeStyle = on ? COLORS.ledOn : COLORS.shapeStroke;
  ctx.fillStyle = on ? 'rgba(255,95,86,0.18)' : COLORS.shapeFill;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (on) { ctx.shadowColor = COLORS.glowRed; ctx.shadowBlur = 12; }
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, TWO_PI);
  ctx.fillStyle = on ? COLORS.ledOn : '#1c2230';
  ctx.fill();
  ctx.strokeStyle = on ? '#ffb4b0' : '#39404f';
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = on ? '#ffd9d7' : COLORS.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '8px "Segoe UI", sans-serif';
  ctx.fillText(v === Z ? 'Z' : String(v === X ? 'X' : v), 0, 17);
}

function draw7seg(ctx, comp, w, h) {
  const g = (k) => readValue(comp, k) === 1;
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  const s = 13, t = 5;
  const segs = [
    ['a', -s, -2 * s, s, -2 * s],
    ['b', s, -2 * s, s, 0],
    ['c', s, 0, s, 2 * s],
    ['d', -s, 2 * s, s, 2 * s],
    ['e', -s, 0, -s, 2 * s],
    ['f', -s, -2 * s, -s, 0],
    ['g', -s, 0, s, 0],
  ];
  ctx.lineCap = 'round';
  for (const [key, x1, y1, x2, y2] of segs) {
    const on = g(key);
    ctx.strokeStyle = on ? COLORS.segOn : COLORS.segOff;
    ctx.lineWidth = on ? t : t - 1;
    if (on) { ctx.shadowColor = 'rgba(255,209,102,0.5)'; ctx.shadowBlur = 8; }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.lineCap = 'butt';
}

function drawBox(ctx, title, sub, w, h) {
  ctx.fillStyle = COLORS.shapeFill;
  ctx.strokeStyle = COLORS.shapeStroke;
  roundRect(ctx, -w / 2, -h / 2, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  const lines = title.split('\n');
  lines.forEach((ln, i) => ctx.fillText(ln, 0, -h * 0.16 + i * 13));
  if (sub) {
    ctx.font = '8px "Segoe UI", sans-serif';
    ctx.fillStyle = COLORS.muted;
    sub.split('\n').forEach((ln, i) => ctx.fillText(ln, 0, h * 0.28 + i * 10));
  }
}

function drawRectSym(ctx, comp, w, h, main, sub, opts) {
  const o = opts || {};
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  ctx.lineWidth = 1.6;
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();
  if (o.clk) {
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-9, h / 2);
    ctx.lineTo(1, h / 2);
    ctx.lineTo(-4, h / 2 - 5);
    ctx.closePath();
    ctx.stroke();
  }
  let ty = o.clk ? -h * 0.12 : 0;
  if (o.sigma) {
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.fillText('Σ', 0, ty - 5);
    ty += 11;
  }
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.fillText(main, 0, ty);
  if (sub) {
    ctx.font = '8px "Segoe UI", sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(sub, 0, h * 0.32);
  }
}

function drawMux(ctx, comp, w, h, main, sub) {
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h * 0.6);
  ctx.lineTo(w / 2, h * 0.6);
  ctx.lineTo(-w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.fillText(main, -w * 0.08, -h * 0.08);
  if (sub) {
    ctx.font = '8px "Segoe UI", sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(sub, -w * 0.08, h * 0.24);
  }
}

function drawDemux(ctx, comp, w, h, main, sub) {
  const cham = h * 0.12;
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + cham, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(-w / 2 + cham, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.fillText(main, w * 0.02, -h * 0.08);
  if (sub) {
    ctx.font = '8px "Segoe UI", sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(sub, w * 0.02, h * 0.24);
  }
}

function drawFF(ctx, comp, w, h, main, sub) {
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  ctx.lineWidth = 1.6;
  roundRect(ctx, -w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(2, h / 2);
  ctx.lineTo(12, h / 2);
  ctx.lineTo(7, h / 2 - 5);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  ctx.fillText(main, -3, -h * 0.05);
  if (sub) {
    ctx.font = '8px "Segoe UI", sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(sub, -3, h * 0.26);
  }
}

function drawMosfet(ctx, comp, w, h) {
  const isP = comp.type === 'PMOS';
  const gOn = readValue(comp, 'g') === 1;
  const conducting = (isP ? gOn === false && !isX(readValue(comp, 'g')) : gOn);
  ctx.strokeStyle = conducting ? COLORS.pinOn : COLORS.shapeStroke;
  ctx.lineWidth = 1.8;
  // gate lead
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(-16, 0);
  ctx.stroke();
  // gate bar
  ctx.beginPath();
  ctx.moveTo(-16, -13);
  ctx.lineTo(-16, 13);
  ctx.stroke();
  // body
  ctx.beginPath();
  ctx.moveTo(-12, -13);
  ctx.lineTo(14, -13);
  ctx.lineTo(14, -7);
  ctx.moveTo(-12, 13);
  ctx.lineTo(14, 13);
  ctx.lineTo(14, 7);
  ctx.stroke();
  // arrow (NMOS points into channel, PMOS out)
  ctx.beginPath();
  const ax = -4, ay = 0;
  if (isP) {
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 5, ay - 3);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 5, ay + 3);
  } else {
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 5, ay - 3);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 5, ay + 3);
  }
  ctx.stroke();
  // drain / source leads to pins
  const dPos = pinLocalPos(comp, 'd');
  const sPos = pinLocalPos(comp, 's');
  ctx.beginPath();
  ctx.moveTo(14, -7);
  ctx.lineTo(14, dPos.y);
  ctx.lineTo(dPos.x, dPos.y);
  ctx.moveTo(14, 7);
  ctx.lineTo(14, sPos.y);
  ctx.lineTo(sPos.x, sPos.y);
  ctx.stroke();
  ctx.fillStyle = isP ? '#a5b4fc' : '#86efac';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 9px "Segoe UI", sans-serif';
  ctx.fillText(isP ? 'PMOS' : 'NMOS', -w / 2 + 4, -h / 2 + 10);
}

/* Bipolar junction transistor: angled base bar with emitter arrow.
   NPN's arrow points away from the base (out of the device), PNP's points in. */
function drawBjt(ctx, comp, w, h) {
  const isPnp = comp.type === 'PNP_TTL';
  const bv = readValue(comp, 'b');
  const conducting = isPnp ? (bv === 0) : (bv === 1);
  ctx.strokeStyle = conducting ? COLORS.pinOn : COLORS.shapeStroke;
  ctx.lineWidth = 1.8;

  // base lead in from the left, stopping at the vertical base bar
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(-10, 0);
  ctx.stroke();

  // base bar
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(-10, 14);
  ctx.stroke();

  // collector and emitter angle out from the bar to a common vertical at x = 14
  const cPos = pinLocalPos(comp, 'c');
  const ePos = pinLocalPos(comp, 'e');
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(14, -16);
  ctx.lineTo(14, cPos.y);
  ctx.lineTo(cPos.x, cPos.y);
  ctx.moveTo(-10, 7);
  ctx.lineTo(14, 16);
  ctx.lineTo(14, ePos.y);
  ctx.lineTo(ePos.x, ePos.y);
  ctx.stroke();

  // emitter arrowhead, placed along the lower angled lead
  const ex = 4, ey = 12.6;           // a point partway down the emitter lead
  const ang = Math.atan2(16 - 7, 14 + 10); // slope of that lead
  const dir = isPnp ? -1 : 1;        // NPN points outward, PNP inward
  const head = 6;
  ctx.beginPath();
  for (const spread of [0.55, -0.55]) {
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - dir * head * Math.cos(ang + spread), ey - dir * head * Math.sin(ang + spread));
  }
  ctx.stroke();

  ctx.fillStyle = isPnp ? '#fca5a5' : '#7dd3fc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 9px "Segoe UI", sans-serif';
  ctx.fillText(isPnp ? 'PNP' : 'NPN', -w / 2 + 4, -h / 2 + 10);
}

function drawResistor(ctx, comp, w, h) {
  const mode = comp.props.mode === 'down' ? 'down' : 'up';
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, 0);
  const n = 5, segW = (w - 44) / n, x0 = -w / 2 + 10;
  for (let i = 0; i < n; i++) {
    const x = x0 + segW * i;
    ctx.lineTo(x + segW * 0.5, i % 2 === 0 ? -9 : 9);
    ctx.lineTo(x + segW, 0);
  }
  ctx.stroke();
  // source glyph
  const sx = w / 2 - 10;
  if (mode === 'up') {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, -14);
    ctx.lineTo(sx + 8, -14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 5, -18);
    ctx.lineTo(sx + 4, -18);
    ctx.stroke();
    ctx.fillStyle = '#86efac';
    ctx.textAlign = 'left';
    ctx.fillText('+', sx + 9, -20);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('pull-up', -w / 2 + 6, h / 2 - 10);
  } else {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 12);
    ctx.lineTo(sx - 6, 18);
    ctx.moveTo(sx, 12);
    ctx.lineTo(sx, 18);
    ctx.moveTo(sx, 12);
    ctx.lineTo(sx + 6, 18);
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('pull-down', -w / 2 + 6, h / 2 - 10);
  }
}

/* ---------------- pins ---------------- */
function drawPins(ctx, comp) {
  const d = defOf(comp);
  const p = d.pins(comp);
  p.ins.forEach((pin) => drawPin(ctx, comp, pin, 'in'));
  p.outs.forEach((pin) => drawPin(ctx, comp, pin, 'out'));
}

function drawPin(ctx, comp, pin, kind) {
  const pos = pinLocalPos(comp, pin.key);
  const v = readValue(comp, pin.key);
  const on = v === 1;
  const weird = v === X || v === Z;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 3.2, 0, TWO_PI);
  if (kind === 'out') {
    if (on) { ctx.shadowColor = COLORS.glow1; ctx.shadowBlur = 6; }
    ctx.fillStyle = on ? COLORS.pinOn : weird ? '#f59e0b' : '#4a5468';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0b0e14';
    ctx.stroke();
  } else {
    ctx.fillStyle = on ? COLORS.pinOn : weird ? '#f59e0b' : '#232936';
    ctx.fill();
    ctx.strokeStyle = '#5c6779';
    ctx.stroke();
  }
  if (pin.label && pin.label !== 'out' && pin.label !== 'in') {
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.fillStyle = '#8a94a8';
    ctx.textAlign = kind === 'in' ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(pin.label, pos.x + (kind === 'in' ? -7 : 7), pos.y);
  }
}

function drawToggle(ctx, comp, w, h) {
  const on = readValue(comp, 'out') === 1;
  const t = comp.type;
  ctx.fillStyle = on ? 'rgba(52,211,153,0.12)' : COLORS.shapeFill;
  ctx.strokeStyle = on ? COLORS.pinOn : COLORS.shapeStroke;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '10px "Segoe UI", sans-serif';
  ctx.fillText(t === 'TOGGLE' ? 'TOG' : t === 'PUSH_BTN' ? 'BTN' : 'SW', -w / 2 + 8, 0);
  ctx.beginPath();
  ctx.arc(w / 2 - 10, 0, 4.5, 0, TWO_PI);
  ctx.fillStyle = on ? COLORS.pinOn : COLORS.pinOff;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawLamp(ctx, comp, w, h) {
  const v = readValue(comp, 'in');
  const on = v === 1;
  ctx.strokeStyle = on ? '#ff5f56' : COLORS.shapeStroke;
  ctx.fillStyle = on ? 'rgba(255,95,86,0.18)' : COLORS.shapeFill;
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (on) { ctx.shadowColor = 'rgba(255,95,86,0.5)'; ctx.shadowBlur = 14; }
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, TWO_PI);
  ctx.fillStyle = on ? '#ff5f56' : '#1c2230';
  ctx.fill();
  ctx.strokeStyle = on ? '#ffb4b0' : '#39404f';
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = on ? '#ffd9d7' : COLORS.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '8px "Segoe UI", sans-serif';
  ctx.fillText(v === Z ? 'Z' : String(v === X ? 'X' : v), 0, 17);
}

function drawProbe(ctx, comp, w, h) {
  const v = readValue(comp, 'in');
  const on = v === 1;
  const weird = v === X || v === Z;
  ctx.strokeStyle = COLORS.shapeStroke;
  ctx.fillStyle = COLORS.shapeFill;
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TWO_PI);
  ctx.fillStyle = on ? COLORS.pinOn : weird ? '#f59e0b' : '#232936';
  ctx.fill();
  ctx.strokeStyle = '#5c6779';
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '8px "Segoe UI", sans-serif';
  ctx.fillText(valStr(v), 0, 14);
}

/* ---------------- selection / hover ---------------- */
function drawSelection(ctx, comp) {
  const bb = compBBox(comp);
  ctx.strokeStyle = COLORS.select;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  roundRect(ctx, bb.x - 4, bb.y - 4, bb.w + 8, bb.h + 8, 6);
  ctx.stroke();
  ctx.setLineDash([]);
}

/* ---------------- scene ---------------- */
function drawScene(ctx, camera, state) {
  const { zoom, panX, panY, dpr } = camera;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, camera.w * dpr, camera.h * dpr);
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * panX, dpr * panY);

  // grid
  const minX = -panX / zoom, minY = -panY / zoom;
  const maxX = (camera.w - panX) / zoom, maxY = (camera.h - panY) / zoom;
  const step = 25;
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) { ctx.moveTo(x, minY); ctx.lineTo(x, maxY); }
  for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) { ctx.moveTo(minX, y); ctx.lineTo(maxX, y); }
  ctx.stroke();

  // wires
  for (const w of wires.values()) {
    drawWire(ctx, w, state.selection && state.selection.kind === 'wire' && state.selection.ref === w);
  }

  // components
  for (const comp of components.values()) {
    const hovered = state.hoverComp === comp;
    drawComponent(ctx, comp, hovered);
    if (state.selection && state.selection.kind === 'comp' && state.selection.ref === comp) drawSelection(ctx, comp);
  }

  // wire preview (bezier, highlighted while dragging)
  if (state.wireStart) {
    const a = pinWorldPos(state.wireStart.comp, state.wireStart.key);
    const b = state.wireEnd || { x: a.x, y: a.y };
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 0;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.shadowColor = 'rgba(129,140,248,0.45)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    if (state.wireEnd) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, TWO_PI);
      ctx.fillStyle = COLORS.accent;
      ctx.fill();
    }
  }

  // tie preview (input pin -> input pin short)
  if (state.tieStart) {
    const a = pinWorldPos(state.tieStart.comp, state.tieStart.key);
    const b = state.tieEnd || { x: a.x, y: a.y };
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 4]);
    ctx.shadowColor = 'rgba(251,191,36,0.5)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5, 0, TWO_PI);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
  }

  // placement ghost
  if (state.ghost && state.ghost.pos) {
    const def = DEFS[state.ghost.type];
    const gcomp = {
      type: state.ghost.type,
      x: state.ghost.pos.x,
      y: state.ghost.pos.y,
      rotation: 0,
      props: Object.assign({}, def.defaultProps),
      value: def.fixedValue !== undefined ? def.fixedValue : 0,
      values: {},
      state: { prevClk: 1 },
    };
    ctx.save();
    ctx.globalAlpha = 0.6;
    drawComponent(ctx, gcomp, false);
    ctx.restore();
  }
}

function drawComponent(ctx, comp, hovered) {
  ctx.save();
  const { w, h } = getSize(comp);
  ctx.translate(comp.x + w / 2, comp.y + h / 2);
  ctx.rotate((comp.rotation * Math.PI) / 2);
  drawShape(ctx, comp);
  drawPins(ctx, comp);
  ctx.restore();
  if (hovered) {
    const bb = compBBox(comp);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 1.2;
    roundRect(ctx, bb.x - 3, bb.y - 3, bb.w + 6, bb.h + 6, 5);
    ctx.stroke();
  }
}

/* ---------------- mini-map ---------------- */
const MINIMAP_W = 160, MINIMAP_H = 120;
let miniCanvas = null, miniCtx = null;

function initMinimap() {
  const el = document.getElementById('minimap');
  if (!el) return;
  el.classList.remove('hidden');
  miniCanvas = document.createElement('canvas');
  miniCanvas.width = MINIMAP_W;
  miniCanvas.height = MINIMAP_H;
  miniCanvas.style.width = MINIMAP_W + 'px';
  miniCanvas.style.height = MINIMAP_H + 'px';
  el.appendChild(miniCanvas);
  miniCtx = miniCanvas.getContext('2d');
}

function miniCamera() {
  const b = circuitBounds();
  const pad = 40;
  const bw = b.maxX - b.minX + pad * 2;
  const bh = b.maxY - b.minY + pad * 2;
  const scale = Math.min(MINIMAP_W / bw, MINIMAP_H / bh);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return {
    zoom: scale,
    panX: MINIMAP_W / 2 - cx * scale,
    panY: MINIMAP_H / 2 - cy * scale,
    dpr: 1,
    w: MINIMAP_W,
    h: MINIMAP_H,
  };
}

function drawMinimap() {
  if (!miniCtx) return;
  const cam = Editor.camera;
  const mc = miniCamera();
  const t = { selection: Editor.selection, hoverComp: null, wireStart: null, wireEnd: null, tieStart: null, tieEnd: null, ghost: null };
  drawScene(miniCtx, mc, t);

  // viewport rectangle
  const p0 = screenToWorld(0, 0);
  const p1 = screenToWorld(cam.w, cam.h);
  const vx = p0.x * mc.zoom + mc.panX;
  const vy = p0.y * mc.zoom + mc.panY;
  const vw = (p1.x - p0.x) * mc.zoom;
  const vh = (p1.y - p0.y) * mc.zoom;
  miniCtx.save();
  miniCtx.strokeStyle = '#818cf8';
  miniCtx.lineWidth = 1.2;
  miniCtx.setLineDash([3, 3]);
  miniCtx.strokeRect(vx, vy, vw, vh);
  miniCtx.fillStyle = 'rgba(129,140,248,0.12)';
  miniCtx.fillRect(vx, vy, vw, vh);
  miniCtx.restore();
}
