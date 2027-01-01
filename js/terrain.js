// SCC — original terrain layer for the Los Santos County map: coastline, land cover, water,
// mountains, airports, rivers and building footprints. Everything is authored/procedural (no external art).
window.SCC = window.SCC || {};
(function () {
  const S = SCC;
  const T = (S.terrain = {});

  // Outer edge of the jurisdiction zones, clockwise from the north tip. The coast is grown outward from it.
  const OUTER = [[450,70],[560,88],[650,120],[720,180],[780,250],[830,330],[860,400],[875,480],[880,560],[905,630],[920,700],[905,790],[880,880],
    [820,930],[800,960],[825,1030],[835,1100],[815,1190],[780,1270],[775,1320],[760,1370],[660,1382],[560,1385],[490,1380],[420,1370],[340,1360],[260,1345],
    [280,1290],[300,1230],[255,1215],[220,1190],[185,1140],[150,1080],[118,1040],[90,1000],[98,950],[110,900],[150,850],[200,800],[180,760],[170,720],
    [195,685],[220,650],[175,648],[140,640],[128,580],[120,520],[135,450],[160,380],[178,300],[200,220],[245,160],[300,110],[375,85]];
  T.OUTER = OUTER;

  // seeded value noise
  let seed = 90210;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; }

  // grow the outline outward with a ragged natural edge
  function buildCoast() {
    seed = 90210;
    const p = OUTER, n = p.length, sgn = signedArea(p) > 0 ? 1 : -1, out = [];
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(len / 7));
      // outward normal of this edge (canvas y points down)
      let nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
      if (sgn < 0) { nx = -nx; ny = -ny; }
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const gx = a[0] + (b[0] - a[0]) * t, gy = a[1] + (b[1] - a[1]) * t;
        const off = 12 + 6 * Math.sin(gx * 0.021 + gy * 0.013) + 4 * Math.sin(gx * 0.047 - gy * 0.031 + 1.7) + rnd() * 2.5;
        out.push([a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off]);
      }
    }
    // one pass of Chaikin smoothing
    const sm = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      sm.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    return sm;
  }

  // ---- land cover (drawn over the base land colour, under the roads) ----
  T.COVER = [
    // Blaine County forests: Paleto, Chiliad, Raton Canyon
    { k: 'forest', pts: [[205,215],[300,112],[450,78],[560,95],[645,125],[710,175],[775,250],[840,360],[850,430],[790,465],[700,455],[600,448],[520,430],[430,455],[360,500],[300,545],[230,600],[160,610],[135,520],[160,400],[185,300]] },
    // Grand Senora desert
    { k: 'desert', pts: [[205,790],[300,755],[400,748],[470,745],[560,765],[640,770],[720,750],[800,705],[880,640],[905,700],[895,790],[875,870],[720,838],[560,832],[420,828],[300,818]] },
    // Grapeseed farmland
    { k: 'farm', pts: [[720,478],[790,470],[860,505],[878,560],[860,610],[810,625],[760,600],[725,560]] },
    // Vinewood Hills, Tongva Hills, Great Chaparral — dry chaparral scrub
    { k: 'scrub', pts: [[95,1000],[112,905],[160,850],[215,812],[320,832],[430,838],[560,842],[700,846],[870,885],[800,955],[700,950],[560,932],[440,978],[330,992],[200,998],[150,1060]] },
    // Tataviam Mountains east of the city
    { k: 'scrub', pts: [[800,960],[880,885],[905,960],[870,1050],[840,1100],[825,1030]] },
    // beaches
    { k: 'sand', pts: [[150,1040],[176,1035],[200,1090],[222,1140],[248,1178],[270,1200],[245,1212],[215,1195],[185,1150],[160,1098]] },
    { k: 'sand', pts: [[90,930],[110,905],[120,960],[108,1000],[92,990]] },
    { k: 'sand', pts: [[675,180],[705,195],[720,228],[702,232],[682,205]] },
    // parks & golf
    { k: 'park', pts: [[360,930],[410,925],[420,965],[372,972]] },   // Richman golf club
    { k: 'park', pts: [[500,1092],[528,1090],[530,1115],[502,1117]] }, // Legion Square
    { k: 'park', pts: [[700,995],[745,992],[748,1022],[705,1026]] },  // Mirror Park
    { k: 'park', pts: [[530,880],[600,872],[610,905],[540,915]] },    // Vinewood sign / Galileo
    // Airports & base
    { k: 'tarmac', pts: [[268,1282],[405,1280],[430,1365],[275,1368]] },  // LSIA
    { k: 'tarmac', pts: [[700,640],[760,634],[762,662],[702,668]] },      // Sandy Shores airfield
    { k: 'tarmac', pts: [[175,478],[290,466],[300,560],[190,580]] },      // Fort Zancudo
    // industry: Port of LS, Cypress Flats, El Burro
    { k: 'industry', pts: [[600,1328],[765,1318],[772,1380],[610,1392]] },
    { k: 'industry', pts: [[655,1185],[780,1195],[778,1268],[648,1258]] },
  ];
  // runways [x1,y1,x2,y2,width]
  T.RUNWAYS = [[285,1300,415,1292,5],[292,1335,420,1352,5],[330,1290,360,1360,4],[706,651,756,646,3.2],[190,508,285,492,5],[200,545,288,530,4]];
  // container stacks at the port
  T.PORT = [610, 1335, 760, 1380];
  // mountains: contour rings
  T.PEAKS = [
    { name: 'MOUNT CHILIAD', x: 470, y: 320, r: 95, n: 7 }, { name: 'MOUNT GORDO', x: 800, y: 380, r: 55, n: 5 },
    { name: 'MOUNT JOSIAH', x: 300, y: 440, r: 50, n: 4 }, { name: 'TATAVIAM MTNS', x: 860, y: 960, r: 60, n: 5 },
    { name: 'VINEWOOD HILLS', x: 470, y: 880, r: 60, n: 4 }, { name: 'TONGVA HILLS', x: 210, y: 880, r: 55, n: 4 },
    { name: 'SAN CHIANSKI', x: 880, y: 620, r: 45, n: 4 },
  ];
  // extra lakes (the Alamo Sea stays in data.js: roads avoid it)
  T.LAKES = [
    { name: 'Land Act Reservoir', x: 705, y: 872, rx: 20, ry: 11 },
    { name: 'Vinewood Lake', x: 575, y: 860, rx: 10, ry: 6 },
    { name: 'Lago Zancudo', x: 250, y: 600, rx: 26, ry: 12 },
  ];
  // rivers / channels [width, points]
  T.RIVERS = [
    { name: 'LOS SANTOS RIVER', w: 5, concrete: true, pts: [[705,880],[725,930],[748,990],[760,1060],[758,1130],[735,1200],[712,1260],[690,1320],[680,1390]] },
    { name: 'ZANCUDO RIVER', w: 4, pts: [[330,430],[300,470],[270,515],[255,565],[250,600],[215,625],[150,648]] },
    { name: 'RATON CANYON', w: 2.5, pts: [[420,380],[380,410],[340,430]] },
  ];

  // ---- building footprints, placed procedurally in the city, avoiding roads and water ----
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / l2; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }
  function inPoly(x, y, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if (((p[i][1] > y) !== (p[j][1] > y)) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; } return c; }
  T.inPoly = inPoly;
  function buildBuildings() {
    const R = S.roads, out = { low: [], high: [], town: [] };
    if (!R || !R.edges) return out;
    const CELL = 16, hash = new Map();
    for (const [a, b, k] of R.edges) {
      const x0 = Math.min(R.xs[a], R.xs[b]), x1 = Math.max(R.xs[a], R.xs[b]), y0 = Math.min(R.ys[a], R.ys[b]), y1 = Math.max(R.ys[a], R.ys[b]);
      for (let cx = Math.floor(x0 / CELL) - 1; cx <= Math.floor(x1 / CELL) + 1; cx++) for (let cy = Math.floor(y0 / CELL) - 1; cy <= Math.floor(y1 / CELL) + 1; cy++) {
        const key = cx + ',' + cy; if (!hash.has(key)) hash.set(key, []); hash.get(key).push([a, b, k]);
      }
    }
    // alleys (visual only) also keep buildings off them
    const mh = new Map();
    for (const [ax, ay, bx, by] of T.minor) {
      for (let cx = Math.floor(Math.min(ax, bx) / CELL) - 1; cx <= Math.floor(Math.max(ax, bx) / CELL) + 1; cx++) for (let cy = Math.floor(Math.min(ay, by) / CELL) - 1; cy <= Math.floor(Math.max(ay, by) / CELL) + 1; cy++) {
        const key = cx + ',' + cy; if (!mh.has(key)) mh.set(key, []); mh.get(key).push([ax, ay, bx, by]);
      }
    }
    const HALF = [3.4, 2.2, 4.4, 1.5]; // half road width + sidewalk by kind
    const clear = (x, y, r) => {
      const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
      const l = hash.get(key);
      if (l) for (const [a, b, k] of l) if (segDist(x, y, R.xs[a], R.ys[a], R.xs[b], R.ys[b]) < r + HALF[k]) return false;
      const m = mh.get(key);
      if (m) for (const [ax, ay, bx, by] of m) if (segDist(x, y, ax, ay, bx, by) < r + 0.9) return false;
      return true;
    };
    // buildings face the nearest road
    const angleAt = (x, y) => {
      const l = hash.get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL));
      let best = 0, bd = Infinity;
      if (l) for (const [a, b] of l) { const d = segDist(x, y, R.xs[a], R.ys[a], R.xs[b], R.ys[b]); if (d < bd) { bd = d; best = Math.atan2(R.ys[b] - R.ys[a], R.xs[b] - R.xs[a]); } }
      return best;
    };
    const DOWNTOWN = [[455,988],[600,985],[625,1080],[600,1140],[470,1145]];
    const CITY = S.ZONES.filter((z) => !z.rural).map((z) => z.poly);
    const TOWNS = [[560, 150, 665, 240], [600, 655, 710, 730], [760, 505, 830, 575], [400, 695, 450, 745], [130, 925, 175, 965]];
    seed = 4242;
    const inPort = (x, y) => x > T.PORT[0] - 4 && x < T.PORT[2] + 4 && y > T.PORT[1] - 4 && y < T.PORT[3] + 4;
    const avoid = (x, y) => inPort(x, y) || T.COVER.some((c) => (c.k === 'tarmac' || c.k === 'park' || c.k === 'sand') && inPoly(x, y, c.pts)) || S.WATER.some((w) => ((x - w.x) / w.rx) ** 2 + ((y - w.y) / w.ry) ** 2 < 1.1);
    const place = (x0, y0, x1, y1, step, test, list, dense) => {
      for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
        if (rnd() > dense) continue;
        const cx = x + (rnd() - 0.5) * step * 0.35, cy = y + (rnd() - 0.5) * step * 0.35;
        if (!test(cx, cy) || avoid(cx, cy)) continue;
        let w = step * (0.55 + rnd() * 0.35), h = step * (0.5 + rnd() * 0.35);
        let ok = clear(cx, cy, Math.max(w, h) * 0.55);
        if (!ok) { w *= 0.6; h *= 0.6; ok = clear(cx, cy, Math.max(w, h) * 0.55); }
        if (!ok) continue;
        list.push([cx, cy, w, h, angleAt(cx, cy), 1 + Math.floor(rnd() * 3)]);
      }
    };
    place(455, 985, 625, 1145, 5, (x, y) => inPoly(x, y, DOWNTOWN), out.high, 0.97);
    place(140, 975, 840, 1390, 4.6, (x, y) => CITY.some((p) => inPoly(x, y, p)) && !inPoly(x, y, DOWNTOWN), out.low, 0.9);
    // scattered houses in the hills
    place(150, 860, 800, 990, 9, (x, y) => S.zoneAt(x, y) && S.zoneAt(x, y).id === 'hills', out.low, 0.35);
    for (const [x0, y0, x1, y1] of TOWNS) place(x0, y0, x1, y1, 5.5, (x, y) => !!S.zoneAt(x, y), out.town, 0.65);
    return out;
  }

  // alleys and minor streets between the main grid lines (drawn only, not driven on)
  function buildMinor() {
    const out = [];
    const bad = (x, y) => !T.onLand(x, y) || !S.zoneAt(x, y) || T.COVER.some((c) => (c.k === 'tarmac' || c.k === 'park' || c.k === 'sand') && inPoly(x, y, c.pts)) || S.WATER.some((w) => ((x - w.x) / w.rx) ** 2 + ((y - w.y) / w.ry) ** 2 < 1.05);
    for (const [x0, y0, x1, y1, sp] of S.BLOCKS) {
      const h = sp / 2, lines = [];
      for (let y = y0 + h; y < y1; y += sp) lines.push([x0, y, x1, y]);
      for (let x = x0 + h; x < x1; x += sp) lines.push([x, y0, x, y1]);
      for (const [ax, ay, bx, by] of lines) {
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 3));
        let run = null;
        for (let i = 0; i <= n; i++) {
          const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
          if (!bad(x, y)) { if (!run) run = [x, y, x, y]; else { run[2] = x; run[3] = y; } }
          else { if (run && (run[0] !== run[2] || run[1] !== run[3])) out.push(run); run = null; }
        }
        if (run && (run[0] !== run[2] || run[1] !== run[3])) out.push(run);
      }
    }
    return out;
  }

  // trees / scrub dots
  function buildDots(kind, spacing, p) {
    const out = [];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let y = y0; y < y1; y += spacing) for (let x = x0; x < x1; x += spacing) {
      const cx = x + (rnd() - 0.5) * spacing, cy = y + (rnd() - 0.5) * spacing;
      if (!inPoly(cx, cy, p)) continue;
      if (S.WATER.some((w) => ((cx - w.x) / w.rx) ** 2 + ((cy - w.y) / w.ry) ** 2 < 1.05)) continue;
      out.push([cx, cy, kind === 'forest' ? 1.2 + rnd() * 1.6 : 0.6 + rnd() * 0.7]);
    }
    return out;
  }

  T.build = function () {
    if (T.coast) return;
    T.coast = buildCoast();
    T.minor = buildMinor();
    T.buildings = buildBuildings();
    seed = 777;
    T.dots = { forest: [], scrub: [], desert: [] };
    for (const c of T.COVER) if (T.dots[c.k]) T.dots[c.k].push(...buildDots(c.k, c.k === 'forest' ? 7 : 11, c.pts));
    // farm field patchwork
    T.fields = [];
    for (const c of T.COVER) if (c.k === 'farm') {
      for (let y = 470; y < 630; y += 12) for (let x = 715; x < 885; x += 14) if (inPoly(x + 7, y + 6, c.pts)) T.fields.push([x, y, 13, 11, Math.floor(rnd() * 4)]);
    }
  };
  T.onLand = (x, y) => (T.coast ? inPoly(x, y, T.coast) : true);
})();
