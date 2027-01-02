// SCC — boot, main loop, event → sound/toast routing
(function () {
  const S = SCC, U = S.ui;
  const M = (S.main = {});
  const $ = (id) => document.getElementById(id);
  let last = performance.now(), saveT = 0;
  const gate = {};
  function snd(name, gap) {
    const now = performance.now();
    if (gate[name] && now - gate[name] < (gap || 250)) return;
    gate[name] = now;
    S.audio.play(name);
  }

  function handleEvents() {
    const evs = S.events.splice(0);
    for (const e of evs) {
      switch (e.type) {
        case 'newcall': {
          const c = e.data;
          if (c.t === '1199') { snd('alert', 800); U.banner('999 · DEPUTY REQUIRES IMMEDIATE ASSISTANCE · ALL UNITS RESPOND'); S.map.focus(c.x, c.y, Math.max(S.map.cam.z, 2)); }
          else snd('p' + c.pr, 400);
          break;
        }
        case 'major': snd('alert', 800); U.banner('MAJOR INCIDENT · ' + e.data.name.replace('MAJOR: ', '').toUpperCase()); U.toast('MAJOR INCIDENT', `${e.data.name} at ${e.data.loc}. Big reward — and big trust loss if it goes wrong.`, 'bad'); break;
        case 'dispatch': snd(e.data.auto ? 'auto' : 'radio', 150); if (e.data.pr === 1) snd('siren', 2500); break;
        case 'resolve': snd(e.data.ok ? 'good' : 'bad', 300); break;
        case 'expire': snd('bad', 300); break;
        case 'escalate': snd('p1', 400); U.toast('CALL UPGRADED', `${e.data.loc}: now ${e.data.code} ${e.data.name}. Nobody was sent in time.`, 'bad'); break;
        case 'backup': snd('p2', 400); break;
        case 'rankup': snd('rank'); U.toast('PROMOTION', `You are now <b style="display:inline;color:#fff">${S.RANKS[e.data].name}</b>. Check HQ for new training, contracts and equipment.`, 'good'); break;
        case 'zone': snd('buy'); S.map.fitOwned(); if (S.sgtPending() === e.data) U.openSergeant(e.data); break;
        case 'daily': snd('rank'); U.toast('DAILY CHALLENGE COMPLETE', `${e.data.txt} · +$${e.data.cash.toLocaleString()} · +${e.data.coins} 🪙`, 'good'); break;
        case 'dailyAll': snd('rank'); U.toast('ALL DAILY CHALLENGES DONE', `Streak: ${e.data.streak} day${e.data.streak === 1 ? '' : 's'} · bonus +${e.data.coins} 🪙`, 'good'); break;
        case 'dailyNew': U.toast('NEW DAILY CHALLENGES', 'A new day, three new challenges. Press G.', 'good'); break;
        case 'ach': snd('rank'); U.toast('COMMENDATION AWARDED', `${e.data.icon} ${e.data.name} · +${e.data.coins} 🪙`, 'good'); break;
        case 'wave': U.toast(`${e.data.wave.icon} ${e.data.wave.name.toUpperCase()}`, `${e.data.zone.name}: ${e.data.wave.msg}`, 'bad'); snd('alert', 800); break;
        case 'weather': if (!['clear', 'cloudy'].includes(e.data.id)) U.toast(`${e.data.icon} WEATHER: ${e.data.name.toUpperCase()}`, e.data.desc, 'warn'); break;
        case 'weekly': snd('rank'); U.toast('WEEKLY CONTRACT COMPLETE', `${e.data.txt} · +$${e.data.cash.toLocaleString()} · +${e.data.coins} 🪙`, 'good'); break;
        case 'unitcrash': snd('bad'); U.toast('UNIT COLLISION', `${e.data.cs} crashed running Code. The Emergency Driving Refresher upgrade lowers the risk.`, 'bad'); break;
        case 'ticket': S.map.float(e.data.x, e.data.y, '+$' + e.data.amt, '#3ee08f'); break;
        case 'buy': snd('buy', 100); break;
        case 'hour': break;
        case 'tx': if (e.data !== 'SCC' && e.data !== 'CAD') snd('radio', 700); break;
        case 'dayend': S.save(); if (U.dayReports && !U.modal) U.dayReport(e.data); break;
        case 'gameover': S.clearSave(); U.gameOver(); break;
        case 'levelend': snd('rank'); U.levelEnd(e.data); break;
        case 'decision': if (!U.modal) U.openDecision(); break;
      }
    }
  }

  const errSeen = {};
  function report(where, e) {
    const k = where + ':' + (e && e.message);
    if (errSeen[k]) return; errSeen[k] = 1;
    console.error('SCC ' + where + ' error', e);
  }
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (S.st && $('app').style.display !== 'none' && !$('app').classList.contains('hidden')) {
      const gdt = dt * U.speed;
      // each stage is isolated: one bad frame must never freeze the game
      try { if (gdt > 0 && !S.st.over) { let r = gdt; while (r > 0) { const s = Math.min(0.2, r); S.tick(s); r -= s; } } } catch (e) { report('tick', e); }
      try { handleEvents(); } catch (e) { report('events', e); S.events.length = 0; }
      try { S.map.draw(U.speed ? dt : dt * 0.25); } catch (e) { report('draw', e); }
      try { U.render(); } catch (e) { report('ui', e); }
      try { S.goals.tick(dt); const g = S.goals.summary(); const el = $('goalsN'); const t = `${g.done}/${g.total}`; if (el.textContent !== t) { el.textContent = t; $('goalsBtn').classList.toggle('gold', g.done === g.total); } } catch (e) { report('goals', e); }
      saveT += dt;
      if (saveT > 15) { saveT = 0; S.save(); }
    }
    requestAnimationFrame(loop);
  }

  function showApp() {
    $('title').style.display = 'none';
    $('app').classList.remove('hidden');
    U.selCall = null; U.selUnits.clear();
    U.speed = 1; U.lastSpeed = 1;
    S.map.resize();
    S.map.fitOwned(true);
    S.logDirty = true;
    U.render(true);
    U.renderSgtChip();
  }
  M.startLevel = function (i) {
    if (!S.levelUnlocked(i)) return;
    S.newCampaign(i);
    S.save();
    showApp();
    U.openBrief();
  };
  M.start = function (fresh) {
    if (fresh || !S.load()) S.newGame();
    $('title').style.display = 'none';
    $('app').classList.remove('hidden');
    U.selCall = null; U.selUnits.clear();
    U.speed = 1; U.lastSpeed = 1;
    S.map.resize();
    S.map.fitOwned(true);
    S.logDirty = true;
    U.render(true);
    U.renderSgtChip();
    if (S.sgtPending()) U.openSergeant(S.sgtPending());
    else if (!localStorage.getItem('scc_seenhelp')) { localStorage.setItem('scc_seenhelp', '1'); U.openHelp(); }
  };

  M.toTitle = function (msg) {
    try { $('tdaily').innerHTML = U.dailyHtml(true); } catch (e) { report('title', e); }
    $('app').classList.add('hidden');
    $('title').style.display = '';
    const has = S.hasSave();
    let cur = null; try { cur = JSON.parse(localStorage.getItem('scc_save')); } catch (e) { /* no save */ }
    const curTxt = cur && cur.mode === 'campaign' && S.LEVELS[cur.level] ? `Assignment ${S.LEVELS[cur.level].id} · ${S.LEVELS[cur.level].name} · day ${cur.day}` : cur ? `Sandbox · day ${cur.day}` : '';
    const b = $('tbtns');
    const p = S.meta.profile;
    b.innerHTML = (has ? `<button class="go" id="tCont">CONTINUE<small>${curTxt}</small></button>` : '') +
      `<button class="${has ? '' : 'go'}" id="tCamp">CAMPAIGN</button>` +
      `<button id="tCoins">CHALLENGE COINS · ${S.meta.coins} 🪙</button><button id="tHelp">HOW TO PLAY</button>` +
      (p ? `<button id="tProf" class="tprof">★ Dep. ${U.esc(p.name)} · ${U.esc(S.assignName(S.playerType()))}</button>` : '');
    const needProfile = (fn) => { S.audio.unlock(); if (!S.meta.profile) U.openProfile(() => { M.toTitle(); fn(); }); else fn(); };
    if (has) $('tCont').onclick = () => needProfile(() => M.start(false));
    $('tCamp').onclick = () => needProfile(() => U.openCampaign());
    if (p) $('tProf').onclick = () => U.openProfile(() => M.toTitle());
    $('tCoins').onclick = () => { U.openPerks(); };
    $('tHelp').onclick = () => U.openModal('title', `<div class="mhead"><h2>HOW TO PLAY</h2><span class="sp"></span><button class="mclose" data-act="mclose">✕</button></div>` + U.helpHtml());
    const m = S.meta;
    $('tmeta').innerHTML = (msg ? `<div style="color:var(--gold);margin-bottom:8px">${msg}</div>` : '') +
      (() => { const stars = S.LEVELS.reduce((a, L) => a + ((m.camp && m.camp.stars[L.id]) || 0), 0); return stars ? `Campaign: ${stars} / ${S.LEVELS.length * 3} ★ · Lifetime coins: ${m.lifetimeCoins}` : 'Six Assignments across Los Santos County. Start in Davis.'; })();
    if (!S.meta.profile && !msg) setTimeout(() => { if ($('title').style.display !== 'none' && !U.modal) U.openProfile(() => M.toTitle()); }, 300);
  };

  window.addEventListener('load', () => {
    S.roads.build();
    S.map.init($('map'));
    U.init();
    // refresh the title's coin count after buying perks from the title screen
    const obs = new MutationObserver(() => { if ($('modal').classList.contains('hidden') && $('title').style.display !== 'none') { const c = $('tCoins'); if (c) c.textContent = `CHALLENGE COINS · ${S.meta.coins} 🪙`; } });
    obs.observe($('modal'), { attributes: true });
    M.toTitle();
    requestAnimationFrame(loop);
    // save whenever the page may be going away (tab close, reload, switching away on mobile)
    window.addEventListener('beforeunload', () => S.save());
    window.addEventListener('pagehide', () => S.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) S.save(); });
    document.addEventListener('mousedown', () => S.audio.unlock(), { once: true });
  });
})();
