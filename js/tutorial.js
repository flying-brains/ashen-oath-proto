// tutorial.js: 수련장 — 수련 기사를 상대로 기술·회피·패링을 차례로 성공해야 끝남
// foe: 그 단계에서 기사가 쓰는 공격 (red 빨간·패링 불가, yellow 노란·패링 가능, any 섞어서). 없으면 가만히 서 있음
const TUT_STEPS = [
  { k: 'move', t: '이동', d: '왼쪽 화면을 드래그해서 움직이세요 (키보드 WASD)', n: 1 },
  { k: 'combo', t: '4타 콤보', d: '공격 버튼을 연달아 눌러 4번째 공격까지 이어 치세요 (J)', n: 2 },
  { k: 'charge', t: '차지 공격', d: '공격 버튼을 길게 눌러 모았다가 떼세요. 1단계는 기세 반 칸, 2단계는 한 칸을 씁니다', n: 1, mom: 1 },
  { k: 'dodge', t: '회피', d: '빨간 공격은 막을 수 없습니다. 방향을 누른 채 회피 버튼으로 굴러 피하세요 (K)', n: 2, foe: 'red' },
  { k: 'parry', t: '패링', d: '노란 공격이 닿기 직전, 방향에서 손을 떼고 회피 버튼을 누르세요', n: 2, foe: 'yellow' },
  { k: 's0', t: '균열 돌격', d: '돌격 버튼으로 기사에게 돌진하세요. 드래그하면 방향을 정합니다 (U)', n: 1, mom: 1 },
  { k: 's1', t: '잿불 회오리', d: '회오리 버튼으로 주변을 휩쓰세요 (I)', n: 1, mom: 1 },
  { k: 'counter', t: '맹세의 자세', d: '기사가 공격을 준비할 때 자세 버튼을 누르세요. 자세 중에 맞으면 반격합니다 (O)', n: 1, foe: 'any' },
  { k: 'exec', t: '처형', d: '공격으로 붕괴 게이지를 깨뜨린 뒤, 공격 버튼(처형)을 누르세요', n: 1 },
  { k: 'ult', t: '낙인', d: '기세가 가득 찼습니다. 낙인 버튼으로 각성하세요 (L)', n: 1 },
];
const TUT_KEY = 'ashen-oath-tut';

