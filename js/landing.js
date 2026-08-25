/* ============================================================
   Rup_dev — Landing page animation + transition to simulator
   ============================================================ */

(function () {
  const canvas = document.getElementById('landing-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  const LANC_LOGO = { w: 66, h: 44 };

  const CIRCUIT_NODES = [
    { x: 120, y: 120, type: 'GATE', name: 'AND' },
    { x: 280, y: 90, type: 'GATE', name: 'OR' },
    { x: 440, y: 160, type: 'GATE', name: 'XOR' },
    { x: 600, y: 110, type: 'GATE', name: 'NAND' },
    { x: 360, y: 280, type: 'FF', name: 'D-FF' },
    { x: 520, y: 300, type: 'FF', name: 'JK-FF' },
    { x: 220, y: 360, type: 'MUX', name: 'MUX 4:1' },
    { x: 680, y: 230, type: 'REG', name: 'REG' },
    { x: 420, y: 460, type: 'CNT', name: 'CNT' },
    { x: 580, y: 400, type: 'TTL', name: 'NPN' },
    { x: 720, y: 320, type: 'IN', name: 'IN' },
    { x: 100, y: 400, type: 'OUT', name: 'LED' },
  ];

  const NODE_COLORS = {
    GATE: '#38bdf8',
    FF: '#a78bfa',
    MUX: '#34d399',
    REG: '#fb923c',
    CNT: '#f472b6',
    TTL: '#86efac',
    IN: '#4ade80',
    OUT: '#f87171',
  };

  const edges = [];
  for (let i = 1; i < 8; i++) {
    const from = 0;
    const to = i;
    if (CIRCUIT_NODES[to]) edges.push({ from, to, pulse: Math.random() });
  }
  for (let i = 8; i < CIRCUIT_NODES.length; i++) {
    edges.push({ from: 3, to: i, pulse: Math.random() });
  }
  for (let i = 0; i < 5; i++) {
    edges.push({ from: 6, to: 7 + i, pulse: Math.random() });
  }

  let ticks = 0;

  function resize() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  function bezier(ctx, x1, y1, x2, y2) {
    const mx = (x1 + x2) / 2;
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2);
  }

  function animate() {
    if (!ctx) return;
    const t = ticks * 0.016;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // background circuit grid field
    ctx.fillStyle = 'rgba(11,14,20,0.6)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // subtle drifting grid
    ctx.strokeStyle = 'rgba(148,163,184,0.04)';
    ctx.lineWidth = 1;
    const step = 40;
    ctx.beginPath();
    for (let x = -step + (t * 10) % step; x < canvas.width; x += step) {
      ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height);
    }
    for (let y = -step + (t * 15) % step; y < canvas.height; y += step) {
      ctx.moveTo(0, y); ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    // draw edges (wires)
    ctx.strokeStyle = 'rgba(56,182,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const e of edges) {
      const a = CIRCUIT_NODES[e.from];
      const b = CIRCUIT_NODES[e.to];
      if (!a || !b) continue;
      bezier(ctx, a.x, a.y, b.x, b.y);
    }
    ctx.stroke();

    // traveling signal pulse along each edge
    for (const e of edges) {
      const a = CIRCUIT_NODES[e.from];
      const b = CIRCUIT_NODES[e.to];
      if (!a || !b) continue;
      const p = (e.pulse + t * 1.3) % 1;
      const x = a.x + (b.x - a.x) * p;
      const y = a.y + (b.y - a.y) * p;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(52,211,153,0.85)';
      ctx.fill();
    }

    // nodes
    for (let i = 0; i < CIRCUIT_NODES.length; i++) {
      const n = CIRCUIT_NODES[i];
      const col = NODE_COLORS[n.type] || '#818cf8';
      const pulse = 0.6 + 0.4 * Math.sin(t * 2 + i);
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.globalAlpha = pulse;
      const r = n.type === 'GATE' || n.type === 'TTL' ? 9 : 7;
      ctx.fillStyle = col;
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0b0e14';
      ctx.font = '8px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.name, 0, 0);
      ctx.restore();
    }

    ticks++;
    requestAnimationFrame(animate);
  }

  function enterSimulator() {
    const landing = document.getElementById('landing');
    const sim = document.getElementById('simulator');
    if (landing && sim) {
      landing.classList.add('fade-out');
      setTimeout(() => {
        landing.classList.add('hidden');
        sim.classList.remove('hidden');
        sim.classList.add('fade-in');
        setTimeout(() => {
          if (typeof initApp === 'function') initApp();
          if (typeof initMinimap === 'function') initMinimap();
        }, 50);
      }, 700);
      return;
    }
    window.location.href = 'index.html';
  }

  function openDocs() {
    const modal = document.getElementById('docs-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('show');
    }
  }

  /* Local copy of the "this keystroke belongs to a text field" test. landing.js
     runs in its own IIFE and is loaded before editor.js, so it cannot borrow
     editor.js's isTypingTarget. */
  function isEditableTarget(t) {
    if (!t) return false;
    const tag = t.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'OPTION') return true;
    return t.isContentEditable === true;
  }

  function initLanding() {
    resize();
    window.addEventListener('resize', resize);
    animate();

    const launch = document.getElementById('btn-launch');
    const docs = document.getElementById('btn-docs');
    if (launch) launch.addEventListener('click', enterSimulator);
    if (docs) docs.addEventListener('click', openDocs);
    const docsClose = document.getElementById('btn-docs-close');
    const docsModal = document.getElementById('docs-modal');
    if (docsClose && docsModal) {
      docsClose.addEventListener('click', () => {
        docsModal.classList.remove('show');
        setTimeout(() => docsModal.classList.add('hidden'), 300);
      });
    }
    if (docsModal) {
      docsModal.addEventListener('click', (e) => {
        if (e.target === docsModal) {
          docsModal.classList.remove('show');
          setTimeout(() => docsModal.classList.add('hidden'), 300);
        }
      });
    }

    // truth table modal close
    const ttClose = document.getElementById('btn-tt-close');
    const ttModal = document.getElementById('tt-modal');
    if (ttClose && ttModal) {
      ttClose.addEventListener('click', () => {
        ttModal.classList.remove('show');
        setTimeout(() => ttModal.classList.add('hidden'), 300);
      });
    }
    if (ttModal) {
      ttModal.addEventListener('click', (e) => {
        if (e.target === ttModal) {
          ttModal.classList.remove('show');
          setTimeout(() => ttModal.classList.add('hidden'), 300);
        }
      });
    }

    // error modal close
    const errClose = document.getElementById('btn-error-close');
    const errModal = document.getElementById('error-modal');
    if (errClose && errModal) {
      errClose.addEventListener('click', () => {
        errModal.classList.remove('show');
        setTimeout(() => errModal.classList.add('hidden'), 300);
      });
    }
    if (errModal) {
      errModal.addEventListener('click', (e) => {
        if (e.target === errModal) {
          errModal.classList.remove('show');
          setTimeout(() => errModal.classList.add('hidden'), 300);
        }
      });
    }

    // Keyboard: on the landing page, Enter launches the simulator.
    // This script is also loaded by index.html, which has no #landing section —
    // without that check, Enter there would reload the page and throw away the
    // user's circuit.
    const landingEl = document.getElementById('landing');
    if (landingEl) {
      window.addEventListener('keydown', (e) => {
        if (landingEl.classList.contains('hidden')) return; // already in the simulator
        if (e.key !== 'Enter') return;
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        enterSimulator();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLanding);
  } else {
    initLanding();
  }

  window.enterSimulator = enterSimulator;
})();
