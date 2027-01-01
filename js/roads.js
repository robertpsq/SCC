// SCC — road network built from the hand-laid street map (streets.js), with cached Dijkstra routing
(function () {
  const S = SCC;
  const R = (S.roads = {});
  const xs = [], ys = [], adj = [], kind = []; // kind: 0 street, 1 county road, 2 freeway
  const edges = []; // [a, b, kind]
  const xnames = new Map(); // intersection node -> [street, street]
  R.intersections = () => [...xnames.entries()].map(([id, n]) => ({ x: xs[id], y: ys[id], name: n[0] + ' & ' + n[1] }));

  function inWater(x, y) {
    for (const w of S.WATER) { const dx = (x - w.x) / w.rx, dy = (y - w.y) / w.ry; if (dx * dx + dy * dy < 1.08) return true; }
    return false;
  }
  function land(x, y) { return !!S.zoneAt(x, y) && !inWater(x, y); }
  function addNode(x, y, k) { xs.push(x); ys.push(y); adj.push([]); kind.push(k); return xs.length - 1; }
  const FACT = [1.0, 1.0, 1.45, 0.8]; // travel speed multiplier by road kind
  function link(a, b, k) {
    if (a === b || adj[a].some((e) => e[0] === b)) return;
    const len = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
    const f = FACT[k];
    adj[a].push([b, len / f, k]); adj[b].push([a, len / f, k]);
    edges.push([a, b, k]);
  }

  // spatial hash for nearest-node lookups
  const CELL = 40; const grid = new Map();
  function hashAdd(i) { const k = Math.floor(xs[i] / CELL) + ',' + Math.floor(ys[i] / CELL); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  R.nearest = function (x, y, maxR) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 12; r++) {
      for (let i = cx - r; i <= cx + r; i++) for (let j = cy - r; j <= cy + r; j++) {
        if (r && i > cx - r && i < cx + r && j > cy - r && j < cy + r) continue;
        const l = grid.get(i + ',' + j); if (!l) continue;
        for (const n of l) { const d = (xs[n] - x) ** 2 + (ys[n] - y) ** 2; if (d < bd) { bd = d; best = n; } }
      }
      if (best >= 0 && Math.sqrt(bd) < r * CELL) break;
    }
    if (maxR && Math.sqrt(bd) > maxR) return -1;
    return best;
  };

  R.build = function () {
    if (xs.length) return;
    // 1) collect polylines: named streets + neighborhood block grids (clipped to land)
    const polys = [];
    for (const s of S.STREETS) polys.push({ pts: s.pts.map((p) => p.slice()), k: s.k, name: s.name });
    for (const [x0, y0, x1, y1, sp] of S.BLOCKS) {
      const lines = [];
      for (let y = y0; y <= y1 + 0.1; y += sp) lines.push([[x0, y], [x1, y]]);
      for (let x = x0; x <= x1 + 0.1; x += sp) lines.push([[x, y0], [x, y1]]);
      for (const [[ax, ay], [bx, by]] of lines) {
        // split into runs over land, one step at a time
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 6));
        let run = null;
        for (let i = 0; i <= n; i++) {
          const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
          if (land(x, y)) { if (!run) run = [[x, y]]; else run[1] = [x, y]; }
          else { if (run && run[1]) polys.push({ pts: run, k: 3 }); run = null; }
        }
        if (run && run[1]) polys.push({ pts: run, k: 3 });
      }
    }
    // 2) find crossings between segments of different polylines
    const segs = [];
    polys.forEach((p, pi) => { p.cuts = p.pts.slice(0, -1).map(() => []); for (let i = 0; i < p.pts.length - 1; i++) segs.push([pi, i]); });
    const inode = [];
    for (let i = 0; i < segs.length; i++) {
      const [pa, sa] = segs[i], A = polys[pa].pts[sa], B = polys[pa].pts[sa + 1];
      const minx = Math.min(A[0], B[0]), maxx = Math.max(A[0], B[0]), miny = Math.min(A[1], B[1]), maxy = Math.max(A[1], B[1]);
      for (let j = i + 1; j < segs.length; j++) {
        const [pb, sb] = segs[j]; if (pb === pa) continue;
        const C = polys[pb].pts[sb], D = polys[pb].pts[sb + 1];
        if (Math.max(C[0], D[0]) < minx || Math.min(C[0], D[0]) > maxx || Math.max(C[1], D[1]) < miny || Math.min(C[1], D[1]) > maxy) continue;
        const rx = B[0] - A[0], ry = B[1] - A[1], qx = D[0] - C[0], qy = D[1] - C[1];
        const den = rx * qy - ry * qx; if (Math.abs(den) < 1e-9) continue;
        const t = ((C[0] - A[0]) * qy - (C[1] - A[1]) * qx) / den, u = ((C[0] - A[0]) * ry - (C[1] - A[1]) * rx) / den;
        if (t < -0.02 || t > 1.02 || u < -0.02 || u > 1.02) continue;
        const x = A[0] + rx * t, y = A[1] + ry * t;
        // reuse a nearby crossing so three streets meeting at a point share a node
        let id = inode.find((n) => Math.hypot(xs[n] - x, ys[n] - y) < 3);
        if (id === undefined) { id = addNode(x, y, Math.min(polys[pa].k, polys[pb].k) === 2 ? 2 : Math.min(polys[pa].k, polys[pb].k)); inode.push(id); }
        if (polys[pa].name && polys[pb].name && polys[pa].name !== polys[pb].name && polys[pa].k !== 2 && polys[pb].k !== 2 && !xnames.has(id)) xnames.set(id, [polys[pa].name, polys[pb].name]);
        polys[pa].cuts[sa].push([Math.min(1, Math.max(0, t)), id]);
        polys[pb].cuts[sb].push([Math.min(1, Math.max(0, u)), id]);
      }
    }
    // 3) walk each polyline: endpoints, crossings and resampled points, linked in order
    const ends = [];
    for (const p of polys) {
      const step = p.k === 2 ? 18 : p.k === 1 ? 16 : 12;
      let prev = -1;
      const push = (id) => { if (prev >= 0 && prev !== id) link(prev, id, p.k); prev = id; };
      for (let s = 0; s < p.pts.length - 1; s++) {
        const [ax, ay] = p.pts[s], [bx, by] = p.pts[s + 1];
        const cuts = p.cuts[s].sort((m, n) => m[0] - n[0]);
        const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / step));
        const marks = [];
        for (let k = s === 0 ? 0 : 1; k <= n; k++) marks.push([k / n, -1]);
        for (const c of cuts) marks.push(c);
        marks.sort((m, q) => m[0] - q[0]);
        let lastT = -1;
        for (const [t, id] of marks) {
          if (id < 0) {
            // skip a sample point sitting right on top of a crossing
            if (cuts.some((c) => Math.abs(c[0] - t) * len < 4)) continue;
            const nid = addNode(ax + (bx - ax) * t, ay + (by - ay) * t, p.k);
            if (s === 0 && t === 0) ends.push(nid);
            push(nid);
          } else push(id);
          lastT = t;
        }
      }
      if (prev >= 0) ends.push(prev);
    }
    for (let i = 0; i < xs.length; i++) hashAdd(i);
    // 4) dead ends near another road become T-junctions
    for (const e of ends) {
      if (adj[e].length !== 1) continue;
      let best = -1, bd = 16 * 16;
      const nb = new Set([e, adj[e][0][0]]);
      for (let j = 0; j < xs.length; j++) {
        if (nb.has(j)) continue;
        const d = (xs[j] - xs[e]) ** 2 + (ys[j] - ys[e]) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0) link(e, best, kind[e] === 2 && kind[best] === 2 ? 2 : Math.max(kind[e] === 2 ? 0 : kind[e], 0));
    }
    // 5) everything in one component
    for (let guard = 0; guard < 80; guard++) {
      const comp = new Int32Array(xs.length).fill(-1);
      const sizes = [];
      for (let i = 0; i < xs.length; i++) {
        if (comp[i] >= 0) continue;
        const c = sizes.length; let n = 0; const st = [i]; comp[i] = c;
        while (st.length) { const v = st.pop(); n++; for (const [w] of adj[v]) if (comp[w] < 0) { comp[w] = c; st.push(w); } }
        sizes.push(n);
      }
      if (sizes.length === 1) break;
      const main = sizes.indexOf(Math.max(...sizes));
      const other = sizes.findIndex((s, i) => i !== main);
      let ba = -1, bb = -1, bd = Infinity;
      for (let i = 0; i < xs.length; i++) if (comp[i] === other) for (let j = 0; j < xs.length; j++) if (comp[j] === main) {
        const d = (xs[j] - xs[i]) ** 2 + (ys[j] - ys[i]) ** 2; if (d < bd) { bd = d; ba = i; bb = j; }
      }
      link(ba, bb, 3);
    }
    R.nodes = xs.length;
  };

  // ---- Dijkstra (binary heap) from a target; cached ----
  const cache = new Map();
  R.field = function (t) {
    if (cache.has(t)) { const f = cache.get(t); cache.delete(t); cache.set(t, f); return f; }
    const n = xs.length;
    const dist = new Float64Array(n).fill(Infinity), next = new Int32Array(n).fill(-1);
    const heap = [[0, t]]; dist[t] = 0;
    while (heap.length) {
      const [d, v] = hpop(heap);
      if (d > dist[v]) continue;
      for (const [w, c] of adj[v]) { const nd = d + c; if (nd < dist[w]) { dist[w] = nd; next[w] = v; hpush(heap, [nd, w]); } }
    }
    const f = { dist, next };
    cache.set(t, f);
    if (cache.size > 80) cache.delete(cache.keys().next().value);
    return f;
  };
  function hpush(h, it) { h.push(it); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
  function hpop(h) {
    const top = h[0], last = h.pop();
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    return top;
  }

  // travel "time at speed 1" between two points via the network
  R.cost = function (ax, ay, bx, by) {
    const a = R.nearest(ax, ay), b = R.nearest(bx, by);
    const snapA = Math.hypot(xs[a] - ax, ys[a] - ay), snapB = Math.hypot(xs[b] - bx, ys[b] - by);
    const direct = Math.hypot(ax - bx, ay - by);
    if (direct < snapA + snapB + 10) return direct;
    return snapA + R.field(b).dist[a] + snapB;
  };
  // waypoint route with per-segment speed factors
  R.route = function (ax, ay, bx, by) {
    const a = R.nearest(ax, ay), b = R.nearest(bx, by);
    const direct = Math.hypot(ax - bx, ay - by);
    const snapA = Math.hypot(xs[a] - ax, ys[a] - ay), snapB = Math.hypot(xs[b] - bx, ys[b] - by);
    if (direct < snapA + snapB + 10) return { pts: [[ax, ay], [bx, by]], f: [1], k: [0], tn: b };
    const fld = R.field(b);
    const pts = [[ax, ay], [xs[a], ys[a]]], f = [1], k = [0];
    let v = a, guard = 0;
    while (v !== b && guard++ < 5000) {
      const w = fld.next[v]; if (w < 0) break;
      const e = adj[v].find((q) => q[0] === w);
      f.push(e ? FACT[e[2]] : 1); k.push(e ? e[2] : 0);
      pts.push([xs[w], ys[w]]); v = w;
    }
    pts.push([bx, by]); f.push(1); k.push(0);
    return { pts, f, k, tn: b };
  };
  // random walk for fleeing vehicles
  R.neighbors = (i) => adj[i].map((e) => e[0]);
  R.pos = (i) => [xs[i], ys[i]];
  R.kindOf = (i) => kind[i];
  R.edges = edges; R.xs = xs; R.ys = ys;
})();
