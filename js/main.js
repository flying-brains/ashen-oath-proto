// main.js: 게임 루프, 입력 큐 처리, HUD, 메뉴

let last = 0, nextT = 0, paused = false, bannerT = 0;

function showBanner(t, sub, dur = 1.8) {
  const b = $('banner'); b.textContent = t;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
  b.classList.add('on'); bannerT = dur;
}

function handleQueue() {
  const p = G.p;
  for (const ev of input.q) {
    if (G.mode !== 'play' || paused || !p || p.st === 'dead') continue;
    switch (ev.act) {
      case 'atk': ev.down ? pressAttack() : releaseAttack(); break;
      case 'dodge': if (ev.down) pressDodge(); break;
      case 's1': if (!ev.down) useSkill(0, ev.aim); break;   // 돌격은 손을 뗄 때 발동 (드래그 조준)
      case 's2': if (ev.down) useSkill(1); break;
      case 's3': if (ev.down) useSkill(2); break;
      case 'ult': if (ev.down) useUlt(); break;
      case 'pot': if (ev.down) usePotion(); break;
    }
  }
  input.q.length = 0;
}

// HUD: 값이 바뀔 때만 DOM을 건드림
const hc = new Map();
function setv(id, key, v, fn) { const k = id + key; if (hc.get(k) === v) return; hc.set(k, v); fn($(id), v); }
function cdv(id, f) { setv(id, 'cd', f.toFixed(2), (el, v) => el.querySelector('.cd').style.setProperty('--c', v + 'turn')); }
// 쿨타임: 남은 초 숫자 + 흐린 이름, 끝나는 순간 한 번 반짝임
function cdSec(id, s) {
  const on = s > .05;
  const was = hc.get(id + 'on');
  setv(id, 'on', on, (el, v) => { el.classList.toggle('oncd', v); if (!v && was && G.mode === 'play') { el.classList.remove('rdyf'); void el.offsetWidth; el.classList.add('rdyf'); } });
  setv(id, 'sec', on ? (s < 1 ? s.toFixed(1) : String(Math.ceil(s))) : '', (el, v) => {
    let t = el.querySelector('.t'); if (!t) { t = document.createElement('b'); t.className = 't'; el.appendChild(t); } t.textContent = v;
  });
}
function hud() {
  setv('hud', 'menu', G.mode !== 'play' && G.mode !== 'title', (el, v) => document.body.classList.toggle('menu', v));   // 지도·선택 화면에서는 전투 HUD를 숨김
  const p = G.p; if (!p) return;
  setv('hpf', 's', (p.hp / p.maxHp).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
  setv('hpt', 't', `${Math.ceil(p.hp)} / ${p.maxHp}`, (el, v) => el.textContent = v);
  setv('momf', 's', (p.mom / 100).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
  setv('mom', 'f', p.mom >= 100, (el, v) => el.classList.toggle('full', v));
  const left = waveLeft(), A = ACTS[G.act], W = G.W || {}, col = G.run && G.run.pos && G.run.pos !== 'B' ? +G.run.pos.split('-')[0] + 1 : 0;
  setv('wave', 't', `${G.act}|${G.run && G.run.pos}|${W.elite}|${left}|${waveGoal()}|${!!G.dev}|${!!G.tut}`, el => { if (G.tut) { el.textContent = '수련장'; return; } el.textContent = `${G.dev ? (G.dev.prac ? '보스 연습 · ' : '테스트 · ') : ''}${A.sub} · ${W.boss ? '보스' : `${W.elite ? '정예' : '전투'}${col ? ` ${col} / 6` : ''}`}`; const s = document.createElement('small'); s.textContent = waveGoal() || left ? waveGoal() || `남은 적 ${left}` : '정리 완료'; el.appendChild(s); });
  const bosses = G.en.filter(e => e.T.boss && e.st !== 'dead');   // 쌍둥이는 체력바 둘
  [['boss', ''], ['boss2', '2']].forEach(([id, n], i) => {
    const boss = bosses[i]; setv(id, 'on', !!boss, (el, v) => el.classList.toggle('hide', !v));
    if (!boss) return;
    const dn = boss.st === 'downed';
    setv('bossN' + n, 't', boss.T.name + (dn ? ' · 쓰러짐' : ''), (el, v) => el.textContent = v);
    setv('bossF' + n, 's', (dn ? boss.t / boss.down : Math.max(0, boss.hp / boss.maxHp)).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
    setv('bossB' + n, 's', (boss.st === 'broken' || dn ? 0 : boss.brk / boss.maxBrk).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
    setv(id, 'p2', !!(boss.p2 || boss.solo), (el, v) => el.classList.toggle('p2', v));
    setv(id, 'dn', dn, (el, v) => el.classList.toggle('down', v));
  });
  for (let i = 0; i < 3; i++) {
    const id = 'b-s' + (i + 1);
    const free = i === 0 && p.rewin > 0;
    cdv(id, free ? 0 : p.cd[i] / skillCd(i)); cdSec(id, free ? 0 : p.cd[i]);
    setv(id, 'no', !free && p.mom < SKILLS[i].cost - .01, (el, v) => el.classList.toggle('no', v));
    setv(id, 'rc', free, (el, v) => el.classList.toggle('rdy', v));
    setv(id, 'nm', skillShort(i), (el, v) => el.querySelector('span').textContent = v);
  }
  cdv('b-ult', p.mom >= 100 ? 0 : 1 - p.mom / 100);
  setv('b-ult', 'r', p.mom >= 100, (el, v) => el.classList.toggle('rdy', v));
  setv('dgN', 't', '●'.repeat(p.dodges) + '○'.repeat(Math.max(0, maxDodges() - p.dodges)), (el, v) => el.textContent = v);
  cdv('b-dodge', p.dodges === 0 ? 1 - p.dodgeRe / 1.5 : 0); cdSec('b-dodge', p.dodges === 0 ? 1.5 - p.dodgeRe : 0);
  setv('potN', 't', String(p.potions), (el, v) => el.textContent = v);
  cdv('b-pot', p.potions ? p.potCd : 1);
  const ex = G.mode === 'play' && !!execTarget() && p.st !== 'exec';
  setv('b-atk', 'ex', ex, (el, v) => { el.classList.toggle('ex', v); el.querySelector('span').textContent = v ? '처형' : '공격'; });
  const ch = p.st === 'charge' ? clamp(p.holdT / chargeK(), 0, 1) : 0;
  setv('b-atk', 'c', ch.toFixed(2), (el, v) => el.querySelector('.ring').style.setProperty('--c', v + 'turn'));
}

// 자동 화질: 전투 중 프레임이 2초 넘게 느리면(48fps 아래) 해상도 배율을 한 단계(0.25) 낮춤. 1배까지
const perf = { work: 0, ema: 16.7, slow: 0, cool: 0, fps: 60, n: 0, acc: 0 };
function autoQuality(ms) {
  if (ms > 100) return;   // 탭 전환 등으로 멈췄던 프레임은 빼고
  perf.ema += (ms - perf.ema) * .05; perf.n++; perf.acc += ms;
  if (perf.acc >= 500) { perf.fps = Math.round(perf.n * 1000 / perf.acc); perf.n = perf.acc = 0; }
  if (settings.q !== 'auto' || G.mode !== 'play' || paused) { perf.slow = 0; return; }
  if (perf.cool > 0) { perf.cool -= ms; return; }
  perf.slow = perf.ema > 21 ? perf.slow + ms : 0;
  if (perf.slow > 2000 && autoCap > 1 && view.dpr > 1) { autoCap = Math.max(1, Math.min(autoCap, view.dpr) - .25); resize(); perf.slow = 0; perf.cool = 3000; perf.ema = 16.7; }
}
// 프레임 제한: 120Hz 화면에서도 기본 60번만 그려 발열·배터리를 줄임. 메뉴·이야기 화면은 30번
function frameGap() { const c = G.mode === 'play' && !paused ? settings.cap : Math.min(30, settings.cap || 30); return c ? 1000 / c : 0; }
function frame(ts) {
  checkFsGate();
  const gap = frameGap();
  if (gap) {   // 다음에 그릴 시각을 누적해 맞춤 → 90·120·144Hz 어느 화면에서도 평균이 목표 횟수가 됨
    if (ts < nextT - 2) { requestAnimationFrame(frame); return; }
    nextT = Math.max(nextT + gap, ts - gap * .5);
  }
  autoQuality(ts - last);
  const rdt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (G.mode === 'play' && !paused) {
    handleQueue();
    if (G.hitstop > 0) G.hitstop -= rdt;
    else { const sc = G.slowT > 0 ? .3 : 1; if (G.slowT > 0) G.slowT -= rdt; step(rdt * sc); }
    G.hurtFlash = Math.max(0, G.hurtFlash - rdt);
    if (G.endT > 0) { G.endT -= rdt; if (G.endT <= 0) showEnd(); }
  } else input.q.length = 0;
  if (bannerT > 0) { bannerT -= rdt; if (bannerT <= 0) $('banner').classList.remove('on'); }
  const w0 = performance.now(); updateCamera(rdt); render(rdt); hud(); perf.work += (performance.now() - w0 - perf.work) * .05;   // 실제 그리기에 쓴 시간(메인 스레드)
  if (settings.fps) { ctx.font = '12px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; const x = view.W / 2 - 66, y = view.H - 24; ctx.fillStyle = '#000a'; ctx.fillRect(x - 30, y, 220, 18); ctx.fillStyle = '#9f9'; ctx.fillText(`${perf.fps}fps 그리기 ${perf.work.toFixed(1)}ms x${view.dpr} 제한${settings.cap || '∞'}`, x - 26, y + 3); }
  requestAnimationFrame(frame);
}

// ---------- 메뉴·진행 (로그라이트: 막 이야기 → 지도 → 칸 → 보상 → 지도 … → 보스 → 다음 막) ----------
const OVS = ['ov-title', 'ov-pause', 'ov-end', 'ov-perk', 'ov-story', 'ov-map', 'ov-choice', 'ov-dev', 'ov-tut', 'ov-codex', 'ov-prac', 'ov-wep'];
const hideOv = () => { for (const id of OVS) $(id).classList.add('hide'); };
function fmtTime(s) { s = Math.round(s); return `${Math.floor(s / 60)}분 ${String(s % 60).padStart(2, '0')}초`; }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// ---------- 무기 선택 (새 판을 시작할 때마다) ----------
let wepSel = 'great', wepT0 = 0;
function openWeapon() {
  audioInit(); sfx('ui'); hideOv(); wepSel = lastWeapon();
  const box = $('wepC'); box.textContent = '';
  for (const [k, W] of Object.entries(WEAPONS)) {
    psLoad(k);
    const b = el('button', 'wep'), cv = el('canvas'), dl = el('dl'); b.dataset.w = k; cv.width = 300; cv.height = 260;
    ['속도', '피해', '붕괴'].forEach((n, i) => { const dd = el('dd'); for (let j = 1; j <= 5; j++) dd.appendChild(el('i', j <= W.bars[i] ? 'on' : '')); dd.setAttribute('aria-label', `${W.bars[i]} / 5`); dl.append(el('dt', null, n), dd); });
    b.append(cv, el('b', null, W.n), el('span', null, W.line), dl, ...W.d.map(t => el('p', null, t)));
    b.addEventListener('click', () => { sfx('ui'); wepPick(k); }); box.appendChild(b);
  }
  wepPick(wepSel); $('ov-wep').classList.remove('hide'); $('wepGo').focus({ preventScroll: true }); requestAnimationFrame(wepAnim);
}
function wepPick(k) { wepSel = k; wepT0 = performance.now(); for (const b of $('wepC').children) { const on = b.dataset.w === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
// 카드 그림: 고른 무기는 4타 콤보와 차지를 되풀이해 보여 주고 나머지는 대기 자세
function wepAnim() {
  if ($('ov-wep').classList.contains('hide')) return;
  const now = performance.now();
  for (const b of $('wepC').children) {
    const k = b.dataset.w, W = WEAPONS[k], PS = PSETS[k], g = b.firstChild.getContext('2d'); g.clearRect(0, 0, 300, 260); if (!psReady(k)) continue;
    let a = 'idle', f = now / 400, d = 1, z = 0;
    if (k === wepSel) {
      let t = (now - wepT0) / 1000; const L = W.hits.map(H => H.st + H.ac + H.rc * .5), sum = L.reduce((x, y) => x + y, 0), all = .5 + sum + 1.7; t = t % all - .5;
      if (t >= 0 && t < sum) {
        let i = 0; while (t >= L[i]) t -= L[i++];
        const H = W.hits[i], s = (t - H.st * .6) / (H.ac + H.st * .4 + .04), r = clamp((t - H.st - H.ac) / H.rc, 0, 1);
        if (H.arc >= 360) { a = 'spin'; f = s <= 0 ? 0 : s < 1 ? 1 : 2; if (s > 0 && s < 1) d = 1 - Math.round(s * 8); }
        else if (H.arc < 90) { a = H.an || 'thrust'; f = H.an ? smashF(s, r) : s <= 0 ? 0 : s < 1 ? 1 + s : 3 + r; } else { a = i % 2 ? 'slashB' : 'slashA'; f = s <= 0 ? 0 : s < 1 ? 1 + s * 4 : 5; }
      } else if ((t -= sum) >= 0) {
        if (t < .6) { a = 'heavy'; f = 0; }
        else if (t < 1.35) { const u = t - .6;
          if (W.leap) { a = 'leap'; const q = u / .42; f = q < .22 ? 0 : q < .58 ? 1 : q < .9 ? 2 : 3; z = q < 1 ? Math.sin(Math.PI * q) * 42 : 0; }
          else if (W.pierce) { a = 'pierce'; f = u < .06 ? 0 : u < .3 ? 1 : 2; } else { a = 'heavy'; f = Math.min(5, u / .22 * 5); } }
      }
    }
    const A = PS.anims[a], c = psCell(PS, A, Math.floor(f), d), s = 1.45, by = 222;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(150, by, 46, 23, 0, 0, TAU); g.fill();
    g.drawImage(psImgs[k][c[0]], c[1], c[2], c[3], c[4], 150 - c[5] * s, by - z - c[6] * s, c[3] * s, c[4] * s);
  }
  requestAnimationFrame(wepAnim);
}
// 개발자 테스트·보스 연습의 무기 고르기
function wepChips(id, cur, pick) {
  const box = $(id); box.textContent = '';
  for (const [k, W] of Object.entries(WEAPONS)) { const c = el('button', 'chip' + (cur === k ? ' on' : ''), W.n); c.addEventListener('click', () => { sfx('ui'); psLoad(k); pick(k); }); box.appendChild(c); }
  psLoad(cur);
}

// 새 판: 1막 이야기부터
function play() {
  saveWeapon(wepSel);
  audioInit(); clearRun(); G.tut = null; clearTutUi(); newGame(null, wepSel); G.run = newRunState(); cam.x = cam.y = 0; paused = false; hideOv(); openStory(0);
}
function continueRun() {
  const sv = loadRun(); if (!sv) { openWeapon(); return; }
  audioInit(); G.tut = null; clearTutUi(); newGame(sv); G.run = Object.assign(newRunState(), sv); delete G.run.perks; cam.x = cam.y = 0; paused = false; hideOv();
  if (sv.inNode) enterNode(runMap().all[sv.inNode] || null, true); else openMap();
}
let storyAct = 0;
function openStory(i) {
  storyAct = i; G.mode = 'story'; const A = ACTS[i];
  $('stA').textContent = A.sub; $('stT').textContent = A.name; $('stP').textContent = A.story; $('stB').textContent = '지도 보기';
  $('ov-story').classList.remove('hide'); $('stB').focus({ preventScroll: true });
}
function storyGo() {
  $('ov-story').classList.add('hide');
  if (G.act !== storyAct) { beginAct(storyAct); cam.x = cam.y = 0; }
  G.run.act = storyAct; openMap();
}

// ---------- 지도 ----------
function hpLine() { const p = G.p; return `체력 ${Math.ceil(p.hp)} / ${p.maxHp} · 재 ${G.run.ash} · 포션 ${p.potions}`; }
function openMap() {
  const R = G.run, M = runMap(), reach = reachable();
  R.inNode = null; saveRun();
  G.mode = 'map'; G.en = []; G.proj = []; G.hz = []; G.zones = []; $('boss').classList.add('hide'); $('boss2').classList.add('hide');
  $('mapA').textContent = `${ACTS[R.act].sub} · ${ACTS[R.act].name}`; $('mapH').textContent = hpLine(); $('mapP').textContent = perkText();
  const off = ACTS[R.act].final ? (MAP_COLS - 2) * 54 : 0, svg = $('mapS'), NS = 'http://www.w3.org/2000/svg', X = c => 46 + off + c * 108, Y = y => 18 + y * 214;   // 최종장은 칸이 적어 가운데로
  svg.textContent = '';
  const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const onPath = new Set(R.done.concat(R.pos ? [R.pos] : []));
  for (const o of Object.values(M.all)) for (const to of o.to) {
    const b = M.all[to], cls = onPath.has(o.id) && onPath.has(to) ? 'e done' : o.id === R.pos && reach.includes(to) ? 'e next' : 'e';
    svg.appendChild(mk('line', { x1: X(o.c), y1: Y(o.y), x2: X(b.c), y2: Y(b.y), class: cls }));
  }
  for (const o of Object.values(M.all)) {
    const N = NODE[o.k], g = mk('g', { class: 'n' + (o.k === 'boss' ? ' boss' : '') + (reach.includes(o.id) ? ' can' : '') + (onPath.has(o.id) ? ' past' : '') + (o.id === R.pos ? ' cur' : ''), transform: `translate(${X(o.c)},${Y(o.y)})`, tabindex: reach.includes(o.id) ? 0 : -1 });
    const r = o.k === 'boss' ? 30 : 22, ir = r * 1.28;   // 칸 아이콘(assets/map-*.webp)은 가장자리 장식까지 포함해 원보다 조금 큼
    g.appendChild(mk('circle', { r: r + 8, class: 'hit' }));
    g.appendChild(mk('circle', { r: r + 3, class: 'bg', style: `stroke:${N.col}` }));
    g.appendChild(mk('image', { href: `assets/map-${o.k}.webp`, x: -ir, y: -ir, width: ir * 2, height: ir * 2, class: 'ic' }));
    const c = mk('text', { class: 'c', dy: r + 16 }); c.textContent = N.n; g.appendChild(c);   // 재만 주는 전투인지는 이겨야 알 수 있음
    if (reach.includes(o.id)) {
      const go = () => { sfx('ui'); enterNode(o); };
      g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(); });
    }
    svg.appendChild(g);
  }
  $('ov-map').classList.remove('hide');
}
function enterNode(o, resumed) {
  const R = G.run; if (!o) { openMap(); return; }
  R.pos = o.id; R.inNode = o.id; saveRun();
  hideOv();
  if (o.k === 'fight' || o.k === 'elite' || o.k === 'boss') { R.reward = o.k; G.mode = 'play'; const W = nodeEncounter(o); if (W.boss) markBoss(W.boss); startWave(W); }
  else if (o.k === 'rest') openRest();
  else if (o.k === 'shop') openShop();
  else openEvent(o, resumed);
}
// 칸을 마치면 지나온 길에 남기고 지도로
function nodeDone() {
  const R = G.run; if (R.pos && !R.done.includes(R.pos)) R.done.push(R.pos);
  R.inNode = null; openMap();
}

// ---------- 개발자 테스트: 고른 적과 바로 싸움 (판·저장과 무관) ----------
const DEV = { t: 'brute', n: 1, act: 0, god: false, perks: {}, sp: '', wep: 'great' };
function devOpen() {
  G.dev = null; G.run = null; G.tut = null; clearTutUi(); paused = false; hideOv(); G.mode = 'dev';
  G.en = []; G.proj = []; G.hz = []; G.zones = []; $('boss').classList.add('hide'); $('boss2').classList.add('hide');
  const chips = (id, items, key) => {
    const box = $(id); box.textContent = '';
    for (const [v, label, cls] of items) {
      const b = el('button', 'chip' + (cls ? ' ' + cls : '') + (DEV[key] === v ? ' on' : ''), label);
      b.addEventListener('click', () => { DEV[key] = v; sfx('ui'); devOpen(); }); box.appendChild(b);
    }
  };
  chips('devE', Object.keys(ETYPES).filter(k => !ETYPES[k].tut && !ETYPES[k].still).map(k => [k, ETYPES[k].name, ETYPES[k].boss ? 'boss' : '']), 't');
  chips('devN', [1, 2, 3, 5].map(n => [n, '×' + n]), 'n');
  chips('devS', [['', '없음'], ...Object.keys(OBJS).map(k => ['obj:' + k, OBJS[k].n]), ...Object.keys(FORMS).map(k => ['form:' + k, FORMS[k].n]), ...Object.keys(MODS).map(k => ['mod:' + k, MODS[k].n])], 'sp');
  wepChips('devW', DEV.wep, k => { DEV.wep = k; devOpen(); });
  chips('devA', ACTS.map((A, i) => [i, A.sub]), 'act');
  const pb = $('devP'); pb.textContent = '';   // 각인: 누를 때마다 단계 +1, 최대에서 한 번 더 누르면 해제
  for (const P of [...PERKS, ...Object.values(OATHS)]) {
    const lv = DEV.perks[P.id] || 0, b = el('button', 'chip' + (lv ? ' on' : '') + (P.oath || P.rare ? ' boss' : ''), P.name + (P.max > 1 && lv ? ' ' + lv : ''));
    if (P.tag) b.style.borderColor = TAGS[P.tag].col + '88';
    b.title = P.desc; b.addEventListener('click', () => { DEV.perks[P.id] = (lv + 1) % (P.max + 1); sfx('ui'); devOpen(); }); pb.appendChild(b);
  }
  const clr = el('button', 'chip', '각인 비우기'); clr.addEventListener('click', () => { DEV.perks = {}; sfx('ui'); devOpen(); }); pb.appendChild(clr);
  $('devN').classList.toggle('off', !!ETYPES[DEV.t].boss);
  $('devG').checked = DEV.god; $('ov-dev').classList.remove('hide');
}
function devFight() {
  const T = ETYPES[DEV.t], n = T.boss ? 1 : DEV.n;
  audioInit(); newGame(null, DEV.wep); beginAct(DEV.sp ? clamp(DEV.act, 1, 2) : DEV.act); G.run = null; G.dev = Object.assign({}, DEV);
  for (const [id, lv] of Object.entries(DEV.perks)) for (let i = 0; i < lv; i++) applyPerk(id); cam.x = cam.y = 0; paused = false; hideOv(); G.mode = 'play';
  if (DEV.sp) { const [a, b] = DEV.sp.split(':'), act = clamp(DEV.act, 1, 2), sd = Math.floor(Math.random() * 1e6); startWave(makeSpecial(genEncounter(sd, act, 3, false), act, { [a]: b }, mkRng(sd))); return; }   // 특수 전투 (고른 적 대신 무작위 구성)
  const MB = T.boss && MID_BOSSES.find(W => W.g[0].includes(DEV.t)), bk = MB && MB.home !== DEV.act ? bossScale(MB.home, DEV.act) : null;   // 고른 막에 맞춘 보스 배율
  const bkTxt = bk ? ` · ${ACTS[DEV.act].sub} 배율` : '';
  if (T.twin) { const k = T.twin === 'sera' ? 'kail' : 'sera'; startWave({ g: [['kail', 'sera']], boss: k, bk, title: '맹세의 두 증인 카일 & 세라', sub: `테스트${bkTxt}${DEV.god ? ' · 무적' : ''}` }); return; }   // 쌍둥이는 언제나 둘 다
  startWave({ g: [Array(n).fill(DEV.t)], boss: T.boss ? DEV.t : undefined, bk, elite: !!T.elite, sub: `테스트 · ${T.name}${n > 1 ? ' ×' + n : ''}${bkTxt}${DEV.god ? ' · 무적' : ''}` });
}
function devExit() { goTitle(); }
// 초기화면으로: 판은 칸마다 저장되므로 '이어하기'로 돌아올 수 있음 (전투 중이었다면 그 전투를 처음부터)
function goTitle() {
  paused = false; G.dev = null; G.run = null; G.tut = null; clearTutUi(); hideOv(); newGame(); G.mode = 'title';
  $('boss').classList.add('hide'); $('boss2').classList.add('hide'); $('banner').classList.remove('on'); bannerT = 0;
  refreshTitle(); $('ov-title').classList.remove('hide');
}

// ---------- 보스 연습: 한 번이라도 만난 보스와 각인 없이 싸움 (막 1~3 배율) ----------
const BOSS_KEY = 'ashen-oath-bosses', PRAC_LIST = ['warlord', 'witch', 'orden', 'varkus', 'kail', 'hunter', 'goblin', 'oath'];
const PRAC = { b: null, act: 0, wep: null };
const seenBosses = () => { try { return JSON.parse(localStorage.getItem(BOSS_KEY) || '{}'); } catch (e) { return {}; } };
function markBoss(b) { const s = seenBosses(); if (s[b]) return; s[b] = 1; try { localStorage.setItem(BOSS_KEY, JSON.stringify(s)); } catch (e) { } }
const pracName = b => b === 'kail' ? '맹세의 두 증인 카일 & 세라' : ETYPES[b].name;
function pracOpen() {
  G.dev = null; G.run = null; G.tut = null; clearTutUi(); paused = false; hideOv(); G.mode = 'dev';
  G.en = []; G.proj = []; G.hz = []; G.zones = []; $('boss').classList.add('hide'); $('boss2').classList.add('hide');
  const seen = seenBosses(), box = $('pracE'); box.textContent = '';
  if (!seen[PRAC.b]) PRAC.b = PRAC_LIST.find(b => seen[b]) || null;
  for (const b of PRAC_LIST) {
    const ok = !!seen[b], c = el('button', 'chip boss' + (PRAC.b === b ? ' on' : '') + (ok ? '' : ' off'), ok ? pracName(b) : '???');
    c.disabled = !ok; c.title = ok ? '' : '아직 만나지 못한 보스';
    c.addEventListener('click', () => { PRAC.b = b; sfx('ui'); pracOpen(); }); box.appendChild(c);
  }
  const ab = $('pracA'); ab.textContent = '';
  for (let i = 0; i < 3; i++) { const c = el('button', 'chip' + (PRAC.act === i ? ' on' : ''), ACTS[i].sub); c.addEventListener('click', () => { PRAC.act = i; sfx('ui'); pracOpen(); }); ab.appendChild(c); }
  if (!PRAC.wep) PRAC.wep = lastWeapon();
  wepChips('pracW', PRAC.wep, k => { PRAC.wep = k; pracOpen(); });
  $('pracGo').disabled = !PRAC.b;
  $('pracH').textContent = PRAC.b ? `${pracName(PRAC.b)} · ${ACTS[PRAC.act].sub} 난이도 · 각인 없음` : '아직 만난 보스가 없습니다. 판을 진행해 보스를 만나면 여기서 연습할 수 있습니다.';
  $('ov-prac').classList.remove('hide');
}
function pracFight() {
  if (!PRAC.b) return;
  const W = bossWave(PRAC.b);
  audioInit(); newGame(null, PRAC.wep || 'great'); beginAct(PRAC.act); G.run = null; G.dev = { prac: true }; cam.x = cam.y = 0; paused = false; hideOv(); G.mode = 'play';
  startWave(Object.assign({}, W, { g: W.g.map(x => x.slice()), bk: W.home === PRAC.act ? null : bossScale(W.home, PRAC.act), sub: `보스 연습 · ${ACTS[PRAC.act].sub} 난이도` }));
}

// ---------- 전투 보상 ----------
function waveDone() {
  if (G.tut) return;
  if (G.dev) { G.dev.prac ? pracOpen() : devOpen(); return; }
  const R = G.run, k = R.reward || 'fight', W = curWave();
  if (k === 'elite' || k === 'ghost') G.stats.elites = (G.stats.elites || 0) + 1;
  unlockToast(k === 'boss' ? { act: R.act, boss: true } : { act: -1 });
  if (k === 'boss') {
    gainAsh(70);
    if (R.act >= ACTS.length - 1) { G.result = true; clearRun(); showEnd(); return; }
    openPerks(() => { R.act++; R.pos = null; R.done = []; R.inNode = null; saveRun(); openStory(R.act); }, `${ACTS[R.act].sub} 보스 격파 · 재 +70`, null, true);
    return;
  }
  const node = R.pos && runMap().all[R.pos], dry = k === 'fight' && node && ashOnly(node);   // 재만 주는 전투
  const M = MODS[W.mod], bonus = (M ? M.ash : 0) + (W.obj ? OBJS[W.obj].ash : 0);   // 특수 전투는 재를 더 줌
  const base = k === 'ghost' ? 50 : k === 'elite' ? 45 + Math.floor(Math.random() * 10) : dry ? 38 + Math.floor(Math.random() * 10) : 16 + Math.floor(Math.random() * 10);
  const ash = base * (M && M.x2 ? 2 : 1) + bonus;
  gainAsh(ash);
  const sub = `${W.elite ? '정예' : '전투'} 승리 · 재 +${ash}`;
  if (dry) { showBanner(`재 +${ash}`, '이 전투는 각인 없이 재만 남겼습니다'); sfx('ui'); setTimeout(nodeDone, 1300); return; }
  if (k === 'elite' || k === 'ghost') openPerks(nodeDone, sub + ' · 대가 각인도 나옴', null, true);   // 정예: 각인 1개 (대가 각인 포함)
  else openPerks(nodeDone, sub);
}
// 각인 선택. 건너뛰면 재 +20
function openPerks(done, sub, list, rare) {
  const pool = list || rollPerks(3, [], rare);
  if (!pool.length) { done(); return; }
  G.mode = 'perk';
  const box = $('perkC'); box.textContent = ''; box.classList.add('wait');
  const pick = fn => { $('ov-perk').classList.add('hide'); fn(); unlockToast(); done(); };   // 맹세를 얻으면 바로 해금 확인
  for (const P of pool) {
    const b = el('button', 'pk' + (P.oath ? ' oath' : '')), n = el('b', null, P.name), d = el('span', null, P.desc), l = el('em', null, list ? `강화 · ${pk(P.id) + 1} / ${P.max}단계` : perkLabel(P));
    if (P.tag) b.style.setProperty('--tc', TAGS[P.tag].col);
    b.append(n, d, l);
    b.addEventListener('click', () => pick(() => { applyPerk(P.id); sfx('perk'); }));
    box.appendChild(b);
  }
  $('perkK').onclick = () => pick(() => { gainAsh(20); sfx('ui'); });
  $('perkS').textContent = (sub || '') + ' · 하나를 고르세요'; tagBadges($('perkT'), true);
  $('ov-perk').classList.remove('hide');
  setTimeout(() => box.classList.remove('wait'), 600);   // 연타하던 손가락이 바로 고르지 않게
}
// 계열 요약: 고리(맹세까지 칸) + 가운데 맹세 문양(잠김·열림·보유) + 보유 개수
const oathState = t => pk(OATHS[t].id) ? 'own' : tagCount(t) >= OATH_NEED ? 'open' : 'lock';
function tagBadges(box, small) {
  box.textContent = '';
  const ring = (n, need, mid) => {
    const R = 26, C = 2 * Math.PI * R, seg = C / need, gap = 5;
    let s = `<svg viewBox="-32 -32 64 64">`;
    for (let i = 0; i < need; i++) s += `<circle class="rg${i < n ? ' on' : ''}" r="${R}" stroke-width="7" stroke-dasharray="${seg - gap} ${C - seg + gap}" stroke-dashoffset="${-i * seg - gap / 2}" transform="rotate(-90)"/>`;
    return s + mid + '</svg>';
  };
  for (const [t, v] of Object.entries(TAGS)) {
    const n = tagCount(t), st = oathState(t), d = el('div', 'tb ' + st); d.style.setProperty('--tc', v.col);
    const lv = PERKS.filter(P => P.tag === t).reduce((s, P) => s + pk(P.id), 0);
    d.innerHTML = ring(Math.min(n, OATH_NEED), OATH_NEED, st === 'lock' && !small ? `<text class="ct">${n}</text>` : `<text class="om">✦</text>`);
    const tx = el('div'); tx.append(el('b', null, small ? `${v.n} ${n}` : v.n));
    if (small) tx.append(el('small', null, st === 'own' ? '맹세 ✓' : st === 'open' ? '맹세 열림' : `맹세까지 ${OATH_NEED - n}`));
    else tx.append(el('small', null, `각인 ${n}종${lv > n ? ` · ${lv}단계` : ''}`), el('i', null, st === 'own' ? `✦ ${OATHS[t].name} 보유` : st === 'open' ? `✦ ${OATHS[t].name} 열림` : `맹세까지 ${OATH_NEED - n}개`));
    if (small) d.append(...tx.childNodes); else { tx.style.textAlign = 'center'; d.appendChild(tx); }
    box.appendChild(d);
  }
  const gn = PERKS.filter(P => !P.tag && pk(P.id)).length, g = el('div', 'tb gen'); g.style.setProperty('--tc', '#cbb99c');
  g.innerHTML = ring(0, 1, `<text class="ct">${gn}</text>`).replace('class="rg"', 'class="rg' + (gn ? ' on' : '') + '"');
  const tx = el('div'); tx.append(el('b', null, small ? `일반 ${gn}` : '일반')); if (!small) tx.append(el('small', null, `각인 ${gn}종`), el('i', null, '맹세 없음'));
  if (small) g.append(...tx.childNodes); else { tx.style.textAlign = 'center'; g.appendChild(tx); }
  box.appendChild(g);
}
// 각인 확인: 계열마다 모은 수·맹세 상태·가진 각인의 효과
let cdxBack = null;
function openCodex(back) {
  cdxBack = back; $(back).classList.add('hide');
  tagBadges($('cdxS'));
  const box = $('cdxC'); box.textContent = '';
  const own = P => pk(P.id) > 0, lvTxt = P => P.max > 1 ? ` ${pk(P.id)}/${P.max}단계` : '';
  const item = (P, col) => { const d = el('div', 'ci'); const n = el('b', null, P.name + lvTxt(P)); if (col) n.style.color = col; d.append(n, el('span', null, P.desc)); return d; };
  for (const [t, v] of Object.entries(TAGS)) {
    const O = OATHS[t], n = tagCount(t), sec = el('section', 'cs'); sec.style.setProperty('--tc', v.col);
    const h = el('div', 'ch'); h.append(el('b', null, `${v.n} 계열`), el('em', null, `${Math.min(n, OATH_NEED)} / ${OATH_NEED}`)); sec.appendChild(h);
    const bar = el('div', 'cb'); bar.appendChild(el('i')); bar.firstChild.style.width = Math.min(1, n / OATH_NEED) * 100 + '%'; sec.appendChild(bar);
    const os = pk(O.id) ? '완성' : n >= OATH_NEED ? '열림 · 다음 선택지에 나옴' : `잠김 · ${OATH_NEED - n}개 더`;
    const od = el('div', 'ci oath' + (pk(O.id) ? ' on' : '')); od.append(el('b', null, `${O.name} · ${os}`), el('span', null, O.desc)); sec.appendChild(od);
    const L = PERKS.filter(P => P.tag === t && own(P));
    if (L.length) L.forEach(P => sec.appendChild(item(P))); else sec.appendChild(el('p', 'pl', '아직 이 계열 각인이 없습니다'));
    box.appendChild(sec);
  }
  const G2 = PERKS.filter(P => !P.tag && own(P)), sec = el('section', 'cs gen');
  const h = el('div', 'ch'); h.append(el('b', null, '일반 각인'), el('em', null, `${G2.length}개`)); sec.appendChild(h);
  if (G2.length) G2.forEach(P => sec.appendChild(item(P, P.rare ? '#ff9a8a' : null))); else sec.appendChild(el('p', 'pl', '없음'));
  box.appendChild(sec);
  $('ov-codex').classList.remove('hide'); sfx('ui');
}
function closeCodex() { $('ov-codex').classList.add('hide'); if (cdxBack) $(cdxBack).classList.remove('hide'); sfx('ui'); }
function perkText() {
  const L = [...PERKS, ...Object.values(OATHS)].filter(P => pk(P.id)).map(P => P.max > 1 ? `${P.name} ${pk(P.id)}` : P.name);
  const T = Object.entries(TAGS).map(([t, v]) => `${v.n} ${Math.min(OATH_NEED, tagCount(t))}/${OATH_NEED}`).join(' · ');
  return `무기: ${wp().n}  |  ` + (L.length ? '각인: ' + L.join(' · ') : '아직 각인이 없습니다') + '  |  계열 ' + T;
}

// ---------- 휴식·상점·사건: 공용 선택 화면 ----------
// opts: [{ n, d, cost?, ok?(), fn(done) }] 또는 그 목록을 만드는 함수(상점처럼 다시 그릴 때마다 새로 만듦)
// fn 결과: 'stay' 화면 유지, 'wait' fn이 스스로 다음으로 넘어감, 'fight' 정예 전투, 문자열 결과 문장, 없음 칸 끝
function openChoice(title, text, opts, leave) {
  G.mode = 'choice';
  $('chT').textContent = title; $('chP').textContent = text; $('chH').textContent = hpLine();
  const box = $('chC'); box.textContent = '';
  for (const o of typeof opts === 'function' ? opts() : opts) {
    const can = (!o.cost || G.run.ash >= o.cost) && (!o.ok || o.ok()) && !o.sold;
    const b = el('button', 'pk ch' + (o.sold ? ' sold' : '')); b.disabled = !can;
    if (o.tag) b.style.setProperty('--tc', TAGS[o.tag].col);
    b.append(el('b', null, o.n), el('span', null, o.d)); if (o.cost) b.append(el('em', 'cost', o.sold ? '구매함' : o.note || `재 ${o.cost}`));
    b.addEventListener('click', () => {
      sfx('ui'); if (o.cost) G.run.ash -= o.cost;
      const r = o.fn(() => nodeDone());
      if (r === 'stay') { openChoice(title, text, opts, leave); return; }
      if (r === 'wait') { $('ov-choice').classList.add('hide'); return; }
      if (r === 'fight') { $('ov-choice').classList.add('hide'); G.run.reward = 'ghost'; G.mode = 'play'; startWave(genEncounter(G.run.seed, G.run.act, Math.min(5, runMap().all[G.run.pos].c + 1), true, 9)); return; }
      if (typeof r === 'string') { openChoice(title, r, [], '계속'); return; }
      $('ov-choice').classList.add('hide'); nodeDone();
    });
    box.appendChild(b);
  }
  const lb = $('chL'); lb.hidden = !leave; lb.textContent = leave || '';
  lb.onclick = () => { sfx('ui'); $('ov-choice').classList.add('hide'); nodeDone(); };
  $('ov-choice').classList.remove('hide');
}
function openRest() {
  const p = G.p, up = PERKS.filter(P => pk(P.id) && pk(P.id) < P.max);
  openChoice('휴식', '모닥불 앞에서 숨을 고른다. 하나만 할 수 있다.', [
    { n: '쉰다', d: `체력 40% 회복 (+${Math.round(p.maxHp * .4)})`, fn: () => { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .4); } },
    { n: '단련한다', d: up.length ? '가진 각인 하나를 한 단계 강화' : '강화할 수 있는 각인이 없음', ok: () => up.length > 0,
      fn: done => { openPerks(done, '단련', up.sort(() => Math.random() - .5).slice(0, 3)); return 'wait'; } },
  ]);
}
function openShop() {
  // 진열은 언제나 계열 각인 2개 + 일반 각인 1개. 상점마다 계열 1개, 일반 1개까지만 살 수 있음. 막이 지날수록 비쌈
  const kind = P => P.tag ? 'tag' : 'gen', KN = { tag: '계열', gen: '일반' }, got = { tag: 0, gen: 0 }, price = shopPrice();
  const stock = (nT, nG, keep = []) => {
    const L = rollPerks(99, keep.map(o => o.P.id)).filter(P => !P.oath), T = L.filter(P => P.tag).slice(0, nT), N = L.filter(P => !P.tag).slice(0, nG);
    return T.concat(N).map(P => ({ P, sold: false }));
  };
  let offers = stock(2, 1), healed = false;
  openChoice('상점', '재를 받고 물건을 파는 떠돌이 상인. "계열 각인 하나, 일반 각인 하나. 그 이상은 안 내주지."', () => [
    ...offers.map(o => { const k = kind(o.P); return { n: o.P.name, d: o.P.desc, tag: o.P.tag, cost: price, sold: o.sold, note: got[k] ? `${KN[k]} 각인은 1개까지` : `재 ${price} · ${o.P.tag ? TAGS[o.P.tag].n + ' 계열' : '일반'}`,
      ok: () => !got[k] && pk(o.P.id) < o.P.max, fn: () => { applyPerk(o.P.id); o.sold = true; got[k]++; sfx('perk'); return 'stay'; } }; }),
    { n: '포션', d: `포션 +1 (지금 ${G.p.potions}개, 최대 6)`, cost: 30, ok: () => G.p.potions < 6, fn: () => { G.p.potions++; return 'stay'; } },
    { n: '치료', d: '체력 35% 회복 (한 번)', cost: 40, sold: healed, ok: () => G.p.hp < G.p.maxHp, fn: () => { G.p.hp = Math.min(G.p.maxHp, G.p.hp + G.p.maxHp * .35); healed = true; return 'stay'; } },
    { n: '다시 진열', d: '팔지 않은 각인을 새로 바꿈', cost: 15, ok: () => !(got.tag && got.gen), fn: () => { const keep = offers.filter(o => o.sold); offers = keep.concat(stock(got.tag ? 0 : 2, got.gen ? 0 : 1, keep)); return 'stay'; } },
  ], '떠나기');
}
function openEvent(o) {
  const r = mkRng(G.run.seed * 17 + G.run.act * 131 + o.c * 7 + o.i), E = rpick(r, EVENTS);
  openChoice(E.t, E.d, E.o.map(x => ({ n: x.n, d: x.d, ok: x.ok, fn: x.fn })));
}

function togglePause() {
  if (G.mode !== 'play' || fsGate) return;
  paused = !paused; $('ov-pause').classList.toggle('hide', !paused); sfx('ui');
  if (paused) {
    $('perkL').textContent = G.tut ? '' : perkText(); $('retryB').textContent = G.dev ? (G.dev.prac ? '연습 메뉴로' : '테스트 메뉴로') : '판 포기'; $('retryB').hidden = !!G.tut; giveUpArm = 0;
    $('exitB').textContent = G.tut ? '수련 그만두기' : '게임 나가기'; $('pauseCdx').hidden = !G.run;
  }
}
let giveUpArm = 0;
function giveUp() {
  if (G.tut) { goTitle(); return; }
  if (G.dev) { G.dev.prac ? pracOpen() : devOpen(); return; }
  const b = $('retryB');
  if (performance.now() - giveUpArm > 2500) { giveUpArm = performance.now(); b.textContent = '정말 포기? 한 번 더 누르기'; return; }
  paused = false; G.result = false; G.gaveUp = true; clearRun(); showEnd();
}
function showEnd() {
  if (G.dev) { G.dev.prac ? pracOpen() : devOpen(); return; }   // 테스트·연습 중 쓰러지면 메뉴로
  unlockToast();   // 쓰러진 판의 기록(패링·처형·완벽 회피 수)도 해금에 반영
  G.mode = 'end'; hideOv(); clearRun(); const s = G.stats, win = G.result, R = G.run;   // 판이 끝나면(승리·사망·포기) 저장도 끝
  const where = R ? `${ACTS[R.act].sub} ${ACTS[R.act].name}` : '';
  $('endT').textContent = win ? '맹세 완수' : G.gaveUp ? '판 포기' : '쓰러짐';
  $('endS').textContent = win ? VICTORY_TEXT : `${where}에서 ${G.gaveUp ? '판을 포기했습니다' : '쓰러졌습니다'}. 새 판은 다른 지도와 적으로 시작합니다.`;
  const items = [['플레이 시간', fmtTime(s.time)], ['처치', s.kills], ['최대 콤보', s.maxCombo], ['패링', s.parry], ['완벽 회피', s.perfect], ['처형', s.exec]];
  const box = $('stats'); box.textContent = '';
  for (const [k, v] of items) { const d = el('div'); d.append(el('b', null, v), el('span', null, k)); box.appendChild(d); }
  $('endP').textContent = perkText();
  $('allB').textContent = '처음 화면으로';
  G.gaveUp = false;
  $('ov-end').classList.remove('hide');
}
function refreshTitle() {
  const sv = loadRun(), b = $('contB');
  $('tutB').textContent = tutDone() ? '튜토리얼 ✓' : '튜토리얼';
  b.hidden = !sv; if (sv) b.textContent = `이어하기 · ${ACTS[sv.act].sub}${sv.inNode ? ' 전투 다시' : ' 지도'} · ${wepOf(sv).n}`;
}

function unlockToast(c) { const L = checkUnlocks(c); if (L.length) { toast(`새 각인 해금: ${L.map(P => P.name).join(', ')}`); sfx('perk'); } }
// ---------- 각인 도감: 해금한 각인과 잠긴 각인의 조건 ----------
function openBook() {
  $('ov-title').classList.add('hide'); sfx('ui');
  const L = PERKS.filter(P => !P.rare).concat(PERKS.filter(P => P.rare)), all = L.length, got = L.filter(P => isUnlocked(P.id)).length;
  $('bookH').textContent = `해금한 각인 ${got} / ${all}`;
  const box = $('bookC'); box.textContent = '';
  const item = P => {
    const u = unlockOf(P.id), ok = isUnlocked(P.id), d = el('div', 'ci' + (ok ? '' : ' lock'));
    if (ok) d.append(el('b', null, P.name + (u ? ' ✦' : '')), el('span', null, P.desc));
    else if (u.hidden) d.append(el('b', null, '🔒 ???'), el('span', null, '해금 조건: ???'));
    else d.append(el('b', null, '🔒 ' + P.name), el('span', null, P.desc), el('em', null, '해금 조건: ' + u.how));
    return d;
  };
  for (const [t, v] of Object.entries(TAGS)) {
    const ps = L.filter(P => P.tag === t), sec = el('section', 'cs'); sec.style.setProperty('--tc', v.col);
    const h = el('div', 'ch'); h.append(el('b', null, `${v.n} 계열`), el('em', null, `${ps.filter(P => isUnlocked(P.id)).length} / ${ps.length}`)); sec.appendChild(h);
    const O = OATHS[t], od = el('div', 'ci oath'); od.append(el('b', null, `${O.name} · 맹세`), el('span', null, `${O.desc} (이 계열 각인 ${OATH_NEED}개를 모으면 나옴)`)); sec.appendChild(od);
    ps.forEach(P => sec.appendChild(item(P))); box.appendChild(sec);
  }
  const gs = L.filter(P => !P.tag), sec = el('section', 'cs gen');
  const h = el('div', 'ch'); h.append(el('b', null, '일반 각인'), el('em', null, `${gs.filter(P => isUnlocked(P.id)).length} / ${gs.length}`)); sec.appendChild(h);
  gs.forEach(P => sec.appendChild(item(P))); box.appendChild(sec);
  $('ov-book').classList.remove('hide');
}
// ---------- 설정 (시작 메뉴): 일시정지 화면의 옵션을 옮겨 와 함께 씀 + 진행도 초기화 ----------
let resetArm = 0;
function openSettings() {
  $('ov-title').classList.add('hide'); sfx('ui');
  $('setO').appendChild(document.querySelector('.opt')); applySettings();
  resetArm = 0; $('resetB').textContent = '진행도 초기화'; $('resetB').classList.remove('warn'); $('setH').textContent = '';
  $('ov-set').classList.remove('hide');
}
function closeSettings() {
  sfx('ui'); $('ov-pause').querySelector('.card').insertBefore(document.querySelector('.opt'), $('perkL'));
  $('ov-set').classList.add('hide'); refreshTitle(); $('ov-title').classList.remove('hide');
}
// 두 번 눌러야 지워짐: 해금 각인, 만난 보스(보스 연습), 튜토리얼 완료, 첫 만남 안내, 진행 중인 판 (설정은 남김)
function resetProgress() {
  const b = $('resetB');
  if (performance.now() - resetArm > 4000) {
    resetArm = performance.now(); b.textContent = '한 번 더 누르면 지워집니다'; b.classList.add('warn');
    $('setH').textContent = '해금한 각인, 만난 보스 기록, 튜토리얼 완료, 진행 중인 판이 모두 지워집니다. 설정은 그대로입니다.'; sfx('ui'); return;
  }
  try { for (const k of [UNLOCK_KEY, BOSS_KEY, SEEN_KEY, TUT_KEY]) localStorage.removeItem(k); } catch (e) { }
  clearRun(); resetArm = 0; b.textContent = '진행도 초기화'; b.classList.remove('warn');
  $('setH').textContent = '진행도를 초기화했습니다.'; sfx('break');
}

// ---------- 전체화면 ----------
let toastT = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3500);
}
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function syncFs() { document.body.classList.toggle('fs', !!fsEl()); $('pauseFsB').textContent = fsEl() ? '전체화면 끝내기' : '전체화면'; resize(); }
// 모바일 가로 화면은 전체화면에서만 플레이. 전체화면이 불가능한 곳(아이폰, 홈 화면 앱, 막힌 임베드)은 예외
const fsReq = () => { const el = document.documentElement; return el.requestFullscreen || el.webkitRequestFullscreen; };
const mqLand = matchMedia('(pointer:coarse) and (orientation:landscape)'), mqApp = matchMedia('(display-mode: fullscreen), (display-mode: standalone)');
let fsBlocked = false, fsGate = false;
function fsGateNeeded() {
  return mqLand.matches && !mqApp.matches && !fsBlocked && !fsEl() && !!fsReq() && (document.fullscreenEnabled || document.webkitFullscreenEnabled) !== false;
}
function checkFsGate() {
  const need = G.mode === 'play' && fsGateNeeded();
  if (need === fsGate) return;
  fsGate = need; $('ov-fs').classList.toggle('hide', !need);
  if (need) { paused = true; input.mag = 0; }
  else if ($('ov-pause').classList.contains('hide')) paused = false;
}
// 버튼 클릭 안에서만 호출해야 브라우저가 허용함
async function toggleFs() {
  try {
    if (fsEl()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const el = document.documentElement, req = fsReq();
    if (!req) throw new Error('unsupported');
    // 일부 임베드 화면은 요청에 응답하지 않으므로 1.5초 안에 전환되지 않으면 실패로 처리
    await Promise.race([req.call(el, { navigationUI: 'hide' }), new Promise(r => setTimeout(r, 1500))]);
    if (!fsEl()) throw new Error('blocked');
    try { await screen.orientation?.lock?.('landscape'); } catch (e) { }   // 안드로이드: 가로 고정
  } catch (e) {
    fsBlocked = true; checkFsGate();   // 전체화면이 막힌 곳이면 더 묻지 않고 그냥 플레이
    const ios = /iPhone|iPod/.test(navigator.userAgent);
    toast(ios ? '아이폰 브라우저는 전체화면을 지원하지 않습니다. 공유 → 홈 화면에 추가로 열면 주소창 없이 볼 수 있습니다.'
              : '이 화면에서는 전체화면이 막혀 있습니다. 페이지를 브라우저 새 탭에서 열어 다시 눌러 주세요.');
  }
}

function applySettings() {
  $('o-hap').checked = settings.haptic; $('o-sfx').value = Math.round(settings.sfxVol * 100); $('o-mus').value = Math.round(settings.musVol * 100); $('o-num').checked = settings.nums; $('o-shk').checked = settings.shake; $('o-fx').checked = settings.fx; $('o-q').value = settings.q; $('o-fps').checked = settings.fps; $('o-cap').value = String(settings.cap);
}
function saveSettings() { try { localStorage.setItem('ashen-oath-settings', JSON.stringify(settings)); } catch (e) { } }

function start(data) {
  try {
    const sv = JSON.parse(localStorage.getItem('ashen-oath-settings') || '{}');
    if (sv.sound === false && sv.sfxVol === undefined) sv.sfxVol = 0;   // 예전 '효과음 끔' 설정 이어받기
    delete sv.sound; Object.assign(settings, sv);
  } catch (e) { }
  if (data && data.settings) Object.assign(settings, data.settings);
  applySettings();
  resize(); buildFloor(); initInput();
  addEventListener('resize', resize);
  newGame(); $('banner').classList.remove('on'); bannerT = 0;   // 타이틀 뒤 배경용
  refreshTitle();
  $('startB').addEventListener('click', openWeapon);
  $('wepGo').addEventListener('click', play);
  $('wepX').addEventListener('click', () => { sfx('ui'); goTitle(); });
  $('contB').addEventListener('click', continueRun);
  $('allB').addEventListener('click', () => { sfx('ui'); goTitle(); });   // 판이 끝나면 처음 화면으로
  $('retryB').addEventListener('click', giveUp);
  $('stB').addEventListener('click', storyGo);
  $('resumeB').addEventListener('click', togglePause);
  $('devB').addEventListener('click', () => { audioInit(); devOpen(); });
  $('devGo').addEventListener('click', devFight);
  $('devX').addEventListener('click', devExit);
  $('devG').addEventListener('change', e => { DEV.god = e.target.checked; });
  $('tutB').addEventListener('click', startTutorial);
  $('pracB').addEventListener('click', () => { audioInit(); sfx('ui'); pracOpen(); });
  $('pracGo').addEventListener('click', pracFight);
  $('pracX').addEventListener('click', goTitle);
  $('bookB').addEventListener('click', () => { audioInit(); openBook(); });
  $('bookX').addEventListener('click', () => { sfx('ui'); $('ov-book').classList.add('hide'); $('ov-title').classList.remove('hide'); });
  $('setB').addEventListener('click', () => { audioInit(); openSettings(); });
  $('setX').addEventListener('click', closeSettings);
  $('resetB').addEventListener('click', resetProgress);
  { let n = 0, t0 = 0; $('ov-title').querySelector('h1').addEventListener('click', () => {   // 숨긴 개발자 테스트: 제목을 빠르게 5번 누르면 나타남
    const now = performance.now(); n = now - t0 < 600 ? n + 1 : 1; t0 = now; if (n >= 5) { $('devB').hidden = false; sfx('ui'); } }); }
  $('tutDoneB').addEventListener('click', goTitle);
  $('tutPlayB').addEventListener('click', openWeapon);
  $('exitB').addEventListener('click', goTitle);
  $('mapCdx').addEventListener('click', () => openCodex('ov-map'));
  $('perkCdx').addEventListener('click', () => openCodex('ov-perk'));
  $('pauseCdx').addEventListener('click', () => openCodex('ov-pause'));
  $('mapExit').addEventListener('click', () => { sfx('ui'); goTitle(); });
  $('cdxX').addEventListener('click', closeCodex);
  // 상단 버튼: 조이스틱을 잡은 채(두 번째 손가락) 탭하면 브라우저가 click을 만들지 않으므로 손을 뗄 때 직접 처리
  for (const [id, fn] of [['pauseB', togglePause], ['fsB', toggleFs]]) {
    const b = $(id); let tapT = 0;
    b.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; tapT = performance.now(); fn(); });   // 터치 pointerup도 전체화면 요청이 허용되는 사용자 동작
    b.addEventListener('click', () => { if (performance.now() - tapT > 600) fn(); });   // 마우스·키보드, 그리고 방금 처리한 탭의 중복 click은 무시
  }
  $('pauseFsB').addEventListener('click', toggleFs);
  $('fsGoB').addEventListener('click', () => { if (!fsEl()) toggleFs(); });
  // 모바일 가로: 메뉴 버튼(새로 시작·이어하기·계속 등)을 누를 때 전체화면도 함께 켬 (버튼 탭이어야 브라우저가 허용)
  document.addEventListener('click', e => {
    const b = e.target.closest?.('.go, .pk, .wep, #mapS .n.can'); if (!b || /^(pauseFsB|fsGoB)$/.test(b.id)) return;
    if (fsGateNeeded()) toggleFs();
  }, true);
  document.addEventListener('fullscreenchange', syncFs); document.addEventListener('webkitfullscreenchange', syncFs);
  addEventListener('keydown', e => {
    if (e.code === 'KeyF' && !e.repeat) toggleFs();
    if (G.mode === 'perk' && /^Digit[123]$/.test(e.code)) $('perkC').children[+e.code.slice(5) - 1]?.click();
  });
  const bind = (id, key) => $(id).addEventListener('change', e => { settings[key] = e.target.checked; saveSettings(); });
  for (const [id, key] of [['o-sfx', 'sfxVol'], ['o-mus', 'musVol']]) {
    $(id).addEventListener('input', e => { settings[key] = e.target.value / 100; });
    $(id).addEventListener('change', () => { saveSettings(); if (key === 'sfxVol') sfx('hit'); });
  }
  bind('o-hap', 'haptic'); bind('o-num', 'nums'); bind('o-shk', 'shake'); bind('o-fx', 'fx'); bind('o-fps', 'fps');
  $('o-cap').addEventListener('change', e => { settings.cap = +e.target.value; saveSettings(); });
  $('o-q').addEventListener('change', e => { settings.q = e.target.value; autoCap = 2; resize(); saveSettings(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !paused) togglePause(); });
  window.claude?.hot?.snapshot?.(() => ({ settings }));
  requestAnimationFrame(frame);
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