function startTutorial() {
  audioInit(); clearTutUi(); newGame(); beginAct(0); G.run = null; G.dev = null;
  G.tut = { i: 0, c: 0, wait: 1.2, moved: 0, lx: 0, ly: 0, hint: '', hintT: 0, done: false };
  cam.x = cam.y = 0; paused = false; hideOv(); G.mode = 'play';
  startWave({ g: [['tdummy']], sub: '수련 기사를 상대로 기술을 하나씩 익힙니다', title: '수련장' });
  showBanner('수련장', '수련 기사를 상대로 기술을 하나씩 익힙니다');
  tutUi();
}
// 단계 성공 신호 (game.js 곳곳에서 부름)
function tutEv(k) {
  const T = G.tut; if (!T || T.done || T.wait > 0) return;
  const S = TUT_STEPS[T.i]; if (!S || S.k !== k) return;
  T.c++; const p = G.p;
  if (T.c < S.n) { addText(p.x, p.y, `좋아요 ${T.c} / ${S.n}`, '#9fffb0', true); sfx('ui'); tutUi(); return; }
  T.i++; T.c = 0; T.hint = ''; sfx('perk');
  if (T.i >= TUT_STEPS.length) { tutFinish(); return; }
  T.wait = 1.1; showBanner('성공!', `다음 · ${TUT_STEPS[T.i].t}`); tutUi();
}
function tutHint(s) { const T = G.tut; if (!T || T.hint === s && T.hintT > 0) return; T.hint = s; T.hintT = 3; tutUi(); }
// 기사의 공격이 끝난 순간: 맞지 않았고 막 굴렀다면 회피 성공
function tutStruck(e, A) {
  const T = G.tut; if (!T || T.wait > 0) return;
  const p = G.p, S = TUT_STEPS[T.i], hurt = G.stats.dmgTaken > (e.dmg0 ?? 1e9), rolled = p.st === 'dodge' || G.t - p.dodgeAt < .5;
  if (!S) return;
  if (S.k === 'dodge') {
    if (!hurt && rolled) tutEv('dodge');
    else if (hurt) tutHint('빨간 부채꼴이 가득 차기 직전에 굴러 보세요. 방향을 누른 채여야 구릅니다');
  } else if (S.k === 'parry' && A.par) {
    if (hurt) tutHint('노란 빛이 번쩍일 때 누르세요. 너무 이르면 실패합니다');
    else if (rolled) tutHint('구르기가 됐어요. 방향 입력에서 손을 뗀 채로 눌러야 패링입니다');
  } else if (S.k === 'counter' && hurt) tutHint('공격이 닿기 직전에 자세 버튼을 누르세요');
}
// 매 프레임: 안내 시간·기세·대기 시간·기사 상태를 단계에 맞춤
function tutTick(dt) {
  const T = G.tut; if (!T || T.done) return;
  const p = G.p, S = TUT_STEPS[T.i], e = G.en.find(o => o.type === 'tdummy' && o.st !== 'dead');
  if (T.wait > 0 && (T.wait -= dt) <= 0) tutUi();
  if (T.hintT > 0 && (T.hintT -= dt) <= 0) { T.hint = ''; tutUi(); }
  p.cd = [0, 0, 0]; p.potions = 3;
  if (!S) return;
  if (S.mom) p.mom = Math.max(p.mom, MOM_BAR + 1);
  if (S.k === 'ult' && T.wait <= 0 && p.st !== 'skill') p.mom = 100;
  if (e) {
    if (e.hp < e.maxHp * .5) e.hp = e.maxHp;
    if (S.k === 'exec') { if (e.maxBrk !== 90) { e.maxBrk = 90; e.brk = Math.min(e.brk, 90); } }
    else if (e.st !== 'broken') { e.maxBrk = 400; e.brk = 400; }
  }
  if (S.k === 'move' && T.wait <= 0) { T.moved += Math.hypot(p.x - T.lx, p.y - T.ly); if (T.moved >= 6) tutEv('move'); }
  T.lx = p.x; T.ly = p.y;
}
// 수련 기사: 단계에 맞는 거리에서 맴돌며, 회피·패링·자세 단계에서만 공격
function tutThink(e, d, a, dt) {
  const T = G.tut, p = G.p, S = T && !T.done && TUT_STEPS[T.i];
  const want = S && S.foe ? 1.9 : 2.8;
  if (d > want + .3) emove(e, a, e.T.spd, dt);
  else if (d < want - .9) emove(e, a + Math.PI, e.T.spd * .6, dt);
  else emove(e, a + Math.PI / 2 * e.orbit, e.T.spd * .25, dt);
  if (!S || T.wait > 0 || !S.foe || e.cd > 0 || d > 2.3 || p.st === 'dead') return;
  const A = S.foe === 'red' ? e.T.atk[1] : S.foe === 'yellow' ? e.T.atk[0] : e.T.atk[Math.random() < .5 ? 0 : 1];
  e.dmg0 = G.stats.dmgTaken; startWind(e, A);
}
function tutFinish() {
  const T = G.tut; T.done = true; G.en.forEach(e => { e.atk = null; e.st = 'stagger'; e.stun = 99; e.t = 0; });
  try { localStorage.setItem(TUT_KEY, '1'); } catch (e) { }
  showBanner('수련 완료', '모든 기술을 익혔습니다'); tutUi();
  setTimeout(() => { if (G.tut !== T) return; G.mode = 'end'; hideOv(); clearTutUi(); $('ov-tut').classList.remove('hide'); }, 1600);
}
// 화면 위 안내판
function tutUi() {
  const T = G.tut, box = $('tut'); if (!T) { clearTutUi(); return; }
  const S = TUT_STEPS[T.i]; box.classList.remove('hide'); box.textContent = '';
  const h = el('b', null, S ? `수련 ${T.i + 1} / ${TUT_STEPS.length} · ${S.t}` : '수련 완료');
  box.appendChild(h);
  if (S) {
    box.appendChild(el('span', null, T.wait > 0 ? '준비…' : S.d));
    if (S.n > 1) box.appendChild(el('em', null, `${T.c} / ${S.n}`));
  }
  if (T.hint) box.appendChild(el('i', null, T.hint));
}
function clearTutUi() { const b = $('tut'); if (b) { b.classList.add('hide'); b.textContent = ''; } }
const tutDone = () => { try { return localStorage.getItem(TUT_KEY) === '1'; } catch (e) { return false; } };
