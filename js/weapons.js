// weapons.js: 무기 세 가지 — 기본 공격 수치, 차지 공격, 스킬 변형, 궁극기
// 대검은 기준(예전 그대로). 해머·쌍검은 여기 값과 아래 함수로만 달라지고 각인은 모두 함께 씀

const WEAPONS = {
  great: {
    n: '대검', line: '균형 잡힌 기본 무기', bars: [3, 3, 3], sw: 'swing', waveK: 1, mom: 3, aim: 4,
    d: ['차지: 앞을 크게 베고, 2단계는 주위를 모두 베며 기절시킴', '낙인: 땅에 칼을 꽂아 폭발, 불길이 남음'],
    hits: P_HITS, heavy: HEAVY,
    dash: { dur: .22, len: 1, max: 6, dmg: 26, brk: 18, kb: 5, cd: 1 },
    whirl: { n: 3, gap: .3, dur: .95, n2: 4, gap2: .25, dur2: 1.05, r: 2.5, dmg: 14, brk: 10, mv: 1.6, rot: 22, pull: .7 },
    shadow: { dmg: 34, brk: 36 }, vortex: { dmg: 14, brk: 10 }, endure: { dmg: 1, brk: 1 },
    counter: { dmg: 40, brk: 45, r: 2.2, dmg2: 15, brk2: 10, kb2: 4 },
  },
  hammer: {
    n: '해머', line: '느리지만 묵직하다. 붕괴에 강함', bars: [1, 5, 5], sw: 'swingH', waveK: 1.5, mom: 4.5, aim: 6.5,
    d: ['차지: 가까운 적에게 뛰어올라 내려찍고 주변 적을 밀어냄', '낙인: 땅을 내리쳐 넓은 범위의 적을 기절시킴'],
    hits: [   // 3타(내려찍기)와 4타(한 바퀴)는 강공격
      { st: .22, ac: .10, rc: .36, r: 2.0, arc: 130, dmg: 18, brk: 9, lunge: .4, kb: 4 },
      { st: .22, ac: .10, rc: .36, r: 2.0, arc: 130, dmg: 19, brk: 9, lunge: .4, kb: 4 },
      { st: .26, ac: .10, rc: .42, r: 2.4, arc: 80, dmg: 25, brk: 16, lunge: .7, kb: 5, heavy: 1, an: 'smash', crack: 1 },
      { st: .34, ac: .12, rc: .52, r: 2.6, arc: 360, dmg: 34, brk: 24, lunge: .2, kb: 9, heavy: 1 },
    ],
    // 도약: range 뛰는 거리 한계, r 충격 범위, side 표적 외 피해 비율
    leap: [null, { range: 3.4, r: 2.1, dmg: 42, brk: 42, side: .5, kb: 12 }, { range: 4.8, r: 2.8, dmg: 68, brk: 68, side: .55, kb: 15, stun: 1 }],
    dash: { dur: .26, len: .6, max: 4.6, dmg: 32, brk: 34, kb: 10, cd: 1 },
    whirl: { n: 2, gap: .42, dur: .95, n2: 3, gap2: .34, dur2: 1.15, r: 2.9, dmg: 24, brk: 22, mv: 1.2, rot: 15, pull: .5, out: 10 },
    shadow: { dmg: 42, brk: 56 }, vortex: { dmg: 16, brk: 17 }, endure: { dmg: 1.1, brk: 1.4 },
    counter: { dmg: 50, brk: 70, r: 2.8, dmg2: 24, brk2: 24, kb2: 9 },
    ult: { r: 5.2, dmg: 105, brk: 130, stun: [2.2, 1.5, .9] },   // 기절 시간: 일반 · 정예 · 보스
  },
  twin: {
    n: '쌍검', line: '빠르게 몰아친다. 한 방은 가벼움', bars: [5, 2, 1], sw: 'swingT', waveK: .7, mom: 2.2, aim: 8,
    d: ['차지: 적을 꿰뚫고 지나가며 길 위의 적을 벰. 2단계는 두 번', '낙인: 무적 상태로 적 사이를 돌며 5번 벰'],
    hits: [
      { st: .06, ac: .06, rc: .15, r: 1.7, arc: 120, dmg: 8, brk: 2, lunge: .4, kb: 1 },
      { st: .06, ac: .06, rc: .15, r: 1.7, arc: 120, dmg: 8, brk: 2, lunge: .4, kb: 1 },
      { st: .08, ac: .06, rc: .17, r: 2.1, arc: 60, dmg: 12, brk: 3, lunge: .9, kb: 2 },
      { st: .13, ac: .08, rc: .26, r: 2.0, arc: 360, dmg: 19, brk: 7, lunge: .3, kb: 4, heavy: 1 },
    ],
    // 관통 돌진: over 적을 지나쳐 더 가는 거리, w 베는 폭(반지름)
    pierce: [null, { n: 1, dmg: 30, brk: 12 }, { n: 2, dmg: 32, brk: 14 }], pr: { min: 3.4, max: 7.5, over: 2.4, w: 1.6, dur: .17, gap: .1 },
    dash: { dur: .18, len: 2.2, max: 7.5, dmg: 20, brk: 9, kb: 2, cd: .8 },
    whirl: { n: 5, gap: .16, dur: .95, n2: 6, gap2: .16, dur2: 1.1, r: 2.2, dmg: 9, brk: 4, mv: 3.6, rot: 28, pull: .45 },
    shadow: { dmg: 32, brk: 22 }, vortex: { dmg: 13, brk: 6 }, endure: { dmg: .95, brk: .7 },
    counter: { dmg: 34, brk: 24, r: 2.2, dmg2: 15, brk2: 6, kb2: 2, behind: 1 },
    ult: { n: 5, range: 7.5, gap: .15, dmg: 51, brk: 15 },
  },
};
const wepOf = p => WEAPONS[p && p.wep] || WEAPONS.great;
const wp = () => wepOf(G.p);
const hittable = e => e.st !== 'dead' && e.st !== 'spawn' && !untouch(e);

