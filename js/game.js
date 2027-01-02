// SCC — simulation engine
(function () {
  const S = SCC;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  S.util = { rnd, pick, dist, clamp };

  const TYPES = S.UNIT_TYPES;
  const CALLMAP = {};
  S.CALLS.concat(S.MAJORS).forEach((c) => (CALLMAP[c.id] = c));
  S.CALLMAP = CALLMAP;
  const ZMAP = {}; S.ZONES.forEach((z) => (ZMAP[z.id] = z)); S.ZMAP = ZMAP;
  const STMAP = {}; S.STATIONS.forEach((s) => (STMAP[s.id] = s)); S.STMAP = STMAP;

  S.pointInPoly = function (p, x, y) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  S.zoneAt = function (x, y) {
    for (const z of S.ZONES) if (S.pointInPoly(z.poly, x, y)) return z;
    return null;
  };

  // ---------- Meta (prestige) ----------
  S.loadMeta = function () {
    try { S.meta = JSON.parse(localStorage.getItem('scc_meta')) || null; } catch (e) { S.meta = null; }
    const md = { coins: 0, perks: {}, prestiges: 0, lifetimeCoins: 0, best: { day: 0, xp: 0, handled: 0 }, profile: null, camp: { stars: {} } };
    if (!S.meta || typeof S.meta !== 'object') S.meta = md; else fillDefaults(S.meta, md);
    // CAD is automatic for everyone now: refund the old Legacy CAD License perk
    if (S.meta.perks && S.meta.perks.legacycad) { delete S.meta.perks.legacycad; S.meta.coins += 8; try { localStorage.setItem('scc_meta', JSON.stringify(S.meta)); } catch (e) {} }
  };
  S.saveMeta = function () { try { localStorage.setItem('scc_meta', JSON.stringify(S.meta)); } catch (e) { console.warn('SCC meta save failed', e); } };
  S.perk = (id) => (S.meta && S.meta.perks[id]) || 0;
  S.up = (id) => (S.st && S.st.upgrades[id]) || 0;

  // ---------- Log / events ----------
  S.fmtClock = function (m) {
    m = Math.floor(m) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  S.log = function (who, msg, cls) {
    const st = S.st;
    st.log.push({ t: S.fmtClock(st.clock), who, msg, cls: cls || '' });
    const u = st.units && st.units.find((x) => x.cs === who);
    if (u) { u.last = msg; u.lastT = st.clock; }
    S.tx = { who, t: performance.now() };
    if (who !== '911') S.emit('tx', who);
    if (st.log.length > 120) st.log.shift();
    S.logDirty = true;
  };
  const track = (k, n, mx) => { if (S.track) S.track(k, n, mx); };
  S.events = [];
  S.emit = function (type, data) { S.events.push({ type, data }); };

  // ---------- New game ----------
  S.SAVE_VERSION = 3;
  S.defaultState = function () {
    return {
      version: S.SAVE_VERSION,
      money: 6000 + 5000 * S.perk('seed'),
      trust: Math.min(100, 60 + 10 * S.perk('goodwill')),
      xp: 0, rank: 0, clock: 7 * 60, day: 1,
      zones: { davis: true }, stations: { davis: true, nmtc: true },
      units: [], calls: [], nid: 1, csCount: {},
      upgrades: {}, cup: {}, sgts: {}, auto: { level: 3, on: true }, crime: {}, wave: null, waveT: 600,
      stats: { handled: 0, failed: 0, expired: 0, earned: 0, streak: 0, bestStreak: 0, stops: 0, arrests: 0, warrants: 0, patrolIncome: 0 }, patrolOn: true,
      day0: null, log: [], spawnT: 4, majorT: rnd(900, 1400), eventT: rnd(400, 700),
      wx: { id: 'clear', t: 240 }, buffs: { directive: 0 },
      tut: 0, over: false, hourAcc: 0, lastIncome: 0, lastPayroll: 0,
      mode: 'sandbox', level: 0, morale: 60, decT: 60, decision: null, decisions: 0, quipT: 420,
    };
  };
  S.newGame = function () {
    const st = S.defaultState();
    S.st = st;
    S.resetDayStats();
    S.addPlayer('davis');
    const n = 2 + S.perk('legacy');
    for (let i = 0; i < n; i++) S.addUnit('patrol', 'davis', true);
    S.log('SCC', 'Watch begins. All Davis Station units 10-8. 10-2 on all channels — welcome to the Sheriff\'s Communications Center. Sheriff Grant Mendez is counting on you.', 'sys');
    return st;
  };
  // Campaign: one Assignment per area. Money, rank and units start fresh each time.
  S.newCampaign = function (i) {
    const L = S.LEVELS[i], st = S.defaultState();
    st.mode = 'campaign'; st.level = i;
    st.zones = { [L.zone]: true };
    st.stations = { [L.station]: true };
    if (L.zone === 'davis') st.stations.nmtc = true;
    st.money = L.money + 5000 * S.perk('seed');
    st.rank = L.rank; st.xp = S.RANKS[L.rank].xp;
    st.crime = { [L.zone]: (S.CRIME0[L.zone] || 35) + L.crime };
    if (i > 0) st.tut = 9;
    S.st = st;
    S.resetDayStats();
    S.addPlayer(L.station);
    for (let k = 0; k < L.units + S.perk('legacy'); k++) S.addUnit('patrol', L.station, true);
    S.log('SCC', `Assignment ${L.id}: ${L.name}. ${STMAP[L.station].name} is yours for ${L.days} days. Sheriff Grant Mendez is counting on you.`, 'sys');
    return st;
  };
  S.level = () => (S.st && S.st.mode === 'campaign' ? S.LEVELS[S.st.level] : null);
  // live star check for the current Assignment
  S.levelProgress = function () {
    const L = S.level(); if (!L) return null;
    const st = S.st, s = st.stats, tot = s.handled + s.failed + s.expired;
    const fail = tot ? (s.failed + s.expired) / tot : 0, crime = S.crimeOf(L.zone);
    return { L, fail, crime, trust: st.trust, tot, s2: st.trust >= L.goals.trust, s3: fail <= L.goals.fail && crime <= L.goals.crime && tot >= 5 };
  };
  // the player's own deputy
  S.addPlayer = function (sid) {
    const p = S.meta && S.meta.profile;
    if (!p || !STMAP[sid]) return null;
    const type = S.playerType();
    const u = S.addUnit(type, type === 'seb' && S.st.stations.nmtc ? 'nmtc' : sid, true);
    u.player = true; u.home = sid; delete u.name; delete u.team; S.playerLabel(u);
    return u;
  };
  S.playerType = () => { const a = S.meta && S.meta.profile && S.meta.profile.assign; return S.ASSIGNMENTS.some((x) => x.id === a) ? a : 'patrol'; };
  S.assignName = (id) => (S.ASSIGNMENTS.find((x) => x.id === id) || S.ASSIGNMENTS[0]).name;
  S.playerLabel = function (u) {
    const p = S.meta && S.meta.profile;
    u.long = `Deputy ${p ? p.name : ''} · ${u.cs} (you)`;
  };
  // move your deputy to a new assignment mid-watch (only while free)
  S.reassignPlayer = function () {
    const u = S.playerUnit(), type = S.playerType();
    if (!u) return true;
    if (u.type === type) { S.playerLabel(u); return true; }
    if (!S.isAvail(u) && !(TYPES[u.type].standby && u.state !== 'enroute' && u.state !== 'onscene')) return false;
    if (!u.home || !STMAP[u.home] || !S.st.stations[u.home]) u.home = Object.keys(S.st.stations).find((k) => STMAP[k] && !STMAP[k].team) || u.st;
    u.type = type; delete u.certs;
    u.st = type === 'seb' && S.st.stations.nmtc ? 'nmtc' : u.home;
    if (u.state === 'stop') u.act = null;
    u.state = 'returning'; u.call = null; u.route = null; u.pt = null;
    u.cs = '?' + u.id; [u.cs] = nextCallsign(type, u.st); S.playerLabel(u);
    S.log(u.cs, `${u.long.replace(' (you)', '')} reassigned to ${S.assignName(type)}. 10-8.`, 'sys');
    S.emit('buy');
    return true;
  };
  S.playerUnit = () => (S.st ? S.st.units.find((u) => u.player) : null);
  S.resetDayStats = function (s) {
    const st = s || S.st;
    st.day0 = { handled: 0, failed: 0, expired: 0, income: 0, payroll: 0, rewards: 0, patrol: 0, stops: 0, arrests: 0, trust: st.trust };
  };

  // ---------- Saves ----------
  // Saves are forward-compatible: on load, anything the current build doesn't know is dropped,
  // anything new is filled in from defaults, and transient data (routes) is rebuilt.
  const SAVE_KEY = 'scc_save', BAK_KEY = 'scc_save_bak';
  const TRANSIENT = new Set(['route', 'ri', '_pv', 'pt']);
  S.save = function () {
    if (!S.st || S.st.over) return false;
    try {
      const json = JSON.stringify(S.st, (k, v) => (TRANSIENT.has(k) ? undefined : v));
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) { try { JSON.parse(prev); localStorage.setItem(BAK_KEY, prev); } catch (e) { /* keep the last good backup */ } }
      localStorage.setItem(SAVE_KEY, json);
      return true;
    } catch (e) { console.warn('SCC save failed', e); return false; }
  };
  function fillDefaults(obj, def) {
    for (const k in def) {
      if (obj[k] === undefined || obj[k] === null && def[k] !== null) obj[k] = def[k];
      else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) fillDefaults(obj[k], def[k]);
    }
    return obj;
  }
  S.migrate = function (st) {
    if (!st || typeof st !== 'object' || !(st.version >= 2)) return null;
    // v2 -> v3: one sergeant per area, patrol enforcement
    if (!st.sgts) { st.sgts = {}; if (st.sgt) st.sgts.davis = st.sgt; }
    delete st.sgt;
    fillDefaults(st, S.defaultState());
    if (!st.day0) S.resetDayStats.call(null, st);
    fillDefaults(st.day0, { handled: 0, failed: 0, expired: 0, income: 0, payroll: 0, rewards: 0, patrol: 0, stops: 0, arrests: 0, trust: st.trust });
    // drop ids the current build doesn't know
    for (const z in st.zones) if (!S.ZMAP[z]) delete st.zones[z];
    if (st.mode !== 'campaign' || !S.LEVELS[st.level]) { st.mode = 'sandbox'; st.zones.davis = true; }
    for (const s in st.stations) if (!STMAP[s]) delete st.stations[s];
    if (st.mode === 'sandbox') st.stations.davis = true;
    if (st.zones.davis) st.stations.nmtc = true; else delete st.stations.nmtc;
    const home = Object.keys(st.stations).find((k) => STMAP[k] && !STMAP[k].team) || 'davis';
    for (const z in st.sgts) if (!st.zones[z] || !S.SERGEANTS.some((x) => x.id === st.sgts[z])) delete st.sgts[z];
    st.calls = (st.calls || []).filter((c) => c && CALLMAP[c.t]);
    const callIds = new Set(st.calls.map((c) => c.id));
    const STATES = ['avail', 'patrol', 'stop', 'backup', 'transport', 'break', 'enroute', 'onscene', 'returning', 'oos', 'down'];
    st.units = (st.units || []).filter((u) => u && TYPES[u.type]);
    for (const u of st.units) if (S.CERTS[u.type]) { u.certs = [u.type]; u.type = S.CERTS[u.type].base; }
    for (const u of st.units) {
      if (!STMAP[u.st] || !st.stations[u.st]) u.st = home;
      if (TYPES[u.type].team === 'seb' && st.stations.nmtc && u.st !== 'nmtc') { u.st = 'nmtc'; if (u.state === 'avail') { u.x = STMAP.nmtc.x; u.y = STMAP.nmtc.y; } }
      if (STMAP[u.st].team && TYPES[u.type].team !== STMAP[u.st].team) u.st = home;
      if (!isFinite(u.x) || !isFinite(u.y)) { u.x = STMAP[u.st].x; u.y = STMAP[u.st].y; }
      if (!STATES.includes(u.state)) u.state = 'returning';
      if ((u.state === 'enroute' || u.state === 'onscene') && !callIds.has(u.call)) { u.state = 'returning'; u.call = null; }
      if (u.state === 'stop' && !u.act) u.state = 'patrol';
      u.route = null; u.pt = null;
    }
    // units that fell back to a generic callsign (e.g. "sup9") get a proper one
    for (const u of st.units) if (/^[a-z]+\d+$/.test(u.cs)) { u.cs = '?' + u.id; [u.cs, u.long] = nextCallsign(u.type, u.st); }
    // your deputy used to carry a badge number as callsign: give the car a real one (once)
    for (const u of st.units) if (u.player && !u.home) { u.home = STMAP[u.st] && !STMAP[u.st].team ? u.st : home; u.cs = '?' + u.id; [u.cs] = nextCallsign(u.type, u.st); S.playerLabel(u); }
    for (const c of st.calls) if (c.units) c.units = c.units.filter((id) => st.units.some((u) => u.id === id));
    if (!st.units.length) S.addUnit.call(null, 'patrol', 'davis', true);
    st.nid = Math.max(st.nid || 1, ...st.units.map((u) => u.id + 1), ...st.calls.map((c) => c.id + 1));
    st.version = S.SAVE_VERSION;
    return st;
  };
  function readSave(key) {
    try {
      const st = JSON.parse(localStorage.getItem(key));
      if (!st || st.over) return null;
      const prev = S.st; S.st = st;
      const ok = S.migrate(st);
      S.st = prev;
      return ok;
    } catch (e) { console.warn('SCC save unreadable', key, e); return null; }
  }
  S.load = function () {
    const st = readSave(SAVE_KEY) || readSave(BAK_KEY);
    if (!st) return false;
    S.st = st;
    for (const u of st.units) if (!u.name) S.rename(u, crewKey(u));
    for (const u of st.units) if (u.partner && !u.name2 && !u.player) S.namePartner(u);
    S.dedupeNames();
    if (S.meta && S.meta.profile && !st.units.some((u) => u.player)) {
      const sid = Object.keys(st.stations).find((k) => STMAP[k] && !STMAP[k].team);
      if (sid) S.addPlayer(sid);
    }
    return true;
  };
  S.hasSave = function () {
    const ok = (k) => { try { const st = JSON.parse(localStorage.getItem(k)); return !!(st && st.version >= 2 && !st.over); } catch (e) { return false; } };
    return ok(SAVE_KEY) || ok(BAK_KEY);
  };
  S.clearSave = function () { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(BAK_KEY); };

  // ---------- Units ----------
  // Callsigns. City = Davis, West and Central/East LS. County = Vinewood Hills/Chumash (north city), Senora, Paleto.
  const CITY = { davis: 1, vespucci: 1, vinewood: 1 };
  S.region = (sid) => (CITY[STMAP[sid].zone] ? 'city' : 'county');
  function seq(type, region, i) {
    if (type === 'patrol') {
      const bases = region === 'city' ? [282, 283, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294] : [111, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123];
      const suf = region === 'city' ? ['', 'B', 'E'] : ['', 'A', 'D'];
      return String(bases[Math.floor(i / 3) % bases.length]) + suf[i % 3] + (i >= bases.length * 3 ? '-' + Math.floor(i / (bases.length * 3)) : '');
    }
    const n = i + 1;
    switch (type) {
      case 'det': return 'D' + n;
      case 'seb': return (region === 'city' ? '240W' : '110W') + n;
      case 'sup': return (region === 'city' ? ['280S', '281S', '284S', '286S'] : ['110S', '112S', '114S', '116S'])[i % 4] + (i >= 4 ? '-' + Math.floor(i / 4) : '');
      case 'motor': return (region === 'city' ? '28M' : '11M') + n;
      case 'k9': return (region === 'city' ? '28K' : '11K') + n;
      case 'met': return 'MET' + n;
      case 'air': return 'AIR' + (20 + n);
      case 'spt': return (region === 'city' ? '240S' : '110SP') + n;
      case 'sar': return 'SAR' + n;
      case 'bomb': return 'AED' + n;
    }
    return type.toUpperCase() + n;
  }
  function nextCallsign(type, sid) {
    const region = S.region(sid);
    const used = new Set(S.st.units.map((u) => u.cs));
    for (let i = 0; i < 500; i++) { const cs = seq(type, region, i); if (!used.has(cs)) return [cs, cs]; }
    return [type + S.st.nid, type + S.st.nid];
  }
  // Field Sergeants: one per area (zone). Their perks apply to units based in that area.
  const SGT = (id) => S.SERGEANTS.find((x) => x.id === id) || null;
  S.sgtOf = (zone) => (S.st && S.st.sgts && S.st.sgts[zone] ? SGT(S.st.sgts[zone]) : null);
  S.sgtAt = (sid) => (sid && STMAP[sid] ? S.sgtOf(STMAP[sid].zone) : null);
  S.sgtList = () => Object.values((S.st && S.st.sgts) || {}).map(SGT).filter(Boolean);
  S.sgtZoneOf = (id) => Object.keys(S.st.sgts || {}).find((z) => S.st.sgts[z] === id) || null;
  S.sgtPending = () => Object.keys(S.st.zones).find((z) => !S.st.sgts[z] && S.SERGEANTS.some((g) => !S.sgtZoneOf(g.id))) || null;
  S.pickSergeant = function (id, zone) {
    const st = S.st;
    if (!st.zones[zone] || st.sgts[zone] || !SGT(id) || S.sgtZoneOf(id)) return false;
    st.sgts[zone] = id;
    const main = S.STATIONS.find((s) => s.zone === zone && s.main);
    const u = st.units.find((x) => x.type === 'sup' && x.st === main.id) || S.addUnit('sup', main.id, true);
    S.dedupeNames();
    S.log(u.cs, `${SGT(id).name} (${SGT(id).title}) 10-8, supervising ${S.ZMAP[zone].name}.`, 'good');
    return true;
  };
  S.unitCost = function (type, sid) {
    const sg = S.sgtAt(sid);
    const disc = sg && sg.train && sg.train[type] ? sg.train[type] : 0;
    return Math.round(TYPES[type].cost * (1 - 0.08 * S.perk('pipeline')) * (1 - disc));
  };
  S.stationUnits = (sid) => S.st.units.filter((u) => u.st === sid);
  // units that use one of the station's slots (county-wide team members don't)
  S.isCountyTeam = (u) => !!TYPES[u.type].team;
  S.stationCount = (sid) => S.st.units.filter((u) => u.st === sid && !TYPES[u.type].team).length;
  // ---- Crime levels per area ----
  S.crimeOf = (z) => { const st = S.st; if (st.crime[z] === undefined) st.crime[z] = S.CRIME0[z] || 35; return st.crime[z]; };
  S.addCrime = (z, d) => { if (!z || !S.st.zones[z]) return; S.st.crime[z] = clamp(S.crimeOf(z) + d, 0, 100); };
  S.avgCrime = () => { const zs = Object.keys(S.st.zones); return zs.reduce((a, z) => a + S.crimeOf(z), 0) / Math.max(1, zs.length); };
  S.crimeLabel = (v) => (v >= 75 ? 'Out of control' : v >= 55 ? 'High' : v >= 35 ? 'Moderate' : v >= 15 ? 'Low' : 'Quiet');
  S.capsOf = (u) => (u.certs && u.certs.length ? TYPES[u.type].caps.concat(u.certs) : TYPES[u.type].caps);
  S.hasCert = (u, c) => !!(u.certs && u.certs.includes(c));
  S.typeCount = (sid, type) => S.st.units.filter((u) => u.st === sid && !u.player && (u.type === type || S.hasCert(u, type))).length;
  // patrol certifications are trained at a station; SEB ones anywhere on the county team
  S.certCandidates = (sid, cert) => {
    const base = (S.CERTS[cert || 'k9'] || {}).base || 'patrol';
    return S.st.units.filter((u) => u.type === base && !u.player && (TYPES[base].team || u.st === sid) && !(u.certs && u.certs.length) && (S.isAvail(u) || (TYPES[base].standby && u.state !== 'down' && u.state !== 'enroute' && u.state !== 'onscene')));
  };
  S.certify = function (uid, cert) {
    const st = S.st, u = S.unitById(uid), C = S.CERTS[cert], t = TYPES[cert];
    if (!u || !C || u.type !== C.base || (u.certs && u.certs.length) || !S.certCandidates(u.st, cert).includes(u)) return false;
    const cost = S.unitCost(cert, u.st);
    if (st.rank < t.rank || st.money < cost || S.typeFull(u.st, cert)) return false;
    st.money -= cost;
    u.certs = [cert];
    u.value = (u.value || 0) + cost;
    if (u.state === 'stop') { u.state = 'patrol'; u.act = null; }
    u.state = 'oos'; u.oos = 6; u.call = null;
    if (cert !== 'bomb') S.rename(u, cert); // a K-9, MET or SAR car gets that team's deputy
    S.log(u.cs, `${u.cs} completed ${C.name} certification. Back on patrol with the new skills.`, 'good');
    S.emit('buy');
    return true;
  };
  S.typeCap = (type) => S.STATION_CAPS[type] || Infinity;
  S.certCount = (cert) => S.st.units.filter((u) => S.hasCert(u, cert)).length;
  S.typeFull = (sid, type) => {
    const C = S.CERTS[type];
    if (C && C.max) return S.certCount(type) >= C.max; // county-wide certification limit (AED)
    return !TYPES[type].team && S.typeCount(sid, type) >= S.typeCap(type);
  };
  S.teamOf = (type) => TYPES[type] && TYPES[type].team;
  S.teamCount = (team) => S.st.units.filter((u) => TYPES[u.type].team === team).length;
  S.teamFull = (type) => { const tm = S.teamOf(type); return !!tm && TYPES[TYPES[type].from] && TYPES[TYPES[type].from].team !== tm && S.teamCount(tm) >= S.TEAMS[tm].max; };
  // Real names from the LSSD roster snapshot (js/roster.js), picked at random by assignment.
  const ROSTER_FOR = { patrol: ['patrol', 'reserve'], motor: ['traffic'], det: ['det', 'cit'], spt: ['spt', 'cit'], seb: ['sebRed', 'sebBlue'], bomb: ['sebRed', 'sebBlue'],
    air: ['air'], k9: ['k9', 'tk9'], met: ['met'], sar: ['sar'] };
  S.nameFor = function (key, except) {
    const R = S.ROSTER; if (!R || !ROSTER_FOR[key]) return null;
    const used = S.usedNames(except);
    let groups = ROSTER_FOR[key];
    if (key === 'seb' || key === 'bomb') groups = [pick(groups)]; // Red or Blue team, at random
    for (const gk of groups) {
      const free = (R[gk] || []).filter((n) => !used.has(S.personKey(n)));
      if (free.length) return { name: pick(free), team: gk === 'sebRed' ? 'Red Team' : gk === 'sebBlue' ? 'Blue Team' : null };
    }
    // every roster name in these groups is taken: borrow any free name from the whole roster
    const any = Object.values(R).flat().filter((n) => !used.has(S.personKey(n)));
    return any.length ? { name: pick(any), team: null } : null;
  };
  // one person, one car: names match without the rank title ("Sgt. Samuel Roberts" = "Dep. Samuel Roberts")
  S.personKey = (n) => String(n || '').replace(/^[A-Za-z]+\.\s+/, '').trim().toLowerCase();
  S.usedNames = function (except) {
    const used = new Set();
    for (const x of S.st.units) if (x !== except) { if (x.name) used.add(S.personKey(x.name)); if (x.name2) used.add(S.personKey(x.name2)); }
    for (const g of S.sgtList()) used.add(S.personKey(g.name)); // your Field Sergeants are in the supervisor cars
    if (S.meta && S.meta.profile) used.add(S.personKey(S.meta.profile.name));
    return used;
  };
  // give a new name to anyone who appears in two places (older saves, a sergeant picked later)
  S.dedupeNames = function () {
    const seen = new Set(S.sgtList().map((g) => S.personKey(g.name)));
    if (S.meta && S.meta.profile) seen.add(S.personKey(S.meta.profile.name));
    for (const u of S.st.units) {
      if (u.player || TYPES[u.type].supervisor) continue;
      if (u.name && seen.has(S.personKey(u.name))) { delete u.name; S.rename(u, crewKey(u)); }
      if (u.name) seen.add(S.personKey(u.name));
      if (u.name2 && seen.has(S.personKey(u.name2))) { delete u.name2; S.namePartner(u); }
      if (u.name2) seen.add(S.personKey(u.name2));
    }
  };
  // the deputies in a car, for the units panel
  S.deputiesOf = function (u) {
    if (u.player) return [S.meta && S.meta.profile ? 'Dep. ' + S.meta.profile.name : 'You'];
    if (TYPES[u.type].supervisor) { const g = S.sgtAt(u.st); return g ? [g.name] : []; }
    return [u.name, u.partner ? u.name2 : null].filter(Boolean);
  };
  const crewKey = (u) => (u.certs && u.certs[0] && u.certs[0] !== 'bomb' ? u.certs[0] : u.type);
  S.namePartner = function (u) { const r = S.nameFor(crewKey(u)); if (r) u.name2 = r.name; };
  S.rename = function (u, key) {
    if (!u || u.player || TYPES[u.type].supervisor) return;
    const r = S.nameFor(key || u.type, u);
    if (r) { u.name = r.name; u.team = r.team || undefined; }
  };
  S.addUnit = function (type, sid, free) {
    const st = S.st, s = STMAP[sid];
    const [cs, long] = nextCallsign(type, sid);
    const u = { id: st.nid++, type, st: sid, cs, long, x: s.x + rnd(-4, 4), y: s.y + rnd(-4, 4), state: 'avail', call: null, oos: 0, value: free ? 0 : S.unitCost(type, sid) };
    st.units.push(u);
    S.rename(u);
    return u;
  };
  S.buyUnit = function (type, sid) {
    const st = S.st, t = TYPES[type];
    if (t.from) return false;
    const cost = S.unitCost(type, sid);
    if (st.rank < t.rank || st.money < cost || !st.stations[sid] || STMAP[sid].team) return false;
    if (S.typeFull(sid, type)) return false;
    st.money -= cost;
    const u = S.addUnit(type, sid);
    S.log(u.cs, `${t.name} assigned to ${STMAP[sid].name}. 10-8.`, 'sys');
    S.emit('buy');
    return true;
  };
  // Promote (retrain) a unit into a specialist class: the source unit becomes the new unit.
  S.promoteCandidates = function (type, sid) {
    const from = TYPES[type].from;
    // county-team members (e.g. SEB -> bomb tech) can be trained wherever they're based
    // uncertified deputies go first, so certified K-9 / MET / SAR cars stay on patrol
    return S.st.units.filter((u) => u.type === from && !u.player && (TYPES[from].team || u.st === sid) && S.isAvail(u))
      .sort((a, b) => ((a.certs && a.certs.length) ? 1 : 0) - ((b.certs && b.certs.length) ? 1 : 0));
  };
  S.promote = function (uid, type) {
    const st = S.st, t = TYPES[type];
    const u = S.unitById(uid);
    const cost = u ? S.unitCost(type, u.st) : Infinity;
    if (S.CERTS[type]) return false;
    if (!u || !t.from || u.type !== t.from || !S.isAvail(u) || st.rank < t.rank || st.money < cost || S.teamFull(type) || S.typeFull(u.st, type)) return false;
    st.money -= cost;
    const old = u.cs;
    // a certification belongs to patrol work: hand it to another patrol deputy at the station
    if (u.certs && u.certs.length && u.type === 'patrol') {
      const heir = st.units.find((x) => x !== u && !x.player && x.type === 'patrol' && x.st === u.st && !(x.certs && x.certs.length) && x.state !== 'down');
      if (heir) { heir.certs = u.certs; S.rename(heir, u.certs[0]); S.log(heir.cs, `${heir.cs} takes over the ${u.certs.map((c) => S.CERTS[c].name).join(', ')} certification from ${old}.`, 'sys'); }
      else S.log('SCC', `${old}'s ${u.certs.map((c) => S.CERTS[c].name).join(', ')} certification lapses: no other patrol deputy at ${STMAP[u.st].name} to take it over.`, 'warn');
      u.certs = [];
    }
    u.type = type;
    S.rename(u, type);
    if (u.state === 'stop') { u.state = 'patrol'; u.act = null; }
    const fromSt = u.st;
    if (type === 'air' && st.stations.lsia) u.st = 'lsia'; // Aero flies out of the LSIA hangar when you own it
    if (t.team === 'seb' && st.stations.nmtc) u.st = 'nmtc'; // SEB is staged at the Nelson Moler Training Center
    [u.cs, u.long] = nextCallsign(type, u.st);
    u.value = (u.value || 0) + cost;
    if (t.team && !TYPES[t.from].team) S.log('SCC', `${S.TEAMS[t.team].name} now ${S.teamCount(t.team)}/${S.TEAMS[t.team].max}. A slot opened up at ${STMAP[fromSt].name}.`, 'sys');
    u.state = 'oos'; u.oos = 8; u.call = null; // short training/upfit period
    S.log(u.cs, `${old} completed ${t.name} training — now ${u.long}.`, 'good');
    S.emit('buy');
    return true;
  };
  S.buyClassUp = function (type, id) {
    const st = S.st, up = S.CLASS_UP[type].find((x) => x.id === id);
    if (!up || st.cup[id] || st.rank < up.rank || st.money < up.cost) return false;
    st.money -= up.cost;
    st.cup[id] = true;
    S.log('SCC', `${TYPES[type].name}: ${up.name} issued department-wide.`, 'good');
    S.emit('buy');
    return true;
  };
  S.classFx = function (type, sid) {
    const fx = { succ: 0, spd: 0, scene: 0, safe: 0, run: 0, goa: 0, armed: 0, pursuit: 0, trust: 0 };
    for (const up of S.CLASS_UP[type] || []) if (S.st.cup[up.id]) for (const k in up.fx) fx[k] += up.fx[k];
    const sg = S.sgtAt(sid);
    if (sg) {
      if (sg.fx[type]) for (const k in sg.fx[type]) fx[k] += sg.fx[type][k];
      if (sg.fx.all) for (const k in sg.fx.all) fx[k] += sg.fx.all[k];
    }
    return fx;
  };
  // combined effect of the classes present on scene
  S.teamFx = function (units) {
    const seen = new Set();
    let neg = 0;
    const out = { succ: 0, scene: 0, safe: 0, run: 0, goa: 0, armed: 0, pursuit: 0, trust: 0 };
    const tired = units.filter((u) => (u.fat || 0) >= 70).length;
    if (units.length) out.succ -= 0.06 * (tired / units.length);
    const pairs = units.filter((u) => u.partner).length;
    out.succ += Math.min(0.08, 0.035 * pairs); out.safe += Math.min(0.5, 0.2 * pairs); out.run += Math.min(0.08, 0.03 * pairs); out.armed += Math.min(0.06, 0.025 * pairs);
    for (const u of units) {
      const key = u.type + '@' + (STMAP[u.st] ? STMAP[u.st].zone : '');
      if (seen.has(key)) continue;
      seen.add(key);
      for (const c of u.certs || []) {
        const ck = c + '@' + (STMAP[u.st] ? STMAP[u.st].zone : '');
        if (seen.has(ck)) continue;
        seen.add(ck);
        const f = S.classFx(c, u.st);
        out.succ += f.succ; out.run += f.run; out.goa += f.goa; out.armed += f.armed; out.pursuit += f.pursuit;
        out.scene = Math.max(out.scene, f.scene); neg = Math.min(neg, f.scene); out.safe = Math.max(out.safe, f.safe); out.trust = Math.max(out.trust, f.trust);
      }
      const f = S.classFx(u.type, u.st);
      out.succ += f.succ; out.run += f.run; out.goa += f.goa; out.armed += f.armed; out.pursuit += f.pursuit;
      out.scene = Math.max(out.scene, f.scene); neg = Math.min(neg, f.scene); out.safe = Math.max(out.safe, f.safe); out.trust = Math.max(out.trust, f.trust);
    }
    out.scene += neg;
    return out;
  };
  S.sellUnit = function (uid) {
    const st = S.st;
    const u = st.units.find((x) => x.id === uid);
    if (!u || u.player || TYPES[u.type].supervisor || !S.isAvail(u)) return false;
    if (st.units.length <= 1) return false;
    st.units = st.units.filter((x) => x !== u);
    st.money += Math.round((u.value || 0) * 0.4);
    S.log(u.cs, '10-7, unit decommissioned.', 'sys');
    return true;
  };
  S.buyZone = function (zid) {
    const st = S.st, z = ZMAP[zid];
    if (st.mode === 'campaign' || st.zones[zid] || st.rank < z.rank || st.money < z.cost) return false;
    st.money -= z.cost;
    st.zones[zid] = true;
    const main = S.STATIONS.find((s) => s.zone === zid && s.main);
    st.stations[main.id] = true;
    S.addUnit('patrol', main.id, true);
    S.log('SCC', `Contract signed: LSSD now patrols ${z.name}. ${main.name} is online with one free unit.`, 'good');
    S.emit('zone', zid);
    return true;
  };
  S.buyStation = function (sid) {
    const st = S.st, s = STMAP[sid];
    if (st.stations[sid] || !st.zones[s.zone] || st.rank < s.rank || st.money < s.cost) return false;
    st.money -= s.cost;
    st.stations[sid] = true;
    S.log('SCC', `${s.name} is now operational.`, 'good');
    S.emit('buy');
    return true;
  };
  S.buyUpgrade = function (id) {
    const st = S.st, up = S.UPGRADES.concat(S.PATROL_UPS).find((u) => u.id === id);
    const lvl = S.up(id);
    if (lvl >= up.costs.length || st.rank < up.rank[lvl] || st.money < up.costs[lvl]) return false;
    st.money -= up.costs[lvl];
    st.upgrades[id] = lvl + 1;
    S.log('SCC', `${up.name} — level ${lvl + 1} installed.`, 'good');
    S.emit('buy');
    return true;
  };

  S.unitSpeed = function (u, tx, ty) {
    const t = TYPES[u.type];
    let sp = t.speed * (t.caps.includes('air') ? 1 : 1.15) * (1 + 0.1 * S.up('driving') + S.classFx(u.type, u.st).spd);
    if (t.offroad) { const z = S.zoneAt(tx, ty); if (z && z.rural) sp *= t.offroad; }
    if (u.call) { const c = S.getCall(u.call); if (c && !S.isCode3(c)) sp *= 0.85; } // Code 2: no lights & siren
    if (S.st && S.st.wx) sp *= t.caps.includes('air') ? S.wxf('air') : S.wxf('ground');
    if ((u.fat || 0) >= 70) sp *= 0.92;
    return sp;
  };
  const flies = (u) => S.capsOf(u).includes('air');
  S.eta = function (u, x, y) {
    const sp = S.unitSpeed(u, x, y);
    if (flies(u) || !S.roads.nodes) return dist(u.x, u.y, x, y) / sp;
    return S.roads.cost(u.x, u.y, x, y) / sp;
  };
  // move a unit toward (tx,ty) along the road network; returns true on arrival
  function drive(u, tx, ty, sp, dt) {
    if (flies(u) || !S.roads.nodes) {
      const d = dist(u.x, u.y, tx, ty), step = sp * dt;
      if (d <= Math.max(step, 2)) { u.x = tx; u.y = ty; return true; }
      u.hd = Math.atan2(ty - u.y, tx - u.x);
      u.x += ((tx - u.x) / d) * step; u.y += ((ty - u.y) / d) * step;
      return false;
    }
    let r = u.route;
    if (!r || dist(r.pts[r.pts.length - 1][0], r.pts[r.pts.length - 1][1], tx, ty) > 14) { r = u.route = S.roads.route(u.x, u.y, tx, ty); u.ri = 0; }
    r.pts[r.pts.length - 1] = [tx, ty];
    let t = dt;
    while (t > 1e-6 && u.ri < r.pts.length - 1) {
      const [bx, by] = r.pts[u.ri + 1];
      const d = dist(u.x, u.y, bx, by), v = sp * r.f[u.ri] * S.traffic(r.k ? r.k[u.ri] : 0, u.state === 'enroute');
      if (d > 0.01) u.hd = Math.atan2(by - u.y, bx - u.x);
      if (d <= v * t) { u.x = bx; u.y = by; u.ri++; t -= d / v; }
      else { u.x += ((bx - u.x) / d) * v * t; u.y += ((by - u.y) / d) * v * t; t = 0; }
    }
    if (u.ri >= r.pts.length - 1) { u.route = null; return true; }
    return false;
  }
  S.drive = drive;
  // traffic by time of day. Units running Code 3 cut through congestion better.
  S.trafficLevel = function () {
    if (!S.st) return 0;
    const h = (S.st.clock % 1440) / 60;
    const am = h >= 6.5 && h < 9.5 ? 1 - Math.abs(h - 8) / 1.5 : 0, pm = h >= 15.5 && h < 19.5 ? 1 - Math.abs(h - 17.5) / 2 : 0;
    return Math.max(0, Math.min(1, Math.max(am, pm) * 1.2));
  };
  S.traffic = function (k, code3) {
    const lv = S.trafficLevel(), night = S.isNight();
    if (k === 2) return (night ? 1.08 : 1) * (1 - lv * (code3 ? 0.3 : 0.5));
    if (k === 0) return 1 - lv * (code3 ? 0.1 : 0.2);
    return 1;
  };
  S.canSend = function (u, call) {
    if (!S.UNIT_TYPES[u.type].standby) return true;
    return !!(call.req.seb || call.bonus.includes('seb') || (S.hasCert(u, 'bomb') && (call.req.bomb || call.bonus.includes('bomb'))));
  };
  S.isAvail = (u) => u.state === 'avail' || u.state === 'returning' || u.state === 'patrol' || u.state === 'stop' || u.state === 'backup';
  S.getCall = (id) => S.st.calls.find((c) => c.id === id);
  S.unitById = (id) => S.st.units.find((u) => u.id === id);

  // ---------- Calls ----------
  S.holdMult = () => (1 + 0.15 * S.up('e911')) * (1 + 0.1 * S.perk('calltaker'));
  S.callRate = function () {
    const st = S.st;
    const z = Object.keys(st.zones).length;
    const h = Math.floor(st.clock / 60) % 24;
    const tod = h >= 21 || h < 2 ? 1.3 : h >= 2 && h < 6 ? 0.75 : h >= 16 ? 1.1 : 1.0;
    const daily = 1 + Math.min(0.5, (st.day - 1) * 0.04);
    const pres = 1 + 0.08 * S.meta.prestiges;
    const crime = 0.75 + (S.avgCrime() / 100) * 0.6;
    return (S.level() ? S.level().rate : 1) * 0.55 * crime * S.wxf('rate') * (1 - 0.05 * S.up('proactive')) * (1 / 22) * (1 + 0.62 * (z - 1)) * (1 + 0.05 * st.rank) * tod * daily * pres;
  };
  S.wx = () => S.WEATHER.find((w) => w.id === (S.st.wx && S.st.wx.id)) || S.WEATHER[0];
  S.wxf = (k, d) => { const v = S.wx().fx[k]; return v === undefined ? (d === undefined ? 1 : d) : v; };
  function weatherTick(dt) {
    const st = S.st;
    st.wx.t -= dt;
    if (st.wx.t > 0) return;
    const cur = st.wx.id;
    // drift toward nice weather; bad spells don't chain too long
    const pool = S.WEATHER.filter((w) => w.id !== cur);
    let tot = pool.reduce((a, w) => a + w.w, 0), r = Math.random() * tot, next = pool[0];
    for (const w of pool) { r -= w.w; if (r <= 0) { next = w; break; } }
    st.wx = { id: next.id, t: rnd(180, 420) * (next.id === 'clear' || next.id === 'cloudy' ? 1.4 : 1) };
    if (next.id !== 'clear' && next.id !== 'cloudy') S.log('SCC', `NWS update: ${next.name}. ${next.desc}`, 'sys');
    else if (cur !== 'clear' && cur !== 'cloudy') S.log('SCC', `NWS update: ${next.name}. Conditions improving.`, 'sys');
    S.emit('weather', next);
  }
  S.isCode3 = (c) => (c.c3 === undefined ? c.pr < 3 : !!c.c3);
  S.setCode3 = function (id, on) { const c = S.getCall(id); if (c && c.state !== 'done') c.c3 = on; };
  // ---- Mutual aid: hand a pending call to LSPD / SAHP
  S.aidCost = (c) => [0, 1100, 600, 300][c.pr];
  S.aidAgency = (c) => (c.code === '902T' || c.code === '306' ? 'SAHP' : ZMAP[c.zone] && ZMAP[c.zone].rural ? 'SAHP' : 'LSPD');
  S.requestAid = function (id) {
    const st = S.st, c = S.getCall(id);
    if (!c || c.state !== 'pending' || c.major || c.units.length || st.money < S.aidCost(c)) return false;
    st.money -= S.aidCost(c);
    c.state = 'aid'; c.aidT = rnd(18, 30); c.agency = S.aidAgency(c);
    adjustTrust(-0.3);
    S.log('SCC', `${c.agency}, SCC — requesting mutual aid for a ${c.code} at ${c.loc}. ${c.agency} copies, 10-4.`, 'sys');
    S.emit('buy');
    return true;
  };
  S.isNight = function () { const h = Math.floor(S.st.clock / 60) % 24; return h >= 20 || h < 6; };

  function ownedPois() { const st = S.st; return S.POIS.filter((p) => st.zones[p[1]]); }

  let xcache = null;
  function spawnCall(forceType) {
    const st = S.st;
    const pois = ownedPois();
    let type = forceType;
    if (!type) {
      const rural = Object.keys(st.zones).some((z) => ZMAP[z].rural);
      const night = S.isNight();
      const pool = S.CALLS.filter((c) => c.w > 0 && c.rank <= st.rank && (!c.rural || rural) && pois.some((p) => p[4].some((t) => c.tags.includes(t))));
      const early = st.stats.handled + st.stats.failed + st.stats.expired + st.calls.length < 4;
      if (early) { const easy = pool.filter((c) => c.pr === 3 && Object.keys(c.req).join() === 'patrol'); pool.length = 0; pool.push(...easy); }
      let total = 0;
      const ws = pool.map((c) => { let w = c.w * (c.pr === 1 ? (0.85 + 0.05 * st.rank) * (0.6 + S.avgCrime() / 80) : 1); if (st.wave && WAVEMAP[st.wave.kind].calls.includes(c.id)) w *= 3; if (night && c.violent) w *= 1.4; if (c.violent) w *= S.wxf('violent'); if (c.code === '902T') w *= S.wxf('collisions'); total += w; return w; });
      let r = Math.random() * total;
      type = pool[pool.length - 1];
      for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { type = pool[i]; break; } }
    }
    const cand = pois.filter((p) => p[4].some((t) => type.tags.includes(t)));
    if (!cand.length) return null;
    // rougher areas (and areas in a crime wave) get more of the calls
    const zw = (p) => (0.4 + S.crimeOf(p[1]) / 50) * (st.wave && st.wave.zone === p[1] ? 2.5 : 1);
    let tw = cand.reduce((a, p) => a + zw(p), 0), rr = Math.random() * tw, poi = cand[cand.length - 1];
    for (const p of cand) { rr -= zw(p); if (rr <= 0) { poi = p; break; } }
    // street-type calls often come in from an intersection near the landmark
    if (S.roads.intersections && type.tags.some((t) => t === 'street' || t === 'res' || t === 'hwy') && Math.random() < 0.5) {
      if (!xcache) xcache = S.roads.intersections().map((q) => Object.assign(q, { zone: (S.zoneAt(q.x, q.y) || {}).id }));
      const near = xcache.filter((q) => q.zone === poi[1] && Math.hypot(q.x - poi[2], q.y - poi[3]) < 70);
      if (near.length) { const q = pick(near); return makeCall(type, q.x + rnd(-2, 2), q.y + rnd(-2, 2), q.name, poi[1]); }
    }
    return makeCall(type, poi[2] + rnd(-6, 6), poi[3] + rnd(-6, 6), poi[0], poi[1]);
  }

  function makeCall(type, x, y, loc, zone, extra) {
    const st = S.st;
    const hold = type.hold * S.holdMult();
    const c = {
      id: st.nid++, t: type.id, code: type.code, name: type.name, pr: type.pr, req: Object.assign({}, type.req), bonus: (type.bonus || []).slice(),
      x, y, loc, zone, hold, holdMax: hold, age: 0, state: 'pending', units: [], scene: 0,
      sceneMax: type.scene * (1 - 0.12 * S.up('reports')), desc: pick(type.descs).replace('{loc}', loc),
      backupDone: false, firstArrive: null, esc: 0, major: S.MAJORS.includes(type), moving: !!type.moving,
      hd: rnd(0, Math.PI * 2), escape: 80, stopped: false, trail: [], done: 0, result: null,
    };
    const dist0 = S.SUSPECTS[type.id];
    c.sus = null; c.susKnown = false;
    if (c.moving) { c.sus = 'run'; c.susKnown = true; }
    else if (dist0) {
      let r = Math.random();
      for (const k of ['on', 'run', 'goa']) { if (dist0[k]) { r -= dist0[k]; if (r <= 0) { c.sus = k; break; } } }
      if (!c.sus) c.sus = 'on';
    }
    Object.assign(c, extra || {});
    if (c.unitName) c.desc = c.desc.replace('{unit}', c.unitName);
    st.calls.push(c);
    const zn = ZMAP[zone] ? ZMAP[zone].name : '';
    const tag = c.pr === 1 ? 'Emergent' : c.pr === 2 ? 'Urgent' : 'Routine';
    S.log('911', `${c.code} — ${c.name}, ${loc} (${zn}). ${tag}.`, 'p' + c.pr + (c.major ? ' major' : ''));
    S.emit('newcall', c);
    return c;
  }
  S.spawnCall = spawnCall;

  // ---------- Evaluation ----------
  S.TEAMWORK = 0.045;
  S.crewSize = (c) => Object.values(c.req).reduce((a, b) => a + b, 0) + (c.pr === 1 ? 3 : c.pr === 2 ? 2 : 1);
  S.evaluate = function (call, units, opts) {
    const pool = units.map((u) => ({ u, caps: S.capsOf(u), used: false }));
    const caps = Object.keys(call.req).sort((a, b) => (a === 'patrol') - (b === 'patrol'));
    const fill = {}, subs = [], missing = [];
    let factor = 1;
    for (const c of caps) {
      fill[c] = 0;
      for (let k = 0; k < call.req[c]; k++) {
        let best = null;
        for (const p of pool) if (!p.used && p.caps.includes(c) && (!best || p.caps.length < best.caps.length)) best = p;
        if (best) { best.used = true; fill[c]++; }
      }
    }
    for (const c of caps) {
      for (let k = fill[c]; k < call.req[c]; k++) {
        const opts = S.SUBS[c] || {};
        let best = null, bf = 0;
        for (const p of pool) {
          if (p.used) continue;
          for (const oc of p.caps) if (opts[oc] && opts[oc] > bf) { bf = opts[oc]; best = p; }
        }
        if (best) { best.used = true; factor *= bf; subs.push(c); }
        else { factor *= c === 'patrol' ? 0.6 : 0.35; missing.push(c); }
      }
    }
    const extras = pool.filter((p) => !p.used).length;
    const bonusHits = call.bonus.filter((b) => pool.some((p) => p.caps.includes(b)));
    const base = 0.74 + 0.04 * S.up('training') + 0.03 * S.perk('veteran');
    const has = (cap) => pool.some((p) => p.caps.includes(cap));
    let susAdj = 0;
    const sus = opts && opts.assume ? opts.assume : call.susKnown ? call.sus : null;
    if (call.sus && has('det') && !call.bonus.includes('det')) susAdj += 0.05; // detectives raise apprehension odds
    if (sus === 'run') {
      if (has('k9')) susAdj += 0.06;
      if (has('air')) susAdj += 0.04;
      if (!has('k9') && !has('air')) factor *= 0.78;
    } else if (sus === 'goa') {
      if (has('det')) susAdj += 0.05; else factor *= (S.SUSPECTS[call.t] && S.SUSPECTS[call.t].goa === 1) ? 0.93 : 0.74;
    }
    const tf = S.teamFx(units);
    const T = CALLMAP[call.t];
    susAdj += tf.succ;
    if (S.st.buffs && S.st.buffs.directive > 0) susAdj += 0.08;
    if (pool.some((p) => S.UNIT_TYPES[p.u.type].supervisor)) susAdj += 0.05; // supervisor on scene
    const sgs = new Set([S.sgtOf(call.zone)].concat(units.map((u) => S.sgtAt(u.st))).filter(Boolean));
    for (const sgF of sgs) {
      if (sgF.gang && (call.code === '125G' || call.code === '923')) susAdj += sgF.gang;
      if (sgF.homicide && (call.code === '201' || call.code === '203')) susAdj += sgF.homicide;
    }
    if (T && T.violent) susAdj += tf.armed;
    if (call.moving) susAdj += tf.pursuit;
    if (sus === 'run') susAdj += tf.run;
    if (sus === 'goa') susAdj += tf.goa;
    susAdj += ((S.st.morale ?? 60) - 60) * 0.001; // station morale: +-4%
    if (call.dec) susAdj += call.dec; // your deputy's call on scene
    // SEB riding together in one Bearcat: +2.5% per extra operator, a full crew of 4 adds another 2%
    const crews = {};
    for (const u of units) if (TYPES[u.type].team === 'seb') { const k = u.ride || u.id; crews[k] = (crews[k] || 0) + 1; }
    const crew = Math.max(0, ...Object.values(crews));
    if (crew >= 2) susAdj += 0.025 * (crew - 1) + (crew >= 4 ? 0.02 : 0);
    // teamwork: every extra unit on the call helps, up to four
    let chance = base * factor + 0.06 * bonusHits.length + S.TEAMWORK * Math.min(extras, 4) + susAdj;
    chance = clamp(chance, 0.03, 0.99);
    return { chance, fill, subs, missing, extras, bonusHits, complete: missing.length === 0 && subs.length === 0 };
  };

  // Pick best available units for a call (nearest by ETA)
  S.recommend = function (call, opts) {
    opts = opts || {};
    const st = S.st;
    const assigned = call.units.map(S.unitById).filter(Boolean);
    const avail = st.units.filter((u) => S.canSend(u, call)).filter((u) => S.isAvail(u) || (opts.divert && u.state === 'enroute' && S.getCall(u.call) && S.getCall(u.call).pr > call.pr));
    const chosen = [];
    const taken = new Set(assigned.map((u) => u.id));
    const need = {};
    // figure out what assigned units already cover
    const ev0 = S.evaluate(call, assigned);
    for (const c of Object.keys(call.req)) need[c] = call.req[c] - ev0.fill[c];
    // subs already used count toward needs
    ev0.subs.forEach((c) => need[c]--);
    const nearest = (pred) => {
      let best = null, be = Infinity;
      for (const u of avail) {
        if (taken.has(u.id) || !pred(u)) continue;
        const e = S.eta(u, call.x, call.y);
        if (e < be) { be = e; best = u; }
      }
      return best ? { u: best, eta: be } : null;
    };
    const caps = Object.keys(need).sort((a, b) => (a === 'patrol') - (b === 'patrol'));
    for (const c of caps) {
      for (let k = 0; k < need[c]; k++) {
        // prefer units whose only cap is c (don't waste a motor on patrol if a cruiser is close)
        let r = nearest((u) => S.capsOf(u).includes(c));
        if (!r) {
          const subs = S.SUBS[c] || {};
          r = nearest((u) => S.capsOf(u).some((x) => subs[x] >= 0.55));
        }
        if (r) { chosen.push(r.u); taken.add(r.u.id); }
      }
    }
    // the scene asked for a K-9 / Aero / Detective
    if (call.state === 'backup' && call.wait === 'assist') {
      const have = assigned.concat(chosen);
      if (!have.some((u) => call.want.some((w) => S.capsOf(u).includes(w)))) {
        let best = null;
        for (const w of call.want) { const r = nearest((u) => S.capsOf(u).includes(w)); if (r && (!best || r.eta < best.eta)) best = r; }
        if (best) { chosen.push(best.u); taken.add(best.u.id); }
      }
    }
    if (opts.bonus !== false) {
      const have = assigned.concat(chosen);
      for (const b of call.bonus) {
        if (have.some((u) => S.capsOf(u).includes(b))) continue;
        const r = nearest((u) => S.capsOf(u).includes(b));
        const lim = (opts.bonusEta || 35) * (b === 'det' ? 2.5 : 1); // detectives are worth a longer drive
        if (r && r.eta < lim) { chosen.push(r.u); taken.add(r.u.id); }
      }
    }
    // support: generalists (patrol, traffic, supervisors) to bring the call up to full strength
    if (opts.support && call.state !== 'backup') {
      const lim = call.pr === 1 ? 60 : call.pr === 2 ? 45 : 30;
      while (assigned.length + chosen.length < S.crewSize(call)) {
        const r = nearest((u) => S.capsOf(u).includes('patrol'));
        if (!r || r.eta > lim) break;
        chosen.push(r.u); taken.add(r.u.id);
      }
    }
    return chosen;
  };

  // ---------- Dispatch ----------
  // SEB operators ride out together: up to 4 in one Bearcat, with an AED tech aboard when one is free.
  S.BEARCAT = 4;
  function crewBearcat(call, names) {
    const st = S.st;
    const sebs = call.units.map(S.unitById).filter((u) => u && TYPES[u.type].team === 'seb' && u.state === 'enroute');
    const leader = sebs.find((u) => !u.ride);
    if (!leader) return;
    let crew = sebs.filter((u) => u.ride === leader.id);
    for (const u of sebs) if (u !== leader && !u.ride && crew.length < S.BEARCAT - 1 && dist(u.x, u.y, leader.x, leader.y) < 15) { u.ride = leader.id; crew.push(u); }
    const free = st.units.filter((u) => TYPES[u.type].team === 'seb' && S.isAvail(u) && !call.units.includes(u.id) && dist(u.x, u.y, leader.x, leader.y) < 15 && S.canSend(u, call));
    const hasAed = [leader].concat(crew).some((u) => S.hasCert(u, 'bomb'));
    free.sort((a, b) => (hasAed ? 0 : (S.hasCert(b, 'bomb') ? 1 : 0) - (S.hasCert(a, 'bomb') ? 1 : 0)));
    for (const u of free) {
      if (crew.length >= S.BEARCAT - 1) break;
      u.state = 'enroute'; u.call = call.id; u.route = null; u.pt = null; u.ride = leader.id;
      call.units.push(u.id); crew.push(u); names.push(u.cs);
    }
    if (crew.length) S.log(leader.cs, `Bearcat rolling with ${crew.length + 1} operators${crew.length + 1 >= S.BEARCAT ? ', full crew' : ''}${[leader].concat(crew).some((u) => S.hasCert(u, 'bomb')) ? ', AED aboard' : ''}.`, 'unit');
  }
  S.crewOf = (u) => (u ? S.st.units.filter((x) => x !== u && x.ride === u.id && x.call === u.call) : []);
  S.dispatch = function (callId, unitIds, auto) {
    const st = S.st, call = S.getCall(callId);
    if (!call || call.state === 'done') return 0;
    let n = 0;
    const names = [];
    for (const id of unitIds) {
      const u = S.unitById(id);
      if (!u || call.units.includes(u.id)) continue;
      if (!S.canSend(u, call)) { S.log(u.cs, '10-6, SEB holding on standby. Call does not meet tactical criteria.', 'warn'); continue; }
      if (u.state === 'enroute' && u.call !== callId) {
        const old = S.getCall(u.call);
        if (!old || old.pr <= call.pr) continue;
        old.units = old.units.filter((x) => x !== u.id);
        S.log(u.cs, `10-22 the ${old.code}, diverting to the ${call.code}.`, 'warn');
      } else if (!S.isAvail(u)) continue;
      if (u.state === 'stop') { S.log(u.cs, '10-22 the stop, releasing with a warning.', 'unit'); u.act = null; }
      if (u.state === 'backup') { S.log(u.cs, '10-22 the backup, responding to the call.', 'unit'); u.bk = null; u.bkOn = false; }
      u.state = 'enroute'; u.call = call.id; u.route = null; u.pt = null;
      call.units.push(u.id);
      names.push(u.cs);
      n++;
    }
    if (!n) return 0;
    crewBearcat(call, names);
    if (call.state === 'pending') call.state = 'active';
    const how = call.pr === 3 ? 'routine' : 'emergent, lights and siren';
    S.log(auto ? 'CAD' : 'SCC', `${names.join(', ')} — respond ${how} to a ${call.code}, ${call.name}, 10-20 ${call.loc}.`, auto ? 'auto' : 'disp');
    if (Math.random() < 0.05) {
      S.log(names[0], '10-1, you\'re breaking up. 10-9?', 'unit');
      S.log(auto ? 'CAD' : 'SCC', `${names[0]}, 10-9: ${call.code} at ${call.loc}.`, auto ? 'auto' : 'disp');
    }
    for (const nm of names) S.log(nm, pick(['10-4, en route.', '10-4.', '10-4, responding.']), 'unit');
    if (!auto) { st.stats.manual = (st.stats.manual || 0) + 1; }
    S.emit('dispatch', { auto, pr: call.pr });
    return n;
  };

  function adjustTrust(d) {
    if (d > 0 && S.st.trust > 80) d *= 0.45; // the last stretch of public approval is hard to earn
    const st = S.st;
    const c = S.up('community');
    if (d < 0 && st.day === 1) d *= 0.6; // rookie grace on the first day
    if (d > 0) d *= Math.max(0.25, 1.25 - st.trust / 100); // harder to stay at the top
    if (d < 0) d *= 1 + 0.08 * st.rank; // more scrutiny the higher you climb
    d = d > 0 ? d * (1 + 0.25 * c) : d * (1 - 0.15 * c);
    st.trust = clamp(st.trust + d, 0, 100);
  }
  S.adjustTrust = adjustTrust;

  // ---------- Your deputy: decisions on scene ----------
  const DECMAP = {}; for (const d of S.DECISIONS) DECMAP[d.id] = d;
  function playerArrived(u, c) {
    const st = S.st;
    if (st.decision || st.decT > 0 || c.state === 'done') return;
    const seen = st.decSeen || (st.decSeen = []);
    const fresh = (d) => !seen.includes(d.id);
    let pool = S.DECISIONS.filter((d) => d.calls && d.calls.includes(c.t) && fresh(d));
    if (!pool.length || Math.random() < 0.3) pool = S.DECISIONS.filter((d) => !d.calls && fresh(d));
    if (!pool.length) { seen.length = 0; pool = S.DECISIONS.filter((d) => !d.calls); }
    const d = pick(pool);
    seen.push(d.id); if (seen.length > 8) seen.shift();
    st.decision = { id: d.id, cid: c.id };
    st.decT = rnd(150, 240); // a few game hours between decisions
    S.emit('decision', d);
  }
  S.currentDecision = () => (S.st && S.st.decision ? DECMAP[S.st.decision.id] : null);
  S.decide = function (i) {
    const st = S.st, dcs = st.decision, d = dcs && DECMAP[dcs.id];
    if (!d || !d.choices[i]) return null;
    const ch = d.choices[i];
    const alt = ch.alt && Math.random() < ch.alt.p;
    const fx = alt ? ch.alt.fx : ch.fx, out = alt ? ch.alt.out : ch.out;
    const c = S.getCall(dcs.cid), me = S.playerUnit();
    if (fx.money) { st.money += fx.money; if (fx.money > 0) st.day0.rewards += fx.money; }
    if (fx.trust) st.trust = clamp(st.trust + fx.trust, 0, 100);
    if (fx.morale) st.morale = clamp((st.morale ?? 60) + fx.morale, 0, 100);
    if (fx.crime) S.addCrime(c ? c.zone : Object.keys(st.zones)[0], fx.crime);
    if (fx.succ && c && c.state !== 'done') c.dec = clamp((c.dec || 0) + fx.succ, -0.2, 0.3);
    if (fx.xp) gainXP(fx.xp);
    if (fx.hurt && me) {
      if (c) c.units = c.units.filter((x) => x !== me.id);
      me.state = 'oos'; me.oos = rnd(40, 70); me.call = null; me.route = null;
    }
    st.decision = null; st.decisions = (st.decisions || 0) + 1;
    const good = (fx.trust || 0) + (fx.morale || 0) / 2 + (fx.money || 0) / 300 >= 0;
    S.log(me ? me.cs : 'SCC', out, good ? 'good' : 'bad');
    return { out, fx, alt };
  };
  // morale drift, decision timer and sergeant radio chatter
  function lifeTick(dt) {
    const st = S.st;
    st.morale = clamp((st.morale ?? 60) + ((60 - (st.morale ?? 60)) / 900) * dt, 0, 100);
    if (st.decT > 0) st.decT -= dt;
    if (st.decision && !S.getCall(st.decision.cid)) st.decision = null;
    st.quipT = (st.quipT ?? 420) - dt;
    if (st.quipT <= 0) {
      st.quipT = rnd(360, 720);
      const zs = Object.keys(st.sgts || {}).filter((z) => { const g = S.sgtOf(z); return g && g.quips && g.quips.length; });
      if (zs.length) {
        const z = pick(zs), g = S.sgtOf(z);
        const sup = st.units.find((u) => TYPES[u.type].supervisor && STMAP[u.st] && STMAP[u.st].zone === z);
        S.log(sup ? sup.cs : g.init, `${g.name.replace('Sgt. ', 'Sgt. ')}: "${pick(g.quips)}"`, 'unit quip');
      }
    }
  }

  function gainXP(x) {
    const st = S.st;
    st.xp += Math.round(x * (1 + 0.15 * S.perk('fasttrack')));
    while (st.rank < S.RANKS.length - 1 && st.xp >= S.RANKS[st.rank + 1].xp) {
      st.rank++;
      S.log('SCC', `PROMOTED to ${S.RANKS[st.rank].name}! New equipment and contracts available.`, 'good');
      S.emit('rankup', st.rank);
    }
  }

  const CHAT = [
    (u, p) => [u.cs, `SCC, ${u.cs}, 10-6 for a business check at ${p}.`],
    (u, p) => [u.cs, `${u.cs}, 10-20 ${p}, still 10-8.`],
    (u) => [u.cs, 'SCC, radio check.', 'SCC', `${u.cs}, 10-2, loud and clear.`],
    (u, p) => [u.cs, `Requesting 10-28 on a parked vehicle, ${p}. Plate comes back clear.`],
    (u, p) => [u.cs, `SCC, show me 10-6 for a citizen contact at ${p}.`],
    (u) => [u.cs, 'SCC, what\'s the 10-20 of the nearest unit to me?', 'SCC', `${u.cs}, nearest unit is a couple minutes out. 10-4?`],
    (u, p) => [u.cs, `Be advised, traffic is backed up near ${p}.`],
    () => ['SCC', 'All units, 10-3 — keep the channel clear for priority traffic only.'],
  ];
  function chatter() {
    const us = S.st.units.filter((u) => u.state === 'patrol');
    if (!us.length) return;
    const u = pick(us), line = pick(CHAT)(u, nearPlace(u.x, u.y));
    S.log(line[0], line[1], 'chat');
    if (line[2]) S.log(line[2], line[3], 'chat');
  }
  // Calls can evolve into new incidents at the same spot
  const FOLLOW = {
    '211': [0.2, '1080', 'Suspects fled the robbery in a vehicle — 306 initiated!'],
    '211A': [0.15, '1080', 'Getaway car spotted leaving the scene — 306 initiated!'],
    '1080': [0.2, '1181', 'Pursuit ended in a collision — 902T with injuries, need traffic control.'],
    '245': [0.18, '1181', 'Victim\'s car hit a pole leaving the scene — 902T with injuries.'],
  };
  function followUp(call, units, ok) {
    const f = FOLLOW[call.t];
    if (!f || !ok || Math.random() > f[0] || !CALLMAP[f[1]]) return;
    if (CALLMAP[f[1]].rank > S.st.rank) return;
    const nc = makeCall(CALLMAP[f[1]], call.x + rnd(-8, 8), call.y + rnd(-8, 8), call.loc, call.zone);
    nc.followOf = call.code;
    S.log(units[0] ? units[0].cs : 'SCC', f[2], 'p1');
  }
  function releaseUnits(call) {
    const first = call.units.map(S.unitById).find((u) => u && u.state !== 'down');
    if (first && call.units.length > 1) S.log(first.cs, `All units 10-98, 10-19 to station.`, 'unit');
    for (const id of call.units) {
      const u = S.unitById(id);
      if (!u || u.state === 'down') continue;
      u.state = 'returning'; u.call = null; u.route = null;
    }
  }

  const OK_MSG = {
    1: ['Suspect 10-15, scene secure. 10-98.', '10-29F confirmed, one 10-15. 10-98.', 'All suspects detained, no injuries. 10-98.'],
    2: ['One 10-15, 10-29F. 10-98.', 'Situation handled. 10-98.', 'Subject 10-15, report to follow. 10-98.'],
    3: ['Report taken. 10-98.', '10-29M, cited and released. 10-98.', 'RP advised. 10-98, back 10-8.'],
  };
  const FAIL_MSG = ['Suspect GOA, no arrest. 10-98.', 'Lost visual on the suspect. 10-98.', 'Situation deteriorated — supervisor requested. Complaint filed. 10-98.', 'Unable to locate. 10-98, RP upset with the response.'];

  function resolveCall(call) {
    const st = S.st;
    const units = call.units.map(S.unitById).filter((u) => u && u.state === 'onscene');
    const ev = S.evaluate(call, units);
    const ok = Math.random() < ev.chance;
    const lead = units[0] ? units[0].cs : 'SCC';
    call.state = 'done'; call.done = 4;
    const mult = call.major ? 2 : 1;
    const T = CALLMAP[call.t];
    if (ok) {
      const fast = call.firstArrive !== null && call.firstArrive < (call.pr === 1 ? 35 : call.pr === 2 ? 50 : 70);
      let reward = 1.8 * T.reward * (1 + 0.25 * ev.bonusHits.length) * (fast ? 1.2 : 1);
      if (units.some((u) => u.type === 'det' && S.sgtAt(u.st) && S.sgtAt(u.st).detReward)) reward *= 1.2;
      reward = Math.round(reward / 10) * 10;
      st.money += reward; st.stats.earned += reward; st.day0.rewards += reward;
      gainXP(1.5 * T.xp * (fast ? 1.2 : 1));
      S.addCrime(call.zone, -[0, 2, 1, 0.4][call.pr] * mult);
      adjustTrust([0, 2, 1, 0.6][call.pr] * mult * (1 + S.teamFx(units).trust) * (units.some((u) => TYPES[u.type].supervisor) ? 1.3 : 1));
      st.stats.handled++; st.day0.handled++;
      st.stats.streak++; st.stats.bestStreak = Math.max(st.stats.bestStreak, st.stats.streak);
      call.result = { ok: true, reward, fast };
      const hasT = (cap) => units.some((u) => S.capsOf(u).includes(cap));
      let okMsg = pick(OK_MSG[call.pr]);
      if (call.sus === 'run') okMsg = hasT('k9') ? 'K-9 deployed — suspect apprehended after a short foot pursuit. 10-15, 10-98.' : hasT('air') ? 'Air unit kept eyes on the runner — suspect 10-15. 10-98.' : 'Caught the runner after a foot pursuit. 10-15, 10-98.';
      else if (call.sus === 'goa') okMsg = hasT('det') ? 'Detectives pulled surveillance footage and ID\'d the suspect — 10-29F, warrant served, 10-15. 10-98.' : 'Canvassed the area and located the suspect nearby. 10-15, 10-98.';
      S.log(lead, okMsg + (fast ? ' (Fast response bonus)' : ''), 'good');
      st.morale = clamp((st.morale ?? 60) + 0.3, 0, 100);
      S.emit('resolve', { call, ok: true, reward });
      track('calls'); if (call.pr === 1) track('p1'); if (fast) track('fast'); if (call.sus === 'run') track('runner');
      if (call.major) track('major'); if (T.violent) track('violent');
      followUp(call, units, true);
      if (call.t === '1199' && call.downUnit) {
        const du = S.unitById(call.downUnit);
        if (du) { du.oos = 25 * (1 - 0.3 * S.up('medical')); du.state = 'oos'; S.log(du.cs, '902R on scene — deputy treated for minor injuries. 10-7 briefly.', 'warn'); }
      }
    } else {
      gainXP(T.xp * 0.45);
      S.addCrime(call.zone, [0, 7, 4, 2][call.pr] * mult);
      adjustTrust(-[0, 4, 2.2, 1.1][call.pr] * mult * (call.sus === 'goa' ? 0.6 : 1) * (call.followOf ? 0.5 : 1));
      st.stats.failed++; st.day0.failed++; st.stats.streak = 0;
      call.result = { ok: false };
      let failMsg = pick(FAIL_MSG);
      if (call.sus === 'run') failMsg = 'Suspect outran deputies, lost in the area. 10-98.';
      else if (call.sus === 'goa') failMsg = 'No witnesses, no leads. Case suspended, 10-98.';
      S.log(lead, failMsg, 'bad');
      st.morale = clamp((st.morale ?? 60) - 1, 0, 100);
      S.emit('resolve', { call, ok: false });
      if (call.t === '1199' && call.downUnit) {
        const du = S.unitById(call.downUnit);
        if (du) { du.oos = 220 * (1 - 0.3 * S.up('medical')); du.state = 'oos'; adjustTrust(-6); S.log(du.cs, 'Deputy transported by 902R to Pillbox Medical, serious injuries. 10-7.', 'bad'); }
      } else if (T.violent && units.length) {
        const risk = 0.3 * (1 - 0.35 * S.up('medical')) * (1 - S.teamFx(units).safe);
        if (Math.random() < risk) {
          const victim = units.find((u) => S.capsOf(u).includes('patrol')) || units[0];
          releaseUnits(call);
          victim.state = 'down'; victim.call = null;
          makeCall(CALLMAP['1199'], call.x + rnd(-5, 5), call.y + rnd(-5, 5), call.loc, call.zone, { downUnit: victim.id, unitName: victim.long });
          S.log(victim.cs, '998! 998! Shots fired, deputy down! 10-33!', 'p1 major');
          S.st.morale = clamp((S.st.morale ?? 60) - 8, 0, 100);
          return;
        }
      }
    }
    releaseUnits(call);
  }

  function expireCall(call) {
    const st = S.st;
    const T = CALLMAP[call.t];
    if (T.esc && call.esc < 2 && CALLMAP[T.esc]) {
      const N = CALLMAP[T.esc];
      call.esc++;
      call.t = N.id; call.code = N.code; call.name = N.name; call.pr = N.pr; call.req = Object.assign({}, N.req);
      call.bonus = (N.bonus || []).slice(); call.hold = call.holdMax = N.hold * S.holdMult(); call.age = 0;
      call.sceneMax = N.scene * (1 - 0.12 * S.up('reports')); call.moving = !!N.moving;
      adjustTrust(-2);
      S.log('911', `UPGRADE: ${call.loc} is now a ${N.code} — ${N.name}! No units assigned.`, 'p' + N.pr);
      S.emit('escalate', call);
      return;
    }
    call.state = 'done'; call.done = 4; call.result = { ok: false, expired: true };
    S.addCrime(call.zone, 5);
    st.stats.expired++; st.day0.expired++; st.stats.streak = 0;
    adjustTrust(-[0, 7, 4, 2.5][call.pr] * (call.major ? 2 : 1));
    S.log('911', `${call.code} at ${call.loc} — 10-22, no units available. RP disconnected, complaint filed.`, 'bad');
    S.emit('expire', call);
    if (call.t === '1199' && call.downUnit) {
      const du = S.unitById(call.downUnit);
      if (du) { du.oos = 260; du.state = 'oos'; adjustTrust(-8); S.log('SCC', `${du.cs} transported by 902R. Deputy seriously injured, 10-7.`, 'bad'); }
    }
  }

  // ---------- Auto-dispatch ----------
  // Dispatch is fully automatic: CAD assigns the best units to every call.
  const CAD_DELAY = 2;
  function autoDispatch() {
    const st = S.st;
    const calls = st.calls.filter((c) => (c.state === 'pending' || c.state === 'backup') && c.age >= CAD_DELAY)
      .sort((a, b) => a.pr - b.pr || a.hold - b.hold);
    for (const c of calls) {
      const rec = S.recommend(c, { bonus: true, bonusEta: 25, divert: c.pr === 1, support: true });
      if (!rec.length) continue;
      const ev = S.evaluate(c, c.units.map(S.unitById).filter(Boolean).concat(rec));
      // send a full response, or whatever is free once the caller is running out of patience
      if (ev.missing.length === 0 || c.hold < c.holdMax * 0.6 || c.state === 'backup') S.dispatch(c.id, rec.map((u) => u.id), true);
    }
  }

  // ---------- Crime drift & crime waves ----------
  const WAVEMAP = {}; for (const w of S.WAVES) WAVEMAP[w.id] = w;
  function crimeTick(dt) {
    const st = S.st;
    const zs = Object.keys(st.zones);
    const pat = {};
    for (const u of st.units) if (u.state === 'patrol' || u.state === 'stop') { const z = STMAP[u.st] && STMAP[u.st].zone; pat[z] = (pat[z] || 0) + (u.partner ? 1.3 : 1); }
    for (const z of zs) {
      // crime settles toward a level set by the area, the days passed and how many deputies are out on patrol
      const target = clamp((S.CRIME0[z] || 35) + Math.min(25, 2 * (st.day - 1)) + 8 - 3.5 * (pat[z] || 0) + (st.wave && st.wave.zone === z ? 30 : 0), 8, 95);
      S.addCrime(z, ((target - S.crimeOf(z)) / 240) * dt);
    }
    // a top approval rating is hard to hold
    if (st.trust > 80) st.trust = Math.max(80, st.trust - 0.03 * dt * (st.trust - 80) / 20);
    if (st.wave) {
      st.wave.t -= dt;
      if (st.wave.t <= 0 || !st.zones[st.wave.zone]) {
        S.log('SCC', `${WAVEMAP[st.wave.kind].name} in ${ZMAP[st.wave.zone].name} has died down.`, 'sys');
        st.wave = null;
      }
    } else if (st.rank >= 1) {
      st.waveT -= dt;
      if (st.waveT <= 0) {
        st.waveT = rnd(720, 1200);
        const z = zs.slice().sort((a, b) => S.crimeOf(b) + rnd(0, 40) - S.crimeOf(a) - rnd(0, 40))[0];
        const w = pick(S.WAVES);
        st.wave = { zone: z, kind: w.id, t: 180 };
        S.addCrime(z, 10);
        S.log('SCC', `${w.icon} ${w.name.toUpperCase()} in ${ZMAP[z].name}: ${w.msg}`, 'bad');
        S.emit('wave', { wave: w, zone: ZMAP[z] });
      }
    }
  }

  // ---------- Main tick ----------
  let autoT = 0;
  S.tick = function (dt) {
    const st = S.st;
    if (st.over) return;
    // clock
    const prevDay = Math.floor(st.clock / 1440);
    st.clock += dt;
    st.hourAcc += dt;
    if (st.hourAcc >= 60) { st.hourAcc -= 60; hourly(); }
    if (Math.floor(st.clock / 1440) > prevDay) dayEnd();

    weatherTick(dt);
    crimeTick(dt);
    lifeTick(dt);
    if (st.buffs.directive > 0) { st.buffs.directive -= dt; if (st.buffs.directive <= 0) { st.buffs.directive = 0; S.log('SCC', 'Sheriff Mendez\'s directive has ended. Back to normal operations.', 'sys'); } }
    // ambient radio traffic
    st.chatT = (st.chatT === undefined ? rnd(30, 60) : st.chatT) - dt;
    if (st.chatT <= 0) { st.chatT = rnd(35, 90); chatter(); }
    // wildfire risk under Santa Ana winds
    if (S.wxf('fire', 0) && st.rank >= 4) st.majorT -= dt * (S.wxf('fire', 0) - 1) * 0.5;
    // spawns
    st.spawnT -= dt;
    const pendingCount = st.calls.filter((c) => c.state === 'pending').length;
    if (st.spawnT <= 0) {
      if (pendingCount < 18) spawnCall();
      st.spawnT = -Math.log(1 - Math.random() * 0.95) / S.callRate();
      st.spawnT = Math.max(3, st.spawnT);
    }
    // majors
    if (st.rank >= 4) {
      st.majorT -= dt;
      if (st.majorT <= 0) {
        st.majorT = rnd(1100, 1700);
        const pool = S.MAJORS.filter((m) => m.rank <= st.rank && ownedPois().some((p) => p[4].some((t) => m.tags.includes(t))));
        if (st.wx.id === 'wind' && pool.some((m) => m.id === 'wildfire') && Math.random() < 0.7) pool.splice(0, pool.length, pool.find((m) => m.id === 'wildfire'));
        if (pool.length) { const c = spawnCall(pick(pool)); if (c) S.emit('major', c); }
      }
    }
    // random field 11-99
    if (st.rank >= 2) {
      st.eventT -= dt;
      if (st.eventT <= 0) {
        st.eventT = rnd(700, 1200);
        const field = st.units.filter((u) => (u.state === 'stop' || u.state === 'returning') && S.capsOf(u).includes('patrol'));
        if (field.length) {
          const u = pick(field);
          const z = S.zoneAt(u.x, u.y);
          u.state = 'down'; u.call = null;
          makeCall(CALLMAP['1199'], u.x, u.y, 'Traffic stop near ' + (z ? z.name : 'the county'), z ? z.id : 'davis', { downUnit: u.id, unitName: u.long });
          S.log(u.cs, '998! Traffic stop went bad — shots fired! 10-33!', 'p1 major');
        }
      }
    }

    // calls
    for (const c of st.calls) {
      if (c.state === 'done') { c.done -= dt; continue; }
      c.age += dt;
      if (c.moving && !c.stopped) moveSuspect(c, dt);
      if (c.state === 'pending') {
        c.hold -= dt;
        if (c.hold <= 0) expireCall(c);
        continue;
      }
      if (c.state === 'aid') {
        c.aidT -= dt;
        if (c.aidT <= 0) {
          c.state = 'done'; c.done = 4; c.result = { ok: true, reward: 0, aid: true };
          st.stats.handled++; st.day0.handled++; gainXP(CALLMAP[c.t].xp * 0.25);
          S.log(c.agency, `${c.agency} units on scene of the ${c.code}, ${c.loc}. Handled, 10-98. Thanks SCC.`, 'unit');
          S.emit('resolve', { call: c, ok: true, reward: 0, aid: true });
        }
        continue;
      }
      if (c.units.length === 0) { c.state = 'pending'; continue; }
      const us = c.units.map(S.unitById).filter(Boolean);
      const onscene = us.filter((u) => u.state === 'onscene');
      const all = onscene.length === us.length && us.length > 0;
      if (onscene.length && c.firstArrive === null) c.firstArrive = c.age;
      if (c.moving && !c.stopped) {
        const air = onscene.some((u) => u.type === 'air');
        if (all || (air && onscene.length >= 2)) { c.stopped = true; S.log(onscene[0].cs, '306 stopped — PIT successful! Taking the driver 10-15.', 'unit'); }
        else if (!air) {
          c.escape -= dt * (1 - 3 * S.teamFx(onscene.length ? onscene : us).pursuit);
          if (c.escape <= 0) {
            c.state = 'done'; c.done = 4; c.result = { ok: false };
            st.stats.failed++; st.day0.failed++; st.stats.streak = 0;
            adjustTrust(-6 * (c.followOf ? 0.4 : 1));
            S.log(us[0].cs, 'Lost the 306. 10-22 the pursuit.', 'bad');
            S.emit('resolve', { call: c, ok: false });
            releaseUnits(c);
            continue;
          }
        }
      }
      if (c.state === 'backup') {
        // a requested unit is on its way (maybe from another area): the scene holds on until it arrives
        const coming = us.filter((u) => u.state === 'enroute' && (c.wait !== 'assist' || c.want.some((w) => S.capsOf(u).includes(w))));
        if (coming.length) c.hold = Math.max(c.hold, Math.min(c.holdMax, 5 + Math.min(...coming.map((u) => S.eta(u, c.x, c.y)))));
        c.hold -= dt;
        let done;
        if (c.wait === 'assist') done = onscene.some((u) => c.want.some((w) => S.capsOf(u).includes(w))) && all;
        else done = all && S.evaluate(c, onscene).missing.length === 0;
        if (done || c.hold <= 0) {
          if (c.hold <= 0) S.log(us[0].cs, c.wait === 'assist' ? 'Nobody available — working it with units on scene.' : '997 unanswered. Proceeding with units on scene.', 'warn');
          c.state = 'active';
        }
        continue;
      }
      if (all && (!c.moving || c.stopped)) {
        if (c.sus && !c.susKnown) {
          c.susKnown = true;
          const info = S.SUS_INFO[c.sus];
          const present = (cap) => onscene.some((u) => S.capsOf(u).includes(cap));
          if (c.sus === 'on') S.log(onscene[0].cs, pick(['Subject detained on scene. Requesting 10-28.', 'Suspect still on scene, making contact. 10-28 to follow.']), 'unit');
          else if (c.sus === 'run') S.log(onscene[0].cs, pick(['925 running northbound on foot!', 'Suspect jumped a fence — foot pursuit!', 'Suspect took off running, last seen in the alley!']), 'p2');
          else S.log(onscene[0].cs, pick(['Suspect GOA. Taking a report, 10-21 the RP.', 'Scene is clear, suspect long gone. 10-29V, evidence on scene.']), 'unit');
          if (c.sus === 'run') { c.backupDone = true; if (present('k9')) c.sceneMax *= 0.65; }
          const owned = info.want && st.units.some((x) => x.state !== 'down' && info.want.some((w) => S.capsOf(x).includes(w)));
          if (info.want && owned && !info.want.some(present) && !c.moving) {
            c.state = 'backup'; c.wait = 'assist'; c.want = info.want.slice();
            c.hold = c.holdMax = 35 * S.holdMult();
            S.log(onscene[0].cs, c.sus === 'run' ? 'Requesting K-9 or an air unit for the runner, 10-33!' : 'Requesting a detective for follow-up. 10-34.', c.sus === 'run' ? 'p1' : 'p3');
            S.emit('backup', c);
            continue;
          }
        }
        if (!c.backupDone) {
          c.backupDone = true;
          const T = CALLMAP[c.t];
          if (T.backup && Math.random() < T.backup) {
            c.req.patrol = (c.req.patrol || 0) + 1;
            c.state = 'backup'; c.wait = 'backup';
            c.hold = c.holdMax = 40 * S.holdMult();
            S.log(onscene[0].cs, '997! Requesting one more unit — situation escalating!', 'p1');
            S.emit('backup', c);
            continue;
          }
        }
        c.scene += (dt * (1 + 0.1 * Math.min(4, Math.max(0, onscene.length - Object.values(c.req).reduce((a, b) => a + b, 0))))) / (1 - S.teamFx(onscene).scene);
        if (c.scene >= c.sceneMax) resolveCall(c);
      }
    }
    st.calls = st.calls.filter((c) => !(c.state === 'done' && c.done <= 0));

    // units
    for (const u of st.units) {
      // fatigue: calls wear deputies out, patrol a little; air & standby units don't tire the same way
      if (u.fat === undefined) u.fat = rnd(0, 25);
      const busy = u.state === 'enroute' || u.state === 'onscene' || u.state === 'transport';
      if (!TYPES[u.type].standby) u.fat = Math.min(100, u.fat + dt * (1.25 - 0.005 * (st.morale ?? 60)) * (busy ? 0.2 : u.state === 'patrol' || u.state === 'stop' ? 0.03 : 0) * (u.partner ? 0.8 : 1) * (u.type === 'patrol' && S.sgtAt(u.st) && S.sgtAt(u.st).fatigue ? 1 - S.sgtAt(u.st).fatigue : 1));
      if (u.state === 'break') {
        const s = STMAP[u.st];
        if (dist(u.x, u.y, s.x, s.y) > 3) { drive(u, s.x, s.y, S.unitSpeed(u, s.x, s.y) * 0.8, dt); continue; }
        u.fat = Math.max(0, u.fat - dt * 3.2 / (1 - 0.3 * S.up('breakroom')));
        if (u.fat <= 0) { u.state = 'returning'; u.route = null; S.log(u.cs, pick(['10-8 from the station, back on patrol.', 'Back 10-8. Thanks for the break, SCC.']), 'unit'); }
        continue;
      }
      if (u.fat >= 92 && (u.state === 'patrol' || u.state === 'avail') && !TYPES[u.type].supervisor) {
        u.state = 'break'; u.route = null; u.pt = null; u.act = null;
        S.log(u.cs, pick(['SCC, requesting 10-7 for a meal break at the station.', 'Been going all shift. 10-7 for a break, SCC.', 'SCC, show me 10-7 at the station for a break.']), 'unit');
        continue;
      }
      if (u.state === 'oos') {
        u.oos -= dt;
        if (u.oos <= 0) { u.state = 'returning'; u.route = null; S.log(u.cs, '10-8, back in service.', 'unit'); }
        continue;
      }
      if (u.ride) {
        const L = S.unitById(u.ride);
        const together = L && L.state === u.state && (u.state === 'returning' || L.call === u.call) && (u.state === 'enroute' || u.state === 'returning');
        if (together) { u.x = L.x; u.y = L.y; u.hd = L.hd; u.route = null; continue; }
        if (!L || (L.call !== u.call && u.state !== 'returning') || (L.state !== 'enroute' && L.state !== 'onscene' && L.state !== 'returning')) u.ride = null;
      }
      if (u.state === 'enroute' || u.state === 'onscene') {
        const c = S.getCall(u.call);
        if (!c || c.state === 'done') { u.state = 'returning'; u.call = null; continue; }
        // running Code 3 carries a small collision risk (more in rain/fog)
        if (u.state === 'enroute' && S.isCode3(c) && !flies(u) && Math.random() < dt * 0.00045 * S.wxf('collisions') * (1 - 0.4 * S.up('evoc')) * (u.partner ? 0.7 : 1)) {
          c.units = c.units.filter((id) => id !== u.id);
          u.state = 'oos'; u.oos = rnd(50, 80); u.call = null; u.route = null;
          adjustTrust(-0.8);
          S.log(u.cs, `902T! Unit involved in a collision running Code near ${nearPlace(u.x, u.y)}. 10-7, no serious injuries.`, 'bad');
          S.emit('unitcrash', u);
          continue;
        }
        const d = dist(u.x, u.y, c.x, c.y);
        const sp = S.unitSpeed(u, c.x, c.y) * dt;
        const arrived = u.state === 'onscene' && d < 12 ? false : u.state !== 'onscene' && drive(u, c.x, c.y, S.unitSpeed(u, c.x, c.y), dt);
        if (arrived || (u.state !== 'onscene' && d <= 3)) {
          u.route = null;
          if (u.state !== 'onscene') { u.state = 'onscene'; S.log(u.cs, c.moving ? `10-97, on the ${c.code}.` : `10-97, ${c.code} at ${c.loc}.`, 'unit'); if (u.player) playerArrived(u, c); }
          u.x = c.x + Math.cos(u.id * 2.1) * 5; u.y = c.y + Math.sin(u.id * 2.1) * 5;
        } else if (u.state === 'onscene' && d < 12) {
          u.x += (c.x - u.x) * 0.2; u.y += (c.y - u.y) * 0.2;
        } else if (u.state === 'onscene') {
          u.state = 'enroute'; // suspect got away from us — chase
        }
      } else if (u.state === 'transport') {
        const s = STMAP[u.st];
        if (drive(u, s.x, s.y, S.unitSpeed(u, s.x, s.y) * (1 + 0.5 * S.up('transport')), dt)) {
          u.route = null; u.state = 'patrol'; u.pt = null;
          S.log(u.cs, '10-15 booked at the station. 10-8, back on patrol.', 'unit');
        }
      } else if (u.state === 'backup') {
        backupUnit(u, dt);
      } else if (u.state === 'avail' || u.state === 'patrol' || u.state === 'stop') {
        patrolUnit(u, dt);
      } else if (u.state === 'returning') {
        const s = STMAP[u.st];
        if (canPatrol(u) && st.patrolOn) { u.state = 'patrol'; u.pt = null; u.route = null; }
        else if (drive(u, s.x, s.y, S.unitSpeed(u, s.x, s.y) * 0.8, dt)) { u.state = 'avail'; u.route = null; u.x = s.x + rnd(-4, 4); u.y = s.y + rnd(-4, 4); }
      }
    }

    autoT -= dt;
    if (autoT <= 0) { autoT = 0.5; autoDispatch(); }

    // tutorial progression + game over
    if (st.trust <= 0 && !st.over) {
      st.over = true;
      S.emit('gameover');
    }
  };

  function moveSuspect(c, dt) {
    const R = S.roads;
    if (!R.nodes) return;
    if (c.node === undefined) { c.node = R.nearest(c.x, c.y); c.prevNode = -1; }
    let t = dt * 17;
    let guard = 0;
    while (t > 0 && guard++ < 20) {
      const [nx, ny] = R.pos(c.node);
      const d = dist(c.x, c.y, nx, ny);
      if (d <= t) {
        c.x = nx; c.y = ny; t -= d;
        let opts = R.neighbors(c.node).filter((n) => n !== c.prevNode);
        const inOwned = (n) => { const [px, py] = R.pos(n); const z = S.zoneAt(px, py); return z && S.st.zones[z.id]; };
        const good = opts.filter(inOwned);
        if (good.length) opts = good;
        if (!opts.length) opts = R.neighbors(c.node);
        // prefer freeways and keep heading roughly straight
        opts.sort((p, q) => (R.kindOf(q) === 2) - (R.kindOf(p) === 2) + (Math.random() - 0.5) * 1.5);
        c.prevNode = c.node; c.node = opts[0];
      } else { c.x += ((nx - c.x) / d) * t; c.y += ((ny - c.y) / d) * t; t = 0; }
    }
    c.trail.push([c.x, c.y]);
    if (c.trail.length > 60) c.trail.shift();
  }

  // ---------- Patrol & self-initiated activity ----------
  const canPatrol = (u) => !TYPES[u.type].standby && u.type !== 'bomb';
  const doesStops = (u) => ['patrol', 'motor', 'k9', 'sup', 'spt', 'det', 'met', 'sar'].includes(u.type);
  // what specialists do between calls
  const SPEC_JOB = { det: 'case', met: 'welfare', sar: 'trail', k9: 'sweep', spt: 'suppress' };
  const SPEC_ONLY = { det: 1, met: 1, sar: 1 };
  S.canPatrol = canPatrol;
  const patrolPts = {};
  function patrolPoint(u) {
    const R = S.roads, s = STMAP[u.st];
    if (!patrolPts[u.st]) {
      const rad = ZMAP[s.zone].rural ? 240 : 150, list = [];
      for (let i = 0; i < R.nodes; i++) {
        const [x, y] = R.pos(i);
        if (dist(x, y, s.x, s.y) < rad) { const z = S.zoneAt(x, y); if (z && z.id === s.zone) list.push(i); }
      }
      patrolPts[u.st] = list;
    }
    const l = patrolPts[u.st];
    return l.length ? R.pos(pick(l)) : [s.x, s.y];
  }
  function nearPlace(x, y) {
    let best = null, bd = Infinity;
    for (const p of S.POIS) { const d = dist(x, y, p[2], p[3]); if (d < bd) { bd = d; best = p[0]; } }
    return best || 'the county';
  }
  const ARRESTS = [
    ['narcotics', 'Observed a hand-to-hand narcotics sale', 'Subject 10-15 for possession with intent to sell.'],
    ['dui', 'Vehicle weaving across lanes, conducting a DUI investigation', 'Driver failed field sobriety tests — 10-15 for DUI.'],
    ['drunk', 'Intoxicated subject stumbling into traffic', 'Subject 10-15, drunk in public.'],
    ['theft', 'Watching a shoplifter walk out with merchandise', 'Suspect 10-15 for theft, property recovered.'],
    ['vandal', 'Subjects tagging a wall in front of me', 'One 10-15 for vandalism, the other cited.'],
    ['weapon', 'Pedestrian stop — subject adjusting something in his waistband', 'Loaded handgun recovered. Subject 10-29F, 10-15.'],
  ];
  function startActivity(u) {
    const st = S.st;
    const job = SPEC_JOB[u.type] || (u.certs && SPEC_JOB[u.certs[0]]);
    if (job && (SPEC_ONLY[u.type] || Math.random() < 0.4)) {
      const place = nearPlace(u.x, u.y);
      u.act = { kind: job, place };
      u.stopT = job === 'case' ? rnd(22, 32) : rnd(14, 20);
      u.state = 'stop'; u.route = null;
      S.log(u.cs, {
        case: `Working a case file, following up on a lead near ${place}.`,
        welfare: `Welfare check with the clinician, 10-20 ${place}.`,
        trail: `Trail and shoreline patrol near ${place}.`,
        sweep: `Narcotics sweep with the dog, ${place}.`,
        suppress: `Gang suppression detail, 10-20 ${place}. Making contacts.`,
      }[job], 'unit pstop');
      return;
    }
    const night = S.isNight();
    const alpr = S.up('alpr'), clets = S.up('clets');
    const w = {
      ticket: u.type === 'motor' ? 70 : 52,
      ped: 14,
      arrest: 11 * (1 + 0.3 * S.up('narco')) * (night ? 1.3 : 1),
      warrant: 7 * (1 + clets) * (1 + 0.2 * alpr),
      stolen: 4 * (1 + 0.5 * alpr),
    };
    let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0), kind = 'ticket';
    for (const k in w) { r -= w[k]; if (r <= 0) { kind = k; break; } }
    const place = nearPlace(u.x, u.y);
    u.act = { kind, place };
    const dur = (kind === 'ticket' ? rnd(9, 14) * (1 - 0.2 * S.up('ecite')) : kind === 'ped' ? rnd(8, 12) : rnd(12, 18));
    u.stopT = dur;
    u.state = 'stop'; u.route = null;
    if (kind === 'ticket') S.log(u.cs, pick([`Traffic stop, 10-20 ${place}. Requesting 10-28 on the plate.`, `Traffic stop near ${place}, one occupant.`, `Stopping a speeder, 10-20 ${place}.`]), 'unit pstop');
    else if (kind === 'ped') S.log(u.cs, `Pedestrian stop, ${place}. Requesting 10-28 on one subject.`, 'unit pstop');
    else if (kind === 'arrest') { u.act.a = pick(ARRESTS.filter((a) => a[0] !== 'narcotics' || Math.random() < 0.5 + 0.3 * S.up('narco'))); S.log(u.cs, `${u.act.a[1]}, ${place}. 10-6.`, 'unit pstop'); }
    else if (kind === 'warrant') S.log(u.cs, pick([`10-28 came back 10-29F — wanted subject on foot at ${place}. Making contact.`, `Spotted a wanted parolee near ${place}. Moving in.`]), 'unit pstop');
    else S.log(u.cs, `ALPR hit, 10-29V — stolen vehicle at ${place}. Conducting a high-risk stop.`, 'unit pstop');
    requestBackup(u);
  }
  // ---- Backup on risky self-initiated stops ----
  // High-risk stops, felony warrants and armed subjects: the deputy asks for 1 or 2 nearby units.
  // Each backup unit that makes it to the scene adds a little to the odds and the payout.
  const BACKUP_R = 380, BACKUP_ODDS = 0.07, BACKUP_CASH = 0.15, BACKUP_WAIT = 12;
  function backupNeed(a) {
    if (a.kind === 'stolen') return 2;
    if (a.kind === 'warrant') return Math.random() < 0.5 ? 1 : 2;
    if (a.kind === 'arrest' && a.a && a.a[0] === 'weapon') return 1;
    return 0;
  }
  const canBackup = (x) => canPatrol(x) && x.type !== 'air' && (x.state === 'patrol' || x.state === 'avail');
  function requestBackup(u) {
    const n = backupNeed(u.act);
    if (!n) return;
    u.act.need = n; u.act.bk = [];
    S.log(u.cs, n === 2 ? `Requesting two units for backup, 10-20 ${u.act.place}.` : `Requesting one unit for backup, 10-20 ${u.act.place}.`, 'unit pstop');
    const d = (x) => dist(x.x, x.y, u.x, u.y);
    const pool = S.st.units.filter((x) => x !== u && canBackup(x) && d(x) < BACKUP_R).sort((a, b) => d(a) - d(b)).slice(0, n);
    if (!pool.length) { S.log('SCC', `No units close enough to back ${u.cs}. ${u.cs} is handling it alone.`, 'warn'); return; }
    for (const x of pool) {
      x.state = 'backup'; x.bk = u.id; x.bkOn = false; x.route = null; x.pt = null;
      u.act.bk.push(x.id);
      S.log(x.cs, `Copy, en route to back ${u.cs}.`, 'unit');
    }
    if (pool.length < n) S.log('SCC', `Only one unit free to back ${u.cs}.`, 'warn');
  }
  const backersOf = (u, onScene) => ((u.act && u.act.bk) || []).map(S.unitById).filter((x) => x && x.state === 'backup' && x.bk === u.id && (onScene === undefined || x.bkOn === onScene));
  function releaseBackup(x) {
    x.state = 'returning'; x.bk = null; x.bkOn = false; x.route = null; x.pt = null; x.stopCd = rnd(40, 80);
  }
  function backupUnit(u, dt) {
    const L = S.unitById(u.bk);
    if (!L || L.state !== 'stop' || !L.act || !L.act.bk || !L.act.bk.includes(u.id)) { releaseBackup(u); return; }
    if (u.bkOn) return;
    const side = (u.id % 2 ? 1 : -1) * 5;
    if (drive(u, L.x + side, L.y + 4, S.unitSpeed(u, L.x, L.y), dt)) { u.bkOn = true; u.route = null; S.log(u.cs, `10-97, backing ${L.cs}.`, 'unit'); }
  }
  function finishActivity(u) {
    const st = S.st, a = u.act || { kind: 'ticket', place: '' };
    const night = S.isNight();
    const mult = (1 + 0.25 * S.up('otsgrant')) * (night && S.up('saturation') ? 1.4 : 1) * (1 + 0.15 * S.perk('favor'));
    let money = 0, xp = 0, arrest = false, msg;
    const zone = STMAP[u.st] && STMAP[u.st].zone;
    const backers = backersOf(u, true), bkN = backers.length, bkOdds = BACKUP_ODDS * bkN;
    if (a.kind === 'case') {
      if (Math.random() < 0.6 + S.classFx(u.type, u.st).goa) { money = rnd(90, 150); xp = 10; arrest = Math.random() < 0.5; S.addCrime(zone, -1.5); msg = arrest ? 'Case closed, suspect identified and 10-15 on a warrant.' : 'Case closed, filed with the DA. 10-8.'; }
      else { xp = 2; msg = 'Lead went nowhere. Back to the case board. 10-8.'; }
    } else if (a.kind === 'welfare') {
      money = rnd(25, 45); xp = 3; S.addCrime(zone, -1); adjustTrust(0.05); msg = 'Welfare check complete, subject connected with services. 10-8.';
    } else if (a.kind === 'trail') {
      if (Math.random() < 0.15) { money = rnd(120, 200); xp = 10; msg = 'Located an overdue hiker before it became a call. 10-98.'; adjustTrust(0.1); }
      else { money = rnd(20, 40); xp = 2; msg = 'Trails and shoreline clear. 10-8.'; }
    } else if (a.kind === 'sweep') {
      if (Math.random() < 0.55 + 0.1 * S.up('narco')) { money = rnd(70, 130); xp = 8; arrest = true; S.addCrime(zone, -1.5); msg = 'Dog alerted, narcotics recovered, one 10-15.'; }
      else { xp = 2; msg = 'Sweep negative. 10-8.'; }
    } else if (a.kind === 'suppress') {
      money = rnd(40, 80); xp = 6; arrest = Math.random() < 0.4; S.addCrime(zone, -2); msg = arrest ? 'Suppression detail made one 10-15, weapon recovered.' : 'Field interviews done, the set is quiet for now. 10-8.';
    } else if (a.kind === 'ticket') {
      if (Math.random() < 0.8) { money = rnd(20, 45) * (u.type === 'motor' ? 1.3 : 1); msg = pick(['10-29M cleared, citation issued. 10-8.', 'Cited for speeding. 10-8.', 'Citation for an unsafe lane change. 10-8.', 'Cited, no license in possession. 10-8.']); }
      else if (Math.random() < 0.25 && night && S.up('saturation')) { money = rnd(150, 220); xp = 10; arrest = true; msg = 'Driver blew over the limit — 10-15 for DUI.'; }
      else { money = 0; xp = 1; msg = 'Verbal warning issued. 10-8.'; }
      st.stats.stops++; st.day0.stops++;
    } else if (a.kind === 'ped') {
      if (Math.random() < 0.18 * (1 + S.up('clets')) * (u.partner ? 1.25 : 1)) { money = rnd(100, 160); xp = 8; arrest = true; msg = 'Subject came back 10-29M with a bench warrant. 10-15.'; st.stats.warrants++; }
      else { money = rnd(0, 20); xp = 1; msg = 'Subject 10-29 clear, field interview card completed. 10-8.'; }
      st.stats.stops++; st.day0.stops++;
    } else if (a.kind === 'arrest') {
      const sgP = S.sgtAt(u.st), pOk = (sgP && sgP.patrolOk) || 0;
      const ok = Math.random() < 0.85 + 0.04 * S.up('training') + (u.partner ? 0.08 : 0) + pOk + bkOdds;
      if (ok) { money = rnd(90, 170) * (a.a && a.a[0] === 'narcotics' ? 1 + 0.4 * S.up('narco') : 1) * (a.a && a.a[0] === 'weapon' ? 1.6 : 1); xp = 10; arrest = true; msg = a.a ? a.a[2] : 'Subject 10-15.'; }
      else { msg = 'Subject fled before I could make contact. 10-8.'; xp = 1; }
    } else if (a.kind === 'warrant') {
      const sgW = S.sgtAt(u.st);
      const ok = Math.random() < 0.75 + 0.05 * S.up('clets') + S.classFx(u.type, u.st).run + (u.partner ? 0.1 : 0) + ((sgW && sgW.patrolOk) || 0) + bkOdds;
      if (ok) { money = rnd(220, 380); xp = 18; arrest = true; msg = pick(['Wanted subject 10-15 on a felony warrant. 10-29F confirmed.', 'Warrant suspect in custody after a short foot pursuit. 10-15.']); st.stats.warrants++; }
      else { msg = 'Warrant suspect gave us the slip. 10-8, continuing search.'; xp = 2; }
    } else {
      money = rnd(160, 280); xp = 14; arrest = Math.random() < 0.6 + 2 * bkOdds;
      msg = arrest ? 'Stolen vehicle recovered, driver 10-15. 10-29V cleared.' : 'Stolen vehicle recovered unoccupied. 10-29V cleared, owner notified.';
    }
    const sgC = S.sgtAt(u.st);
    if (sgC && sgC.patrolCash) money *= 1 + sgC.patrolCash;
    money = Math.round((money * mult * (1 + BACKUP_CASH * bkN)) / 5) * 5;
    if (bkN) msg += ` Thanks for the backup, ${backers.map((x) => x.cs).join(' and ')}.`;
    for (const x of backersOf(u)) releaseBackup(x);
    if (a.kind === 'ticket' || a.kind === 'ped') track('stops');
    if (arrest) track('arrests');
    if (arrest && (a.kind === 'warrant' || (a.kind === 'ped'))) track('warrants');
    if (money) { track('patrolCash', money); st.money += money; st.stats.patrolIncome += money; st.day0.patrol += money; S.emit('ticket', { x: u.x, y: u.y, amt: money }); }
    if (xp) gainXP(xp);
    if (arrest) { st.stats.arrests++; st.day0.arrests++; adjustTrust(0.04); }
    S.log(u.cs, msg + (money ? ` (+$${money})` : ''), arrest ? 'good' : 'unit');
    u.act = null;
    if (arrest) { u.state = 'transport'; u.route = null; }
    else { u.state = 'patrol'; u.pt = null; }
    u.stopCd = rnd(70, 130) * ((SPEC_JOB[u.type] || (u.certs && u.certs.length)) && ['case', 'welfare', 'trail', 'sweep', 'suppress'].includes(a.kind) ? 1.6 : 1) / S.wxf('stops') / ((1 + 0.2 * S.up('alpr')) * (u.type === 'motor' ? 1.6 : 1));
  }
  function patrolUnit(u, dt) {
    const st = S.st;
    if (!canPatrol(u) || !st.patrolOn) {
      if (u.state !== 'avail') { u.state = 'returning'; u.route = null; }
      return;
    }
    if (u.state === 'avail') { u.state = 'patrol'; u.pt = null; u.stopCd = rnd(15, 60); }
    if (u.state === 'stop') {
      u.stopT -= dt;
      if (u.stopT > 0) return;
      // hold the stop a little longer while backup is still on the way
      if (u.act && backersOf(u, false).length && (u.act.hold = (u.act.hold || 0) + dt) < BACKUP_WAIT) return;
      finishActivity(u);
      return;
    }
    if (!u.pt) u.pt = patrolPoint(u);
    if (drive(u, u.pt[0], u.pt[1], S.unitSpeed(u, u.pt[0], u.pt[1]) * 0.55, dt)) u.pt = null;
    if (doesStops(u)) {
      if (u.stopCd === undefined) u.stopCd = rnd(20, 60);
      u.stopCd -= dt;
      if (u.stopCd <= 0) startActivity(u);
    }
  }

  // ---------- Economy ----------
  S.income = function () {
    const st = S.st;
    const z = Object.keys(st.zones).length;
    const extraSt = Object.keys(st.stations).filter((k) => STMAP[k] && !STMAP[k].team).length - z;
    return Math.round((70 + 110 * z + 45 * extraSt) * (0.4 + st.trust / 100) * (1 + 0.2 * S.up('lobby')) * (1 + 0.15 * S.perk('favor')) * (1 + S.sgtList().reduce((a, x) => a + (x.budget || 0), 0)));
  };
  S.payroll = function () { return S.st.units.reduce((a, u) => u.player ? a : a + TYPES[u.type].upkeep * (u.partner ? 1.6 : 1) + (u.certs || []).reduce((b, c) => b + (S.CERTS[c] ? S.CERTS[c].upkeep : 0), 0), 0); };
  // ---- Partnered patrols: a second deputy in the same car ----
  S.PARTNER_TYPES = ['patrol', 'spt'];
  S.partnerCost = () => 2000;
  S.canPartner = (u) => u && S.PARTNER_TYPES.includes(u.type) && !u.partner;
  S.addPartner = function (uid) {
    const st = S.st, u = S.unitById(uid);
    if (!S.canPartner(u) || st.money < S.partnerCost()) return false;
    st.money -= S.partnerCost(); u.partner = true; u.value = (u.value || 0) + S.partnerCost(); S.namePartner(u);
    u.long = u.long.replace(/ \(2-deputy car\)$/, '') + ' (2-deputy car)';
    S.log(u.cs, `${u.name2 || 'A second deputy'} assigned. Now a two-deputy unit, 10-4.`, 'good');
    S.emit('buy');
    return true;
  };
  S.removePartner = function (uid) {
    const u = S.unitById(uid);
    if (!u || !u.partner) return false;
    u.partner = false; u.long = u.long.replace(/ \(2-deputy car\)$/, '');
    S.log(u.cs, `${u.name2 || 'Partner'} reassigned. Now a one-deputy unit.`, 'unit'); delete u.name2;
    return true;
  };
  function hourly() {
    const st = S.st;
    const inc = S.income(), pay = S.payroll();
    st.money += inc - pay;
    st.lastIncome = inc; st.lastPayroll = pay;
    st.day0.income += inc; st.day0.payroll += pay;
    if (st.trust < 50) adjustTrust(0.8); // the public slowly forgives
    S.emit('hour', { inc, pay });
    if (st.money < 0) {
      adjustTrust(-2);
      S.log('SCC', 'BUDGET DEFICIT — the Board of Supervisors is watching. Public trust dropping.', 'bad');
    }
  }
  function dayEnd() {
    const st = S.st;
    const rep = Object.assign({ day: st.day, trustEnd: st.trust, money: st.money }, st.day0);
    if (st.day0.failed === 0 && st.day0.handled >= 5) track('cleanday');
    if (st.trust >= 75) track('trustday');
    st.day++;
    S.meta.best.day = Math.max(S.meta.best.day, st.day);
    S.saveMeta();
    S.resetDayStats();
    const L = S.level();
    if (L && st.day > L.days) { levelEnd(rep); return; }
    S.emit('dayend', rep);
  }

  // ---------- Campaign: end of an Assignment ----------
  function levelEnd(rep) {
    const st = S.st, p = S.levelProgress(), L = p.L;
    const stars = 1 + (p.s2 ? 1 : 0) + (p.s3 ? 1 : 0);
    const camp = S.meta.camp || (S.meta.camp = { stars: {} });
    const prev = camp.stars[L.id] || 0;
    camp.stars[L.id] = Math.max(prev, stars);
    const coins = 1 + 2 * Math.max(0, stars - prev);
    S.meta.coins += coins; S.meta.lifetimeCoins += coins;
    S.meta.best.xp = Math.max(S.meta.best.xp, st.xp);
    S.meta.best.handled = Math.max(S.meta.best.handled, st.stats.handled);
    S.saveMeta();
    st.over = true;
    S.clearSave();
    S.emit('levelend', { L, level: st.level, stars, prev, coins, trust: p.trust, fail: p.fail, crime: p.crime, handled: st.stats.handled, decisions: st.decisions || 0, day: rep });
  }
  S.levelUnlocked = (i) => i === 0 || ((S.meta.camp && S.meta.camp.stars[S.LEVELS[i - 1].id]) || 0) > 0;
  S.campaignDone = () => S.LEVELS.every((L) => ((S.meta.camp && S.meta.camp.stars[L.id]) || 0) > 0);

  // ---------- Prestige ----------
  S.coinsForRun = function () {
    const st = S.st;
    const z = Object.keys(st.zones).length;
    const stn = Object.keys(st.stations).filter((k) => STMAP[k] && !STMAP[k].team).length;
    return Math.floor(st.xp / 1200) + 3 * (z - 1) + (stn - z) + Math.floor(st.day / 2);
  };
  S.canPrestige = () => S.st.rank >= S.PRESTIGE_RANK;
  S.prestige = function (forced) {
    let coins = S.coinsForRun();
    if (forced) coins = Math.floor(coins * 0.5);
    S.meta.coins += coins; S.meta.lifetimeCoins += coins;
    if (!forced) { S.meta.prestiges++; track('prestige'); }
    S.meta.best.xp = Math.max(S.meta.best.xp, S.st.xp);
    S.meta.best.handled = Math.max(S.meta.best.handled, S.st.stats.handled);
    S.saveMeta();
    S.clearSave();
    return coins;
  };
  S.buyPerk = function (id) {
    const p = S.PERKS.find((x) => x.id === id), lvl = S.perk(id);
    if (lvl >= p.costs.length || S.meta.coins < p.costs[lvl]) return false;
    S.meta.coins -= p.costs[lvl];
    S.meta.perks[id] = lvl + 1;
    S.saveMeta();
    // start-of-watch perks also pay out right away in the running watch
    const st = S.st;
    if (st && !st.over) {
      if (id === 'seed') st.money += 5000;
      if (id === 'goodwill') st.trust = Math.min(100, st.trust + 10);
      if (id === 'legacy') { const s = roomyStation(); if (s) S.addUnit('patrol', s, true); }
    }
    return true;
  };
  function roomyStation() {
    const st = S.st;
    const list = Object.keys(st.stations).filter((s) => STMAP[s] && !STMAP[s].team && !S.typeFull(s, 'patrol'));
    list.sort((a, b) => S.typeCount(a, 'patrol') - S.typeCount(b, 'patrol'));
    return list[0] || null;
  }
  S.canRequisition = function (id) {
    const r = S.REQUISITIONS.find((x) => x.id === id), st = S.st;
    if (!r || !st || st.over || S.meta.coins < r.cost) return false;
    if (id === 'graduates' && !roomyStation()) return false;
    if (id === 'directive' && st.buffs.directive > 0) return false;
    return true;
  };
  S.requisition = function (id) {
    if (!S.canRequisition(id)) return false;
    const st = S.st, r = S.REQUISITIONS.find((x) => x.id === id);
    S.meta.coins -= r.cost; S.saveMeta();
    if (id === 'funding') { const amt = 3000 + 1500 * st.rank; st.money += amt; S.log('SCC', `Emergency funding approved by the Board: +$${amt.toLocaleString()}.`, 'good'); }
    if (id === 'outreach') { st.trust = Math.min(100, st.trust + 8); S.log('SCC', 'Community outreach blitz across the county. Public trust up.', 'good'); }
    if (id === 'overtime') {
      for (const u of st.units) { u.fat = 0; if (u.state === 'break') { u.state = 'returning'; u.route = null; } }
      S.log('SCC', 'Overtime callout approved. Fresh deputies on every shift, all units 10-8.', 'good');
    }
    if (id === 'graduates') { const s = roomyStation(); const u = S.addUnit('patrol', s, true); S.log(u.cs, `Academy graduate reporting for duty at ${STMAP[s].name}. 10-8.`, 'good'); }
    if (id === 'directive') { st.buffs.directive = 180; S.log('SCC', 'DIRECTIVE FROM SHERIFF GRANT MENDEZ: all hands, maximum effort for the next three hours.', 'good'); }
    S.emit('buy');
    return true;
  };

  S.loadMeta();
})();
