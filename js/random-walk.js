// 2D random walk for the home page (from random-walk-2d.html, without the controls).
// 20 walkers, speed 4. Starts on page load; after the finale, click a red dot
// to start a new walk from there.
(function () {
  const canvas = document.getElementById('homeWalk');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Drawing size in CSS pixels. The canvas bitmap is made devicePixelRatio
  // times larger so lines stay sharp when the canvas is stretched by CSS or
  // shown on a high-DPI screen.
  const ASPECT = 500 / 680;
  let W = 680, H = 500;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth || 680;
    H = Math.round(W * ASPECT);
    canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ----- Settings -----
  const NUM_WALKERS = 20;
  const SPEED = 4;          // steps per animation frame
  const MAX_STEPS = 1000;
  const COLORS = ['#1D9E75', '#7F77DD', '#D85A30', '#D4537E', '#378ADD', '#BA7517'];

  // Finale: quadrants convert one after another in this order
  const FINALE_ORDER = ['IV', 'II', 'III', 'I'];
  const WIPE_MS = 800;     // how long one quadrant takes to convert
  const STRIDE_MS = 1000;  // time between the start of one quadrant and the next
  const QUADRANT_THEME = { I: 'light', II: 'light', III: 'light', IV: 'light' };

  // Direction each quadrant extends from the center (screen y grows downward)
  const QUADRANT_DIR = {
    I:   [+1, -1],  // top-right
    II:  [-1, -1],  // top-left
    III: [-1, +1],  // bottom-left
    IV:  [+1, +1],  // bottom-right
  };

  const THEMES = {
    color: { bg: '#ffffff', axis: '#dddddd', circle: '#666666', trail: null,      trailAlpha: 0.5,  dot: null },
    light: { bg: '#ffffff', axis: '#cccccc', circle: '#888888', trail: '#000000', trailAlpha: 0.45, dot: '#000000' },
    dark:  { bg: '#000000', axis: '#444444', circle: '#999999', trail: '#ffffff', trailAlpha: 0.6,  dot: '#ffffff' },
  };

  const DOT_RADIUS = 3.5;
  const BIG_DOT_RADIUS = DOT_RADIUS * 2;
  const DOT_RED = '#E24B4A';

  // ----- State -----
  let walkers = [];   // each walker is an array of [x, y] points (its path)
  let n = 0;          // steps taken so far
  let extent = 10;    // largest |x| or |y| seen so far (+ margin), used for zoom
  let animationId = null;
  let finaleStart = null;  // timestamp when the finale began, or null
  let finaleId = null;
  let finaleDone = false;  // true once the finale has finished: dots become red and clickable
  let startX = 0, startY = 0;  // where the current walk began

  // Start every walker at (sx, sy); the origin by default
  function reset(sx = 0, sy = 0) {
    cancelAnimationFrame(animationId);
    cancelAnimationFrame(finaleId);
    finaleStart = null;
    finaleDone = false;
    n = 0;
    startX = sx;
    startY = sy;
    extent = Math.max(10, Math.abs(sx) + 2, Math.abs(sy) + 2);
    walkers = [];
    for (let i = 0; i < NUM_WALKERS; i++) {
      walkers.push([[sx, sy]]);
    }
    canvas.style.cursor = 'default';
    draw();
  }

  // Convert walk coordinates to canvas pixels (origin at the canvas center)
  function toScreen(x, y) {
    const scale = Math.min(W, H) / 2 / extent;
    return [W / 2 + x * scale, H / 2 - y * scale];
  }

  // Move every walker one step: up, down, left or right, each with probability 1/4
  function stepAll() {
    if (n >= MAX_STEPS) return;
    n++;
    for (const path of walkers) {
      const [x, y] = path[path.length - 1];
      const r = Math.floor(Math.random() * 4);
      let nx = x, ny = y;
      if (r === 0)      nx = x + 1;  // right
      else if (r === 1) nx = x - 1;  // left
      else if (r === 2) ny = y + 1;  // up
      else              ny = y - 1;  // down
      path.push([nx, ny]);
      extent = Math.max(extent, Math.abs(nx) + 2, Math.abs(ny) + 2);
    }
  }

  // Draw the whole picture in one theme (colored, light or dark)
  function drawScene(theme) {
    const w = W, h = H;
    const cx = w / 2, cy = h / 2;
    const scale = Math.min(w, h) / 2 / extent;

    // Background
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    // Axes through the center
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
    ctx.moveTo(0, cy); ctx.lineTo(w, cy);
    ctx.stroke();

    // Dashed circle of radius sqrt(n) around the start: the typical distance from it
    const [scx, scy] = toScreen(startX, startY);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = theme.circle;
    ctx.beginPath();
    ctx.arc(scx, scy, Math.sqrt(n) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Trails
    ctx.globalAlpha = theme.trailAlpha;
    walkers.forEach((path, i) => {
      ctx.strokeStyle = theme.trail || COLORS[i % COLORS.length];
      ctx.beginPath();
      path.forEach(([x, y], k) => {
        const [sx, sy] = toScreen(x, y);
        if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // Current position of each walker (big and red once the finale is done)
    walkers.forEach((path, i) => {
      const [sx, sy] = toScreen(...path[path.length - 1]);
      ctx.fillStyle = finaleDone ? DOT_RED : (theme.dot || COLORS[i % COLORS.length]);
      ctx.beginPath();
      ctx.arc(sx, sy, finaleDone ? BIG_DOT_RADIUS : DOT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function draw() {
    const w = W, h = H;
    const cx = w / 2, cy = h / 2;

    ctx.clearRect(0, 0, w, h);
    drawScene(THEMES.color);

    // Finale: wipe each quadrant from the center outward into its new theme
    if (finaleStart !== null) {
      const t = performance.now() - finaleStart;
      FINALE_ORDER.forEach((q, i) => {
        let p = (t - i * STRIDE_MS) / WIPE_MS;
        if (p <= 0) return;
        p = Math.min(1, p);
        p = 1 - Math.pow(1 - p, 3);  // ease-out

        const [dx, dy] = QUADRANT_DIR[q];
        const rw = p * (w / 2), rh = p * (h / 2);
        const rx = dx > 0 ? cx : cx - rw;
        const ry = dy > 0 ? cy : cy - rh;

        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        drawScene(THEMES[QUADRANT_THEME[q]]);
        ctx.restore();
      });
    }
  }

  // ----- Finale animation -----
  function startFinale() {
    finaleStart = performance.now();
    const total = STRIDE_MS * (FINALE_ORDER.length - 1) + WIPE_MS;
    const tick = () => {
      if (performance.now() - finaleStart < total) {
        draw();
        finaleId = requestAnimationFrame(tick);
      } else {
        finaleDone = true;  // enlarge dots and enable clicks
        draw();
      }
    };
    tick();
  }

  // ----- Walk animation loop -----
  function loop() {
    for (let k = 0; k < SPEED; k++) stepAll();
    draw();
    if (n >= MAX_STEPS) {
      startFinale();
      return;
    }
    animationId = requestAnimationFrame(loop);
  }

  function play(sx, sy) {
    reset(sx, sy);
    loop();
  }

  // ----- Clicking a red dot starts a new walk from there -----
  function walkerAt(event) {
    const rect = canvas.getBoundingClientRect();
    const mx = (event.clientX - rect.left) * (W / rect.width);
    const my = (event.clientY - rect.top) * (H / rect.height);
    let best = null, bestDist = BIG_DOT_RADIUS + 3;  // a little slack makes clicking easier
    for (const path of walkers) {
      const pos = path[path.length - 1];
      const [sx, sy] = toScreen(...pos);
      const d = Math.hypot(mx - sx, my - sy);
      if (d <= bestDist) { best = pos; bestDist = d; }
    }
    return best;
  }

  canvas.addEventListener('mousemove', (e) => {
    canvas.style.cursor = finaleDone && walkerAt(e) ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (e) => {
    if (!finaleDone) return;
    const pos = walkerAt(e);
    if (pos) play(pos[0], pos[1]);
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); draw(); }, 100);
  });

  resize();
  play(0, 0);
})();