// 마지막으로 고른 무기 기억
const WEP_KEY = 'ashen-oath-weapon';
function lastWeapon() { try { const w = localStorage.getItem(WEP_KEY); return WEAPONS[w] ? w : 'great'; } catch (e) { return 'great'; } }
function saveWeapon(w) { try { localStorage.setItem(WEP_KEY, w); } catch (e) { } }

// 기절: 공격 준비를 끊고 잠시 멈춤. 붕괴·무적·보호 사슬·포효 중이거나 도약 중인 적에게는 안 통함
function stunEnemy(e, t) {
  if (!['move', 'wind', 'recover', 'stagger'].includes(e.st) || untouch(e) || e.ward > 0 || e.linkBy || e.T.still || (e.st === 'wind' && e.atk && e.atk.k === 'leap')) return;
  if (e.st === 'stagger' && e.stun - e.t > t) return;
  releaseTok(e); e.st = 'stagger'; e.stun = t; e.t = 0; e.atk = null; e.z = 0; e.dizzy = G.t + t;
}

// ---------- 차지 공격 (떼는 순간, 기세를 쓰므로 맞혀도 기세는 안 참) ----------
// 해머·쌍검의 차지는 스킬처럼 움직이는 동작이라 st 'skill'로 처리
function startCharged(lv) {
  const W = wp(), p = G.p;
  p.st = 'skill'; p.t = 0; p.hitDone = false; p.sarmor = true;
  if (W.leap) {
    const L = leapSpot(lv, true), dur = .42 / spd();
    p.skill = { k: 'leap', lv, dur, rec: .32, x0: p.x, y0: p.y, x1: L.x, y1: L.y, tgt: L.tgt, done: false };
    p.iframe = Math.max(p.iframe, dur); sfx('leap'); burst(p.x, p.y, 8, '#8d8392', 2, 3);
  } else {
    p.skill = { k: 'pierce', lv, dur: 99, rec: .2, i: 0, n: W.pierce[lv].n, tgt: null, sw: ++G.swId };
    nextPierce(p.skill);
  }
}
// 해머 도약이 떨어질 자리: 표적 바로 앞까지, 거리 한계를 넘으면 한계만큼만
function leapSpot(lv, face) {
  const p = G.p, L = wp().leap[lv], tgt = face ? autoFace(L.range + 2) : nearest(p, L.range + 2, e => Math.abs(angDiff(p.face, angTo(p, e))) < .3);
  const a = tgt ? angTo(p, tgt) : p.face, d = tgt ? clamp(dist(p, tgt) - tgt.T.r - .85, 0, L.range) : L.range * .45;
  return { x: clamp(p.x + Math.cos(a) * d, -ARENA, ARENA), y: clamp(p.y + Math.sin(a) * d, -ARENA, ARENA), tgt };
}
function leapLand(S) {
  const p = G.p, L = wp().leap[S.lv], sw = ++G.swId; let main = S.tgt;
  S.done = true; p.z = 0;
  if (!main || !hittable(main) || dist(p, main) > L.r + main.T.r) main = nearest(p, L.r);
  if (main) p.face = angTo(p, main);
  for (const e of G.en) {
    if (!hittable(e) || (e !== main && dist(p, e) > L.r + e.T.r)) continue;
    const m = e === main; dealDamage(e, L.dmg * (m ? 1 : L.side), L.brk * (m ? 1 : L.side), { kb: m ? 2 : L.kb, heavy: 1, stun: L.stun, mom: 0, sw, hs: m ? .11 : .04 });
  }
  overflow(main); kickBombs({ r: L.r, arc: 360 });
  const fx = p.x + Math.cos(p.face) * .9, fy = p.y + Math.sin(p.face) * .9, c = p.awaken > 0 || S.lv === 2 ? '#ffd23f' : '#ff7a3a';
  addFx({ k: 'ring', x: p.x, y: p.y, r0: .4, r1: L.r, dur: .3, col: c }); addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: L.r, arc: 360, dur: .3, col: c, heavy: 1 });
  burst(fx, fy, S.lv === 2 ? 26 : 16, '#c9b59a', 5, 5); decal(fx, fy, 'crack', S.lv === 2 ? 1.7 : 1.1); addLightFx(fx, fy, 3.5, '255,190,110', .8, .35);
  shake(S.lv === 2 ? 8 : 5); buzz(S.lv === 2 ? 45 : 30); sfx('heavy');
}
// 쌍검 관통 돌진 한 번: 첫 표적이 살아 있으면 다시 그 적에게, 쓰러졌으면 다른 적에게
function pierceAim(tgt) {
  const p = G.p, R = wp().pr;
  return { a: tgt ? angTo(p, tgt) : p.face, len: tgt ? clamp(dist(p, tgt) + R.over, R.min, R.max) : 4.5 };
}
function nextPierce(S) {
  const p = G.p, R = wp().pr;
  let t = S.i === 0 ? autoFace(wp().aim) : S.tgt && hittable(S.tgt) ? S.tgt : nearest(p, 9);
  if (S.i > 0 && !t) { S.dur = p.t; return; }
  const { a, len } = pierceAim(t);
  p.face = a; S.i++; S.tgt = t; S.t0 = p.t; S.dd = R.dur / spd(); S.dx = Math.cos(a); S.dy = Math.sin(a); S.sp = len / S.dd; S.hit = new Set(); S.cut = false; S.x0 = p.x; S.y0 = p.y;
  p.iframe = Math.max(p.iframe, S.dd + .08); sfx('swingT', null, 1.3); burst(p.x, p.y, 8, '#ff7a3a', 3, 2);
}
function piercing(S, dt) {
  const p = G.p, R = wp().pr, A = wp().pierce[S.lv], tt = p.t - S.t0;
  if (S.dur < 99) return;
  if (tt < S.dd + dt * .5) {
    const m = Math.min(dt, S.dd - (tt - dt)); if (m > 0) { p.x += S.dx * S.sp * m; p.y += S.dy * S.sp * m; keepIn(p); }
    for (const e of G.en) if (!S.hit.has(e) && hittable(e) && segDist(e, S.x0, S.y0, p.x, p.y) < R.w + e.T.r) {
      S.hit.add(e); dealDamage(e, A.dmg, A.brk, { kb: 1.5, heavy: 1, mom: 0, sw: S.sw, hs: .035 });
      addFx({ k: 'slash', x: e.x, y: e.y, a: p.face + Math.PI / 2, r: 1.2, arc: 150, dur: .22, col: '#ffe08a', heavy: 1 });
    }
    if (Math.random() < .8) G.parts.push({ x: p.x, y: p.y, z: .5, vx: rand(-1, 1), vy: rand(-1, 1), vz: 1, life: 0, max: .4, col: '#ff7a3a', size: 3 });
    return;
  }
  if (!S.cut) {   // 한 번의 돌진이 끝남: 지나온 길에 베기 자국
    S.cut = true; overflow([...S.hit].find(hittable)); kickBombs({ r: 1.8, arc: 360 });
    for (const o of [-.55, .55]) addFx({ k: 'dashline', x0: S.x0 - S.dy * o, y0: S.y0 + S.dx * o, x1: p.x - S.dy * o, y1: p.y + S.dx * o, dur: .28, col: p.awaken > 0 ? '#ffd23f' : '#ffb35a' });
    addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 1.7, arc: 200, dur: .22, col: p.awaken > 0 ? '#ffd23f' : '#ff7a3a', heavy: 1 }); shake(2); buzz(18);
  }
  if (S.i < S.n) { if (tt >= S.dd + R.gap) nextPierce(S); } else S.dur = p.t;
}

