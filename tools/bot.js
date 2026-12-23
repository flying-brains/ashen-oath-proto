// 자동 플레이 봇: 보스전 난이도 측정용
const SHOTS = new Set(['volley', 'snipe', 'net', 'rain', 'hop']);
window.BOT = function (W, opt = {}) {
  const maxT = opt.maxT || 150, skill = opt.skill ?? 1;   // skill: 1 = 숙련(반응 오차 작음), 0.5 = 보통
  newGame(null, opt.wep || 'great'); beginAct(opt.act || 0);   // wep: 무기 · charge: 차지 공격을 섞을 확률
  let hold = 0; G.run = null; G.dev = { god: true }; G.tut = null; paused = true; G.mode = 'play';
  for (const id of opt.perks || []) applyPerk(id);
  startWave(W);
  const p = G.p, log = { hits: {}, dmg: {}, t: 0, win: false, dodges: 0, parries: 0, outOfDodge: 0, burst: 0 };
  const orig = hurtPlayer; let recent = [];
  hurtPlayer = (dmg, src) => {
    const k = src ? (src.kind || (src.atk && src.atk.k) || (src.T && 'body') || '?') : '?';
    const kk = k === 'wave' ? (src.max === 12 ? 'wave_leap' : src.src && src.src.p2 ? 'wave_p2' : 'wave_p1') : k;
    log.hits[kk] = (log.hits[kk] || 0) + 1; log.dmg[kk] = Math.round((log.dmg[kk] || 0) + dmg);
    recent.push(G.t); recent = recent.filter(t => G.t - t < 2.5); if (recent.length >= 3) log.burst++;
    orig(dmg, src);
  };
  const setMove = (a, m = 1) => { input.mx = Math.cos(a); input.my = Math.sin(a); input.mag = m; };
  const stop = () => { input.mag = 0; input.mx = input.my = 0; };
  const R = () => (Math.random() - .5) * 2 * (1 - skill * .6);   // 반응 오차
  let plan = new Map(), want = 2, atkT = 0, seen = false;
  const dodgeAway = (a) => { if (p.dodges <= 0) { log.outOfDodge++; return false; } setMove(a); pressDodge(); log.dodges++; return true; };
  try {
    for (let f = 0; f < maxT * 60; f++) {
      const dt = 1 / 60; let busy = false;
      if (hold > 0) { hold -= dt; if (hold <= 0 || p.holdT < 0 || p.chargeLv >= want) { hold = 0; input.held.atk = false; releaseAttack(); } }
      const boss = G.en.find(e => e.T.boss && e.st !== 'dead' && e.st !== 'downed') || G.en.find(e => e.st !== 'dead' && e.st !== 'spawn');
      // 1) 적 공격 준비
      for (const e of G.en) {
        if (e.st !== 'wind' || !e.atk) continue; const A = e.atk, left = A.wind - e.t;
        if (!e._bp || e._bp.A !== A || e.t < e._bp.t) e._bp = { A, when: .12 + R() * .12 }; e._bp.t = e.t;
        const when = e._bp.when;
        const near = inArea(e, A, p, .6) || (A.k === 'line' && dist(e, p) < A.r + 1);
        if (!near || left > when || left < 0) continue;
        if (SHOTS.has(A.k)) { e._bp.when = -9; continue; }   // 쏘는 공격은 5)에서 날아오는 투사체로 대응
        if (A.par && !A.proj && A.k !== 'toll' && A.k !== 'leap') { stop(); if (parryWindow()) { pressDodge(); log.parries++; busy = true; } }
        else if (A.k !== 'toll' && A.k !== 'summon') { if (dodgeAway(angTo(e, p) + (Math.random() - .5))) busy = true; }
        e._bp.when = -9;
      }
      // 2) 종소리 고리
      for (const h of G.hz) {
        if (h.kind !== 'wave' || h.t < 0 || h.hit) continue;
        const d = dist(h, p), tt = (d - h.r - .45) / h.spd;
        if (tt < 0) continue;
        const inGap = h.gap && Math.abs(angDiff(h.gapA, angTo(h, p))) < h.gap / 2 - .12;
        if (inGap) continue;
        if (h.gap && tt > .25 && skill > .7) {   // 숙련 봇: 틈 쪽으로 걸어감
          const ga = h.gapA, cur = angTo(h, p), side = angDiff(cur, ga) > 0 ? 1 : -1;
          setMove(cur + Math.PI / 2 * side); busy = true;
        }
        if (h._bw === undefined) h._bw = .1 + R() * .08;
        if (tt < h._bw) { if (dodgeAway(angTo(h, p))) busy = true; h._bw = -9; }
      }
      // 3) 바닥 장판
      for (const h of G.hz) {
        if (h.kind === 'wave' || h.kind === 'burn' || h.done) continue;
        const left = h.wind - h.t; if (left < 0 || left > 1.2 || !inHz(h, p)) continue;
        if (left > .3 + R() * .1) { setMove(angTo(h, p)); busy = true; }
        else if (!h._bd) { h._bd = 1; if (dodgeAway(angTo(h, p))) busy = true; }
      }
      // 4) 날아오는 투사체: 노랑은 닿기 직전 패링, 빨강은 옆으로 구름
      if (!busy) for (const b of G.proj) {
        if (b.friendly || b.checked || (b.grp && b.grp.hit) || b._bb) continue;
        const rx = p.x - b.x, ry = p.y - b.y, sp = Math.hypot(b.vx, b.vy), along = (rx * b.vx + ry * b.vy) / sp;
        if (along < 0) continue;
        const side = Math.abs(rx * b.vy - ry * b.vx) / sp; if (side > .75) continue;
        const tt = (b.hold || 0) + along / sp; if (b._bw === undefined) b._bw = .1 + R() * .07;
        if (tt > b._bw + .02 || tt > b.life) continue;
        b._bb = 1;
        if (b.par && Math.random() < .55 + skill * .4) { stop(); if (parryWindow()) { pressDodge(); log.parries++; busy = true; break; } }
        const a = Math.atan2(b.vy, b.vx) + (rx * b.vy - ry * b.vx > 0 ? -1 : 1) * Math.PI / 2;
        if (dodgeAway(a)) { busy = true; break; }
      }
      // 5) 공격
      if (!busy && boss) {
        const d = dist(p, boss);
        if (boss.st === 'broken' && d < 2.5) { stop(); pressAttack(); releaseAttack(); }
        else if (d > 1.8) { setMove(angTo(p, boss)); }
        else {
          stop(); if (hold <= 0 && (atkT -= dt) <= 0) { atkT = .28; pressAttack(); if (Math.random() < (opt.charge || 0) && canCharge(1)) { input.held.atk = true; hold = 2.5; want = canCharge(2) ? 2 : 1; } else releaseAttack(); }
          if (hold > 0) ; else if (p.mom >= 100) useUlt(); else if (p.cd[1] <= 0 && p.mom >= MOM_BAR) useSkill(1); else if (p.cd[0] <= 0 && p.mom >= MOM_BAR * 2) useSkill(0);
        }
      }
      step(dt); log.t += dt;
      const alive = W.boss ? G.en.some(e => e.T.boss && e.st !== 'dead') : waveLeft() > 0; if (alive) seen = true;
      if (seen && !alive) { log.win = true; break; }
    }
  } finally { hurtPlayer = orig; input.held.atk = false; stop(); }
  log.taken = Math.round(G.stats.dmgTaken); log.t = +log.t.toFixed(1); log.dps = +(log.taken / log.t).toFixed(1);
  return log;
};
window.BOTN = function (W, n, opt) {
  const L = []; for (let i = 0; i < n; i++) L.push(BOT(W, opt));
  const avg = k => +(L.reduce((s, l) => s + l[k], 0) / n).toFixed(1);
  const hits = {}, dmg = {}; for (const l of L) { for (const k in l.hits) hits[k] = (hits[k] || 0) + l.hits[k] / n; for (const k in l.dmg) dmg[k] = (dmg[k] || 0) + l.dmg[k] / n; }
  for (const k in hits) { hits[k] = +hits[k].toFixed(1); dmg[k] = Math.round(dmg[k]); }
  return { t: avg('t'), taken: avg('taken'), dps: avg('dps'), burst: avg('burst'), outOfDodge: avg('outOfDodge'), win: L.filter(l => l.win).length + '/' + n, hits, dmg };
};
