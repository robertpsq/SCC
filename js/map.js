// SCC — tactical map renderer (canvas)
(function () {
  const S = SCC;
  const M = (S.map = {});
  const PR_COL = { 1: '#ff4d5e', 2: '#ffb020', 3: '#4aa8ff' };
  M.PR_COL = PR_COL;
  const TYPE_COL = {
    patrol: '#3ee08f', suv: '#34d399', motor: '#7dd3fc', k9: '#f59e0b', met: '#c084fc', det: '#cbd5e1',
    sup: '#f2c14e', air: '#38bdf8', spt: '#fb7185', sar: '#fbbf24', seb: '#ef4444', bomb: '#f97316',
  };
  M.TYPE_COL = TYPE_COL;
  const TYPES_TEAM = (u) => (S.UNIT_TYPES[u.type] || {}).team;
  const ZONE_TINT = {
    davis: '#102335', vespucci: '#0f2438', vinewood: '#112236', hills: '#10251f', sandy: '#221f15', paleto: '#0f2419',
  };
  const MOUNTAINS = [
    { x: 470, y: 330, r: 95, n: 6 }, { x: 800, y: 380, r: 50, n: 4 }, { x: 790, y: 905, r: 45, n: 3 },
    { x: 330, y: 430, r: 40, n: 3 }, { x: 300, y: 860, r: 40, n: 3 }, { x: 560, y: 880, r: 35, n: 3 },
  ];

  let cv, ctx, W = 0, H = 0, dpr = 1;
  const cam = { x: 480, y: 1250, z: 2.2 };
  M.cam = cam;
  let drag = null, hover = null, mouse = { x: 0, y: 0, in: false };
  let t = 0;

  M.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(cv.parentElement);
    resize();
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const [wx, wy] = toWorld(mx, my);
      const nz = Math.max(0.45, Math.min(7, cam.z * Math.pow(1.0015, -e.deltaY)));
      cam.z = nz;
      // keep world point under the cursor
      cam.x = wx - (mx - W / 2) / cam.z;
      cam.y = wy - (my - H / 2) / cam.z;
      M.target = null;
    }, { passive: false });
    cv.addEventListener('mousedown', (e) => {
      drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false, btn: e.button };
    });
    window.addEventListener('mousemove', (e) => {
      const r = cv.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      mouse.in = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= W && mouse.y <= H;
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
        if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; M.target = null; }
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (drag && !drag.moved && e.target === cv) click(mouse.x, mouse.y, drag.btn);
      drag = null;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  M.resize = resize;
  const toScreen = (x, y) => [(x - cam.x) * cam.z + W / 2, (y - cam.y) * cam.z + H / 2];
  const toWorld = (x, y) => [(x - W / 2) / cam.z + cam.x, (y - H / 2) / cam.z + cam.y];

  const floats = [];
  M.float = function (x, y, text, col) { floats.push({ x, y, text, col, t: 0 }); if (floats.length > 40) floats.shift(); };
  M.focus = function (x, y, z) { M.target = { x, y, z: z || Math.max(cam.z, 2) }; };
  M.fitOwned = function (instant) {
    const st = S.st;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const z of S.ZONES) if (st.zones[z.id]) for (const [x, y] of z.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const z = Math.min(W / (x1 - x0 + 80), H / (y1 - y0 + 80));
    const tgt = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(0.45, Math.min(4, z)) };
    if (instant) { cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z; M.target = null; } else M.target = tgt;
  };

  function hitTest(mx, my) {
    const st = S.st;
    // units first when a call is selected (for assigning), else calls first
    let best = null, bd = 1e9;
    const consider = (kind, obj, x, y, r) => {
      const [sx, sy] = toScreen(x, y);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < r && d < bd) { bd = d; best = { kind, obj }; }
    };
    const callFirst = !S.ui.selCall;
    for (const c of st.calls) if (c.state !== 'done') consider('call', c, c.x, c.y, callFirst ? 18 : 12);
    for (const u of st.units) consider('unit', u, u.x, u.y, callFirst ? 10 : 14);
    if (best) return best;
    for (const s of S.STATIONS) { const [sx, sy] = toScreen(s.x, s.y); if (Math.hypot(sx - mx, sy - my) < 14) return { kind: 'station', obj: s }; }
    const [wx, wy] = toWorld(mx, my);
    const z = S.zoneAt(wx, wy);
    if (z) return { kind: 'zone', obj: z };
    return null;
  }
  function click(mx, my, btn) {
    const h = hitTest(mx, my);
    if (btn === 2) { S.ui.clearSel(); return; }
    if (!h) { S.ui.clearSel(); return; }
    if (h.kind === 'call') S.ui.selectCall(h.obj.id);
    else if (h.kind === 'unit') S.ui.clickUnit(h.obj.id);
    else if (h.kind === 'station') S.ui.clickStation(h.obj);
    else if (h.kind === 'zone') S.ui.clickZone(h.obj);
  }

  function path(poly) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => { const [sx, sy] = toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.closePath();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  M.draw = function (dt) {
    if (!ctx || !S.st) return;
    t += dt;
    const st = S.st;
    if (M.target) {
      const k = Math.min(1, dt * 5);
      cam.x += (M.target.x - cam.x) * k; cam.y += (M.target.y - cam.y) * k; cam.z += (M.target.z - cam.z) * k;
      if (Math.abs(M.target.x - cam.x) < 0.5 && Math.abs(M.target.z - cam.z) < 0.01) M.target = null;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // ocean
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H));
    g.addColorStop(0, '#071528'); g.addColorStop(1, '#030912');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // grid
    ctx.strokeStyle = 'rgba(80,140,200,0.06)'; ctx.lineWidth = 1;
    const step = 50;
    const [wx0, wy0] = toWorld(0, 0), [wx1, wy1] = toWorld(W, H);
    ctx.beginPath();
    for (let x = Math.floor(wx0 / step) * step; x < wx1; x += step) { const [sx] = toScreen(x, 0); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); }
    for (let y = Math.floor(wy0 / step) * step; y < wy1; y += step) { const [, sy] = toScreen(0, y); ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
    ctx.stroke();

    // ---- terrain (world-space cached paths) ----
    drawTerrain(st);
    // roads (generated network) — drawn in world space with cached Path2D objects
    drawRoads();
    // night tint
    const h = (st.clock % 1440) / 60;
    const dark = h < 5 ? 1 : h < 7 ? 1 - (h - 5) / 2 : h < 19 ? 0 : h < 21 ? (h - 19) / 2 : 1;
    if (dark > 0) { ctx.fillStyle = `rgba(2,4,18,${0.32 * dark})`; ctx.fillRect(0, 0, W, H); }

    // zone labels
    for (const z of S.ZONES) {
      const [sx, sy] = toScreen(z.lx, z.ly);
      const owned = st.zones[z.id];
      label(z.name.toUpperCase(), sx, sy, owned ? 'rgba(242,193,78,0.55)' : 'rgba(140,160,180,0.35)', Math.max(9, Math.min(14, 7 * cam.z)), 2.5);
      if (!owned) {
        const can = st.rank >= z.rank;
        label(`LOCKED · $${z.cost.toLocaleString()} · ${S.RANKS[z.rank].name}`, sx, sy + 16, can && st.money >= z.cost ? 'rgba(62,224,143,0.8)' : 'rgba(140,160,180,0.45)', 10, 1);
      } else {
        const cr = Math.round(S.crimeOf(z.id)), wave = st.wave && st.wave.zone === z.id;
        const col = cr < 35 ? 'rgba(62,224,143,0.75)' : cr < 55 ? 'rgba(242,193,78,0.8)' : 'rgba(248,113,113,0.9)';
        label(`CRIME ${cr}% · ${S.crimeLabel(cr).toUpperCase()}${wave ? ' · ' + S.WAVES.find((w) => w.id === st.wave.kind).name.toUpperCase() : ''}`, sx, sy + 15, col, 9.5, 1);
      }
    }
    // POI names when zoomed
    if (cam.z > 2.3) {
      for (const p of S.POIS) {
        if (!st.zones[p[1]]) continue;
        const [sx, sy] = toScreen(p[2], p[3]);
        if (sx < -50 || sy < -20 || sx > W + 50 || sy > H + 20) continue;
        ctx.fillStyle = 'rgba(150,180,210,0.35)'; ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, 7); ctx.fill();
        label(p[0], sx, sy + 10, 'rgba(150,180,210,0.38)', 9, 0);
      }
    }
    // stations
    for (const s of S.STATIONS) {
      const owned = st.stations[s.id];
      if (!owned && !st.zones[s.zone]) continue;
      const [sx, sy] = toScreen(s.x, s.y);
      star(sx, sy, owned ? 9 : 7, owned ? '#f2c14e' : 'rgba(242,193,78,0.25)', owned);
      if (cam.z > 1.1 || (!owned && cam.z > 0.8)) label(owned ? s.name : s.name + ' (available)', sx, sy - 15, owned ? 'rgba(242,193,78,0.85)' : 'rgba(242,193,78,0.4)', 10, 0.5);
    }

    const selC = S.ui.selCall;
    // unit routes
    for (const u of st.units) {
      if (u.state !== 'enroute') continue;
      const c = S.getCall(u.call);
      if (!c) continue;
      drawRoute(u, PR_COL[c.pr], c.id === selC ? 0.95 : 0.45);
    }
    // preview lines for selected units
    if (selC) {
      const c = S.getCall(selC);
      if (c) for (const id of S.ui.selUnits) {
        const u = S.unitById(id); if (!u) continue;
        if (!u._pv || u._pv.c !== c.id || Math.abs(u._pv.x - u.x) > 3 || Math.abs(u._pv.y - u.y) > 3) {
          const air = S.UNIT_TYPES[u.type].caps.includes('air');
          u._pv = { c: c.id, x: u.x, y: u.y, pts: air ? [[u.x, u.y], [c.x, c.y]] : S.roads.route(u.x, u.y, c.x, c.y).pts };
        }
        ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5; ctx.setLineDash([2, 4]);
        ctx.beginPath(); u._pv.pts.forEach(([x, y], i) => { const [sx, sy] = toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
    }

    // calls
    for (const c of st.calls) {
      const [sx, sy] = toScreen(c.x, c.y);
      const col = PR_COL[c.pr];
      if (c.moving && c.trail.length > 1) {
        ctx.beginPath();
        c.trail.forEach(([x, y], i) => { const [a, b] = toScreen(x, y); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
        ctx.strokeStyle = 'rgba(255,77,94,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      }
      if (c.state === 'done') {
        const a = Math.max(0, c.done / 4);
        ctx.globalAlpha = a;
        ctx.fillStyle = c.result && c.result.ok ? '#3ee08f' : '#ff4d5e';
        ctx.font = 'bold 13px Segoe UI'; ctx.textAlign = 'center';
        ctx.fillText(c.result && c.result.ok ? `✔ $${c.result.reward}` : '✖', sx, sy - 14 - (4 - c.done) * 6);
        ctx.globalAlpha = 1;
        continue;
      }
      const pulse = (t * (c.pr === 1 ? 1.6 : 1)) % 1;
      if (c.state === 'pending' || c.state === 'backup') {
        ctx.strokeStyle = col; ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, 8 + pulse * (c.major ? 40 : 22), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // hold timer arc
      if (c.state === 'pending' || c.state === 'backup') {
        const f = Math.max(0, c.hold / c.holdMax);
        ctx.strokeStyle = f < 0.3 ? '#ff4d5e' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy, 11, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      } else if (c.scene > 0) {
        const f = c.scene / c.sceneMax;
        ctx.strokeStyle = '#3ee08f'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy, 11, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, 7);
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
      if (c.id === selC) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.lineDashOffset = t * 10;
        ctx.beginPath(); ctx.arc(sx, sy, 17, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = '#05080d'; ctx.font = 'bold 8px Consolas'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.pr, sx, sy + 0.5);
      ctx.textBaseline = 'alphabetic';
      tag(c.code, sx + 13, sy - 8, col);
    }

    // units
    for (const u of st.units) {
      const [sx, sy] = toScreen(u.x, u.y);
      if (sx < -30 || sy < -30 || sx > W + 30 || sy > H + 30) continue;
      const col = TYPE_COL[u.type];
      const sel = S.ui.selUnits.has(u.id);
      const atStation = u.state === 'avail' || (u.state === 'break' && Math.hypot(u.x - S.STMAP[u.st].x, u.y - S.STMAP[u.st].y) < 4);
      if (u.state === 'down') {
        ctx.fillStyle = (t * 3) % 1 < 0.5 ? '#ff4d5e' : '#fff';
        ctx.font = 'bold 14px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText('✚', sx, sy + 5);
        continue;
      }
      if (atStation && !sel && !u.player && cam.z < 1.6) continue; // stacked at station; station marker represents them
      ctx.globalAlpha = u.state === 'oos' ? 0.4 : 1;
      if (u.state === 'stop') { // stopped vehicle ahead of the unit, lights flashing
        ctx.fillStyle = '#9aa7b6'; roundRect(sx + 6, sy - 3, 7, 6, 1.5); ctx.fill();
        const ph = (t * 5) % 1 < 0.5;
        ctx.fillStyle = ph ? 'rgba(255,60,60,0.9)' : 'rgba(60,120,255,0.9)';
        ctx.beginPath(); ctx.arc(sx, sy, 9 + (ph ? 2 : 0), 0, 7); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
      }
      // SEB passengers ride inside the leader's Bearcat; on scene they deploy on foot around it
      const lead = u.ride && S.unitById(u.ride);
      if (lead && (u.state === 'enroute' || u.state === 'returning') && lead.state === u.state) { ctx.globalAlpha = 1; continue; }
      if (lead && u.state === 'onscene') { figure(sx, sy, Math.max(0.9, Math.min(3, 0.8 + cam.z * 0.34)), '#2a3a2a'); ctx.globalAlpha = 1; continue; }
      if (u.player) { // your deputy: pulsing gold ring
        const pr = 11 + Math.sin(t * 3) * 2;
        ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sx, sy, pr, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(242,193,78,0.12)'; ctx.beginPath(); ctx.arc(sx, sy, pr, 0, 7); ctx.fill();
      }
      drawVehicle(u, sx, sy, col, { big: u.player });
      if (sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, 7); ctx.stroke(); }
      const crew = TYPES_TEAM(u) === 'seb' ? S.crewOf(u).length + 1 : 0;
      if (crew > 1) {
        ctx.fillStyle = crew >= 4 ? '#ef4444' : '#7f1d1d'; ctx.beginPath(); ctx.arc(sx + 9, sy - 8, 5.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 8px Consolas'; ctx.textAlign = 'center'; ctx.fillText('×' + crew, sx + 9, sy - 5.3);
      }
      if (u.player) {
        const nm = S.meta.profile ? 'DEP. ' + S.meta.profile.name.toUpperCase() : u.cs;
        ctx.font = 'bold 9px Segoe UI'; ctx.textAlign = 'center';
        const w = ctx.measureText(nm).width + 10;
        ctx.fillStyle = 'rgba(20,16,6,0.85)'; roundRect(sx - w / 2, sy - 27, w, 13, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(242,193,78,0.8)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#f2c14e'; ctx.fillText('★ ' + nm, sx, sy - 17.5);
      } else if (cam.z > 1.5 || sel || (hover && hover.obj === u)) {
        ctx.font = '9px Consolas'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(220,235,250,0.85)';
        ctx.fillText(u.cs + (u.partner ? ' ²' : ''), sx + 9, sy + 3);
      }
      ctx.globalAlpha = 1;
    }

    // station counters
    for (const s of S.STATIONS) {
      if (!st.stations[s.id]) continue;
      if (s.team) {
        const n = st.units.filter((u) => u.st === s.id && S.isAvail(u)).length, [sx, sy] = toScreen(s.x, s.y);
        ctx.font = 'bold 9px Consolas'; ctx.textAlign = 'center'; ctx.fillStyle = '#fca5a5';
        ctx.fillText(`SEB ${n}`, sx, sy + 20);
        continue;
      }
      const n = st.units.filter((u) => u.st === s.id && S.isAvail(u) && !S.isCountyTeam(u)).length;
      const [sx, sy] = toScreen(s.x, s.y);
      ctx.font = 'bold 9px Consolas'; ctx.textAlign = 'center';
      ctx.fillStyle = n ? '#3ee08f' : '#ff4d5e';
      ctx.fillText(`${n} 10-8`, sx, sy + 20);
    }

    drawWeather(dt);

    // floating revenue numbers
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 2.2) { floats.splice(i, 1); continue; }
      const [sx, sy] = toScreen(f.x, f.y);
      ctx.globalAlpha = Math.min(1, 2.2 - f.t);
      ctx.font = 'bold 11px Consolas'; ctx.textAlign = 'center'; ctx.fillStyle = f.col;
      ctx.fillText(f.text, sx, sy - 12 - f.t * 14);
      ctx.globalAlpha = 1;
    }

    // hover tooltip
    hover = mouse.in && !drag ? hitTest(mouse.x, mouse.y) : null;
    cv.style.cursor = hover && (hover.kind === 'call' || hover.kind === 'unit' || hover.kind === 'station') ? 'pointer' : drag && drag.moved ? 'grabbing' : 'default';
    if (hover) {
      let txt = null;
      if (hover.kind === 'call') { const c = hover.obj; txt = `${c.code} ${c.name} — ${c.loc}`; }
      else if (hover.kind === 'unit') { const u = hover.obj; txt = `${u.long} · ${S.UNIT_TYPES[u.type].name} · ${S.ui.stateName(u)}`; }
      else if (hover.kind === 'station') { const s = hover.obj; txt = st.stations[s.id] ? `${s.name} — ${S.stationCount(s.id)} units (${S.typeCount(s.id, 'patrol')}/${S.STATION_CAPS.patrol} patrol)` : `${s.name} — click to purchase`; }
      else if (hover.kind === 'zone' && !st.zones[hover.obj.id]) txt = `${hover.obj.name} — click to open contract`;
      if (txt) {
        ctx.font = '12px Segoe UI';
        const w = ctx.measureText(txt).width + 16;
        let x = mouse.x + 14, y = mouse.y + 18;
        if (x + w > W) x = W - w - 4;
        roundRect(x, y, w, 22, 4); ctx.fillStyle = 'rgba(8,14,24,0.95)'; ctx.fill();
        ctx.strokeStyle = 'rgba(242,193,78,0.4)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#e6eef7'; ctx.textAlign = 'left'; ctx.fillText(txt, x + 8, y + 15);
      }
    }

    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  };

  let roadPaths = null;
  function buildRoadPaths() {
    const R = S.roads;
    roadPaths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (const [a, b, k] of R.edges) { roadPaths[k].moveTo(R.xs[a], R.ys[a]); roadPaths[k].lineTo(R.xs[b], R.ys[b]); }
  }
  // ---------- terrain ----------
  let TP = null;
  const COVER_COL = { forest: '#12271d', scrub: '#19251f', desert: '#2d291e', farm: '#1e2819', sand: '#3e3727', park: '#15331f', tarmac: '#1b2129', industry: '#19202a' };
  const FIELD_COL = ['#243319', '#302e1a', '#1f2d1c', '#342b19'];
  function rrect(P, cx, cy, w, h, a) {
    const c = Math.cos(a), s = Math.sin(a), hw = w / 2, hh = h / 2;
    const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    pts.forEach(([dx, dy], i) => { const x = cx + dx * c - dy * s, y = cy + dx * s + dy * c; i ? P.lineTo(x, y) : P.moveTo(x, y); });
    P.closePath();
  }
  function buildTerrainPaths() {
    const T = S.terrain; T.build();
    const poly = (p) => { const q = new Path2D(); p.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); return q; };
    TP = { coast: poly(T.coast), cover: {}, dots: {}, fields: FIELD_COL.map(() => new Path2D()), bLow: new Path2D(), bHigh: new Path2D(), bTown: new Path2D(), bShadow: new Path2D(), bRoof: new Path2D(), zones: {}, runway: new Path2D(), cont: new Path2D(), rivers: [], lakes: new Path2D(), urban: new Path2D(), minor: new Path2D() };
    for (const c of T.COVER) { if (!TP.cover[c.k]) TP.cover[c.k] = new Path2D(); TP.cover[c.k].addPath(poly(c.pts)); }
    for (const k in T.dots) { const p = new Path2D(); for (const [x, y, r] of T.dots[k]) { p.moveTo(x + r / 2, y); p.arc(x, y, r / 2, 0, Math.PI * 2); } TP.dots[k] = p; }
    for (const [x, y, w, h, c] of T.fields) TP.fields[c].rect(x, y, w - 1, h - 1);
    for (const [x, y, w, h, a] of T.buildings.low) rrect(TP.bLow, x, y, w, h, a);
    for (const [x, y, w, h, a] of T.buildings.town) rrect(TP.bTown, x, y, w, h, a);
    for (const [x, y, w, h, a, lv] of T.buildings.high) {
      rrect(TP.bShadow, x + lv * 0.9, y + lv * 0.9, w, h, a);
      rrect(TP.bHigh, x, y, w, h, a);
      rrect(TP.bRoof, x - 0.25, y - 0.25, w * 0.55, h * 0.55, a);
    }
    for (const [ax, ay, bx, by] of T.minor) { TP.minor.moveTo(ax, ay); TP.minor.lineTo(bx, by); }
    for (const z of S.ZONES) { TP.zones[z.id] = poly(z.poly); if (!z.rural) TP.urban.addPath(TP.zones[z.id]); }
    for (const [x0, y0, x1, y1] of S.BLOCKS) if (x1 - x0 < 130 && S.zoneAt((x0 + x1) / 2, (y0 + y1) / 2) && S.zoneAt((x0 + x1) / 2, (y0 + y1) / 2).rural) TP.urban.rect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
    for (const [x1, y1, x2, y2] of T.RUNWAYS) { TP.runway.moveTo(x1, y1); TP.runway.lineTo(x2, y2); }
    for (const pk of T.PEAKS) for (let i = 1; i <= pk.n; i++) {
      for (let a = 0; a <= 36; a++) {
        const ang = (a / 36) * Math.PI * 2;
        const rr = ((pk.r * i) / pk.n) * (1 + 0.14 * Math.sin(ang * 3 + pk.x) + 0.07 * Math.cos(ang * 5 + pk.y + i));
        const x = pk.x + Math.cos(ang) * rr, y = pk.y + Math.sin(ang) * rr * 0.78;
        a ? TP.cont.lineTo(x, y) : TP.cont.moveTo(x, y);
      }
    }
    for (const r of T.RIVERS) { const p = new Path2D(); r.pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); TP.rivers.push({ p, r }); }
    const lake = (w) => { for (let a = 0; a <= 40; a++) { const ang = (a / 40) * Math.PI * 2, k = 0.94 + 0.06 * Math.sin(ang * 4 + w.x); const x = w.x + Math.cos(ang) * w.rx * k, y = w.y + Math.sin(ang) * w.ry * k; a ? TP.lakes.lineTo(x, y) : TP.lakes.moveTo(x, y); } TP.lakes.closePath(); };
    for (const w of S.WATER) lake(w);
    for (const w of T.LAKES) lake(w);
  }
  function drawTerrain(st) {
    if (!TP) buildTerrainPaths();
    const T = S.terrain, px = 1 / cam.z;
    ctx.save(); worldTransform();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ocean shelf: lighter shallows near the coast fading out to deep water
    ctx.save(); ctx.shadowColor = 'rgba(40,140,210,0.35)'; ctx.shadowBlur = 30 * dpr; ctx.fillStyle = '#0c1a27'; ctx.fill(TP.coast); ctx.restore();
    [[70, 'rgba(20,70,110,0.10)'], [42, 'rgba(25,90,135,0.12)'], [22, 'rgba(35,110,160,0.16)'], [10, 'rgba(60,150,200,0.2)']].forEach(([w, c]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(TP.coast); });
    ctx.fillStyle = '#18212b'; ctx.fill(TP.coast);
    ctx.save(); ctx.clip(TP.coast);
    // beaches: a sand strip inside the coastline
    ctx.strokeStyle = '#4a412c'; ctx.lineWidth = 5; ctx.stroke(TP.coast);
    for (const k in TP.cover) { ctx.fillStyle = COVER_COL[k]; ctx.fill(TP.cover[k]); }
    FIELD_COL.forEach((c, i) => { ctx.fillStyle = c; ctx.fill(TP.fields[i]); });
    // city fabric: blocks read as blocks, streets carve through them
    ctx.fillStyle = 'rgba(32,44,60,0.55)'; ctx.fill(TP.urban);
    for (const k of ['park', 'tarmac']) if (TP.cover[k]) { ctx.fillStyle = COVER_COL[k]; ctx.fill(TP.cover[k]); }
    // hillshade: lit from the north-west
    for (const pk of T.PEAKS) {
      const r = pk.r * 1.15;
      let g = ctx.createRadialGradient(pk.x - r * 0.3, pk.y - r * 0.3, 0, pk.x - r * 0.3, pk.y - r * 0.3, r);
      g.addColorStop(0, 'rgba(210,220,190,0.10)'); g.addColorStop(1, 'rgba(210,220,190,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(pk.x, pk.y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      g = ctx.createRadialGradient(pk.x + r * 0.35, pk.y + r * 0.35, 0, pk.x + r * 0.35, pk.y + r * 0.35, r);
      g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(pk.x, pk.y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (cam.z > 0.9) {
      ctx.globalAlpha = Math.min(1, (cam.z - 0.9) * 2);
      ctx.fillStyle = '#1a3524'; ctx.fill(TP.dots.forest);
      ctx.fillStyle = '#22301f'; ctx.fill(TP.dots.scrub);
      ctx.fillStyle = '#3a3322'; ctx.fill(TP.dots.desert);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(200,215,175,0.11)'; ctx.lineWidth = px; ctx.stroke(TP.cont);
    // rivers & lakes
    for (const { p, r } of TP.rivers) {
      ctx.strokeStyle = r.concrete ? '#26323e' : '#0b2438'; ctx.lineWidth = Math.max(r.w + 2, 2.5 * px); ctx.stroke(p);
      ctx.strokeStyle = r.concrete ? '#12304a' : '#123a5c'; ctx.lineWidth = Math.max(r.w * 0.8, 1.4 * px); ctx.stroke(p);
    }
    ctx.fillStyle = '#0b2035'; ctx.fill(TP.lakes);
    ctx.strokeStyle = 'rgba(90,170,220,0.45)'; ctx.lineWidth = 1.2 * px; ctx.stroke(TP.lakes);
    // surf line
    if (cam.z > 1.1) { ctx.strokeStyle = `rgba(190,225,245,${Math.min(0.3, (cam.z - 1.1) * 0.3)})`; ctx.lineWidth = 0.5; ctx.stroke(TP.coast); }
    // runways
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#0b0f14'; ctx.lineWidth = 6.2; ctx.stroke(TP.runway);
    ctx.strokeStyle = '#2b323c'; ctx.lineWidth = 5; ctx.stroke(TP.runway);
    if (cam.z > 1.3) { ctx.strokeStyle = 'rgba(235,240,245,0.6)'; ctx.lineWidth = 0.35; ctx.setLineDash([3, 3]); ctx.stroke(TP.runway); ctx.setLineDash([]); }
    ctx.lineCap = 'round';
    // port containers
    if (cam.z > 1.5) {
      const [x0, y0, x1, y1] = T.PORT;
      const cc = ['#6b4330', '#2f5572', '#5d6330', '#7a3539', '#8a7a3a'];
      for (let y = y0; y < y1; y += 4.5) for (let x = x0; x < x1; x += 9) { if (!T.onLand(x + 4, y + 1.5)) continue; ctx.fillStyle = cc[((x * 7 + y * 3) | 0) % 5]; ctx.fillRect(x, y, 7.5, 3); }
    }
    ctx.restore();
    ctx.restore();
    drawBuildings();
    drawZoneOverlay(st);
  }
  // buildings go on top of the roads' sidewalks
  function drawBuildings() {
    if (!TP || cam.z <= 0.7) return;
    ctx.save(); worldTransform();
    ctx.globalAlpha = Math.min(1, (cam.z - 0.7) * 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill(TP.bShadow);
    ctx.fillStyle = '#243346'; ctx.fill(TP.bLow); ctx.fill(TP.bTown);
    ctx.fillStyle = '#2e4259'; ctx.fill(TP.bHigh);
    if (cam.z > 1.8) {
      ctx.fillStyle = 'rgba(120,160,200,0.14)'; ctx.fill(TP.bRoof);
      ctx.strokeStyle = 'rgba(10,16,24,0.7)'; ctx.lineWidth = 0.25; ctx.stroke(TP.bLow); ctx.stroke(TP.bTown);
      ctx.strokeStyle = 'rgba(140,180,220,0.22)'; ctx.stroke(TP.bHigh);
    }
    ctx.restore();
  }
  function drawZoneOverlay(st) {
    const px = 1 / cam.z;
    ctx.save(); worldTransform();
    ctx.save(); ctx.clip(TP.coast);
    for (const z of S.ZONES) {
      const owned = st.zones[z.id];
      if (!owned) { ctx.fillStyle = 'rgba(3,6,12,0.55)'; ctx.fill(TP.zones[z.id]); continue; }
      // crime: a soft tint plus a glow around the inside edge of the area
      const cr = S.crimeOf(z.id), wave = st.wave && st.wave.zone === z.id;
      if (cr < 35 && !wave) continue;
      const rgb = cr < 55 ? '242,193,78' : '239,68,68';
      const pulse = wave ? 0.5 + 0.5 * Math.sin(performance.now() / 350) : 0;
      ctx.fillStyle = `rgba(${rgb},${0.015 + ((cr - 35) / 65) * 0.05 + pulse * 0.03})`; ctx.fill(TP.zones[z.id]);
      ctx.save(); ctx.clip(TP.zones[z.id]);
      ctx.strokeStyle = `rgba(${rgb},${0.12 + ((cr - 35) / 65) * 0.2 + pulse * 0.15})`; ctx.lineWidth = 14 * px; ctx.stroke(TP.zones[z.id]);
      ctx.restore();
    }
    ctx.restore();
    for (const z of S.ZONES) {
      const owned = st.zones[z.id];
      ctx.strokeStyle = owned ? 'rgba(242,193,78,0.38)' : 'rgba(110,140,170,0.22)';
      ctx.lineWidth = (owned ? 1.6 : 1) * px;
      ctx.setLineDash(owned ? [] : [4 * px, 4 * px]); ctx.stroke(TP.zones[z.id]); ctx.setLineDash([]);
    }
    ctx.restore();
    const T = S.terrain;
    if (cam.z > 0.7) {
      for (const pk of T.PEAKS) { const [sx, sy] = toScreen(pk.x, pk.y); if (sx > 0 && sy > 0 && sx < W && sy < H) label(pk.name, sx, sy + 3, 'rgba(200,210,185,0.38)', 9, 2); }
      for (const w of S.WATER.concat(T.LAKES)) { if (w.rx < 15 && cam.z < 1.8) continue; const [sx, sy] = toScreen(w.x, w.y); label(w.name.toUpperCase(), sx, sy + 3, 'rgba(120,180,230,0.55)', 9, 2.5); }
    }
    if (cam.z > 1.3) for (const r of T.RIVERS) { const p = r.pts[Math.floor(r.pts.length / 2)]; const [sx, sy] = toScreen(p[0] + 8, p[1]); label(r.name, sx, sy, 'rgba(120,180,230,0.45)', 8, 2); }
  }
  function worldTransform() { ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z)); }
  function drawRoads() {
    if (!S.roads || !S.roads.nodes) return;
    if (!roadPaths) buildRoadPaths();
    ctx.save();
    worldTransform();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const px = 1 / cam.z;
    const w = (world, minPx) => Math.max(world, minPx * px);
    const minorOn = TP && cam.z > 1.15;
    // 1) casings (dark edges) for everything, so junctions merge cleanly
    ctx.strokeStyle = '#080c12';
    if (minorOn) { ctx.globalAlpha = Math.min(1, (cam.z - 1.15) * 2); ctx.lineWidth = w(1.5, 0.6); ctx.stroke(TP.minor); ctx.globalAlpha = 1; }
    if (cam.z > 0.75) { ctx.lineWidth = w(2.2, 1.1); ctx.stroke(roadPaths[3]); }
    ctx.lineWidth = w(2.7, 1.7); ctx.stroke(roadPaths[1]);
    ctx.lineWidth = w(3.3, 2.4); ctx.stroke(roadPaths[0]);
    ctx.lineWidth = w(5.4, 3.6); ctx.stroke(roadPaths[2]);
    // 2) road surfaces
    if (minorOn) { ctx.globalAlpha = Math.min(1, (cam.z - 1.15) * 2); ctx.strokeStyle = '#1f2a37'; ctx.lineWidth = w(0.9, 0.4); ctx.stroke(TP.minor); ctx.globalAlpha = 1; }
    if (cam.z > 0.75) { ctx.strokeStyle = '#2b394a'; ctx.lineWidth = w(1.4, 0.7); ctx.stroke(roadPaths[3]); }
    ctx.strokeStyle = '#564c38'; ctx.lineWidth = w(1.8, 1.0); ctx.stroke(roadPaths[1]);
    ctx.strokeStyle = '#3b4f66'; ctx.lineWidth = w(2.3, 1.4); ctx.stroke(roadPaths[0]);
    ctx.strokeStyle = '#8a6526'; ctx.lineWidth = w(4.2, 2.4); ctx.stroke(roadPaths[2]);
    ctx.strokeStyle = '#c0913a'; ctx.lineWidth = w(3.0, 1.5); ctx.stroke(roadPaths[2]);
    // 3) lane markings
    if (cam.z > 1.4) {
      ctx.globalAlpha = Math.min(1, (cam.z - 1.4) * 1.5);
      ctx.strokeStyle = 'rgba(60,40,10,0.85)'; ctx.lineWidth = 0.35; ctx.setLineDash([2.5, 2.5]); ctx.stroke(roadPaths[2]);
      if (cam.z > 2.6) { ctx.strokeStyle = 'rgba(230,200,120,0.35)'; ctx.lineWidth = 0.22; ctx.setLineDash([1.6, 2.2]); ctx.stroke(roadPaths[0]); }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    // rush-hour congestion tint (freeways red/amber, surface streets amber), pulsing gently
    const lv = S.trafficLevel ? S.trafficLevel() : 0;
    if (lv > 0.05) {
      const pulse = 0.85 + 0.15 * Math.sin(t * 2);
      ctx.strokeStyle = `rgba(255,${Math.round(150 - 110 * lv)},60,${0.32 * lv * pulse})`; ctx.lineWidth = w(2.6, 1.4); ctx.stroke(roadPaths[2]);
      ctx.strokeStyle = `rgba(255,180,70,${0.2 * lv * pulse})`; ctx.lineWidth = w(1.6, 0.9); ctx.stroke(roadPaths[0]);
    }
    ctx.restore();
    // neighbourhood names
    if (cam.z > 1.25 && cam.z < 4.5 && S.HOODS) {
      const a = Math.min(0.5, (cam.z - 1.25) * 0.6) * (cam.z > 3.6 ? (4.5 - cam.z) / 0.9 : 1);
      for (const [n, x, y] of S.HOODS) { if (!S.st.zones[(S.zoneAt(x, y) || {}).id]) continue; const [sx, sy] = toScreen(x, y); if (sx > -60 && sy > 0 && sx < W + 60 && sy < H) label(n, sx, sy, `rgba(205,220,240,${a})`, 9, 2.2); }
    }
    // street names along their longest stretch
    if (cam.z > 2.2) {
      ctx.save();
      for (const r of S.STREETS) {
        if (r.k === 2) continue;
        let bi = 0, bl = 0;
        for (let i = 0; i < r.pts.length - 1; i++) { const l = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]); if (l > bl) { bl = l; bi = i; } }
        const [ax, ay] = toScreen(r.pts[bi][0], r.pts[bi][1]), [bx, by] = toScreen(r.pts[bi + 1][0], r.pts[bi + 1][1]);
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (mx < 0 || my < 0 || mx > W || my > H) continue;
        let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(mx, my); ctx.rotate(ang);
        ctx.font = '600 9px Segoe UI'; ctx.textAlign = 'center';
        ctx.fillStyle = r.k === 1 ? 'rgba(200,185,150,0.55)' : 'rgba(170,195,225,0.55)';
        ctx.fillText(r.name, 0, -4);
      }
      ctx.restore();
    }
    // freeway names
    if (cam.z > 1.2) for (const r of S.ROADS) {
      const mid = r.pts[Math.floor(r.pts.length / 2)];
      const [sx, sy] = toScreen(mid[0], mid[1]);
      if (sx > 0 && sy > 0 && sx < W && sy < H) label(r.name.toUpperCase(), sx, sy - 6, 'rgba(242,193,78,0.5)', 9, 1.5);
    }
  }
  // ---- top-down vehicles, rotated to the direction of travel ----
  // LSSD black-and-whites (black hood and trunk, white cabin and doors, roof light bar), unmarked detective
  // sedans, motors, SUVs for K-9/SPT/supervisors, SAR trucks, a Bearcat for SEB and Aero helicopters.
  const HD = new Map(); // smoothed heading per unit (render only)
  function heading(u, dt) {
    const target = u.hd || 0;
    let h = HD.has(u.id) ? HD.get(u.id) : target;
    let d = target - h; d = Math.atan2(Math.sin(d), Math.cos(d));
    h += d * Math.min(1, dt * 8);
    HD.set(u.id, h);
    return h;
  }
  const BODY = { // length, width, kind
    patrol: [12.5, 5.8, 'bw'], sup: [13.5, 6.4, 'suv'], k9: [13.5, 6.4, 'suv'], spt: [13.5, 6.4, 'suv'], met: [13, 6.2, 'suv'],
    det: [12.5, 5.6, 'det'], motor: [8.5, 3, 'motor'], sar: [14.5, 6.8, 'sar'], seb: [16, 7.6, 'bearcat'], bomb: [16, 7.6, 'bearcat'],
  };
  function rr(x, y, w, h, r) { roundRect(x, y, w, h, r); }
  let lastDraw = performance.now();
  function drawVehicle(u, sx, sy, col, opt) {
    const now = performance.now(); const fdt = Math.min(0.1, (now - lastDraw) / 1000);
    const sc = Math.max(0.9, Math.min(3, 0.8 + cam.z * 0.34)) * (opt && opt.big ? 1.12 : 1);
    const hd = heading(u, fdt || 0.016);
    const c = u.call ? S.getCall(u.call) : null;
    const code3 = u.state === 'enroute' && c && S.isCode3(c);
    const sceneLit = u.state === 'onscene' && c && c.pr <= 2;
    const lit = code3 || sceneLit || u.state === 'stop' || u.state === 'backup';
    const ph = (t * 3.2 + u.id * 0.37) % 1 < 0.5;
    const moving = u.state === 'enroute' || (u.state === 'backup' && !u.bkOn) || u.state === 'patrol' || u.state === 'returning' || u.state === 'transport' || u.state === 'break';
    ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc);
    if (u.type === 'air') { drawHeli(u, hd, lit, ph); ctx.restore(); return; }
    ctx.rotate(hd);
    const [L, Wd, kind] = BODY[u.type] || BODY.patrol;
    const hl = L / 2, hw = Wd / 2;
    // light glow on the road
    if (lit) {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, L * 1.1);
      g.addColorStop(0, ph ? 'rgba(255,50,60,0.38)' : 'rgba(60,110,255,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, L * 1.1, 0, 7); ctx.fill();
    }
    // headlights at night
    if (moving && S.isNight()) {
      const g = ctx.createLinearGradient(hl, 0, hl + 20, 0);
      g.addColorStop(0, 'rgba(255,244,210,0.35)'); g.addColorStop(1, 'rgba(255,244,210,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hl, -hw + 1); ctx.lineTo(hl + 20, -Wd * 1.2); ctx.lineTo(hl + 20, Wd * 1.2); ctx.lineTo(hl, hw - 1); ctx.fill();
    }
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(-hl + 0.8, -hw + 1.4, L, Wd, 2); ctx.fill();
    if (kind === 'motor') {
      ctx.fillStyle = '#0d0f13'; rr(-hl, -hw, L, Wd, 1.5); ctx.fill();
      ctx.fillStyle = '#f4f6f8'; rr(-hl + 2, -hw + 0.4, L * 0.45, Wd - 0.8, 1); ctx.fill(); // white tank fairing
      ctx.fillStyle = '#e9edf2'; ctx.beginPath(); ctx.arc(-0.8, 0, 1.7, 0, 7); ctx.fill(); // helmet
      ctx.fillStyle = '#1b2230'; ctx.beginPath(); ctx.arc(-0.4, 0, 0.8, 0, 7); ctx.fill();
      if (lit) { ctx.fillStyle = ph ? '#ff3b3b' : '#4b7bff'; ctx.fillRect(hl - 1.6, -hw, 1.2, Wd); }
      ctx.restore(); return;
    }
    if (kind === 'bearcat') { drawBearcat(u, L, Wd, lit, ph); ctx.restore(); return; }
    // body
    const dark = kind === 'det' ? '#2b323d' : kind === 'sar' ? '#f2f4f6' : '#0c0e12';
    ctx.fillStyle = dark; rr(-hl, -hw, L, Wd, kind === 'suv' || kind === 'sar' ? 1.6 : 2.2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 0.6; ctx.stroke();
    if (kind === 'bw' || kind === 'suv') {
      // white cabin: doors and roof
      ctx.fillStyle = '#f3f5f7'; rr(-L * 0.3, -hw, L * 0.52, Wd, 1); ctx.fill();
      // hood crease highlight
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(L * 0.24, -hw + 1, hl - L * 0.24 - 0.6, Wd - 2);
      // push bar
      ctx.fillStyle = '#05060a'; ctx.fillRect(hl - 0.2, -hw + 1, 1, Wd - 2);
    } else if (kind === 'sar') {
      ctx.fillStyle = '#16a34a'; ctx.fillRect(-hl, -0.7, L, 1.4); // green SAR stripe
      ctx.fillStyle = '#f97316'; ctx.fillRect(-hl + 1, -hw, 1.6, Wd);
    } else if (kind === 'det') {
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(-L * 0.3, -hw + 0.6, L * 0.5, Wd - 1.2);
    }
    // glass
    ctx.fillStyle = 'rgba(12,22,36,0.92)';
    ctx.beginPath(); ctx.moveTo(L * 0.22, -hw + 0.9); ctx.lineTo(L * 0.33, -hw + 1.4); ctx.lineTo(L * 0.33, hw - 1.4); ctx.lineTo(L * 0.22, hw - 0.9); ctx.fill(); // windshield
    ctx.fillRect(-L * 0.36, -hw + 1.1, L * 0.08, Wd - 2.2); // rear window
    ctx.fillStyle = 'rgba(140,180,220,0.25)'; ctx.fillRect(L * 0.235, -hw + 1.2, 0.5, Wd - 2.4); // glare
    // mirrors
    ctx.fillStyle = dark; ctx.fillRect(L * 0.16, -hw - 0.7, 1, 0.8); ctx.fillRect(L * 0.16, hw - 0.1, 1, 0.8);
    // light bar (none on unmarked detective cars: a dash light only)
    if (kind !== 'det') {
      const bx = -L * 0.02;
      ctx.fillStyle = '#1b1f27'; ctx.fillRect(bx - 0.9, -hw + 0.7, 1.8, Wd - 1.4);
      ctx.fillStyle = lit ? (ph ? '#ff3b3b' : '#5a2020') : '#5a2424'; ctx.fillRect(bx - 0.7, -hw + 0.9, 1.4, hw - 1.1);
      ctx.fillStyle = lit ? (ph ? '#22306a' : '#4b7bff') : '#24306a'; ctx.fillRect(bx - 0.7, 0.2, 1.4, hw - 1.1);
      if (lit) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(bx - 0.25, ph ? -hw + 1.3 : hw - 2, 0.5, 0.7); }
    } else if (lit) { ctx.fillStyle = ph ? '#ff3b3b' : '#4b7bff'; ctx.fillRect(L * 0.26, ph ? -1.2 : 0.2, 0.8, 1); }
    // tail lights (brighter when parked)
    ctx.fillStyle = moving ? 'rgba(255,40,40,0.55)' : 'rgba(255,40,40,0.95)';
    ctx.fillRect(-hl, -hw + 0.6, 0.7, 1.1); ctx.fillRect(-hl, hw - 1.7, 0.7, 1.1);
    // front lights
    ctx.fillStyle = 'rgba(255,250,225,0.9)'; ctx.fillRect(hl - 0.7, -hw + 0.6, 0.6, 1); ctx.fillRect(hl - 0.7, hw - 1.6, 0.6, 1);
    // unit class accent: K-9 paw, supervisor gold, SPT red
    if (u.type === 'k9' || (u.certs || []).includes('k9')) { ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(-L * 0.18, 0, 0.9, 0, 7); ctx.fill(); }
    if (u.type === 'sup') { ctx.fillStyle = '#f2c14e'; ctx.fillRect(-L * 0.3, -0.35, L * 0.52, 0.7); }
    if (u.type === 'spt') { ctx.fillStyle = '#fb7185'; ctx.fillRect(-L * 0.3, -0.35, L * 0.52, 0.7); }
    if (u.player) { ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 0.9; rr(-hl - 0.6, -hw - 0.6, L + 1.2, Wd + 1.2, 2.6); ctx.stroke(); }
    ctx.restore();
    // deputies out of the car on scene
    if (u.state === 'onscene' || u.state === 'stop' || (u.state === 'backup' && u.bkOn)) {
      const n = u.partner ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = u.id * 1.7 + i * 2.4 + Math.sin(t * 0.8 + u.id + i) * 0.5;
        const r = 9 * sc + Math.sin(t * 1.3 + i) * 1.2;
        figure(sx + Math.cos(a) * r, sy + Math.sin(a) * r, sc, u.player && i === 0 ? '#f2c14e' : '#1c2433');
      }
    }
    if ((u.fat || 0) >= 70 && cam.z > 1.3) { ctx.fillStyle = 'rgba(255,200,80,0.9)'; ctx.font = 'bold 8px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText('z', sx - 9, sy - 7); }
    lastDraw = now;
  }
  function figure(x, y, sc, col) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(x + 0.6, y + 0.8, 1.6 * sc, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 1.5 * sc, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9a27e'; ctx.beginPath(); ctx.arc(x, y, 0.7 * sc, 0, 7); ctx.fill();
  }
  // SEB Lenco BearCat: boxy armoured truck, roof hatch, firing ports, crew count
  function drawBearcat(u, L, Wd, lit, ph) {
    const hl = L / 2, hw = Wd / 2;
    ctx.fillStyle = '#15191e'; rr(-hl, -hw, L, Wd, 1.2); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.fillStyle = '#23292f'; rr(-hl + 1.2, -hw + 0.9, L - 4.2, Wd - 1.8, 0.8); ctx.fill(); // armoured roof
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 0.4; // panel seams
    for (let x = -hl + 3.5; x < hl - 3; x += 3) { ctx.beginPath(); ctx.moveTo(x, -hw + 1); ctx.lineTo(x, hw - 1); ctx.stroke(); }
    ctx.fillStyle = '#2f363d'; ctx.beginPath(); ctx.arc(-L * 0.08, 0, 1.6, 0, 7); ctx.fill(); // roof hatch
    ctx.strokeStyle = '#0a0c0f'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = '#0a0c0f'; ctx.fillRect(-L * 0.08 - 0.3, -1.6, 0.6, 3.2);
    ctx.fillStyle = 'rgba(40,70,100,0.9)'; ctx.fillRect(hl - 3.1, -hw + 1, 1.1, Wd - 2); // small armoured windshield
    ctx.fillStyle = '#080a0c'; ctx.fillRect(hl - 1.6, -hw + 0.5, 1.6, Wd - 1); // ram bumper
    ctx.fillStyle = '#e5e7eb'; ctx.font = 'bold 2.2px Segoe UI'; ctx.textAlign = 'center'; ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('SHERIFF', 0, L * 0.3); ctx.restore();
    // light strip front corners
    ctx.fillStyle = lit ? (ph ? '#ff3b3b' : '#5a2020') : '#4a1f1f'; ctx.fillRect(hl - 3.3, -hw + 0.3, 1.6, 0.9);
    ctx.fillStyle = lit ? (ph ? '#22306a' : '#4b7bff') : '#202a55'; ctx.fillRect(hl - 3.3, hw - 1.2, 1.6, 0.9);
    ctx.fillStyle = moving(u) ? 'rgba(255,40,40,0.5)' : 'rgba(255,40,40,0.95)'; ctx.fillRect(-hl, -hw + 0.6, 0.6, 1.2); ctx.fillRect(-hl, hw - 1.8, 0.6, 1.2);
  }
  const moving = (u) => u.state === 'enroute' || u.state === 'returning';
  // LSSD Aero Bureau helicopter: black-and-white airframe, spinning rotor disc, night searchlight
  function drawHeli(u, hd, lit, ph) {
    ctx.rotate(hd);
    if (S.isNight() && (u.state === 'enroute' || u.state === 'onscene')) {
      const g = ctx.createRadialGradient(10, 0, 0, 10, 0, 16);
      g.addColorStop(0, 'rgba(255,250,220,0.35)'); g.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(10, 0, 16, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(3, 4, 6, 3.5, 0, 0, 7); ctx.fill(); // ground shadow, offset (it flies)
    ctx.fillStyle = '#0d0f13'; ctx.fillRect(-11, -0.8, 8, 1.6); // tail boom
    ctx.fillStyle = '#f3f5f7'; ctx.fillRect(-11.5, -2.2, 1.4, 4.4); // tail fin
    ctx.fillStyle = '#0d0f13'; ctx.beginPath(); ctx.ellipse(1, 0, 5.6, 3.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f3f5f7'; ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 3.5, 0, 0, 7); ctx.fill(); // white cabin band
    ctx.fillStyle = 'rgba(120,180,230,0.85)'; ctx.beginPath(); ctx.ellipse(4, 0, 2, 2.6, 0, 0, 7); ctx.fill(); // bubble canopy
    ctx.fillStyle = (t * 2) % 1 < 0.15 ? '#ff3b3b' : '#4a1f1f'; ctx.beginPath(); ctx.arc(-3, 0, 0.6, 0, 7); ctx.fill(); // anti-collision beacon
    ctx.save(); ctx.translate(-11, 0); ctx.rotate(t * 40); ctx.strokeStyle = 'rgba(230,240,250,0.5)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(2, 0); ctx.stroke(); ctx.restore();
    ctx.fillStyle = 'rgba(220,235,250,0.10)'; ctx.beginPath(); ctx.arc(1, 0, 10, 0, 7); ctx.fill(); // rotor disc blur
    ctx.rotate(t * 28);
    ctx.strokeStyle = 'rgba(230,240,250,0.6)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    ctx.fillStyle = '#0d0f13'; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill();
  }

  // ---- weather overlay (screen space) ----
  const drops = [], clouds = [];
  let wxMix = {}; // smooth fades between weather states
  function drawWeather(dt) {
    const id = S.st.wx ? S.st.wx.id : 'clear';
    for (const k of ['rain', 'fog', 'heat', 'wind', 'cloudy']) {
      const target = id === k ? 1 : k === 'cloudy' && (id === 'rain' || id === 'fog') ? 0.7 : 0;
      wxMix[k] = (wxMix[k] || 0) + (target - (wxMix[k] || 0)) * Math.min(1, dt * 0.6);
    }
    const spd = U_speed();
    // cloud shadows
    const cl = wxMix.cloudy;
    if (cl > 0.02) {
      if (!clouds.length) for (let i = 0; i < 7; i++) clouds.push({ x: Math.random() * 2 - 0.5, y: Math.random(), r: 0.18 + Math.random() * 0.22 });
      for (const c of clouds) {
        c.x += dt * 0.004 * (spd || 0.2); if (c.x > 1.4) c.x = -0.4;
        const g = ctx.createRadialGradient(c.x * W, c.y * H, 0, c.x * W, c.y * H, c.r * W);
        g.addColorStop(0, `rgba(8,12,20,${0.22 * cl})`); g.addColorStop(1, 'rgba(8,12,20,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    // rain streaks
    const rn = wxMix.rain;
    if (rn > 0.02) {
      const want = Math.round(220 * rn);
      while (drops.length < want) drops.push({ x: Math.random() * W, y: Math.random() * H, l: 8 + Math.random() * 10, v: 500 + Math.random() * 300 });
      if (drops.length > want) drops.length = want;
      ctx.strokeStyle = `rgba(150,180,220,${0.28 * rn})`; ctx.lineWidth = 1; ctx.beginPath();
      for (const d of drops) {
        d.y += d.v * dt; d.x -= d.v * dt * 0.18;
        if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 60); }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l);
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(20,40,70,${0.12 * rn})`; ctx.fillRect(0, 0, W, H);
    }
    // fog: drifting haze
    const fg = wxMix.fog;
    if (fg > 0.02) {
      ctx.fillStyle = `rgba(150,165,185,${0.13 * fg})`; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) {
        const x = ((t * 8 + i * 330) % (W + 600)) - 300, y = H * (0.2 + 0.2 * i);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 320);
        g.addColorStop(0, `rgba(170,185,200,${0.14 * fg})`); g.addColorStop(1, 'rgba(170,185,200,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    // heat: warm tint
    if (wxMix.heat > 0.02) { ctx.fillStyle = `rgba(255,120,40,${0.07 * wxMix.heat})`; ctx.fillRect(0, 0, W, H); }
    // wind: dust streaks
    const wd = wxMix.wind;
    if (wd > 0.02) {
      ctx.fillStyle = `rgba(230,170,90,${0.05 * wd})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(230,200,150,${0.18 * wd})`; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 40; i++) {
        const x = ((t * 260 + i * 197) % (W + 200)) - 100, y = (i * 83.7) % H + Math.sin(t + i) * 6;
        ctx.moveTo(x, y); ctx.lineTo(x + 40, y + 4);
      }
      ctx.stroke();
    }
  }
  const U_speed = () => (S.ui && S.ui.speed) || 0;

  function drawRoute(u, col, alpha) {
    const r = u.route;
    ctx.strokeStyle = col; ctx.globalAlpha = alpha; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    const [ax, ay] = toScreen(u.x, u.y); ctx.moveTo(ax, ay);
    if (r) for (let i = (u.ri || 0) + 1; i < r.pts.length; i++) { const [sx, sy] = toScreen(r.pts[i][0], r.pts[i][1]); ctx.lineTo(sx, sy); }
    else { const c = S.getCall(u.call); if (c) { const [bx, by] = toScreen(c.x, c.y); ctx.lineTo(bx, by); } }
    ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }

  function label(txt, x, y, col, size, spacing) {
    ctx.font = `600 ${size}px Segoe UI`;
    ctx.textAlign = 'center'; ctx.fillStyle = col;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = (spacing || 0) + 'px';
    ctx.fillText(txt, x, y);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
  }
  function tag(txt, x, y, col) {
    ctx.font = 'bold 10px Consolas';
    const w = ctx.measureText(txt).width + 8;
    roundRect(x, y - 9, w, 13, 3);
    ctx.fillStyle = 'rgba(5,9,15,0.85)'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(txt, x + 4, y + 1);
  }
  function star(x, y, r, col, filled) {
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.5 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    if (filled) { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = '#3a2a05'; ctx.lineWidth = 1; ctx.stroke(); }
    else { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
})();