// ---------- 궁극기 ----------
// 해머: 땅을 내리쳐 넓게 기절
function hammerUlt() {
  const p = G.p, U = WEAPONS.hammer.ult, sw = ++G.swId;
  for (const e of G.en) if (hittable(e) && dist(p, e) < U.r + e.T.r) {
    dealDamage(e, U.dmg, U.brk, { kb: 5, heavy: 1, stun: 1, mom: 0, sw, hs: .2 });
    stunEnemy(e, U.stun[e.T.boss ? 2 : e.T.elite ? 1 : 0]);
  }
  const fx = p.x + Math.cos(p.face) * 1, fy = p.y + Math.sin(p.face) * 1;
  for (const [r, d] of [[U.r, .4], [U.r * .7, .5], [U.r * .4, .6]]) addFx({ k: 'ring', x: p.x, y: p.y, r0: .4, r1: r, dur: d, col: '#ffd23f' });
  addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: U.r, arc: 360, dur: .5, col: '#ffd23f', heavy: 1 }); burst(fx, fy, 60, '#c9b59a', 8, 8); burst(fx, fy, 20, '#ffb35a', 6, 7);
  decal(fx, fy, 'crack', 3.2); for (let i = 0; i < 5; i++) { const a = p.face + i / 5 * TAU; decal(p.x + Math.cos(a) * 3, p.y + Math.sin(a) * 3, 'crack', 1.3); }
  addLightFx(p.x, p.y, 9, '255,200,110', 1, .7);
}
// 쌍검: 무적으로 적 사이를 돌며 5번 벰. 덜 맞은 적 → 가까운 적 순서라 적이 적으면 같은 적을 다시 벰
function flurryTick(S) {
  const p = G.p, U = WEAPONS.twin.ult;
  p.iframe = Math.max(p.iframe, .15);
  if (S.i >= U.n || p.t < S.next) return;
  const n = e => S.cnt.get(e) || 0, safe = e => (e.ward > 0 || e.linkBy || e.st === 'roar' ? 10 : 0);   // 지금 피해가 안 들어가는 적은 맨 나중
  const L = G.en.filter(e => hittable(e) && dist({ x: S.x0, y: S.y0 }, e) < U.range + e.T.r).sort((a, b) => n(a) + safe(a) - n(b) - safe(b) || dist(p, a) - dist(p, b));
  S.i++; S.last = p.t; S.next = p.t + U.gap;
  const e = L[0], end = S.i >= U.n || !e, x0 = p.x, y0 = p.y;
  if (e) {
    S.cnt.set(e, n(e) + 1);
    const a = angTo(p, e) + rand(-.5, .5), d = e.T.r + .85;   // 적을 뚫고 반대편으로
    p.x = e.x + Math.cos(a) * d; p.y = e.y + Math.sin(a) * d; keepIn(p); p.face = angTo(p, e);
    addFx({ k: 'dashline', x0, y0, x1: p.x, y1: p.y, dur: .3, col: '#ffd23f' }); addFx({ k: 'slash', x: e.x, y: e.y, a: a + Math.PI / 2, r: 1.6 + e.T.r * .5, arc: 170, dur: .24, col: '#ffe08a', heavy: 1 });
    dealDamage(e, U.dmg * (end ? 1.6 : 1), U.brk * (end ? 2 : 1), { kb: end ? 5 : 0, heavy: 1, stun: end ? 1 : 0, mom: 0, sw: ++G.swId, hs: end ? .12 : .04 });
    addLightFx(e.x, e.y, 3, '255,210,120', .8, .25); sfx('swingT', null, 1.4); shake(end ? 7 : 2); buzz(end ? 50 : 12);
  } else { S.i = U.n; addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 2, arc: 360, dur: .3, col: '#ffd23f', heavy: 1 }); sfx('swingT'); }
  if (end) { S.i = U.n; S.dur = p.t + .1; if (e) sfx('ult', null, .7); }
}
