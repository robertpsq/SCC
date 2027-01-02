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
    if (u.state === 'backup') return u.bkOn ? '10-97 BACKUP' : '10-4 ▸ BACKUP';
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
    S.map.focus(u.x, u.y, Math.max(S.map.cam.z, 2.2));
    U.render(true);
  };
  U.clickStation = function (s) {
    if (s.team) { U.openHQ('fleet'); return; }
    if (S.st.stations[s.id]) { U.hqStation = s.id; U.openHQ('fleet'); }
    else U.openHQ('jur');
  };
  U.clickZone = function (z) { if (!S.st.zones[z.id]) U.openHQ('jur'); else U.clearSel(); };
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
    renderTop(); renderCalls(); renderUnits(); renderOCard();
    if (st.decision && !U.modal && !st.over) U.openDecision();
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
    $('pendCnt').innerHTML = pend ? `<span style="color:var(--p1)">${pend} WAITING</span>` : list.length ? '<span style="color:var(--green)">ALL COVERED</span>' : '<span>QUIET</span>';
    const cards = [];
    for (const c of list) {
      const us = c.units.map(S.unitById).filter(Boolean);
      let status = '', col = 'var(--text)', bar = null;
      if (c.state === 'done') {
        status = c.result && c.result.ok ? `✔ +${money(c.result.reward)}` : c.result && c.result.expired ? '✖ NO RESP' : '✖ FAILED';
        col = c.result && c.result.ok ? 'var(--green)' : 'var(--p1)';
      } else if (c.state === 'pending') {
        status = `⏱ ${mmss(c.hold)}`; col = c.hold / c.holdMax < 0.3 ? 'var(--p1)' : 'var(--text)'; bar = c.hold / c.holdMax;
      } else if (c.state === 'aid') {
        status = c.agency; col = 'var(--dim)';
      } else if (c.state === 'backup') {
        status = (c.wait === 'assist' ? 'REQ ' + c.want.map((w) => S.CAPS[w].short).join('/') : '997') + ' ' + mmss(c.hold); col = 'var(--p2)'; bar = c.hold / c.holdMax;
      } else {
        const enr = us.filter((u) => u.state === 'enroute');
        if (enr.length && !us.some((u) => u.state === 'onscene')) { status = `▸ ${mmss(Math.max(...enr.map((u) => S.eta(u, c.x, c.y))))}`; col = 'var(--p2)'; }
        else { status = `◉ ${Math.round((c.scene / c.sceneMax) * 100)}%`; col = 'var(--p3)'; bar = c.scene / c.sceneMax; }
        if (c.moving && !c.stopped) status = '⚑ ' + status;
      }
      // unit needs as small dots: filled = covered
      let dots = '';
      if (c.state !== 'done') {
        const ev = S.evaluate(c, us);
        for (const cap of Object.keys(c.req)) for (let i = 0; i < c.req[cap]; i++) dots += `<i class="nd ${i < ev.fill[cap] ? 'on' : ''}" style="--c:${S.CAPS[cap].color}" title="${S.CAPS[cap].name}"></i>`;
        for (const bn of c.bonus) dots += `<i class="nd opt ${ev.bonusHits.includes(bn) ? 'on' : ''}" style="--c:${S.CAPS[bn].color}" title="Optional: ${S.CAPS[bn].name}"></i>`;
      }
      const sus = c.sus && c.susKnown ? `<span class="sus" style="color:${S.SUS_INFO[c.sus].col}">${S.SUS_INFO[c.sus].short}</span>` : '';
      cards.push({ id: c.id, cls: `call p${c.pr} ${c.state} ${c.major ? 'major' : ''} ${c.id === U.selCall ? 'sel' : ''}`, fresh: c.age < 3 && c.state !== 'done', html: `
        <div class="r1"><span class="code">${c.code}</span><span class="nm">${c.name}</span>${sus}<span class="stx" style="color:${col}">${status}</span></div>
        <div class="r2"><span class="loc">${c.loc}</span><span class="nds">${dots}</span></div>
        ${bar !== null ? `<div class="tb"><i style="width:${bar * 100}%;background:${c.state === 'active' ? 'var(--p3)' : bar < 0.3 ? 'var(--p1)' : '#cfd8e3'}"></i></div>` : ''}` });
    }
    syncCalls(cards);
  }
  // Update incident cards in place (keyed by call id) so animations play once instead of restarting on every redraw.
  function syncCalls(cards) {
    const box = $('calls');
    box._h = null;
    const empty = box.querySelector('.empty');
    if (!cards.length) { if (!empty) box.innerHTML = '<div class="empty">No active incidents. All quiet on the radio… for now.</div>'; return; }
    if (empty) empty.remove();
    const have = new Map();
    for (const el of box.querySelectorAll('.call')) have.set(+el.dataset.id, el);
    let prev = null;
    for (const k of cards) {
      let el = have.get(k.id);
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = k.id;
        el._fresh = k.fresh;
        if (k.fresh) el.addEventListener('animationend', (e) => { if (e.animationName === 'slidein') { el._fresh = false; el.classList.remove('fresh'); } });
      }
      have.delete(k.id);
      const cls = k.cls + (el._fresh ? ' fresh' : '');
      if (el.className !== cls) el.className = cls;
      if (el._html !== k.html) { el.innerHTML = k.html; el._html = k.html; }
      const want = prev ? prev.nextSibling : box.firstChild;
      if (want !== el) box.insertBefore(el, want);
      prev = el;
    }
    for (const el of have.values()) el.remove();
  }

  const shortSt = (n) => n.replace(' Sheriff Station', '').replace(' Sheriff\'s Office', '').replace(' Substation', '').replace(' Station', '').replace(' Ranger Post', '').replace('Aero Bureau Hangar — ', '');
  // short status for the units list
  function stateShort(u) {
    const c = u.call ? S.getCall(u.call) : null;
    switch (u.state) {
      case 'avail': return TYPES[u.type].standby ? 'STANDBY' : '10-8';
      case 'patrol': return 'PATROL';
      case 'returning': return '10-19';
      case 'stop': return '10-6 STOP';
      case 'backup': return u.bkOn ? 'BACKUP' : '▸ BACKUP';
      case 'transport': return '10-15';
      case 'break': return 'BREAK';
      case 'enroute': return '▸ ' + (c ? c.code : '');
      case 'onscene': return 'SCENE ' + (c ? c.code : '');
      case 'oos': return '10-7 ' + mmss(u.oos);
      case 'down': return '998';
    }
    return u.state;
  }
  function unitChip(u, call) {
    const t = TYPES[u.type], f = Math.round(u.fat || 0);
    const tags = (u.partner ? '<sup class="pb" title="Two-deputy car">×2</sup>' : '') + (u.certs || []).map((c) => `<sup title="${S.CERTS[c].name}">${S.CERTS[c].short}</sup>`).join('');
    const lead = u.ride && S.unitById(u.ride);
    const crew = S.deputiesOf(u);
    const lines = u.player ? [`<b>YOU</b> · ${esc(crew[0])}`] : crew.length ? crew.map(esc) : [`<span class="ucv">${t.name}</span>`];
    const tip = `${u.player ? 'YOU · ' : ''}${u.cs} · ${t.name}${crew.length ? ' · ' + crew.join(' & ') : ''}${u.team ? ' (SEB ' + u.team + ')' : ''}${(u.certs || []).map((c) => ' · ' + S.CERTS[c].name).join('')} — ${U.stateName(u)}${t.standby ? '' : ` · fatigue ${f}%`} · ${S.STMAP[u.st].name}${lead ? ` · riding in ${lead.cs}'s Bearcat` : ''}`;
    return `<div class="unit uc ${u.player ? 'me' : ''} ${stateCls(u)} ${call && call.units.includes(u.id) ? 'sel' : ''}" data-id="${u.id}" title="${esc(tip)}">`
      + `<i style="background:${S.map.TYPE_COL[u.type]}"></i><span class="ucs">${u.cs}${tags}</span><span class="ust2">${stateShort(u)}</span>`
      + lines.map((l, i) => `<span class="ucrew">${l}${i === 0 && u.team ? ` <span class="ucv">· ${u.team}</span>` : ''}</span>`).join('')
      + `${t.standby ? '' : `<em style="--f:${f}%;--fc:${f >= 70 ? 'var(--p1)' : f >= 40 ? 'var(--p2)' : 'var(--green)'}"></em>`}</div>`;
  }
  const UORD = ['sup', 'patrol', 'motor', 'det', 'spt', 'air', 'seb'];
  const uSort = (a, b) => ((b.player ? 1 : 0) - (a.player ? 1 : 0)) || (UORD.indexOf(a.type) - UORD.indexOf(b.type)) || a.cs.localeCompare(b.cs, 'en', { numeric: true });
  function renderUnits() {
    const st = S.st;
    const call = U.selCall ? S.getCall(U.selCall) : null;
    U.collapsed = U.collapsed || {};
    $('unitCnt').textContent = `${st.units.filter((u) => S.isAvail(u)).length}/${st.units.length}`;
    const filt = (list) => (U.ufilter === 'avail' ? list.filter(S.isAvail) : U.ufilter === 'busy' ? list.filter((u) => !S.isAvail(u)) : list);
    const group = (id, name, all, cls, extra) => {
      const shown = filt(all).sort(uSort), col = U.collapsed[id];
      let g = `<div class="ugrp ${cls || ''} ${col ? 'col' : ''}"><div class="ughead" data-stn="${id}"><span class="ugn" title="${name}">${name}</span><span class="ugc"${extra ? ` title="${extra}"` : ''}><b>${all.filter(S.isAvail).length}</b>/${all.length}</span><span class="car">▾</span></div>`;
      if (!col) g += shown.length ? `<div class="uchips">${shown.map((u) => unitChip(u, call)).join('')}</div>` : '<div class="uempty">No units match.</div>';
      return g + '</div>';
    };
    let h = '';
    for (const s of S.STATIONS) {
      if (!st.stations[s.id] || s.team) continue;
      h += group(s.id, '★ ' + shortSt(s.name), st.units.filter((u) => u.st === s.id && !S.isCountyTeam(u)), '', `Available / total · patrol ${S.typeCount(s.id, 'patrol')}/${S.STATION_CAPS.patrol}`);
    }
    const cu = st.units.filter(S.isCountyTeam);
    if (cu.length) h += group('_county', `✦ County teams`, cu, 'county', `Aero ${S.teamCount('aero')}/${S.TEAMS.aero.max} · SEB ${S.teamCount('seb')}/${S.TEAMS.seb.max}`);
    setHTML($('units'), h);
  }

  function renderDetail() {
    const el = $('detail');
    const c = U.selCall ? S.getCall(U.selCall) : null;
    if (!c || c.state === 'done') { if (c && c.state === 'done') U.selCall = null; el.classList.add('hidden'); el._h = null; return; }
    el.classList.remove('hidden');
    const assigned = c.units.map(S.unitById).filter(Boolean);
    const ev = estimate(c, assigned);
    let slots = '';
    for (const cap of Object.keys(c.req)) {
      const k = S.CAPS[cap];
      const subs = ev.subs.filter((x) => x === cap).length;
      for (let i = 0; i < c.req[cap]; i++) {
        const cls = i < ev.fill[cap] ? '' : i < ev.fill[cap] + subs ? 'sub' : 'empty';
        slots += `<span class="slot ${cls}" style="color:${k.color};border-color:${k.color}" title="${k.name}">${k.short}</span>`;
      }
    }
    for (const b of c.bonus) { const k = S.CAPS[b]; slots += `<span class="slot bonus ${ev.bonusHits.includes(b) ? '' : 'empty'}" style="color:${k.color};border-color:${k.color}" title="Optional: ${k.name}">+${k.short}</span>`; }
    const pct = Math.round(ev.chance * 100);
    const pcol = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--p2)' : 'var(--p1)';
    const si = c.sus ? S.SUS_INFO[c.susKnown ? c.sus : 'unk'] : null;
    const timer = c.state === 'active' ? `On scene ${Math.round((c.scene / c.sceneMax) * 100)}%` : c.state === 'pending' || c.state === 'backup' ? `⏱ ${mmss(c.hold)}` : 'En route';
    const sus = si && c.susKnown ? ` · <b style="color:${si.col}">${si.label}</b>` : '';
    const alert = c.state === 'backup' ? (c.wait === 'assist' ? `Scene requests ${c.want.map((w) => S.CAPS[w].name).join(' or ')}` : '997 · units need backup') : '';
    const rows = assigned.map((x) => `<div class="pick on"><span class="dot" style="background:${S.map.TYPE_COL[x.type]}"></span><span class="pcs mono">${x.cs}</span><span class="pty" title="${TYPES[x.type].name}">${x.player ? 'You' : S.deputiesOf(x).length ? S.deputiesOf(x).map(esc).join(' · ') : TYPES[x.type].name}${(x.certs || []).map((c) => ' · ' + S.CERTS[c].short).join('')}</span><span class="peta mono">${x.state === 'enroute' ? mmss(S.eta(x, c.x, c.y)) : U.stateName(x)}</span></div>`).join('');
    const status = assigned.length ? '' : `<div class="cadwait">CAD is looking for free units…${S.st.units.some(S.isAvail) ? '' : ' <b>none available</b>. Hire more deputies in HQ.'}</div>`;
    setHTML(el, `
      <div class="hd"><span class="code" style="color:${S.map.PR_COL[c.pr]}">${c.code}</span><span class="nm">${c.name}</span><span class="tmr mono ${c.state === 'pending' && c.hold < 15 ? 'low' : ''}">${timer}</span><button class="x" data-act="close">✕</button></div>
      <div class="cloc">📍 ${c.loc}${sus}</div>
      ${alert ? `<div class="calert">⚠ ${alert}</div>` : ''}
      <div class="slots">${slots}</div>
      ${rows ? `<div class="picker ro">${rows}</div>` : status}
      ${assigned.length ? `<div class="chance"><span class="pct" style="color:${pcol}">${pct}%</span><div class="bar"><i style="width:${pct}%;background:${pcol}"></i></div></div>` : ''}`);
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
      const asg = c ? `<span style="color:${S.map.PR_COL[c.pr]}">${c.code}</span> · ${c.loc}` : u.state === 'stop' ? `Self-initiated · ${u.act ? u.act.place : ''}${u.act && u.act.bk && u.act.bk.length ? ' · backup ' + u.act.bk.map((id) => (S.unitById(id) || {}).cs).filter(Boolean).join(', ') : ''}` : u.state === 'backup' ? `Backing ${(S.unitById(u.bk) || {}).cs || ''}${S.unitById(u.bk) && S.unitById(u.bk).act ? ' · ' + S.unitById(u.bk).act.place : ''}` : u.state === 'break' ? `Meal break · ${S.STMAP[u.st].name}` : u.state === 'transport' ? `▸ ${S.STMAP[u.st].name} with prisoner` : u.state === 'returning' ? `▸ ${S.STMAP[u.st].name}` : u.state === 'oos' ? 'Out of service' : u.state === 'down' ? '<span style="color:var(--p1)">DEPUTY DOWN</span>' : '';
      const recent = u.lastT !== undefined && st.clock - u.lastT < 2;
      h += `<div class="brow ${recent ? 'live' : ''}" data-uid="${u.id}">
        <span class="dot" style="background:${S.map.TYPE_COL[u.type]}"></span><b class="mono" title="${u.name ? esc(u.name) : ''}">${u.cs}</b>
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
    '📞 A 911 call came in. Click it in the INCIDENTS list or on the map to watch CAD handle it.',
    'CAD dispatches units automatically. The card shows who is responding and the odds. Your job: build the department in HQ (H).',
    'Units acknowledge 10-4 and respond. On 10-97 arrival they report whether the suspect is on scene, running, or GOA. Watch the radio.',
    'Nice work, deputy. Spend your budget in HQ (H): hire deputies, train specialists, expand beyond Davis.',
  ];
  let hintT = 0;
  function renderHint() {
    const st = S.st, el = $('hint');
    let show = null;
    if (st.tut === 0 && st.calls.some((c) => c.state === 'pending')) show = HINTS[0];
    else if (st.tut === 1 && U.selCall) { show = HINTS[1]; if (!hintT) hintT = performance.now(); if (performance.now() - hintT > 9000) { st.tut = 2; hintT = 0; } }
    else if (st.tut === 1) show = HINTS[1];
    if (st.tut < 3 && st.stats.handled >= 3) { st.tut = 3; hintT = performance.now(); }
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
    const tabs = [['sgt', 'FIELD SERGEANTS'], ['jur', 'JURISDICTIONS'], ['patrol', 'PATROL ENFORCEMENT'], ['fleet', 'FLEET & TRAINING'], ['equip', 'EQUIPMENT & QUALS'], ['dept', 'DEPARTMENT'], ['pres', 'CHALLENGE COINS'], ['rec', 'RECORDS']];
    let body = '';
    const R = S.RANKS;
    if (U.hqTab === 'jur') {
      body = '<div class="grid">';
      for (const z of S.ZONES) {
        if (st.mode === 'campaign' && !st.zones[z.id]) continue;
        const owned = st.zones[z.id];
        const can = st.rank >= z.rank && st.money >= z.cost;
        const stns = S.STATIONS.filter((s) => s.zone === z.id);
        const stHtml = stns.map((s) => {
          if (s.team) return `<div class="meta"><span>✦ ${s.name}</span><span style="color:#fca5a5">SEB STAGING · ${S.teamCount(s.team)} operators</span></div>`;
          if (st.stations[s.id]) return `<div class="meta"><span>★ ${s.name}</span><span style="color:var(--green)">ONLINE · ${S.stationCount(s.id)} units</span></div>`;
          if (s.main) return `<div class="meta"><span>★ ${s.name}</span><span>with contract</span></div>`;
          const ok = owned && st.rank >= s.rank && st.money >= s.cost;
          return `<div class="meta"><span>☆ ${s.name}</span><span>${owned ? '' : 'needs contract'}</span></div>
            ${owned ? `<button class="buy" data-act="buyStation" data-id="${s.id}" ${ok ? '' : 'disabled'}>BUILD ${money(s.cost)}${st.rank < s.rank ? ' · ' + R[s.rank].name : ''}</button>` : ''}`;
        }).join('');
        body += `<div class="card ${owned ? 'owned' : st.rank < z.rank ? 'locked' : ''}">
          <h3><span>${z.name}</span><span style="color:${owned ? 'var(--gold)' : 'var(--dim)'}">${owned ? 'PATROLLED' : z.rural ? 'COUNTY' : 'CITY'}</span></h3>
          ${owned ? (() => { const cr = Math.round(S.crimeOf(z.id)); const col = cr < 35 ? 'var(--green)' : cr < 55 ? 'var(--p2)' : 'var(--p1)'; return `<div class="meta"><span>Crime: <b style="color:${col}">${cr}% · ${S.crimeLabel(cr)}</b>${st.wave && st.wave.zone === z.id ? ` · <b style="color:var(--p1)">${S.WAVES.find((w) => w.id === st.wave.kind).name}</b>` : ''}</span></div><div class="bar" style="height:5px;margin:2px 0 6px"><i style="width:${cr}%;background:${col}"></i></div>`; })() : ''}
          <div class="d">${owned ? 'Under LSSD contract. Crime rises when calls fail and falls with patrol presence and solved calls. High crime means more, and more violent, calls.' : `Contract the LSSD to patrol ${z.name}. More calls, bigger budget, rarer incidents.`}</div>
          ${stHtml}
          ${owned ? '' : `<button class="buy" data-act="buyZone" data-id="${z.id}" ${can ? '' : 'disabled'}>SIGN CONTRACT ${money(z.cost)}${st.rank < z.rank ? ' · requires ' + R[z.rank].name : ''}</button>`}
        </div>`;
      }
      body += '</div>';
    } else if (U.hqTab === 'fleet') {
      const owned = S.STATIONS.filter((s) => st.stations[s.id] && !s.team);
      if (!st.stations[U.hqStation] || S.STMAP[U.hqStation].team) U.hqStation = owned[0].id;
      const sid = U.hqStation;
      const n = S.stationCount(sid);
      body = `<div class="stsel">${owned.map((s) => `<b data-act="hqStation" data-id="${s.id}" class="${s.id === sid ? 'on' : ''}">${s.name} · ${S.stationCount(s.id)}</b>`).join('')}</div>`;
      body += `<div class="row2"><span>Each unit type has its own limit at every station. Specialists are <b style="color:var(--gold)">trained from patrol deputies</b>, which frees a patrol slot. Aero, SEB and bomb techs are county-wide teams.</span></div><div class="grid">`;
      for (const key of S.UNIT_ORDER) {
        const t = TYPES[key];
        if (S.CERTS[key]) {
          // certification instead of a separate unit
          const C = S.CERTS[key], cost = S.unitCost(key, sid), rankOk = st.rank >= t.rank;
          const cands = S.certCandidates(sid, key), full = S.typeFull(sid, key), baseN = C.base === 'seb' ? 'SEB operators free (county-wide)' : 'Uncertified patrol cars free here';
          const ok = rankOk && st.money >= cost && cands.length && !full;
          body += `<div class="card ${rankOk ? '' : 'locked'}"><h3><span>${C.name}</span><span class="chips">${capChip(key)} <small style="color:var(--gold)">CERTIFICATION</small></span></h3><div class="d">${C.desc}</div>
            <div class="meta"><span>Extra upkeep ${money(C.upkeep)}/hr</span><span>${C.base === 'seb' ? `County: <b style="color:${full ? 'var(--p1)' : 'var(--text)'}">${S.certCount(key)}${C.max ? '/' + C.max : ''}</b>` : `Here: <b style="color:${full ? 'var(--p1)' : 'var(--text)'}">${S.typeCount(sid, key)}/${S.typeCap(key)}</b>`}</span></div>
            <div class="meta"><span>${baseN}</span><span style="color:${cands.length ? 'var(--green)' : 'var(--p1)'}">${cands.length}</span></div>
            <button class="buy" data-act="certify" data-id="${key}" ${ok ? '' : 'disabled'}>${!rankOk ? 'Requires ' + R[t.rank].name : full ? (C.max ? 'COUNTY LIMIT REACHED' : 'LIMIT REACHED HERE') : 'CERTIFY A DEPUTY ' + money(cost)}</button></div>`;
          continue;
        }
        const cost = S.unitCost(key, sid);
        const rankOk = st.rank >= t.rank;
        const caps = t.caps.map((c) => capChip(c)).join(' ');
        const have = st.units.filter((u) => u.type === key).length;
        if (!t.from) {
          const tf = S.typeFull(sid, key);
          const ok = rankOk && st.money >= cost && !tf;
          body += `<div class="card"><h3><span>${t.name}</span><span class="chips">${caps}</span></h3><div class="d">${t.desc}<br><span style="color:var(--dim2)">${t.vehicle}</span></div>
            <div class="meta"><span>Upkeep ${money(t.upkeep)}/hr · Speed ${t.speed}</span><span>Here: <b style="color:${tf ? 'var(--p1)' : 'var(--text)'}">${S.typeCount(sid, key)}/${S.typeCap(key)}</b></span></div>
            <button class="buy" data-act="buyUnit" data-id="${key}" ${ok ? '' : 'disabled'}>${tf ? 'PATROL FULL HERE · TRAIN SPECIALISTS' : 'HIRE DEPUTY ' + money(cost)}</button></div>`;
        } else {
          const cands = S.promoteCandidates(key, sid);
          const full = S.teamFull(key), tm = t.team ? S.TEAMS[t.team] : null;
          const tfull = S.typeFull(sid, key);
          const ok = rankOk && st.money >= cost && cands.length && !full && !tfull;
          const fromName = TYPES[t.from].name;
          body += `<div class="card ${rankOk ? '' : 'locked'}"><h3><span>${t.name}</span><span class="chips">${caps}</span></h3><div class="d">${t.desc}<br><span style="color:var(--dim2)">${t.vehicle}</span></div>
            <div class="meta"><span>Upkeep ${money(t.upkeep)}/hr · Speed ${t.speed}</span><span>${tm ? `<b style="color:${full ? 'var(--p1)' : 'var(--gold)'}">County team ${S.teamCount(t.team)}/${tm.max}</b>` : `Here: <b style="color:${tfull ? 'var(--p1)' : 'var(--text)'}">${S.typeCount(sid, key)}/${S.typeCap(key)}</b>`}</span></div>
            <div class="meta"><span>Trained from: <b style="color:var(--text)">${fromName}</b></span><span style="color:${cands.length ? 'var(--green)' : 'var(--p1)'}">${cands.length} ready here</span></div>
            <button class="buy" data-act="promote" data-id="${key}" ${ok ? '' : 'disabled'}>${full ? `${tm.name.toUpperCase()} FULL (${tm.max})` : tfull ? `${t.name.toUpperCase()} FULL HERE (${S.typeCap(key)})` : rankOk ? `TRAIN ${fromName.toUpperCase()} → ${t.name.toUpperCase()} ${money(cost)}${tm && !TYPES[t.from].team ? ' · FREES A SLOT' : ''}` : 'Requires ' + R[t.rank].name}</button></div>`;
        }
      }
      body += '</div><h4 style="color:var(--dim);letter-spacing:1.4px;font-size:10px;margin:16px 0 6px">UNITS AT THIS STATION</h4><table class="rec">';
      for (const u of S.stationUnits(sid).filter((x) => !S.isCountyTeam(x))) {
        const pbtn = S.PARTNER_TYPES.includes(u.type) ? (u.partner ? `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="unpartner" data-id="${u.id}" title="Back to a one-deputy car (lower payroll)">👥 PARTNERED ✕</button>` : `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="partner" data-id="${u.id}" ${st.money >= S.partnerCost() ? '' : 'disabled'} title="Add a second deputy: better odds on calls, stops, arrests and warrants; safer and less fatigue. Payroll x1.6 for this unit.">+ PARTNER ${money(S.partnerCost())}</button>`) : '';
        body += `<tr><td><b class="mono">${u.cs}</b>${(u.certs || []).map((c) => ` <span class="pbadge" title="${S.CERTS[c].name}">${S.CERTS[c].short}</span>`).join('')}${u.partner ? ' <span class="pbadge" title="Two-deputy car">👥</span>' : ''} · ${TYPES[u.type].name}</td><td>${U.stateName(u)} ${pbtn} ${S.isAvail(u) && st.units.length > 1 ? `<button class="btn" style="padding:3px 8px;flex:none;font-size:10px" data-act="sell" data-id="${u.id}">DECOMMISSION +${money((u.value || 0) * 0.4)}</button>` : ''}</td></tr>`;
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
        ['Jurisdictions', Object.keys(st.zones).length + ' / ' + S.ZONES.length], ['Stations', S.STATIONS.filter((s) => st.stations[s.id] && !s.team).length + ' / ' + S.STATIONS.filter((s) => !s.team).length], ['Units', st.units.length],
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
    if (inGame && S.st.mode !== 'campaign') {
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
        <ul class="perks">${g.perks.map((p) => `<li>${p}</li>`).join('')}</ul>${g.cons ? `<div class="consh">QUIRKS</div><ul class="cons">${g.cons.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}${btn}</div>`;
    }).join('') + '</div>';
  }
  U.openSergeant = function (zone) {
    U.sgtZone = zone;
    const z = S.ZMAP[zone];
    U.openModal('sgt', `<div class="mhead"><h2>FIELD SERGEANT — ${z.name.toUpperCase()}</h2><span class="sp"></span></div>
      <div class="mbody"><div class="row2"><span>Every area gets its own Field Sergeant. Their perks apply to <b style="color:var(--text)">units based in ${z.name}</b>, and they patrol it as the area supervisor. <b style="color:var(--gold)">Your choice is locked in</b> ${S.st.mode === 'campaign' ? 'for this Assignment' : 'until you retire the watch'}.</span></div>${sgtCards(zone)}</div>`);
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
      <h4>YOUR JOB</h4><p>You are the dispatcher at the LSSD Sheriff's Communications Center. 911 calls appear in <b>INCIDENTS</b> and on the map. CAD dispatches units automatically; your job is to run the department so it has the right units in the right places. Keep <b>Public Trust</b> above zero. If it hits zero, you're relieved of duty.</p>
      <h4>CAMPAIGN</h4><p>Six <b>Assignments</b>, one area and one station each: Davis, Vespucci Beach, East Vinewood, Great Chaparral, Sandy Shores and Paleto Bay. Each lasts a few days with its own budget. Finish it for ★, end with enough public trust for ★★, and keep failed calls and crime low for ★★★. One star unlocks the next Assignment; finishing all six unlocks the whole-county <b>Sandbox</b>. Stars earn Challenge Coins the first time.</p>
      <h4>YOUR DEPUTY</h4><p>You are on the map too: the gold car with a star is your own deputy, under your name, in the car of the assignment you picked (Station Patrol, K-9, Detective or SEB). The CAD sends you to calls like anyone else. Every so often, when you arrive on scene, <b>the decision is yours</b>. What you choose can earn or cost money, move public trust and crime, change the odds on that call, and lift or sink <b>station morale</b>. High morale means better success and deputies who tire more slowly.</p>
      <h4>SERGEANTS' QUIRKS</h4><p>Every Field Sergeant has perks <b>and quirks</b>: small, very human downsides (and their radio chatter). Pick the sergeant whose quirks you can live with.</p>
      <h4>SEB BEARCATS</h4><p>SEB operators ride out together in a Bearcat, up to 4 per vehicle, with an Arson/Explosives tech aboard when one is free. Every extra operator in the Bearcat raises the chance of success; a full crew of 4 adds a further bonus.</p>
      <h4>DISPATCHING</h4><p>Dispatch is automatic. The CAD sends the closest qualified units to every call, picks specialists, answers backup requests and pulls units off lower-priority calls for emergencies. Click a call to see who is responding and the chance of success. If calls keep failing or waiting, you need more units, better upgrades or more stations.</p>
      <h4>TEAMWORK</h4><p>Calls are fewer but bigger. Every extra unit on scene raises the odds (up to four extras) and clears the scene faster, so CAD sends support units when it can. A well-staffed station wins calls; a thin one loses them.</p>
      <h4>CRIME &amp; CRIME WAVES</h4><p>Each area has a <b>crime level</b>, shown on the map. It rises when calls fail or time out and on its own over time, and falls with solved calls and deputies out on patrol. High crime brings more calls and more emergencies. Every so often a <b>crime wave</b> (gang war, burglary spree, street racing, unrest) hits one area for a few hours. Public trust above 80% slowly slips back unless you keep earning it.</p>
      <h4>SPECIALISTS BETWEEN CALLS</h4><p>Idle specialists work: detectives close case files, MET runs welfare checks, SAR patrols trails and shorelines, K-9 runs narcotics sweeps and SPT runs gang suppression details. They earn money and push crime down.</p>
      <h4>SUSPECTS</h4><p>When deputies arrive they report the suspect: <b style="color:var(--green)">on scene</b>, <b style="color:var(--p2)">running</b> (a K-9 or Aero helps) or <b style="color:var(--purple)">GOA</b> (a Detective investigates). Deputies radio for what they need and CAD sends it if you have it.</p>
      <h4>PATROL</h4><p>Units that aren't on a call patrol their area. They make traffic stops, write tickets, make arrests and serve warrants, all of which earn money. They stay available, so a call just ends the stop. Arrests tie the unit up for a <b>10-15</b> transport to the station. Upgrade patrol in <b>HQ › Patrol Enforcement</b>.</p>
      <h4>SHARING UNITS</h4><p>Every unit can answer calls anywhere in your jurisdiction. If West LS has no detective, CAD sends the one from South LS. When deputies on scene request a K-9, air unit or detective, they wait for it while it's en route.</p>
      <h4>PARTNERS &amp; FATIGUE</h4><p>Give patrol cars a <b>second deputy</b> (HQ › Fleet). Two-deputy units do better on calls, arrests and warrants, get hurt less and tire more slowly, but cost 1.6× the payroll. Priority 1 and 2 calls are answered Code (lights &amp; siren: faster, small collision risk), routine calls normally. Tired deputies (the fatigue bar next to each unit) take a <b>10-7</b> break at their station.</p>
      <h4>GROWING THE DEPARTMENT</h4><p>Open <b>HQ</b> (<kbd>H</kbd>). Hire patrol deputies, then <b>train them into specialists</b>: Traffic, Detectives, Aero, SPT and SEB. Patrol deputies can also earn a <b>K-9</b>, <b>MET</b> or <b>Search &amp; Rescue certification</b>: they stay on station patrol but can cover those calls. Up to 2 SEB operators can be certified in <b>Arson/Explosives</b> (AED). SEB stays on standby for tactical calls only. Buy equipment and qualifications for each class and sign contracts to expand from Davis across the county to Paleto Bay.</p>
      <h4>PRESTIGE</h4><p>Each area you open gets its own <b>Field Sergeant</b>, chosen by you. At <b>${S.RANKS[S.PRESTIGE_RANK].name}</b> you can retire the watch for <b>Challenge Coins</b>, which buy permanent perks.</p>
      <h4>RADIO</h4><p>The radio shows every transmission and a live board of committed units. Deputies use 10-codes: <b>10-4</b> acknowledged, <b>10-97</b> on scene, <b>10-15</b> prisoner in custody, <b>10-98</b> finished, <b>10-19</b> returning, <b>10-8</b> in service, <b>10-7</b> out of service. Listen for <b style="color:var(--p1)">997</b> (urgent backup), <b style="color:var(--p1)">998</b> (deputy in a shootout) and <b style="color:var(--p1)">999</b> (all units respond). Press <kbd>C</kbd> for the full code list.</p>
      <h4>KEYS</h4><p><kbd>Space</kbd> pause · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> speed · <kbd>Tab</kbd> next call · <kbd>Esc</kbd> deselect/menu · <kbd>H</kbd> HQ · <kbd>C</kbd> codes · <kbd>F</kbd> fit map · mouse wheel zoom, drag to pan</p>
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
    const quip = { S: 'Outstanding watch. Sheriff Grant Mendez wants to know your name.', A: 'Solid work. The field deputies trust your radio.', B: 'A decent shift with room to tighten up.', C: 'Rough night. Calls slipped through the cracks.', D: 'The Board of Supervisors will be asking questions.' }[grade];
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

  U.STICKY = new Set(['over', 'sgt', 'decision', 'level', 'brief', 'profile']);

  // ---------- Your deputy card, morale and Assignment goals ----------
  function renderOCard() {
    const el = $('ocard'), st = S.st;
    if (!el) return;
    const me = S.playerUnit(), p = S.meta.profile;
    const mor = Math.round(st.morale ?? 60), mcol = mor >= 70 ? 'var(--green)' : mor >= 45 ? 'var(--p2)' : 'var(--p1)';
    let h = '';
    if (me && p) h += `<div class="me" data-act="findMe" title="Show your deputy on the map"><div class="meav"><span>★</span></div><div class="mei"><div class="men">Dep. ${esc(p.name)}</div><div class="mes">${esc(me.cs)} · ${esc(S.assignName(me.type))} · <b class="${stateCls(me)}">${U.stateName(me)}</b></div></div></div>`;
    h += `<div class="mor" title="Station morale: high morale means better success and slower fatigue. Your decisions on scene move it."><span>MORALE</span><div class="bar"><i style="width:${mor}%;background:${mcol}"></i></div><b style="color:${mcol}">${mor}</b></div>`;
    const pr = S.levelProgress();
    if (pr) {
      const L = pr.L, g = L.goals;
      const line = (ok, txt) => `<div class="gl ${ok ? 'ok' : ''}"><i>${ok ? '★' : '☆'}</i><span>${txt}</span></div>`;
      h += `<div class="asg"><div class="ah"><span>ASSIGNMENT ${L.id} · ${L.name.toUpperCase()}</span><span>DAY ${Math.min(st.day, L.days)}/${L.days}</span></div>
        ${line(true, `Finish all ${L.days} days`)}
        ${line(pr.s2, `Trust ≥ ${g.trust}% <em>(${Math.round(pr.trust)}%)</em>`)}
        ${line(pr.s3, `Fail ≤ ${Math.round(g.fail * 100)}%, crime ≤ ${g.crime}% <em>(${Math.round(pr.fail * 100)}% · ${Math.round(pr.crime)}%)</em>`)}</div>`;
    }
    setHTML(el, h);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.esc = esc;

  // ---------- Profile: your name and assignment ----------
  U.openProfile = function (then) {
    const p = S.meta.profile || { name: '' };
    const first = !S.meta.profile;
    let assign = first ? 'patrol' : S.playerType();
    const cards = S.ASSIGNMENTS.map((a) => `<button type="button" class="pfa ${a.id === assign ? 'on' : ''}" data-a="${a.id}"><span class="pfai">${a.icon}</span><b>${a.name}</b><small>${a.desc}</small></button>`).join('');
    U.openModal('profile', `<div class="mhead"><h2>${first ? 'WELCOME TO THE SCC' : 'YOUR DEPUTY'}</h2><span class="sp"></span>${first ? '' : '<button class="mclose" id="pfX">✕</button>'}</div>
      <div class="mbody pform"><p style="color:var(--dim)">${first ? 'Before your first watch, Sheriff Grant Mendez needs your details. You\'ll be on the map as your own deputy, and on some calls the decision will be yours.' : 'Change the name and assignment of your deputy.'}</p>
        <label>Name<input id="pfName" maxlength="24" placeholder="e.g. Alex Carter" value="${esc(p.name)}" autocomplete="off"></label>
        <label>Assignment</label><div class="pfas" id="pfAs">${cards}</div>
        <div class="pferr" id="pfErr"></div>
        <div class="btnrow"><button class="btn go" id="pfOk">${first ? 'REPORT FOR DUTY' : 'SAVE'}</button></div></div>`);
    $('pfAs').onclick = (e) => {
      const b = e.target.closest('.pfa'); if (!b) return;
      assign = b.dataset.a;
      for (const x of $('pfAs').children) x.classList.toggle('on', x === b);
    };
    const ok = () => {
      const name = $('pfName').value.trim().replace(/\s+/g, ' ');
      if (name.length < 2) { $('pfErr').textContent = 'Enter a name (at least 2 letters).'; return; }
      const prev = S.meta.profile;
      S.meta.profile = { name, assign };
      if (S.st) S.dedupeNames();
      if (S.st && !S.reassignPlayer()) { S.meta.profile = prev; $('pfErr').textContent = 'Your deputy is busy on a call. Change assignment once they clear.'; return; }
      S.saveMeta();
      U.closeModal(false);
      if (S.st && !S.st.over && $('app') && !$('app').classList.contains('hidden')) U.speed = U.lastSpeed || 1;
      if (then) then();
    };
    $('pfOk').onclick = ok;
    if ($('pfX')) $('pfX').onclick = () => U.closeModal();
    $('pfName').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
    setTimeout(() => $('pfName').focus(), 50);
  };

  // ---------- Campaign ----------
  const starsHtml = (n, of) => Array.from({ length: of || 3 }, (_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
  U.openCampaign = function () {
    const camp = S.meta.camp || { stars: {} };
    const total = S.LEVELS.reduce((a, L) => a + (camp.stars[L.id] || 0), 0);
    let h = `<div class="mhead"><h2>CAMPAIGN · ASSIGNMENTS</h2><span class="sp"></span><span class="coins">${total} / ${S.LEVELS.length * 3} ★</span><button class="mclose" data-act="mclose">✕</button></div><div class="mbody"><div class="grid lvgrid">`;
    S.LEVELS.forEach((L, i) => {
      const open = S.levelUnlocked(i), st = camp.stars[L.id] || 0;
      h += `<div class="card lv ${open ? '' : 'locked'} ${st ? 'owned' : ''}"><h3><span>${L.id}. ${L.name}</span><span class="stars">${starsHtml(st)}</span></h3>
        <div class="meta"><span>${S.ZMAP[L.zone].name}</span><span>${L.days} days · ${money(L.money)}</span></div>
        <div class="d">${open ? L.brief : 'Earn at least one star on the previous Assignment to unlock.'}</div>
        ${open ? `<ul class="perks gls"><li>★ Finish all ${L.days} days</li><li>★★ End with trust ≥ ${L.goals.trust}%</li><li>★★★ Fail ≤ ${Math.round(L.goals.fail * 100)}% and crime ≤ ${L.goals.crime}%</li></ul>
        <button class="buy" data-lv="${i}">${st ? 'REPLAY' : 'START'} ASSIGNMENT ${L.id}</button>` : '<button class="buy" disabled>LOCKED</button>'}</div>`;
    });
    const sbOpen = S.campaignDone();
    h += `<div class="card lv ${sbOpen ? '' : 'locked'}"><h3><span>Sandbox · Whole County</span><span class="stars">∞</span></h3><div class="d">${sbOpen ? 'The whole county, every area and station, no time limit. Build the department your way.' : 'Finish all six Assignments to unlock the whole-county Sandbox.'}</div>
      <button class="buy" id="sbBtn" ${sbOpen ? '' : 'disabled'}>${sbOpen ? 'START SANDBOX' : 'LOCKED'}</button></div>`;
    h += '</div></div>';
    U.openModal('title', h);
    const startIt = (fn) => {
      if (S.hasSave()) {
        U.openModal('title', `<div class="mbody center" style="padding:30px"><div class="big" style="font-size:20px">Replace your current watch?</div><p style="color:var(--dim)">You have a watch in progress. Starting this one overwrites it. Stars, Challenge Coins and perks are kept.</p>
          <div class="btnrow" style="max-width:360px;margin:16px auto 0"><button class="btn go" id="cfYes">START</button><button class="btn" id="cfNo">BACK</button></div></div>`);
        $('cfYes').onclick = () => { U.closeModal(false); fn(); };
        $('cfNo').onclick = () => U.openCampaign();
      } else { U.closeModal(false); fn(); }
    };
    document.querySelectorAll('#mbox [data-lv]').forEach((b) => (b.onclick = () => startIt(() => S.main.startLevel(+b.dataset.lv))));
    if (sbOpen) $('sbBtn').onclick = () => startIt(() => S.main.start(true));
  };
  U.openBrief = function () {
    const L = S.level(); if (!L) return;
    U.openModal('brief', `<div class="mhead"><h2>ASSIGNMENT ${L.id} · ${L.name.toUpperCase()}</h2><span class="sp"></span></div>
      <div class="mbody"><div class="brief"><div class="bfrom">FROM THE OFFICE OF SHERIFF GRANT MENDEZ</div><p>${S.meta.profile ? `Deputy ${esc(S.meta.profile.name)}, ` : ''}${L.brief}</p></div>
        <div class="row2"><span>Station: <b style="color:var(--gold)">${S.STMAP[L.station].name}</b> · ${L.days} days · starting budget ${money(S.st.money)} · ${S.st.units.length} units</span></div>
        <ul class="perks gls"><li>★ Finish all ${L.days} days without losing the public (trust above 0)</li><li>★★ End with public trust ≥ ${L.goals.trust}%</li><li>★★★ Fail or miss ≤ ${Math.round(L.goals.fail * 100)}% of calls and keep crime ≤ ${L.goals.crime}%</li></ul>
        <p style="color:var(--dim)">Pick a Field Sergeant for the area next. Buy units and upgrades in HQ (H); the CAD does the dispatching. Watch for decisions when your own deputy is on scene.</p>
        <div class="btnrow"><button class="btn go" data-act="brief">BEGIN ASSIGNMENT</button></div></div>`);
  };
  U.levelEnd = function (r) {
    const L = r.L, next = S.LEVELS[r.level + 1];
    const quip = r.stars === 3 ? 'Flawless. Sheriff Mendez framed your CAD printout.' : r.stars === 2 ? 'Strong work. The Board of Supervisors is impressed.' : 'You held it together. Barely. Sheriff Mendez expects more next time.';
    U.openModal('level', `<div class="mbody center lvend">
      <div class="big" style="color:var(--gold);letter-spacing:3px">ASSIGNMENT ${L.id} COMPLETE</div>
      <div class="bigstars">${starsHtml(r.stars)}</div>
      <p>${quip}</p>
      <table class="rec" style="max-width:420px;margin:10px auto">
        <tr><td>Calls handled</td><td>${r.handled}</td></tr>
        <tr><td>Public trust</td><td style="color:${r.trust >= L.goals.trust ? 'var(--green)' : 'var(--p1)'}">${Math.round(r.trust)}% (goal ${L.goals.trust}%)</td></tr>
        <tr><td>Failed or missed</td><td style="color:${r.fail <= L.goals.fail ? 'var(--green)' : 'var(--p1)'}">${Math.round(r.fail * 100)}% (goal ≤ ${Math.round(L.goals.fail * 100)}%)</td></tr>
        <tr><td>Crime in ${S.ZMAP[L.zone].name}</td><td style="color:${r.crime <= L.goals.crime ? 'var(--green)' : 'var(--p1)'}">${Math.round(r.crime)}% (goal ≤ ${L.goals.crime}%)</td></tr>
        <tr><td>Decisions you made on scene</td><td>${r.decisions}</td></tr>
      </table>
      <p class="coins">+${r.coins} 🪙 Challenge Coins${r.stars > r.prev ? ` · new best: ${r.stars} ★` : ''}</p>
      <div class="btnrow" style="max-width:520px;margin:16px auto 0">
        ${next ? `<button class="btn go" data-act="nextLevel" data-id="${r.level + 1}">NEXT: ${next.name.toUpperCase()}</button>` : '<button class="btn go" data-act="campaign">CAMPAIGN COMPLETE · SANDBOX UNLOCKED</button>'}
        <button class="btn" data-act="retryLevel" data-id="${r.level}">REPLAY FOR STARS</button><button class="btn" data-act="campaign">ASSIGNMENTS</button></div></div>`);
  };

  // ---------- Decisions on scene ----------
  U.openDecision = function () {
    const d = S.currentDecision(), st = S.st;
    if (!d) return;
    const c = S.getCall(st.decision.cid), me = S.playerUnit();
    U.openModal('decision', `<div class="mhead dech"><h2>📻 YOUR CALL · ${esc(d.title.toUpperCase())}</h2><span class="sp"></span></div>
      <div class="mbody"><div class="decwho">${me ? `Dep. ${esc(S.meta.profile ? S.meta.profile.name : me.cs)} · ${esc(me.cs)}` : 'Your deputy'} · on scene${c ? ` · <span style="color:${S.map.PR_COL[c.pr]}">${c.code}</span> ${c.name} · ${c.loc}` : ''}</div>
      <p class="dectext">${d.text}</p>
      <div class="decch">${d.choices.map((ch, i) => `<button class="dbtn" data-act="decide" data-id="${i}"><b>${String.fromCharCode(65 + i)}</b><span>${ch.t}</span></button>`).join('')}</div></div>`);
    $('mbox').querySelectorAll('.dbtn').forEach((b) => (b.onclick = () => { const r = S.decide(+b.dataset.id); if (r) U.decisionResult(r); }));
    S.audio.play('radio');
  };
  U.decisionResult = function (r) {
    const fx = r.fx, bits = [];
    if (fx.money) bits.push(`<span style="color:${fx.money > 0 ? 'var(--green)' : 'var(--p1)'}">${fx.money > 0 ? '+' : ''}${money(fx.money)}</span>`);
    if (fx.trust) bits.push(`<span style="color:${fx.trust > 0 ? 'var(--green)' : 'var(--p1)'}">Trust ${fx.trust > 0 ? '+' : ''}${fx.trust}</span>`);
    if (fx.morale) bits.push(`<span style="color:${fx.morale > 0 ? 'var(--green)' : 'var(--p1)'}">Morale ${fx.morale > 0 ? '+' : ''}${fx.morale}</span>`);
    if (fx.crime) bits.push(`<span style="color:${fx.crime < 0 ? 'var(--green)' : 'var(--p1)'}">Crime ${fx.crime > 0 ? '+' : ''}${fx.crime}</span>`);
    if (fx.succ) bits.push(`<span style="color:${fx.succ > 0 ? 'var(--green)' : 'var(--p1)'}">${fx.succ > 0 ? '+' : ''}${Math.round(fx.succ * 100)}% on this call</span>`);
    if (fx.hurt) bits.push('<span style="color:var(--p1)">You\'re 10-7 for a while</span>');
    $('mbox').innerHTML = `<div class="mhead dech"><h2>${r.alt ? '🎲 THAT DIDN\'T GO AS PLANNED' : '✔ DECISION MADE'}</h2><span class="sp"></span></div>
      <div class="mbody"><p class="dectext">${r.out}</p><div class="decfx">${bits.join('') || '<span style="color:var(--dim)">No lasting effect.</span>'}</div>
      <div class="btnrow"><button class="btn go" id="decOk">BACK TO WORK</button></div></div>`;
    S.audio.play(r.alt ? 'bad' : 'good');
    $('decOk').onclick = () => U.closeModal();
  };

  U.gameOver = function () {
    if (S.st.mode === 'campaign') {
      const L = S.level();
      U.openModal('over', `<div class="mbody center" style="padding:40px">
        <div class="big" style="color:var(--p1);letter-spacing:4px">ASSIGNMENT FAILED</div>
        <p style="color:var(--dim)">Public trust in ${S.ZMAP[L.zone].name} collapsed on day ${S.st.day}. Sheriff Grant Mendez has pulled you off the ${L.name} assignment.</p>
        <p>You handled <b>${S.st.stats.handled}</b> calls.</p>
        <div class="btnrow" style="max-width:420px;margin:20px auto 0"><button class="btn go" data-act="retryLevel" data-id="${S.st.level}">TRY AGAIN</button><button class="btn" data-act="campaign">ASSIGNMENTS</button></div></div>`);
      return;
    }
    const coins = Math.floor(S.coinsForRun() * 0.5);
    U.openModal('over', `<div class="mbody center" style="padding:40px">
      <div class="big" style="color:var(--p1);letter-spacing:4px">RELIEVED OF DUTY</div>
      <p style="color:var(--dim)">Public trust in the Sheriff's Department collapsed. Sheriff Grant Mendez and the Board of Supervisors have replaced the SCC leadership.</p>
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
      case 'rtab': U.rtab = id; ['log', 'board'].forEach((k) => $(k).classList.toggle('hidden', k !== id)); document.querySelectorAll('#radio .rtabs b').forEach((b) => b.classList.toggle('on', b.dataset.id === id)); $('radio').classList.remove('col'); break;
      case 'rcol': $('radio').classList.toggle('col'); break;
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
      case 'certify': { const c = S.certCandidates(U.hqStation, id); if (c.length) S.certify(c[0].id, id); hq = true; break; }
      case 'classUp': S.buyClassUp(U.equipType, id); hq = true; break;
      case 'upgrade': S.buyUpgrade(id); hq = true; break;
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
      case 'toTitle': if (st && st.mode !== 'campaign' && !st.levelDone) S.prestige(true); else S.clearSave(); U.closeModal(false); S.main.toTitle(); break;
      case 'retryLevel': U.closeModal(false); S.main.startLevel(+id); break;
      case 'nextLevel': U.closeModal(false); S.main.startLevel(+id); break;
      case 'campaign': U.closeModal(false); S.main.toTitle(); U.openCampaign(); break;
      case 'brief': U.closeModal(); if (S.sgtPending()) U.openSergeant(S.sgtPending()); break;
      case 'decide': { const r = S.decide(+id); if (r) U.decisionResult(r); break; }
      case 'findMe': { const me = S.playerUnit(); if (me) { S.map.focus(me.x, me.y, Math.max(S.map.cam.z, 2.4)); if (me.call) U.selectCall(me.call); } break; }
      case 'profile': U.openProfile(); break;
    }
    if (hq && U.modal === 'hq') renderHQ();
  }

  U.init = function () {
    // Live panels redraw often, so they act on pointer-down (a redraw between press and release would swallow a click).
    const LIVE = ['detail', 'calls', 'units', 'board', 'ocard'];
    document.addEventListener('click', (e) => { if (LIVE.some((id) => $(id).contains(e.target))) return; onClick(e); });
    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !LIVE.some((id) => $(id).contains(e.target))) return;
      const btn = e.target.closest('[data-act]');
      if (btn) { e.preventDefault(); if (!btn.disabled) onClick({ target: btn }); return; }
      const p = e.target.closest('.pick');
      if (p) { e.preventDefault(); if (p.classList.contains('dis')) U.toast('SEB ON STANDBY', 'SEB only deploys to calls that need a tactical response.', 'bad'); else U.clickUnit(+p.dataset.pick); return; }
      const c = e.target.closest('.call'); if (c) { e.preventDefault(); U.selectCall(+c.dataset.id); return; }
      const gh = e.target.closest('.ughead'); if (gh) { e.preventDefault(); U.collapsed = U.collapsed || {}; U.collapsed[gh.dataset.stn] = !U.collapsed[gh.dataset.stn]; U.render(true); return; }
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
    $('soundBtn').onclick = () => { S.audio.enabled = !S.audio.enabled; $('soundBtn').textContent = S.audio.enabled ? '🔊' : '🔇'; };
    $('fitBtn').onclick = () => S.map.fitOwned();
    $('zinBtn').onclick = () => S.map.focus(S.map.cam.x, S.map.cam.y, Math.min(7, S.map.cam.z * 1.4));
    $('zoutBtn').onclick = () => S.map.focus(S.map.cam.x, S.map.cam.y, Math.max(0.45, S.map.cam.z / 1.4));
    $('modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && !U.STICKY.has(U.modal) && U.modal !== 'day') U.closeModal(); });
    const v = localStorage.getItem('scc_vol'); if (v !== null) S.audio.setVol(+v);
    U.dayReports = localStorage.getItem('scc_dayrep') !== '0';

    window.addEventListener('keydown', (e) => {
      if (!S.st || $('title').style.display !== 'none') return;
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (U.modal) {
        if (k === 'escape' && !U.STICKY.has(U.modal)) U.closeModal();
        if (k === 'h' && U.modal === 'hq') U.closeModal();
        if (k === 'g' && U.modal === 'goals') U.closeModal();
        return;
      }
      if (k === ' ') { e.preventDefault(); if (U.speed) { U.lastSpeed = U.speed; U.speed = 0; } else U.speed = U.lastSpeed || 1; U.render(true); }
      else if (k === '1' || k === '2' || k === '3') { U.speed = +k; U.render(true); }
      else if (k === 'tab') { e.preventDefault(); U.nextCall(); }
      else if (k === 'escape') { if (U.selCall) U.clearSel(); else U.openMenu(); }
      else if (k === 'h') U.openHQ();
      else if (k === 'c') U.openCodes();
      else if (k === 'g') U.openGoals();
      else if (k === 'f') S.map.fitOwned();
    });
  };
})();
