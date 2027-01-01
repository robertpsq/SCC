// SCC — DOM user interface
(function () {
  const S = SCC;
  const $ = (id) => document.getElementById(id);
  const TYPES = S.UNIT_TYPES;
  const U = (S.ui = { selCall: null, selUnits: new Set(), speed: 1, lastSpeed: 1, ufilter: 'all', hqTab: 'jur', hqStation: 'davis', equipType: 'patrol', modal: null, dayReports: true });
  // only touch the DOM when the markup actually changed (keeps hover/clicks stable)
  const setHTML = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString();
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const capChip = (c, cls, txt) => { const k = S.CAPS[c]; return `<span class="chip ${cls || ''}" style="color:${k.color};border-color:${k.color}">${txt || k.short}</span>`; };
  U.money = money;

  U.stateName = function (u) {
    if (u.state === 'avail') return TYPES[u.type].standby ? 'STANDBY' : '10-8';
    if (u.state === 'returning') return '10-19';
    if (u.state === 'patrol') return '10-8 PATROL';
    if (u.state === 'stop') return '10-6 STOP';
    if (u.state === 'transport') return '10-15 TRANSPORT';
    if (u.state === 'break') return '10-7 BREAK';
    if (u.state === 'enroute') { const c = S.getCall(u.call); return '10-4 ▸ ' + (c ? c.code : ''); }
    if (u.state === 'onscene') { const c = S.getCall(u.call); return '10-97 ' + (c ? c.code : ''); }
    if (u.state === 'oos') return '10-7 ' + mmss(u.oos);
    if (u.state === 'down') return '998 DOWN';
    return u.state;
  };
  function stateCls(u) { return u.state === 'avail' && TYPES[u.type].standby ? 'standby' : u.state === 'patrol' ? 'avail' : u.state === 'break' ? 'oos' : u.state; }

  // ---------- selection ----------
  U.selectCall = function (id) {
    if (U.selCall !== id) U.selUnits.clear();
    U.selCall = id;
    const c = S.getCall(id);
    if (c) {
      const cam = S.map.cam;
      const far = Math.abs(c.x - cam.x) * cam.z > 300 || Math.abs(c.y - cam.y) * cam.z > 250;
      if (far) S.map.focus(c.x, c.y, Math.max(cam.z, 1.6));
    }
    if (S.st.tut === 0) S.st.tut = 1;
    S.audio.play('click');
    U.render(true);
  };
  U.clearSel = function () { U.selCall = null; U.selUnits.clear(); U.render(true); };
  U.clickUnit = function (id) {
    const u = S.unitById(id);
    if (!u) return;
    if (U.selCall) {
      const c = S.getCall(U.selCall);
      if (!c) return;
      if (U.selUnits.has(id)) U.selUnits.delete(id);
      else if (canPick(u, c)) U.selUnits.add(id);
      else if (!S.canSend(u, c)) U.toast('SEB ON STANDBY', 'SEB only deploys to calls that need a tactical response.', 'bad');
      S.audio.play('click');
    } else {
      S.map.focus(u.x, u.y, Math.max(S.map.cam.z, 2.2));
    }
    U.render(true);
  };
  function canPick(u, c) {
    if (c.units.includes(u.id) || !S.canSend(u, c)) return false;
    if (S.isAvail(u)) return true;
    if (u.state === 'enroute') { const o = S.getCall(u.call); return o && o.pr > c.pr; }
    return false;
  }
  U.clickStation = function (s) {
    if (S.st.stations[s.id]) { U.hqStation = s.id; U.openHQ('fleet'); }
    else U.openHQ('jur');
  };
  U.clickZone = function (z) { if (!S.st.zones[z.id]) U.openHQ('jur'); else U.clearSel(); };
  U.recommend = function () {
    const c = S.getCall(U.selCall);
    if (!c || c.state === 'done') return;
    const rec = S.recommend(c, { divert: c.pr === 1 });
    U.selUnits = new Set(rec.map((u) => u.id));
    if (!rec.length) U.toast('NO UNITS', 'No suitable units are available right now.', 'bad');
    S.audio.play('click');
    U.render(true);
  };
  U.dispatchSel = function () {
    const c = S.getCall(U.selCall);
    if (!c || !U.selUnits.size) return;
    const n = S.dispatch(c.id, [...U.selUnits]);
    if (!n) return;
    if (S.st.tut === 1) S.st.tut = 2;
    U.selUnits.clear();
    // advance to the next waiting call
    const next = sortedCalls().find((x) => (x.state === 'pending' || x.state === 'backup') && x.id !== c.id);
    U.selCall = next ? next.id : null;
    U.render(true);
  };
  U.nextCall = function () {
    const list = sortedCalls().filter((c) => c.state !== 'done');
    if (!list.length) return;
    const i = list.findIndex((c) => c.id === U.selCall);
    U.selectCall(list[(i + 1) % list.length].id);
  };

  function sortedCalls() {
    const rank = (c) => (c.state === 'backup' ? 0 : c.state === 'pending' ? 1 : c.state === 'done' ? 3 : 2);
    return S.st.calls.slice().sort((a, b) => rank(a) - rank(b) || a.pr - b.pr || a.hold - b.hold || a.id - b.id);
  }

  // expected success, averaging over unknown suspect status
  function estimate(c, units) {
    const dist = S.SUSPECTS[c.t];
    if (c.susKnown || !c.sus || !dist) return S.evaluate(c, units);
    let acc = 0, ev0 = null;
    for (const k of ['on', 'run', 'goa']) if (dist[k]) { const ev = S.evaluate(c, units, { assume: k }); acc += dist[k] * ev.chance; ev0 = ev0 || ev; }
    return Object.assign({}, ev0, { chance: acc });
  }

  // ---------- rendering ----------
  let lastList = 0;
  U.render = function (force) {
    const st = S.st;
    if (!st) return;
    const now = performance.now();
    if (!force && now - lastList < 220) return;
    lastList = now;
    renderTop(); renderCalls(); renderUnits();
    U._keep = $('picker') ? $('picker').scrollTop : 0;
    renderDetail(); _fixPick(); renderHint(); renderBoard();
    if (S.logDirty) renderLog();
    if (U.modal === 'hq') refreshHQMoney();
  };

  function renderTop() {
    const st = S.st;
    $('dayLbl').textContent = 'DAY ' + st.day + (S.isNight() ? ' · NIGHT' : '');
    $('clock').textContent = S.fmtClock(st.clock);
    { const ct = '🪙 ' + S.meta.coins + (st.buffs && st.buffs.directive > 0 ? ' ⭐' : ''); const ce = $('coinBtn'); if (ce && ce.textContent !== ct) ce.textContent = ct; }
    const wx = S.wx(); const lv = S.trafficLevel(); const wt = `${wx.icon} ${wx.name.toUpperCase()}` + (lv > 0.35 ? ' · 🚗 RUSH HOUR' : ''); const we = $('wxLbl'); if (we && we.textContent !== wt) { we.textContent = wt; we.title = wx.desc; }
    $('money').textContent = money(st.money);
    $('money').style.color = st.money < 0 ? 'var(--p1)' : '';
    const net = S.income() - S.payroll();
    $('net').textContent = (net >= 0 ? '+' : '') + money(net) + '/hr';
    $('net').style.color = net >= 0 ? 'var(--green)' : 'var(--p1)';
    $('trustN').textContent = Math.round(st.trust) + '%';
    $('trustBar').style.width = st.trust + '%';
    $('trustBar').className = st.trust < 25 ? 'low' : '';
    const r = S.RANKS[st.rank], nx = S.RANKS[st.rank + 1];
    $('rankName').textContent = r.name;
    $('xpN').textContent = nx ? `${st.xp} / ${nx.xp} XP` : `${st.xp} XP · MAX`;
    $('xpBar').style.width = nx ? ((st.xp - r.xp) / (nx.xp - r.xp)) * 100 + '%' : '100%';
    document.querySelectorAll('#speed button').forEach((b) => b.classList.toggle('on', +b.dataset.s === U.speed));
    const as = $('autoState');
    if (!st.auto.level) { as.textContent = 'LOCKED'; as.className = ''; }
    else { as.textContent = (st.auto.on ? 'ON ' : 'OFF ') + ['', 'I', 'II', 'III'][st.auto.level]; as.className = st.auto.on ? 'on' : ''; }
    $('rate').textContent = `~${(S.callRate() * 60).toFixed(1)} calls/hr · ${st.units.length} units · payroll ${money(S.payroll())}/hr`;
  }

  function reqChips(c) {
    const us = c.units.map(S.unitById).filter(Boolean);
    const ev = S.evaluate(c, us);
    let h = '';
    for (const cap of Object.keys(c.req)) {
      for (let i = 0; i < c.req[cap]; i++) h += capChip(cap, i < ev.fill[cap] ? '' : 'off');
    }
    for (const b of c.bonus) h += capChip(b, ev.bonusHits.includes(b) ? 'bonus' : 'bonus off', '+' + S.CAPS[b].short);
    return h;
  }

  function renderCalls() {
    const st = S.st;
    const list = sortedCalls();
    const pend = list.filter((c) => c.state === 'pending' || c.state === 'backup').length;
    $('callCnt').textContent = list.filter((c) => c.state !== 'done').length;
    $('pendCnt').innerHTML = pend ? `<span style="color:var(--p1)">${pend} WAITING</span>` : '<span style="color:var(--green)">ALL COVERED</span>';
    let h = '';
    for (const c of list) {
      const us = c.units.map(S.unitById).filter(Boolean);
      let status = '', col = '#fff', bar = null;
      if (c.state === 'done') {
        status = c.result && c.result.ok ? `✔ 10-98 · +${money(c.result.reward)}` : c.result && c.result.expired ? '✖ NO RESPONSE' : '✖ FAILED';
        col = c.result && c.result.ok ? 'var(--green)' : 'var(--p1)';
      } else if (c.state === 'pending') {
        status = `AWAITING UNITS · ${mmss(c.hold)}`; col = c.hold / c.holdMax < 0.3 ? 'var(--p1)' : 'var(--text)'; bar = c.hold / c.holdMax;
      } else if (c.state === 'aid') {
        status = `${c.agency} HANDLING · MUTUAL AID`; col = 'var(--dim)'; bar = null;
      } else if (c.state === 'backup') {
        status = c.wait === 'assist' ? `REQ ${c.want.map((w) => S.CAPS[w].short).join('/')} · ${mmss(c.hold)}` : `BACKUP REQUESTED · ${mmss(c.hold)}`;
        col = 'var(--p2)'; bar = c.hold / c.holdMax;
      } else {
        const on = us.filter((u) => u.state === 'onscene').length;
        const enr = us.filter((u) => u.state === 'enroute');
        if (enr.length) {
          const eta = Math.max(...enr.map((u) => S.eta(u, c.x, c.y)));
          status = `${enr.length} EN ROUTE · ETA ${mmss(eta)}` + (on ? ` · ${on} 10-97` : '');
          col = 'var(--p2)';
        } else { status = `ON SCENE · ${Math.round((c.scene / c.sceneMax) * 100)}%`; col = 'var(--p3)'; bar = c.scene / c.sceneMax; }
        if (c.moving && !c.stopped) status = `PURSUIT · ${status}`;
      }
      const sus = c.sus && c.susKnown ? `<span class="sus" style="color:${S.SUS_INFO[c.sus].col}">${S.SUS_INFO[c.sus].short}</span>` : '';
      h += `<div class="call p${c.pr} ${c.state} ${c.major ? 'major' : ''} ${c.id === U.selCall ? 'sel' : ''}" data-id="${c.id}" style="${c.state === 'done' ? 'opacity:.55' : ''}">
        <div class="r1"><span class="pr p${c.pr}">P${c.pr}</span><span class="code">${c.code}</span><span class="nm">${c.name}</span>${sus}</div>
        <div class="loc">📍 ${c.loc}</div>
        <div class="st"><span style="color:${col}">${status}</span><span class="chips">${c.state === 'done' ? '' : reqChips(c)}</span></div>
        ${bar !== null ? `<div class="tb"><i style="width:${bar * 100}%;background:${c.state === 'active' ? 'var(--p3)' : bar < 0.3 ? 'var(--p1)' : '#cfd8e3'}"></i></div>` : ''}
      </div>`;
    }
    if (!list.length) h = `<div style="padding:30px 16px;color:var(--dim);text-align:center">No active incidents.<br><span style="font-size:11px">All quiet on the radio… for now.</span></div>`;
    setHTML($('calls'), h);
  }

  function renderUnits() {
    const st = S.st;
    const call = U.selCall ? S.getCall(U.selCall) : null;
    $('unitCnt').textContent = `${st.units.filter((u) => S.isAvail(u)).length}/${st.units.length}`;
    let h = '';
    for (const s of S.STATIONS) {
      if (!st.stations[s.id]) continue;
      let us = st.units.filter((u) => u.st === s.id && !S.isCountyTeam(u));
      if (U.ufilter === 'avail') us = us.filter(S.isAvail);
      if (U.ufilter === 'busy') us = us.filter((u) => !S.isAvail(u));
      if (call) us.sort((a, b) => (canPick(b, call) - canPick(a, call)) || S.eta(a, call.x, call.y) - S.eta(b, call.x, call.y));
      h += `<div class="stn"><span>★ ${s.name}</span><span>${S.stationCount(s.id)}/${S.STATION_CAP}</span></div>`;
      for (const u of us) {
        const t = TYPES[u.type];
        const pickable = call ? canPick(u, call) : true;
        const eta = call && pickable ? `<span class="eta">${mmss(S.eta(u, call.x, call.y))}</span>` : '';
        h += `<div class="unit ${U.selUnits.has(u.id) ? 'sel' : ''} ${call && !pickable ? 'no' : ''}" data-id="${u.id}" title="${u.long} — ${t.vehicle}">
          <span class="dot" style="background:${S.map.TYPE_COL[u.type]}"></span><span class="cs">${u.cs}${u.partner ? '<sup class="pb">2</sup>' : ''}</span>
          <span class="ty">${t.name}${eta}</span><span class="ust ${stateCls(u)}">${U.stateName(u)}</span>${t.standby ? '' : `<i class="fat" title="Fatigue ${Math.round(u.fat || 0)}%" style="--f:${Math.round(u.fat || 0)}%;--fc:${(u.fat || 0) >= 70 ? 'var(--p1)' : (u.fat || 0) >= 45 ? 'var(--gold)' : 'var(--green)'}"></i>`}</div>`;
      }
    }
    // county-wide teams
    let cu = st.units.filter(S.isCountyTeam);
    if (cu.length) {
      if (U.ufilter === 'avail') cu = cu.filter(S.isAvail);
      if (U.ufilter === 'busy') cu = cu.filter((u) => !S.isAvail(u));
      if (call) cu.sort((a, b) => (canPick(b, call) - canPick(a, call)) || S.eta(a, call.x, call.y) - S.eta(b, call.x, call.y));
      h += `<div class="stn county"><span>✦ COUNTY-WIDE TEAMS</span><span>AIR ${S.teamCount('aero')}/${S.TEAMS.aero.max} · SEB ${S.teamCount('seb')}/${S.TEAMS.seb.max}</span></div>`;
      for (const u of cu) {
        const t = TYPES[u.type];
        const pickable = call ? canPick(u, call) : true;
        const eta = call && pickable ? `<span class="eta">${mmss(S.eta(u, call.x, call.y))}</span>` : '';
        h += `<div class="unit ${U.selUnits.has(u.id) ? 'sel' : ''} ${call && !pickable ? 'no' : ''}" data-id="${u.id}" title="${u.long} — ${t.vehicle} · based at ${S.STMAP[u.st].name}">
          <span class="dot" style="background:${S.map.TYPE_COL[u.type]}"></span><span class="cs">${u.cs}</span>
          <span class="ty">${t.name}${eta}</span><span class="ust ${stateCls(u)}">${U.stateName(u)}</span><i></i></div>`;
      }
    }
    setHTML($('units'), h);
  }

  function renderDetail() {
    const el = $('detail');
    const c = U.selCall ? S.getCall(U.selCall) : null;
    if (!c || c.state === 'done') { if (c && c.state === 'done') U.selCall = null; el.classList.add('hidden'); el._h = null; return; }
    el.classList.remove('hidden');
    const assigned = c.units.map(S.unitById).filter(Boolean);
    const sel = [...U.selUnits].map(S.unitById).filter(Boolean);
    const all = assigned.concat(sel);
    const ev = estimate(c, all);
    let slots = '';
    for (const cap of Object.keys(c.req)) {
      const k = S.CAPS[cap];
      const subs = ev.subs.filter((x) => x === cap).length;
      for (let i = 0; i < c.req[cap]; i++) {
        const cls = i < ev.fill[cap] ? '' : i < ev.fill[cap] + subs ? 'sub' : 'empty';
        slots += `<span class="slot ${cls}" style="color:${k.color};border-color:${k.color}" title="${cls === 'sub' ? 'Filled by a substitute unit (reduced effectiveness)' : k.name}">${k.short}${cls === 'sub' ? '~' : ''}</span>`;
      }
    }
    let bonus = '';
    for (const b of c.bonus) { const k = S.CAPS[b]; bonus += `<span class="slot bonus ${ev.bonusHits.includes(b) ? '' : 'empty'}" style="color:${k.color};border-color:${k.color}" title="Optional — raises success and reward">+${k.short}</span>`; }
    const pct = Math.round(ev.chance * 100);
    const pcol = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--p2)' : 'var(--p1)';
    const si = c.sus ? S.SUS_INFO[c.susKnown ? c.sus : 'unk'] : null;
    let susLine = '';
    if (si) {
      susLine = `<div class="kv"><span>Suspect</span><b style="color:${si.col}">${si.label}</b></div>`;
      if (c.susKnown && si.tip) susLine += `<div class="warnline">➜ ${si.tip}.</div>`;
      if (!c.susKnown) {
        const d = S.SUSPECTS[c.t];
        const parts = [];
        if (d.on) parts.push(`${Math.round(d.on * 100)}% on scene`);
        if (d.run) parts.push(`${Math.round(d.run * 100)}% running`);
        if (d.goa) parts.push(`${Math.round(d.goa * 100)}% GOA`);
        susLine += `<div class="asg">Likely: ${parts.join(' · ')} — revealed when units arrive.</div>`;
      }
    }
    const warn = [];
    if (ev.missing.length) warn.push(`Missing: ${[...new Set(ev.missing)].map((m) => S.CAPS[m].name).join(', ')} — heavy penalty.`);
    if (ev.subs.length) warn.push(`Substitutes in use for ${[...new Set(ev.subs)].map((m) => S.CAPS[m].short).join(', ')}.`);
    if (c.state === 'backup') warn.unshift(c.wait === 'assist' ? `Deputies on scene request ${c.want.map((w) => S.CAPS[w].name).join(' or ')}!` : '997 — deputies on scene request backup!');
    const asg = assigned.map((u) => `${u.cs} <span style="color:var(--dim2)">(${U.stateName(u)})</span>`).join(', ');
    // ---- unit picker ----
    const need = {};
    const evA = S.evaluate(c, all);
    for (const k of Object.keys(c.req)) need[k] = c.req[k] - evA.fill[k];
    const wants = c.state === 'backup' && c.wait === 'assist' ? c.want : [];
    const rows = [];
    for (const un of S.st.units) {
      if (c.units.includes(un.id) || un.state === 'down' || un.state === 'oos') continue;
      const isSel = U.selUnits.has(un.id);
      const ok = isSel || canPick(un, c);
      const standby = !S.canSend(un, c);
      if (!ok && !standby) continue;
      const caps = TYPES[un.type].caps;
      let delta = 0;
      if (!standby) {
        if (isSel) delta = ev.chance - estimate(c, all.filter((x) => x !== un)).chance;
        else delta = estimate(c, all.concat([un])).chance - ev.chance;
      }
      let role = 'Extra unit', rc = 'var(--dim)';
      if (standby) { role = 'SEB standby — tactical calls only'; rc = '#fca5a5'; }
      else if (wants.some((w) => caps.includes(w))) { role = c.sus === 'run' ? 'Catches the runner' : 'Investigates the case'; rc = 'var(--p2)'; }
      else if (caps.some((k) => c.req[k] && (isSel ? true : need[k] > 0))) { const k = caps.find((q) => c.req[q]); role = `Fills ${S.CAPS[k].short} slot`; rc = S.CAPS[k].color; }
      else if (caps.some((k) => c.bonus.includes(k))) { const k = caps.find((q) => c.bonus.includes(q)); role = `+${S.CAPS[k].short} support`; rc = S.CAPS[k].color; }
      else if (delta > 0.04) { role = 'Substitute'; rc = 'var(--dim)'; }
      if (un.partner && !standby) role += ' · 2-deputy car';
      const home = S.STMAP[un.st] && S.STMAP[un.st].zone;
      if (home && c.zone && home !== c.zone) role += ` · from ${S.ZMAP[home].name.replace('Blaine County — ', '').replace(' Los Santos', ' LS')}`;
      rows.push({ un, isSel, standby, delta, role, rc, eta: S.eta(un, c.x, c.y) });
    }
    // Order is fixed when the card opens, so rows don't jump under the cursor when units are ticked.
    const key = rows.map((r) => r.un.id).sort((p, q) => p - q).join(',');
    if (!U._ord || U._ord.call !== c.id || U._ord.key !== key) {
      const ids = rows.slice().sort((a, b) => (a.standby - b.standby) || (b.delta + (b.isSel ? 1 : 0) - a.delta - (a.isSel ? 1 : 0)) || (a.eta - b.eta)).map((r) => r.un.id);
      U._ord = { call: c.id, key, ids };
    }
    const ord = U._ord.ids;
    rows.sort((a, b) => ord.indexOf(a.un.id) - ord.indexOf(b.un.id));
    const picker = rows.slice(0, 24).map((r) => {
      const t = TYPES[r.un.type];
      const d = Math.round(r.delta * 100);
      return `<div class="pick ${r.isSel ? 'on' : ''} ${r.standby ? 'dis' : ''}" data-pick="${r.un.id}">
        <span class="cb">${r.isSel ? '✔' : ''}</span>
        <span class="dot" style="background:${S.map.TYPE_COL[r.un.type]}"></span>
        <span class="pcs mono">${r.un.cs}</span>
        <span class="pty">${t.name}<br><small style="color:${r.rc}">${r.role}</small></span>
        <span class="peta mono">${mmss(r.eta)}</span>
        <span class="pd mono" style="color:${d > 0 ? 'var(--green)' : 'var(--dim2)'}">${r.standby ? '—' : (d > 0 ? '+' : '') + d + '%'}</span>
      </div>`;
    }).join('') || '<div class="asg" style="padding:8px">No units available right now — wait for units to clear (10-8).</div>';
    const selTxt = '';
    const T = S.CALLMAP[c.t];
    setHTML(el, `
      <div class="hd"><span class="pr p${c.pr}" style="font:700 11px Consolas;padding:2px 6px;border-radius:3px;color:#07090d">P${c.pr} ${c.pr === 1 ? 'EMERGENT' : c.pr === 2 ? 'URGENT' : 'ROUTINE'}</span>
        <span class="code" style="color:${S.map.PR_COL[c.pr]}">${c.code}</span><span class="nm">${c.name}</span><button class="x" data-act="close">✕</button></div>
      <div class="desc">${c.desc}</div>
      <div class="kv"><span>Location</span><b>${c.loc}</b></div>
      <div class="kv"><span>Jurisdiction</span><b>${S.ZMAP[c.zone] ? S.ZMAP[c.zone].name : '—'}</b></div>
      <div class="kv"><span>${c.state === 'pending' ? 'RP on the line' : c.state === 'backup' ? 'Request expires' : 'Time on scene'}</span><b>${c.state === 'active' ? Math.round((c.scene / c.sceneMax) * 100) + '%' : mmss(c.hold)}</b></div>
      <div class="kv"><span>Reward</span><b style="color:var(--green)">${money(T.reward)}${c.major ? ' ×2 trust' : ''}</b></div>
      ${susLine}
      <h4>REQUIRED RESPONSE</h4><div class="slots">${slots}</div>
      ${bonus ? `<h4>OPTIONAL SUPPORT</h4><div class="slots">${bonus}</div>` : ''}
      ${asg ? `<div class="asg" style="margin-top:8px">Assigned: ${asg}</div>` : ''}
      <div class="asg warnslot">Selected: ${selTxt ? `<b style="color:#fff">${selTxt}</b>` : '<span style="color:var(--dim2)">none yet, tick units below</span>'}</div>
      <h4 style="display:flex;justify-content:space-between"><span>PICK UNITS TO SEND</span><span style="color:var(--dim2)">ETA · ADDS</span></h4>
      <div class="picker" id="picker">${picker}</div>
      <div class="chance"><span class="pct" style="color:${pcol}">${pct}%</span><div class="bar"><i style="width:${pct}%;background:${pcol}"></i></div><span style="color:var(--dim);font-size:11px">chance of success</span></div>
      <div class="warnline warnslot" title="${warn.join(' ')}">${warn.length ? '⚠ ' + warn.join(' · ') : ''}</div>
      ${c.state === 'pending' && !c.major && !assigned.length ? `<div class="resp"><button class="rbtn aid" data-act="aid" ${S.st.money >= S.aidCost(c) ? '' : 'disabled'} title="Hand this call to ${S.aidAgency(c)}. No reward, small trust cost — but it won't fail.">🤝 ${S.aidAgency(c)} · ${money(S.aidCost(c))}</button></div>` : ''}
      <div class="btnrow">
        <button class="btn" data-act="rec" title="Select the best nearby units automatically">AUTO-PICK <small>[R]</small></button>
        <button class="btn go ${c.pr === 1 ? 'p1' : ''}" data-act="disp" ${sel.length ? '' : 'disabled'} style="flex:1.6">${sel.length ? `${assigned.length ? 'SEND' : 'DISPATCH'} ${sel.length} UNIT${sel.length > 1 ? 'S' : ''}` : 'PICK AT LEAST 1 UNIT'} <small>[D]</small></button>
      </div>`);
  }

  function _fixPick() { const p = $('picker'); if (p && U._keep) p.scrollTop = U._keep; }
  function renderBoard() {
    const st = S.st;
    const busy = st.units.filter((u) => u.state !== 'avail' && u.state !== 'patrol').sort((a, b) => {
      const o = { down: 0, onscene: 1, enroute: 2, stop: 3, transport: 4, oos: 5, break: 6, returning: 7 };
      return o[a.state] - o[b.state] || (b.lastT || 0) - (a.lastT || 0);
    });
    let h = '';
    for (const u of busy) {
      const c = u.call ? S.getCall(u.call) : null;
      const asg = c ? `<span style="color:${S.map.PR_COL[c.pr]}">${c.code}</span> · ${c.loc}` : u.state === 'stop' ? `Self-initiated · ${u.act ? u.act.place : ''}` : u.state === 'break' ? `Meal break · ${S.STMAP[u.st].name}` : u.state === 'transport' ? `▸ ${S.STMAP[u.st].name} with prisoner` : u.state === 'returning' ? `▸ ${S.STMAP[u.st].name}` : u.state === 'oos' ? 'Out of service' : u.state === 'down' ? '<span style="color:var(--p1)">DEPUTY DOWN</span>' : '';
      const recent = u.lastT !== undefined && st.clock - u.lastT < 2;
      h += `<div class="brow ${recent ? 'live' : ''}" data-uid="${u.id}">
        <span class="dot" style="background:${S.map.TYPE_COL[u.type]}"></span><b class="mono">${u.cs}</b>
        <span class="ust ${stateCls(u)}">${U.stateName(u)}</span><span class="basg">${asg}</span>
        <span class="bmsg">${u.last ? '“' + u.last + '”' : ''}</span></div>`;
    }
    if (!busy.length) h = '<div style="padding:16px;color:var(--dim);text-align:center">All units 10-8 on patrol. No units committed.</div>';
    setHTML($('board'), h);
    $('boardCnt').textContent = busy.length;
    // transmit indicator
    const tx = S.tx, el = $('tx');
    const on = tx && performance.now() - tx.t < 1400;
    el.classList.toggle('on', !!on);
    $('txWho').textContent = on ? tx.who : 'CH. 1 CLEAR';
  }

  function renderLog() {
    S.logDirty = false;
    const el = $('log');
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
    el.innerHTML = S.st.log.slice(-70).map((l) => `<div class="ln ${l.cls}"><span class="t">${l.t}</span><span class="w">${l.who}</span><span class="m">${l.msg}</span></div>`).join('');
    if (atBottom) el.scrollTop = el.scrollHeight;
  }

  const HINTS = [
    '📞 A 911 call is holding. Click it in the INCIDENTS list or on the map.',
    'Tick units in the PICK UNITS list (each shows how much it adds to your odds), then press DISPATCH. AUTO-PICK (R) chooses for you.',
    'Units acknowledge 10-4 and respond. On 10-97 arrival they report whether the suspect is on scene, running, or GOA. Watch the radio.',
    'Nice work, deputy. Spend your budget in HQ (H): hire deputies, train specialists, expand beyond Davis.',
  ];
  let hintT = 0;
  function renderHint() {
    const st = S.st, el = $('hint');
    let show = null;
    if (st.tut === 0 && st.calls.some((c) => c.state === 'pending')) show = HINTS[0];
    else if (st.tut === 1) show = HINTS[1];
    else if (st.tut === 2) { show = HINTS[2]; if (st.stats.handled + st.stats.failed > 0) { st.tut = 3; hintT = performance.now(); } }
    else if (st.tut === 3) { show = HINTS[3]; if (performance.now() - hintT > 14000) st.tut = 4; }
    if (show) { el.textContent = show; el.classList.remove('hidden'); } else el.classList.add('hidden');
  }

  U.toast = function (title, text, cls) {
    const d = document.createElement('div');
    d.className = 'toast ' + (cls || '');
    d.innerHTML = `<b>${title}</b>${text}`;
    $('toasts').appendChild(d);
    setTimeout(() => { d.style.transition = 'opacity .5s'; d.style.opacity = 0; setTimeout(() => d.remove(), 500); }, 5000);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  };
  U.banner = function (text) {
    const b = $('banner');
    b.textContent = text; b.classList.remove('hidden');
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(U._bt); U._bt = setTimeout(() => b.classList.add('hidden'), 4500);
    const e = $('edge'); e.classList.remove('alert'); void e.offsetWidth; e.classList.add('alert');
  };

  // ---------- Modals ----------
  U.openModal = function (kind, html) {
    U.modal = kind;
    $('mbox').innerHTML = html;
    $('modal').classList.remove('hidden');
    if (kind !== 'title') { if (U.speed) U.lastSpeed = U.speed; U.speed = 0; }
  };
  U.closeModal = function (resume) {
    const was = U.modal;
    U.modal = null;
    $('modal').classList.add('hidden');
    if (resume !== false && was !== 'title' && S.st && !S.st.over) U.speed = U.lastSpeed || 1;
    U.render(true);
  };
  const head = (title, extra) => `<div class="mhead"><h2>${title}</h2><span class="sp"></span>${extra || ''}<button class="mclose" data-act="mclose">✕</button></div>`;

  U.openHQ = function (tab) {
    if (tab) U.hqTab = tab;
    U.openModal('hq', '');
    renderHQ();
  };
  function refreshHQMoney() { const m = document.querySelector('#mbox .mny'); if (m) m.textContent = money(S.st.money); }
  function renderHQ() {
    const st = S.st;
    const tabs = [['sgt', 'FIELD SERGEANTS'], ['jur', 'JURISDICTIONS'], ['patrol', 'PATROL ENFORCEMENT'], ['fleet', 'FLEET & TRAINING'], ['equip', 'EQUIPMENT & QUALS'], ['dept', 'DEPARTMENT'], ['cad', 'CAD AUTOMATION'], ['pres', 'CHALLENGE COINS'], ['rec', 'RECORDS']];
    let body = '';
    const R = S.RANKS;
    if (U.hqTab === 'jur') {
      body = '<div class="grid">';
      for (const z of S.ZONES) {
        const owned = st.zones[z.id];
        const can = st.rank >= z.rank && st.money >= z.cost;
        const stns = S.STATIONS.filter((s) => s.zone === z.id);
        const stHtml = stns.map((s) => {
          if (st.stations[s.id]) return `<div class="meta"><span>★ ${s.name}</span><span style="color:var(--green)">ONLINE · ${S.stationCount(s.id)} units</span></div>`;
          if (s.main) return `<div class="meta"><span>★ ${s.name}</span><span>with contract</span></div>`;
          const ok = owned && st.rank >= s.rank && st.money >= s.cost;
          return `<div class="meta"><span>☆ ${s.name}</span><span>${owned ? '' : 'needs contract'}</span></div>
            ${owned ? `<button class="buy" data-act="buyStation" data-id="${s.id}" ${ok ? '' : 'disabled'}>BUILD ${money(s.cost)}${st.rank < s.rank ? ' · ' + R[s.rank].name : ''}</button>` : ''}`;
        }).join('');
        body += `<div class="card ${owned ? 'owned' : st.rank < z.rank ? 'locked' : ''}">
          <h3><span>${z.name}</span><span style="color:${owned ? 'var(--gold)' : 'var(--dim)'}">${owned ? 'PATROLLED' : z.rural ? 'COUNTY' : 'CITY'}</span></h3>
          <div class="d">${owned ? 'Under LSSD contract. Calls from this area come to your console.' : `Contract the LSSD to patrol ${z.name}. More calls, bigger budget, rarer incidents.`}</div>
          ${stHtml}
          ${owned ? '' : `<button class="buy" data-act="buyZone" data-id="${z.id}" ${can ? '' : 'disabled'}>SIGN CONTRACT ${money(z.cost)}${st.rank < z.rank ? ' · requires ' + R[z.rank].name : ''}</button>`}
        </div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'fleet') {
      const owned = S.STATIONS.filter((s) => st.stations[s.id]);
      if (!st.stations[U.hqStation]) U.hqStation = owned[0].id;
      const sid = U.hqStation;
      const n = S.stationCount(sid);
      body = `<div class="stsel">${owned.map((s) => `<b data-act="hqStation" data-id="${s.id}" class="${s.id === sid ? 'on' : ''}">${s.name} · ${S.stationCount(s.id)}</b>`).join('')}</div>`;
      body += `<div class="row2"><span>Station capacity <b style="color:var(--text)">${n}/${S.STATION_CAP}</b></span><span>Specialists are <b style="color:var(--gold)">trained from existing deputies</b>: promoting uses up an available unit of the source class at this station.</span></div><div class="grid">`;
      for (const key of S.UNIT_ORDER) {
        const t = TYPES[key];
        const cost = S.unitCost(key, sid);
        const rankOk = st.rank >= t.rank;
        const caps = t.caps.map((c) => capChip(c)).join(' ');
        const have = st.units.filter((u) => u.type === key).length;
        if (!t.from) {
          const ok = rankOk && st.money >= cost && n < S.STATION_CAP;
          body += `<div class="card"><h3><span>${t.name}</span><span class="chips">${caps}</span></h3><div class="d">${t.desc}<br><span style="color:var(--dim2)">${t.vehicle}</span></div>
            <div class="meta"><span>Upkeep ${money(t.upkeep)}/hr · Speed ${t.speed}</span><span>Fleet: ${have}</span></div>
            <button class="buy" data-act="buyUnit" data-id="${key}" ${ok ? '' : 'disabled'}>HIRE DEPUTY ${money(cost)}${n >= S.STATION_CAP ? ' · STATION FULL' : ''}</button></div>`;
        } else {
          const cands = S.promoteCandidates(key, sid);
          const full = S.teamFull(key), tm = t.team ? S.TEAMS[t.team] : null;
          const ok = rankOk && st.money >= cost && cands.length && !full;
          const fromName = TYPES[t.from].name;
          body += `<div class="card ${rankOk ? '' : 'locked'}"><h3><span>${t.name}</span><span class="chips">${caps}</span></h3><div class="d">${t.desc}<br><span style="color:var(--dim2)">${t.vehicle}</span></div>
            <div class="meta"><span>Upkeep ${money(t.upkeep)}/hr · Speed ${t.speed}</span><span>${tm ? `<b style="color:${full ? 'var(--p1)' : 'var(--gold)'}">County team ${S.teamCount(t.team)}/${tm.max}</b>` : `Fleet: ${have}`}</span></div>
            <div class="meta"><span>Trained from: <b style="color:var(--text)">${fromName}</b></span><span style="color:${cands.length ? 'var(--green)' : 'var(--p1)'}">${cands.length} ready here</span></div>
            <button class="buy" data-act="promote" data-id="${key}" ${ok ? '' : 'disabled'}>${full ? `${tm.name.toUpperCase()} FULL (${tm.max})` : rankOk ? `TRAIN ${fromName.toUpperCase()} → ${t.name.toUpperCase()} ${money(cost)}${tm && !TYPES[t.from].team ? ' · FREES A SLOT' : ''}` : 'Requires ' + R[t.rank].name}</button></div>`;
        }
      }
      body += '</div><h4 style="color:var(--dim);letter-spacing:1.4px;font-size:10px;margin:16px 0 6px">UNITS AT THIS STATION</h4><table class="rec">';
      for (const u of S.stationUnits(sid).filter((x) => !S.isCountyTeam(x))) {
        const pbtn = S.PARTNER_TYPES.includes(u.type) ? (u.partner ? `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="unpartner" data-id="${u.id}" title="Back to a one-deputy car (lower payroll)">👥 PARTNERED ✕</button>` : `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="partner" data-id="${u.id}" ${st.money >= S.partnerCost() ? '' : 'disabled'} title="Add a second deputy: better odds on calls, stops, arrests and warrants; safer and less fatigue. Payroll x1.6 for this unit.">+ PARTNER ${money(S.partnerCost())}</button>`) : '';
        body += `<tr><td><b class="mono">${u.cs}</b>${u.partner ? ' <span class="pbadge" title="Two-deputy car">👥</span>' : ''} · ${TYPES[u.type].name}</td><td>${U.stateName(u)} ${pbtn} ${S.isAvail(u) && st.units.length > 1 ? `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="sell" data-id="${u.id}">DECOMMISSION +${money((u.value || 0) * 0.4)}</button>` : ''}</td></tr>`;
      }
      body += '</table>';
      const cu = st.units.filter(S.isCountyTeam);
      body += `<h4 style="color:var(--dim);letter-spacing:1.4px;font-size:10px;margin:16px 0 6px">COUNTY-WIDE TEAMS · AERO ${S.teamCount('aero')}/${S.TEAMS.aero.max} · SEB ${S.teamCount('seb')}/${S.TEAMS.seb.max} · don't use station slots</h4><table class="rec">`;
      for (const u of cu) body += `<tr><td><b class="mono">${u.cs}</b> · ${TYPES[u.type].name} <span style="color:var(--dim2)">(based at ${S.STMAP[u.st].name})</span></td><td>${U.stateName(u)} ${S.isAvail(u) ? `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="sell" data-id="${u.id}">DECOMMISSION +${money((u.value || 0) * 0.4)}</button>` : ''}</td></tr>`;
      if (!cu.length) body += '<tr><td style="color:var(--dim)">None yet. Train a Patrol deputy into Aero or SEB above.</td><td></td></tr>';
      body += '</table>';
    } else if (U.hqTab === 'equip') {
      body = `<div class="stsel">${S.UNIT_ORDER.map((k) => `<b data-act="equipType" data-id="${k}" class="${k === U.equipType ? 'on' : ''}">${TYPES[k].name}</b>`).join('')}</div><div class="grid">`;
      for (const up of S.CLASS_UP[U.equipType]) {
        const own = st.cup[up.id];
        const ok = !own && st.rank >= up.rank && st.money >= up.cost;
        const fx = Object.entries(up.fx).map(([k, v]) => ({ succ: `+${v * 100}% success`, spd: `+${v * 100}% speed`, scene: `-${v * 100}% time on scene`, safe: `-${v * 100}% injury risk`, run: `+${v * 100}% vs runners`, goa: `+${v * 100}% vs GOA`, armed: `+${v * 100}% on violent calls`, pursuit: `+${v * 100}% pursuits`, trust: `+${v * 100}% trust gained` }[k])).join(' · ');
        body += `<div class="card ${own ? 'owned' : st.rank < up.rank ? 'locked' : ''}"><h3><span>${up.name}</span>${own ? '<span style="color:var(--green)">ISSUED</span>' : ''}</h3>
          <div class="d">${up.desc}</div><div class="meta"><span style="color:var(--gold)">${fx}</span></div>
          ${own ? '' : `<button class="buy" data-act="classUp" data-id="${up.id}" ${ok ? '' : 'disabled'}>${st.rank >= up.rank ? 'PURCHASE ' + money(up.cost) : 'Requires ' + R[up.rank].name}</button>`}</div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'dept') {
      body = '<div class="grid">';
      for (const up of S.UPGRADES) {
        const lvl = S.up(up.id), max = up.costs.length;
        const done = lvl >= max;
        const ok = !done && st.rank >= up.rank[lvl] && st.money >= up.costs[lvl];
        body += `<div class="card ${done ? 'owned' : ''}"><h3><span>${up.name}</span><span class="pips">${up.costs.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></h3><div class="d">${up.desc}</div>
          ${done ? '<div class="meta"><span style="color:var(--green)">MAXED</span></div>' : `<button class="buy" data-act="upgrade" data-id="${up.id}" ${ok ? '' : 'disabled'}>${st.rank >= up.rank[lvl] ? `LEVEL ${lvl + 1} · ${money(up.costs[lvl])}` : 'Requires ' + R[up.rank[lvl]].name}</button>`}</div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'cad') {
      body = `<div class="row2"><span>Automated dispatch assigns the closest qualified units after a short delay, so you can focus on the hard calls.</span>
        ${st.auto.level ? `<button class="btn" style="flex:none" data-act="autoToggle">${st.auto.on ? 'TURN OFF' : 'TURN ON'}</button>` : ''}</div><div class="grid">`;
      for (let i = 1; i < S.AUTOCAD.length; i++) {
        const a = S.AUTOCAD[i];
        const own = st.auto.level >= i, next = st.auto.level + 1 === i;
        const ok = next && st.rank >= a.rank && st.money >= a.cost;
        body += `<div class="card ${own ? 'owned' : !next ? 'locked' : ''}"><h3><span>${a.name}</span>${own ? '<span style="color:var(--green)">INSTALLED</span>' : ''}</h3><div class="d">${a.desc}</div>
          <div class="meta"><span>Reaction delay ${a.delay}s</span></div>
          ${own ? '' : `<button class="buy" data-act="auto" ${ok ? '' : 'disabled'}>${st.rank >= a.rank ? 'INSTALL ' + money(a.cost) : 'Requires ' + R[a.rank].name}</button>`}</div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'pres') {
      body = presBody(true);
    } else if (U.hqTab === 'patrol') {
      const s = st.stats;
      body = `<div class="row2"><span>Idle units patrol their area. They run traffic stops, pedestrian stops and on-view arrests, pick up warrant suspects and recover stolen cars. It all earns county revenue. Units on patrol stay available for calls.</span>
        <button class="btn" style="flex:none" data-act="patrolToggle">${st.patrolOn ? 'PATROL: ON' : 'PATROL: OFF (units wait at station)'}</button></div>
        <div class="row2"><span>Stops: <b style="color:var(--text)">${s.stops}</b></span><span>Arrests: <b style="color:var(--text)">${s.arrests}</b></span><span>Warrants served: <b style="color:var(--text)">${s.warrants}</b></span><span>Patrol revenue: <b style="color:var(--green)">${money(s.patrolIncome)}</b></span></div><div class="grid">`;
      for (const up of S.PATROL_UPS) {
        const lvl = S.up(up.id), max = up.costs.length, done = lvl >= max;
        const ok = !done && st.rank >= up.rank[lvl] && st.money >= up.costs[lvl];
        body += `<div class="card ${done ? 'owned' : ''}"><h3><span>${up.name}</span><span class="pips">${up.costs.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></h3><div class="d">${up.desc}</div>
          ${done ? '<div class="meta"><span style="color:var(--green)">MAXED</span></div>' : `<button class="buy" data-act="upgrade" data-id="${up.id}" ${ok ? '' : 'disabled'}>${st.rank >= up.rank[lvl] ? `LEVEL ${lvl + 1} · ${money(up.costs[lvl])}` : 'Requires ' + R[up.rank[lvl]].name}</button>`}</div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'sgt') {
      body = `<div class="row2"><span>One Field Sergeant per area. Their perks apply to the units based there. Open new areas to put more sergeants in the field. Assignments reset when you retire the watch.</span></div><table class="rec">`;
      for (const z of S.ZONES) {
        const g = S.sgtOf(z.id);
        body += `<tr><td><b>${z.name}</b>${st.zones[z.id] ? '' : ' <span style="color:var(--dim2)">(no contract)</span>'}</td><td>${g ? `<span style="color:${g.color}">${g.name}</span> · ${g.title}` : st.zones[z.id] ? `<button class="btn" style="padding:4px 10px;flex:none" data-act="sgtAssign" data-id="${z.id}">ASSIGN SERGEANT</button>` : '—'}</td></tr>`;
      }
      body += '</table><h4 style="color:var(--dim);letter-spacing:1.4px;font-size:10px;margin:16px 0 8px">ROSTER</h4>' + sgtCards(null);
    } else if (U.hqTab === 'rec') {
      const s = st.stats;
      const rows = [['Calls handled', s.handled], ['Calls failed', s.failed], ['Calls with no response', s.expired], ['Success rate', s.handled + s.failed + s.expired ? Math.round((s.handled / (s.handled + s.failed + s.expired)) * 100) + '%' : '—'],
        ['Best streak', s.bestStreak], ['Traffic / pedestrian stops', s.stops], ['Patrol arrests', s.arrests], ['Warrants served', s.warrants], ['Patrol revenue', money(s.patrolIncome)], ['Rewards earned', money(s.earned)], ['Current budget / hr', money(S.income())], ['Payroll / hr', money(S.payroll())],
        ['Jurisdictions', Object.keys(st.zones).length + ' / ' + S.ZONES.length], ['Stations', Object.keys(st.stations).length + ' / ' + S.STATIONS.length], ['Units', st.units.length],
        ['Watches retired (prestige)', S.meta.prestiges], ['Challenge Coins', S.meta.coins], ['Best day reached', S.meta.best.day]];
      body = `<table class="rec">${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
    }
    $('mbox').innerHTML = head('HEADQUARTERS', `<span class="mny">${money(st.money)}</span>`) +
      `<div class="tabs">${tabs.map(([k, n]) => `<b data-act="hqTab" data-id="${k}" class="${k === U.hqTab ? 'on' : ''}">${n}</b>`).join('')}</div><div class="mbody">${body}</div>`;
  }
  U.renderHQ = renderHQ;

  function presBody(inGame) {
    const m = S.meta;
    let h = `<div class="row2"><span class="coins">🪙 ${m.coins} Challenge Coins</span><span>Earned by retiring a watch, daily challenges, weekly contracts and commendations. Spend them on requisitions for this watch or on permanent perks. Each retirement makes the county ~8% busier.</span></div>`;
    if (inGame) {
      const st = S.st;
      const can = S.canPrestige();
      h += `<div class="card" style="margin-bottom:14px"><h3><span>Retire This Watch</span><span class="coins">+${S.coinsForRun()} 🪙</span></h3>
        <div class="d">Hand the console to the next shift. Everything resets — money, units, jurisdictions, rank — but you keep Challenge Coins and perks. Coins scale with XP, jurisdictions, stations and days survived.</div>
        <button class="buy" data-act="prestige" ${can ? '' : 'disabled'}>${can ? 'RETIRE & COLLECT COINS' : 'Requires ' + S.RANKS[S.PRESTIGE_RANK].name + ' (currently ' + S.RANKS[st.rank].name + ')'}</button></div>`;
    }
    if (inGame) {
      const dir = S.st.buffs && S.st.buffs.directive > 0;
      h += `<h4 class="sech">FIELD REQUISITIONS · spend coins now for this watch</h4><div class="grid reqgrid">`;
      for (const r of S.REQUISITIONS) {
        const active = r.id === 'directive' && dir;
        h += `<div class="card req ${active ? 'owned' : ''}"><div class="aic">${r.icon}</div><div><h3 style="margin:0"><span>${r.name}</span><span class="coins">${r.cost} 🪙</span></h3><div class="d">${r.desc}</div>
          ${active ? `<div class="meta"><span style="color:var(--green)">ACTIVE · ${Math.ceil(S.st.buffs.directive / 60)}h left</span></div>` : `<button class="buy" data-act="req" data-id="${r.id}" ${S.canRequisition(r.id) ? '' : 'disabled'}>USE · ${r.cost} 🪙</button>`}</div></div>`;
      }
      h += `</div><h4 class="sech">PERMANENT PERKS · apply to every watch (start-of-watch bonuses also pay out now)</h4>`;
    }
    h += '<div class="grid">';
    for (const p of S.PERKS) {
      const lvl = S.perk(p.id), max = p.costs.length, done = lvl >= max;
      h += `<div class="card ${done ? 'owned' : ''}"><h3><span>${p.name}</span><span class="pips">${p.costs.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></h3><div class="d">${p.desc}</div>
        ${done ? '<div class="meta"><span style="color:var(--green)">MAXED</span></div>' : `<button class="buy" data-act="perk" data-id="${p.id}" ${m.coins >= p.costs[lvl] ? '' : 'disabled'}>UNLOCK · ${p.costs[lvl]} 🪙</button>`}</div>`;
    }
    return h + '</div>';
  }
  U.openPerks = function () {
    U.openModal('perks', head('CHALLENGE COINS') + `<div class="mbody">${presBody(false)}</div>`);
  };

  function sgtCards(zone) {
    return '<div class="grid sgtgrid">' + S.SERGEANTS.map((g) => {
      const at = S.sgtZoneOf(g.id);
      const mine = at === zone;
      const btn = mine ? '<div class="meta"><span style="color:var(--green)">ON DUTY HERE</span></div>'
        : at ? `<div class="meta"><span style="color:var(--dim)">Assigned to ${S.ZMAP[at].name}</span></div>`
        : zone && !S.st.sgts[zone] ? `<button class="buy" data-act="pickSgt" data-id="${g.id}">ASSIGN TO ${S.ZMAP[zone].name.toUpperCase()}</button>` : '';
      return `<div class="card sgt ${mine ? 'owned' : ''} ${at && !mine ? 'locked' : ''}">
        <div class="sgthead"><div class="av" style="--c:${g.color}"><span>${g.init}</span></div>
          <div><h3 style="margin:0">${g.name}</h3><div class="sgtt" style="color:${g.color}">${g.title}</div></div></div>
        <div class="d">${g.bio}</div>
        <ul class="perks">${g.perks.map((p) => `<li>${p}</li>`).join('')}</ul>${btn}</div>`;
    }).join('') + '</div>';
  }
  U.openSergeant = function (zone) {
    U.sgtZone = zone;
    const z = S.ZMAP[zone];
    U.openModal('sgt', `<div class="mhead"><h2>FIELD SERGEANT — ${z.name.toUpperCase()}</h2><span class="sp"></span></div>
      <div class="mbody"><div class="row2"><span>Every area gets its own Field Sergeant. Their perks apply to <b style="color:var(--text)">units based in ${z.name}</b>, and they patrol it as the area supervisor. <b style="color:var(--gold)">Assignments are locked in</b> until you retire the watch.</span></div>${sgtCards(zone)}</div>`);
  };
  U.renderSgtChip = function () {
    const el = $('sgtChip');
    if (!el) return;
    const list = S.sgtList();
    if (!list.length) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    setHTML(el, `<div class="avs">${list.map((g) => `<div class="av sm" style="--c:${g.color}" title="${g.name} — ${S.ZMAP[S.sgtZoneOf(g.id)].name}"><span>${g.init}</span></div>`).join('')}</div><div><div class="lbl">FIELD SGTS</div><div class="nm">${list.length === 1 ? list[0].name.replace('Sgt. ', '') : list.length + ' on duty'}</div></div>`);
  };

  // ---------- Goals: daily challenges & commendations ----------
  U.dailyHtml = function (compact) {
    const G = S.goals, m = S.meta; G.roll();
    const ms = G.msToReset(), hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000);
    let h = `<div class="dhead"><b>DAILY CHALLENGES</b><span>Resets in ${hh}h ${String(mm).padStart(2, '0')}m · Streak <b style="color:var(--gold)">${m.daily.streak} day${m.daily.streak === 1 ? '' : 's'}</b> 🔥</span></div>`;
    for (const c of m.daily.list) {
      const rw = G.rewardOf(c), pct = Math.round((c.prog / c.n) * 100);
      h += `<div class="dch ${c.done ? 'done' : ''}"><div class="dtx"><span>${c.done ? '✔ ' : ''}${G.text(c)}</span><span class="drw">${money(rw.cash)} + ${rw.coins} 🪙</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>${compact ? '' : `<div class="dpg mono">${c.prog.toLocaleString()} / ${c.n.toLocaleString()}</div>`}</div>`;
    }
    h += `<div class="dfoot">${m.daily.allDone ? '<b style="color:var(--green)">All done today!</b> Come back tomorrow to keep the streak.' : `Complete all three for a bonus of <b style="color:var(--gold)">${2 + Math.min(5, m.daily.streak)} 🪙</b> (grows with your streak).`}</div>`;
    return h;
  };
  U.openGoals = function () {
    const G = S.goals, m = S.meta;
    const got = G.ACH.filter((a) => m.ach[a.id]).length;
    let h = `<div class="mhead"><h2>GOALS</h2><span class="sp"></span><span style="color:var(--dim);margin-right:12px">Challenge Coins: <b style="color:var(--gold)">${m.coins} 🪙</b></span><button class="mclose" data-act="mclose">✕</button></div><div class="mbody">`;
    h += `<div class="dailybox">${U.dailyHtml(false)}</div>`;
    const wk = S.goals.week();
    h += `<div class="dailybox weekly"><div class="dhead"><b>WEEKLY CONTRACTS</b><span>New contracts every Monday</span></div>` + wk.list.map((c) => {
      const rw = S.goals.weekReward(c), pct = Math.round((c.prog / c.n) * 100);
      return `<div class="dch ${c.done ? 'done' : ''}"><div class="dtx"><span>${c.done ? '✔ ' : ''}${S.goals.text(c)}</span><span class="drw">${money(rw.cash)} + ${rw.coins} 🪙</span></div><div class="bar"><i style="width:${pct}%"></i></div><div class="dpg mono">${c.prog.toLocaleString()} / ${c.n.toLocaleString()}</div></div>`;
    }).join('') + '</div>';
    h += `<h4 style="color:var(--dim);letter-spacing:1.4px;font-size:10px;margin:18px 0 8px">COMMENDATIONS · ${got}/${G.ACH.length} · kept forever, even after retiring a watch</h4><div class="grid achgrid">`;
    for (const a of G.ACH) {
      const have = !!m.ach[a.id], p = G.progressOf(a);
      h += `<div class="card ach ${have ? 'owned' : 'locked'}"><div class="aic">${a.icon}</div><div><h3 style="margin:0">${a.name}</h3><div class="d">${a.desc}</div>
        ${have ? `<div class="meta"><span style="color:var(--green)">AWARDED</span><span>+${a.coins} 🪙</span></div>` : `<div class="bar"><i style="width:${Math.round((p / a.n) * 100)}%"></i></div><div class="meta"><span class="mono">${p.toLocaleString()}/${a.n.toLocaleString()}</span><span>+${a.coins} 🪙</span></div>`}</div></div>`;
    }
    h += '</div></div>';
    U.openModal('goals', h);
  };

  U.openCodes = function () {
    let h = '<div class="codes">';
    for (const [grp, rows] of Object.entries(S.CODES)) {
      h += `<h4>${grp.toUpperCase()}</h4>` + rows.map(([a, b]) => `<div class="cr"><b>${a}</b><span>${b}</span></div>`).join('');
    }
    U.openModal('codes', head('RADIO & PENAL CODES') + `<div class="mbody">${h}</div></div>`);
  };

  U.helpHtml = function () {
    return `<div class="mbody help">
      <h4>YOUR JOB</h4><p>You are the dispatcher at the LSSD Sheriff's Communications Center. 911 calls appear in <b>INCIDENTS</b> and on the map. Send the right units before the caller's hold timer runs out. Keep <b>Public Trust</b> above zero. If it hits zero, you're relieved of duty.</p>
      <h4>DISPATCHING</h4><p>Select a call. Its card lists every unit you can send, with its ETA, its role on this call and <b>how many % it adds</b> to your chance of success. Tick the units you want (or click them on the map or roster), then press <b>DISPATCH</b> (<kbd>D</kbd>). <b>AUTO-PICK</b> (<kbd>R</kbd>) chooses the best nearby units for you. Each call lists its <b>required</b> units and <b>optional support</b>. Missing or substitute units lower the success estimate. Higher-priority calls can pull units that are still en route to lower-priority ones.</p>
      <h4>SUSPECTS</h4><p>When deputies arrive they report the suspect: <b style="color:var(--green)">on scene</b>, <b style="color:var(--p2)">running</b> (send a K-9 or Aero) or <b style="color:var(--purple)">GOA</b> (send a Detective to investigate). Deputies will radio for what they need, so watch for amber requests.</p>
      <h4>PATROL</h4><p>Units that aren't on a call patrol their area. They make traffic stops, write tickets, make arrests and serve warrants, all of which earn money. They stay available, so dispatching them just ends the stop. Arrests tie the unit up for a <b>10-15</b> transport to the station. Upgrade patrol in <b>HQ › Patrol Enforcement</b>.</p>
      <h4>SHARING UNITS</h4><p>Every unit can answer calls anywhere in your jurisdiction. If West LS has no detective, send the one from South LS. Units from another area are marked <i>from …</i> in the pick list. When deputies on scene request a K-9, air unit or detective, they wait for it while it's en route.</p>
      <h4>PARTNERS &amp; FATIGUE</h4><p>Give patrol cars a <b>second deputy</b> (HQ › Fleet). Two-deputy units do better on calls, arrests and warrants, get hurt less and tire more slowly, but cost 1.6× the payroll. Priority 1 and 2 calls are answered Code (lights &amp; siren: faster, small collision risk), routine calls normally. Tired deputies (the fatigue bar next to each unit) take a <b>10-7</b> break at their station.</p>
      <h4>GROWING THE DEPARTMENT</h4><p>Open <b>HQ</b> (<kbd>H</kbd>). Hire patrol deputies, then <b>train them into specialists</b>: Traffic, K-9, MET, Detectives, Aero, SPT, SAR and SEB. Arson/Explosives techs come from SEB. SEB stays on standby for tactical calls only. Buy equipment and qualifications for each class, sign contracts to expand from Davis across the county to Paleto Bay, and install <b>CAD Auto-Dispatch</b> to automate the routine work.</p>
      <h4>PRESTIGE</h4><p>Each area you open gets its own <b>Field Sergeant</b>, chosen by you. At <b>${S.RANKS[S.PRESTIGE_RANK].name}</b> you can retire the watch for <b>Challenge Coins</b>, which buy permanent perks.</p>
      <h4>RADIO</h4><p>The radio shows every transmission and a live board of committed units. Deputies use 10-codes: <b>10-4</b> acknowledged, <b>10-97</b> on scene, <b>10-15</b> prisoner in custody, <b>10-98</b> finished, <b>10-19</b> returning, <b>10-8</b> in service, <b>10-7</b> out of service. Listen for <b style="color:var(--p1)">997</b> (urgent backup), <b style="color:var(--p1)">998</b> (deputy in a shootout) and <b style="color:var(--p1)">999</b> (all units respond). Press <kbd>C</kbd> for the full code list.</p>
      <h4>KEYS</h4><p><kbd>Space</kbd> pause · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> speed · <kbd>Tab</kbd> next call · <kbd>R</kbd> recommend · <kbd>D</kbd>/<kbd>Enter</kbd> dispatch · <kbd>Esc</kbd> deselect/menu · <kbd>H</kbd> HQ · <kbd>C</kbd> codes · <kbd>A</kbd> CAD auto · <kbd>F</kbd> fit map · mouse wheel zoom, drag to pan</p>
    </div>`;
  };
  U.openHelp = function () { U.openModal('help', head('HOW TO PLAY') + U.helpHtml()); };

  U.openMenu = function () {
    U.openModal('menu', head('MENU') + `<div class="mbody" style="display:flex;flex-direction:column;gap:10px;max-width:420px;margin:0 auto;width:100%">
      <button class="btn go" data-act="mclose">RESUME</button>
      <button class="btn" data-act="help">HOW TO PLAY</button>
      <label style="display:flex;gap:10px;align-items:center;color:var(--dim)">Volume <input type="range" min="0" max="1" step="0.05" value="${S.audio.vol}" id="volR" style="flex:1"></label>
      <label style="display:flex;gap:10px;align-items:center;color:var(--dim)"><input type="checkbox" id="dayR" ${U.dayReports ? 'checked' : ''}> Show end-of-watch report each day</label>
      <button class="btn" data-act="saveQuit">SAVE & QUIT TO TITLE</button>
    </div>`);
    $('volR').oninput = (e) => { S.audio.setVol(+e.target.value); localStorage.setItem('scc_vol', e.target.value); };
    $('dayR').onchange = (e) => { U.dayReports = e.target.checked; localStorage.setItem('scc_dayrep', e.target.checked ? '1' : '0'); };
  };

  U.dayReport = function (r) {
    const net = r.income - r.payroll + r.rewards + (r.patrol || 0);
    const dT = r.trustEnd - r.trust;
    // shift grade: clearance rate, trust movement and money
    const tot = r.handled + r.failed + r.expired;
    const rate = tot ? r.handled / tot : 1;
    const score = rate * 70 + Math.max(-15, Math.min(15, dT * 2)) + (net >= 0 ? 15 : Math.max(-15, net / 400));
    const grade = score >= 88 ? 'S' : score >= 76 ? 'A' : score >= 62 ? 'B' : score >= 48 ? 'C' : 'D';
    const gcol = { S: '#f2c14e', A: '#3ee08f', B: '#7dd3fc', C: '#fbbf24', D: '#ff4d5e' }[grade];
    const quip = { S: 'Outstanding watch. The Sheriff wants to know your name.', A: 'Solid work. The field deputies trust your radio.', B: 'A decent shift with room to tighten up.', C: 'Rough night. Calls slipped through the cracks.', D: 'The Board of Supervisors will be asking questions.' }[grade];
    if (S.meta) { S.meta.best.grades = S.meta.best.grades || {}; S.meta.best.grades[grade] = (S.meta.best.grades[grade] || 0) + 1; S.saveMeta(); }
    U.openModal('day', head(`END OF WATCH — DAY ${r.day}`) + `<div class="mbody">
      <div class="grade"><div class="gl" style="--g:${gcol}">${grade}</div><div><div class="gt">SHIFT GRADE</div><div class="gq">${quip}</div><div class="gq mono" style="color:var(--dim2)">Clearance ${Math.round(rate * 100)}% · trust ${dT >= 0 ? '+' : ''}${dT.toFixed(1)} · net ${money(net)}</div></div></div>
      <table class="rec">
        <tr><td>Calls handled</td><td style="color:var(--green)">${r.handled}</td></tr>
        <tr><td>Calls failed</td><td style="color:var(--p1)">${r.failed}</td></tr>
        <tr><td>No response (expired)</td><td style="color:var(--p1)">${r.expired}</td></tr>
        <tr><td>Call rewards</td><td>${money(r.rewards)}</td></tr>
        <tr><td>Patrol enforcement (${r.stops || 0} stops, ${r.arrests || 0} arrests)</td><td>${money(r.patrol || 0)}</td></tr>
        <tr><td>County budget</td><td>${money(r.income)}</td></tr>
        <tr><td>Payroll</td><td>-${money(r.payroll)}</td></tr>
        <tr><td><b>Net for the day</b></td><td style="color:${net >= 0 ? 'var(--green)' : 'var(--p1)'}"><b>${money(net)}</b></td></tr>
        <tr><td>Public trust</td><td>${Math.round(r.trustEnd)}% (${dT >= 0 ? '+' : ''}${dT.toFixed(1)})</td></tr>
      </table>
      <p style="color:var(--dim);margin-top:14px">Day ${r.day + 1} begins. The county gets busier every day.</p>
      <div class="btnrow"><button class="btn go" data-act="mclose">START DAY ${r.day + 1}</button></div></div>`);
  };

  U.gameOver = function () {
    const coins = Math.floor(S.coinsForRun() * 0.5);
    U.openModal('over', `<div class="mbody center" style="padding:40px">
      <div class="big" style="color:var(--p1);letter-spacing:4px">RELIEVED OF DUTY</div>
      <p style="color:var(--dim)">Public trust in the Sheriff's Department collapsed. The Board of Supervisors has replaced the SCC leadership.</p>
      <p>You survived <b>${S.st.day}</b> day(s) and handled <b>${S.st.stats.handled}</b> calls as <b>${S.RANKS[S.st.rank].name}</b>.</p>
      <p class="coins">Consolation: +${coins} 🪙 Challenge Coins</p>
      <div class="btnrow" style="max-width:360px;margin:20px auto 0"><button class="btn go" data-act="overNew">NEW WATCH</button><button class="btn" data-act="toTitle">TITLE</button></div></div>`);
  };

  // ---------- Events ----------
  function onClick(e) {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act, id = a.dataset.id;
    const st = S.st;
    let hq = false;
    switch (act) {
      case 'close': U.clearSel(); break;
      case 'rec': U.recommend(); break;
      case 'aid': if (U.selCall && S.requestAid(U.selCall)) { U.selUnits.clear(); U.toast('MUTUAL AID', 'Another agency is taking the call.', 'good'); } break;
      case 'disp': U.dispatchSel(); break;
      case 'mclose': U.closeModal(); break;
      case 'hqTab': U.hqTab = id; hq = true; break;
      case 'hqStation': U.hqStation = id; hq = true; break;
      case 'equipType': U.equipType = id; hq = true; break;
      case 'buyZone': if (S.buyZone(id)) { U.toast('CONTRACT SIGNED', S.ZMAP[id].name + ' is now LSSD jurisdiction.', 'good'); } hq = true; break;
      case 'buyStation': S.buyStation(id); hq = true; break;
      case 'buyUnit': S.buyUnit(id, U.hqStation); hq = true; break;
      case 'promote': { const c = S.promoteCandidates(id, U.hqStation); if (c.length) S.promote(c[0].id, id); hq = true; break; }
      case 'sell': S.sellUnit(+id); hq = true; break;
      case 'partner': if (S.addPartner(+id)) S.audio.play('buy'); hq = true; break;
      case 'unpartner': S.removePartner(+id); hq = true; break;
      case 'classUp': S.buyClassUp(U.equipType, id); hq = true; break;
      case 'upgrade': S.buyUpgrade(id); hq = true; break;
      case 'auto': S.buyAuto(); hq = true; break;
      case 'autoToggle': st.auto.on = !st.auto.on; hq = true; break;
      case 'req': if (S.requisition(id)) { S.audio.play('buy'); U.toast('REQUISITION APPROVED', S.REQUISITIONS.find((r) => r.id === id).name, 'good'); } hq = true; break;
      case 'perk': if (S.buyPerk(id)) S.audio.play('buy'); if (U.modal === 'perks') U.openPerks(); else hq = true; break;
      case 'prestige': {
        const coins = S.prestige(false);
        U.closeModal(false);
        S.main.toTitle(`Watch retired. +${coins} 🪙 Challenge Coins.`);
        break;
      }
      case 'pickSgt':
        if (S.pickSergeant(id, U.sgtZone)) {
          S.audio.play('rank');
          const g = S.sgtOf(U.sgtZone);
          U.toast('FIELD SERGEANT', `${g.name} now supervises ${S.ZMAP[U.sgtZone].name}.`, 'good');
          U.renderSgtChip();
          U.closeModal();
          const next = S.sgtPending();
          if (next) U.openSergeant(next);
          else if (!localStorage.getItem('scc_seenhelp')) { localStorage.setItem('scc_seenhelp', '1'); U.openHelp(); }
        }
        break;
      case 'sgtAssign': U.openSergeant(id); break;
      case 'patrolToggle': st.patrolOn = !st.patrolOn; hq = true; break;
      case 'help': U.openHelp(); break;
      case 'saveQuit': S.save(); U.closeModal(false); S.main.toTitle(); break;
      case 'overNew': S.prestige(true); U.closeModal(false); S.main.start(true); break;
      case 'toTitle': S.prestige(true); U.closeModal(false); S.main.toTitle(); break;
    }
    if (hq && U.modal === 'hq') renderHQ();
  }

  U.init = function () {
    // Live panels redraw often, so they act on pointer-down (a redraw between press and release would swallow a click).
    const LIVE = ['detail', 'calls', 'units', 'board'];
    document.addEventListener('click', (e) => { if (LIVE.some((id) => $(id).contains(e.target))) return; onClick(e); });
    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !LIVE.some((id) => $(id).contains(e.target))) return;
      const btn = e.target.closest('[data-act]');
      if (btn) { e.preventDefault(); if (!btn.disabled) onClick({ target: btn }); return; }
      const p = e.target.closest('.pick');
      if (p) { e.preventDefault(); if (p.classList.contains('dis')) U.toast('SEB ON STANDBY', 'SEB only deploys to calls that need a tactical response.', 'bad'); else U.clickUnit(+p.dataset.pick); return; }
      const c = e.target.closest('.call'); if (c) { e.preventDefault(); U.selectCall(+c.dataset.id); return; }
      const un = e.target.closest('.unit'); if (un) { e.preventDefault(); U.clickUnit(+un.dataset.id); return; }
      const r = e.target.closest('.brow');
      if (r) { const x = S.unitById(+r.dataset.uid); if (!x) return; if (x.call) U.selectCall(x.call); else S.map.focus(x.x, x.y, Math.max(S.map.cam.z, 2)); }
    });
    $('speed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { U.speed = +b.dataset.s; U.render(true); } });
    $('ufilter').addEventListener('click', (e) => { const b = e.target.closest('b'); if (!b) return; U.ufilter = b.dataset.f; document.querySelectorAll('#ufilter b').forEach((x) => x.classList.toggle('on', x === b)); U.render(true); });
    $('hqBtn').onclick = () => U.openHQ();
    $('goalsBtn').onclick = () => U.openGoals();
    $('coinBtn').onclick = () => U.openHQ('pres');
    $('sgtChip').onclick = () => U.openHQ('sgt');
    $('codesBtn').onclick = () => U.openCodes();
    $('menuBtn').onclick = () => U.openMenu();
    $('autoBtn').onclick = () => { if (S.st.auto.level) { S.st.auto.on = !S.st.auto.on; U.render(true); } else U.openHQ('cad'); };
    $('soundBtn').onclick = () => { S.audio.enabled = !S.audio.enabled; $('soundBtn').textContent = S.audio.enabled ? '🔊' : '🔇'; };
    $('fitBtn').onclick = () => S.map.fitOwned();
    $('zinBtn').onclick = () => S.map.focus(S.map.cam.x, S.map.cam.y, Math.min(7, S.map.cam.z * 1.4));
    $('zoutBtn').onclick = () => S.map.focus(S.map.cam.x, S.map.cam.y, Math.max(0.45, S.map.cam.z / 1.4));
    $('modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && U.modal !== 'over' && U.modal !== 'day' && U.modal !== 'sgt') U.closeModal(); });
    const v = localStorage.getItem('scc_vol'); if (v !== null) S.audio.setVol(+v);
    U.dayReports = localStorage.getItem('scc_dayrep') !== '0';

    window.addEventListener('keydown', (e) => {
      if (!S.st || $('title').style.display !== 'none') return;
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (U.modal) {
        if (k === 'escape' && U.modal !== 'over' && U.modal !== 'sgt') U.closeModal();
        if (k === 'h' && U.modal === 'hq') U.closeModal();
        if (k === 'g' && U.modal === 'goals') U.closeModal();
        return;
      }
      if (k === ' ') { e.preventDefault(); if (U.speed) { U.lastSpeed = U.speed; U.speed = 0; } else U.speed = U.lastSpeed || 1; U.render(true); }
      else if (k === '1' || k === '2' || k === '3') { U.speed = +k; U.render(true); }
      else if (k === 'tab') { e.preventDefault(); U.nextCall(); }
      else if (k === 'r') U.recommend();
      else if (k === 'd' || k === 'enter') U.dispatchSel();
      else if (k === 'escape') { if (U.selCall) U.clearSel(); else U.openMenu(); }
      else if (k === 'h') U.openHQ();
      else if (k === 'c') U.openCodes();
      else if (k === 'g') U.openGoals();
      else if (k === 'f') S.map.fitOwned();
      else if (k === 'a') $('autoBtn').click();
    });
  };
})();
