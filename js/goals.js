// SCC — Daily Challenges & Commendations. Stored in the meta save, so they survive prestige.
(function () {
  const S = SCC;
  const G = (S.goals = {});

  // ---- Daily challenge pool. Same three for every player on a given calendar day. ----
  const POOL = [
    { id: 'calls', txt: (n) => `Clear ${n} calls successfully`, min: 12, max: 24, step: 2, cash: 90 },
    { id: 'p1', txt: (n) => `Resolve ${n} Priority 1 emergencies`, min: 3, max: 6, step: 1, cash: 450 },
    { id: 'fast', txt: (n) => `Earn ${n} fast-response bonuses`, min: 6, max: 12, step: 1, cash: 180 },
    { id: 'arrests', txt: (n) => `Make ${n} patrol arrests`, min: 6, max: 14, step: 2, cash: 160 },
    { id: 'warrants', txt: (n) => `Serve ${n} warrants in the field`, min: 2, max: 5, step: 1, cash: 450 },
    { id: 'stops', txt: (n) => `Conduct ${n} traffic & pedestrian stops`, min: 15, max: 35, step: 5, cash: 50 },
    { id: 'patrolCash', txt: (n) => `Raise $${n.toLocaleString()} from patrol enforcement`, min: 1500, max: 3500, step: 500, cash: 0.6 },
    { id: 'streak', txt: (n) => `Reach a ${n}-call success streak`, min: 8, max: 14, step: 2, cash: 160, max_: true },
    { id: 'runner', txt: (n) => `Catch ${n} running suspects`, min: 3, max: 6, step: 1, cash: 300 },
    { id: 'cleanday', txt: () => 'Finish a day with zero failed calls (min. 5 handled)', min: 1, max: 1, step: 1, cash: 2500 },
    { id: 'trustday', txt: () => 'End a day with public trust at 75% or higher', min: 1, max: 1, step: 1, cash: 2000 },
    { id: 'major', txt: () => 'Resolve a major incident', min: 1, max: 1, step: 1, cash: 3000 },
    { id: 'violent', txt: (n) => `Resolve ${n} violent-crime calls`, min: 4, max: 8, step: 1, cash: 300 },
  ];
  G.POOL = POOL;

  // ---- Commendations: permanent, one-time, award coins ----
  const ACH = [
    { id: 'first', name: 'First Transmission', desc: 'Clear your first call.', key: 'calls', n: 1, coins: 1, icon: '📻' },
    { id: 'calls100', name: 'Seasoned Dispatcher', desc: 'Clear 100 calls (lifetime).', key: 'calls', n: 100, coins: 2, icon: '🎧' },
    { id: 'calls1000', name: 'Voice of the County', desc: 'Clear 1,000 calls (lifetime).', key: 'calls', n: 1000, coins: 5, icon: '🏛' },
    { id: 'warrant1', name: 'Paper Served', desc: 'Serve your first warrant.', key: 'warrants', n: 1, coins: 1, icon: '📄' },
    { id: 'warrants50', name: 'Fugitive Task Force', desc: 'Serve 50 warrants (lifetime).', key: 'warrants', n: 50, coins: 3, icon: '🔗' },
    { id: 'arrests100', name: 'Proactive Patrol', desc: 'Make 100 patrol arrests (lifetime).', key: 'arrests', n: 100, coins: 3, icon: '🚔' },
    { id: 'stops500', name: 'Traffic Enforcement Medal', desc: 'Conduct 500 stops (lifetime).', key: 'stops', n: 500, coins: 3, icon: '🚦' },
    { id: 'p1x25', name: 'Code 3 Specialist', desc: 'Resolve 25 Priority 1 calls (lifetime).', key: 'p1', n: 25, coins: 2, icon: '🚨' },
    { id: 'major1', name: 'Incident Commander', desc: 'Resolve a major incident.', key: 'major', n: 1, coins: 2, icon: '⭐' },
    { id: 'major10', name: 'Crisis Veteran', desc: 'Resolve 10 major incidents (lifetime).', key: 'major', n: 10, coins: 4, icon: '🎖' },
    { id: 'runner50', name: 'Nowhere to Run', desc: 'Catch 50 running suspects (lifetime).', key: 'runner', n: 50, coins: 3, icon: '🐕' },
    { id: 'streak25', name: 'Unbroken Line', desc: 'Reach a 25-call success streak.', key: 'streak', n: 25, coins: 3, icon: '🔥', max: true },
    { id: 'trust95', name: 'Pillar of the Community', desc: 'Reach 95% public trust.', key: 'trust', n: 95, coins: 3, icon: '🤝', max: true },
    { id: 'zones6', name: 'One County', desc: 'Hold contracts for all six areas.', key: 'zones', n: 6, coins: 4, icon: '🗺', max: true },
    { id: 'units40', name: 'Full Roster', desc: 'Field 40 units at once.', key: 'units', n: 40, coins: 3, icon: '👮', max: true },
    { id: 'prestige1', name: 'Retired With Honors', desc: 'Retire a watch.', key: 'prestige', n: 1, coins: 2, icon: '🏅' },
    { id: 'daily3', name: 'Reliable', desc: 'Complete every daily challenge on 3 days.', key: 'dailyDays', n: 3, coins: 3, icon: '📅' },
    { id: 'dstreak7', name: 'Seven Straight', desc: 'Keep a 7-day daily challenge streak.', key: 'dstreak', n: 7, coins: 6, icon: '🗓', max: true },
  ];
  G.ACH = ACH;

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayNum = (s) => Math.round(new Date(s + 'T12:00:00').getTime() / 86400000);
  function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909), (h >>>= 0) / 4294967296)); }

  function meta() {
    const m = S.meta;
    if (!m.life) m.life = {};
    if (!m.ach) m.ach = {};
    if (!m.daily) m.daily = { date: null, list: [], streak: 0, lastFull: null, allDone: false };
    return m;
  }
  G.roll = function () {
    const m = meta(), d = today();
    if (m.daily.date === d) return false;
    const r = seeded('scc-daily-' + d);
    const ids = POOL.map((p) => p.id);
    const list = [];
    while (list.length < 3) {
      const p = POOL[Math.floor(r() * POOL.length)];
      if (list.some((x) => x.id === p.id)) continue;
      // at most one "one-shot" goal a day
      if (p.max === 1 && list.some((x) => POOL.find((q) => q.id === x.id).max === 1)) continue;
      const steps = Math.floor((p.max - p.min) / p.step) + 1;
      const n = p.min + Math.floor(r() * steps) * p.step;
      list.push({ id: p.id, n, prog: 0, done: false });
    }
    // a missed day breaks the streak
    if (m.daily.lastFull && dayNum(d) - dayNum(m.daily.lastFull) > 1) m.daily.streak = 0;
    m.daily.date = d; m.daily.list = list; m.daily.allDone = false;
    G.dirty = true;
    return true;
  };
  // ---- Weekly contracts: two long goals, reset every Monday ----
  const weekKey = () => { const d = new Date(); const day = (d.getDay() + 6) % 7; const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day); return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`; };
  G.week = function () {
    const m = meta(), k = weekKey();
    if (!m.weekly || m.weekly.key !== k) {
      const r = seeded('scc-week-' + k), list = [];
      const pool = POOL.filter((p) => p.max > 1 && !p.max_);
      while (list.length < 2) {
        const p = pool[Math.floor(r() * pool.length)];
        if (list.some((x) => x.id === p.id)) continue;
        const steps = Math.floor((p.max - p.min) / p.step) + 1;
        list.push({ id: p.id, n: (p.min + Math.floor(r() * steps) * p.step) * 5, prog: 0, done: false });
      }
      m.weekly = { key: k, list };
      G.dirty = true;
    }
    return m.weekly;
  };
  G.weekReward = (c) => { const d = G.rewardOf(c); return { cash: d.cash * 3, coins: 4 }; };
  G.rewardOf = (c) => {
    const p = POOL.find((q) => q.id === c.id);
    const cash = Math.round((p.id === 'patrolCash' ? c.n * p.cash : c.n * p.cash) / 50) * 50;
    return { cash: Math.max(500, cash), coins: 1 };
  };
  G.text = (c) => POOL.find((q) => q.id === c.id).txt(c.n);

  // progress hook: key, amount (or absolute value when max=true)
  S.track = function (key, amt, isMax) {
    if (!S.meta) return;
    const m = meta();
    amt = amt === undefined ? 1 : amt;
    if (isMax) m.life[key] = Math.max(m.life[key] || 0, amt);
    else m.life[key] = (m.life[key] || 0) + amt;
    G.roll();
    for (const c of m.daily.list) {
      if (c.id !== key || c.done) continue;
      const p = POOL.find((q) => q.id === c.id);
      c.prog = p.max_ || isMax ? Math.max(c.prog, amt) : c.prog + amt;
      if (c.prog >= c.n) {
        c.done = true; c.prog = c.n;
        const rw = G.rewardOf(c);
        if (S.st) S.st.money += rw.cash;
        m.coins += rw.coins; m.lifetimeCoins += rw.coins;
        S.emit('daily', { txt: G.text(c), cash: rw.cash, coins: rw.coins });
        if (m.daily.list.every((x) => x.done) && !m.daily.allDone) {
          m.daily.allDone = true;
          m.daily.streak = m.daily.lastFull && dayNum(m.daily.date) - dayNum(m.daily.lastFull) === 1 ? m.daily.streak + 1 : 1;
          m.daily.lastFull = m.daily.date;
          const bonus = 2 + Math.min(5, m.daily.streak - 1);
          m.coins += bonus; m.lifetimeCoins += bonus;
          m.life.dailyDays = (m.life.dailyDays || 0) + 1;
          S.emit('dailyAll', { streak: m.daily.streak, coins: bonus });
          checkAch('dailyDays', m.life.dailyDays);
          checkAch('dstreak', m.daily.streak);
        }
      }
    }
    if (!isMax) for (const c of G.week().list) {
      if (c.id !== key || c.done) continue;
      c.prog = Math.min(c.n, c.prog + amt);
      if (c.prog >= c.n) {
        c.done = true;
        const rw = G.weekReward(c);
        if (S.st) S.st.money += rw.cash;
        m.coins += rw.coins; m.lifetimeCoins += rw.coins;
        S.emit('weekly', { txt: G.text(c), cash: rw.cash, coins: rw.coins });
      }
    }
    checkAch(key, m.life[key]);
    G.dirty = true;
  };
  function checkAch(key, v) {
    const m = meta();
    for (const a of ACH) {
      if (a.key !== key || m.ach[a.id] || !(v >= a.n)) continue;
      m.ach[a.id] = Date.now();
      m.coins += a.coins; m.lifetimeCoins += a.coins;
      S.emit('ach', a);
    }
  }
  G.progressOf = (a) => Math.min(a.n, (meta().life[a.key] || 0));
  G.msToReset = () => { const d = new Date(); const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); return n - d; };
  G.summary = () => { const m = meta(); G.roll(); return { done: m.daily.list.filter((c) => c.done).length, total: m.daily.list.length, streak: m.daily.streak }; };

  // periodic checks for "max"-type stats, called from the game loop
  let acc = 0;
  G.tick = function (dt) {
    acc += dt;
    if (acc < 3 || !S.st) return;
    acc = 0;
    const st = S.st;
    if (G.roll()) S.emit('dailyNew');
    S.track('trust', Math.round(st.trust), true);
    S.track('zones', Object.keys(st.zones).length, true);
    S.track('units', st.units.length, true);
    S.track('streak', st.stats.streak, true);
    if (G.dirty) { G.dirty = false; S.saveMeta(); }
  };
})();
