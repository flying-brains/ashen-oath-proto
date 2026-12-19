// main.js: 게임 루프, 입력 큐 처리, HUD, 메뉴

let last = 0, nextT = 0, paused = false, bannerT = 0;

function showBanner(t, sub) {
  const b = $('banner'); b.textContent = t;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
  b.classList.add('on'); bannerT = 1.8;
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
  const p = G.p; if (!p) return;
  setv('hpf', 's', (p.hp / p.maxHp).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
  setv('hpt', 't', `${Math.ceil(p.hp)} / ${p.maxHp}`, (el, v) => el.textContent = v);
  setv('momf', 's', (p.mom / 100).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
  setv('mom', 'f', p.mom >= 100, (el, v) => el.classList.toggle('full', v));
  const left = waveLeft(), A = ACTS[G.act], W = A.waves[G.wave];
  setv('wave', 't', `${G.act}|${G.wave}|${left}`, el => { el.textContent = `${A.sub} · ${W.boss ? '보스' : `${G.wave + 1} / ${A.waves.length - 1}`}`; const s = document.createElement('small'); s.textContent = left ? `남은 적 ${left}` : '정리 완료'; el.appendChild(s); });
  const boss = G.en.find(e => e.T.boss && e.st !== 'dead');
  setv('boss', 'on', !!boss, (el, v) => el.classList.toggle('hide', !v));
  if (boss) {
    setv('bossN', 't', boss.T.name, (el, v) => el.textContent = v);
    setv('bossF', 's', Math.max(0, boss.hp / boss.maxHp).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
    setv('bossB', 's', (boss.st === 'broken' ? 0 : boss.brk / boss.maxBrk).toFixed(3), (el, v) => el.style.transform = `scaleX(${v})`);
    setv('boss', 'p2', !!boss.p2, (el, v) => el.classList.toggle('p2', v));
  }
  for (let i = 0; i < 3; i++) {
    const id = 'b-s' + (i + 1);
    cdv(id, p.cd[i] / skillCd(i)); cdSec(id, p.cd[i]);
    setv(id, 'no', p.mom < SKILLS[i].cost - .01, (el, v) => el.classList.toggle('no', v));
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

// ---------- 메뉴·진행 ----------
const SAVE_KEY = 'ashen-oath-run';
const hideOv = () => { for (const id of ['ov-title', 'ov-pause', 'ov-end', 'ov-perk', 'ov-story']) $(id).classList.add('hide'); };
function loadRun() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }
function saveRun() { G.ckpt = checkpoint(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.ckpt)); } catch (e) { } }
function clearRun() { G.ckpt = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
function fmtTime(s) { s = Math.round(s); return `${Math.floor(s / 60)}분 ${String(s % 60).padStart(2, '0')}초`; }

// 새 게임: 1막 이야기부터
function play() {
  audioInit(); newGame(); cam.x = cam.y = 0; paused = false; hideOv(); openStory(0);
}
function continueRun() {
  const sv = loadRun(); if (!sv) { play(); return; }
  audioInit(); newGame(sv); cam.x = cam.y = 0; paused = false; hideOv();
  if (sv.wave) { G.mode = 'play'; startWave(sv.wave); } else openStory(sv.act);
}
// 체크포인트(막 시작)에서 다시
function retryAct() {
  const sv = G.ckpt || loadRun(); if (!sv) { play(); return; }
  const spent = G.stats ? G.stats.time : 0;   // 다시 하기 전까지 쓴 시간도 플레이 시간에 포함
  audioInit(); newGame(sv); G.stats.time = Math.max(G.stats.time, spent); cam.x = cam.y = 0; paused = false; hideOv();
  G.mode = 'play'; startWave(sv.wave || 0);
}
const ckptName = sv => !sv.wave ? `${ACTS[sv.act].sub} 처음` : ACTS[sv.act].waves[sv.wave].boss ? `${ACTS[sv.act].sub} 보스전` : `${ACTS[sv.act].sub} 웨이브 ${sv.wave + 1}`;
const retryLabel = () => { const sv = G.ckpt || loadRun(); return sv ? `${ckptName(sv)}부터 다시` : '다시'; };
let storyAct = 0;
function openStory(i) {
  storyAct = i; G.mode = 'story'; const A = ACTS[i];
  $('stA').textContent = A.sub; $('stT').textContent = A.name; $('stP').textContent = A.story; $('stB').textContent = '전투 시작';
  $('ov-story').classList.remove('hide'); $('stB').focus({ preventScroll: true });
}
function storyGo() {
  $('ov-story').classList.add('hide');
  if (G.act !== storyAct) { beginAct(storyAct); cam.x = cam.y = 0; }
  saveRun(); G.mode = 'play'; startWave(0);
}
// 웨이브를 깬 뒤: 각인 선택 → 다음 웨이브 / 다음 막 / 엔딩
function waveDone() {
  const lastWave = G.wave >= ACTS[G.act].waves.length - 1, lastAct = G.act >= ACTS.length - 1;
  if (lastWave && lastAct) { G.result = true; clearRun(); showEnd(); return; }
  openPerks(() => {
    if (!lastWave) { G.mode = 'play'; startWave(G.wave + 1); }
    else openStory(G.act + 1);
  });
}
function openPerks(done) {
  const pool = PERKS.filter(P => pk(P.id) < P.max).sort(() => Math.random() - .5).slice(0, 3);
  if (!pool.length) { done(); return; }
  G.mode = 'perk';
  const box = $('perkC'); box.textContent = ''; box.classList.add('wait');
  for (const P of pool) {
    const b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('span'), l = document.createElement('em');
    b.className = 'pk'; n.textContent = P.name; d.textContent = P.desc; l.textContent = P.max > 1 ? `${pk(P.id) + 1} / ${P.max}단계` : '고유';
    b.append(n, d, l);
    b.addEventListener('click', () => { applyPerk(P.id); sfx('perk'); $('ov-perk').classList.add('hide'); done(); });
    box.appendChild(b);
  }
  const W = ACTS[G.act].waves[G.wave];
  $('perkS').textContent = `${ACTS[G.act].sub} ${W.boss ? '보스' : `웨이브 ${G.wave + 1}`} 클리어 · 하나를 고르세요`;
  $('ov-perk').classList.remove('hide');
  setTimeout(() => box.classList.remove('wait'), 600);   // 연타하던 손가락이 바로 고르지 않게
}
function perkText() {
  const L = PERKS.filter(P => pk(P.id)).map(P => P.max > 1 ? `${P.name} ${pk(P.id)}` : P.name);
  return L.length ? '각인: ' + L.join(' · ') : '아직 각인이 없습니다';
}
function togglePause() {
  if (G.mode !== 'play' || fsGate) return;
  paused = !paused; $('ov-pause').classList.toggle('hide', !paused); sfx('ui');
  if (paused) { $('perkL').textContent = perkText(); $('retryB').textContent = retryLabel(); }
}
function showEnd() {
  G.mode = 'end'; const s = G.stats, win = G.result;
  $('endT').textContent = win ? '맹세 완수' : '쓰러짐';
  $('endS').textContent = win ? VICTORY_TEXT : `${ACTS[G.act].sub} ${ACTS[G.act].name} · ${curWave().boss ? '보스전' : `웨이브 ${G.wave + 1}`}에서 쓰러졌습니다. 마지막 저장 지점부터 다시 할 수 있습니다.`;
  const items = [['플레이 시간', fmtTime(s.time)], ['처치', s.kills], ['최대 콤보', s.maxCombo], ['패링', s.parry], ['완벽 회피', s.perfect], ['처형', s.exec]];
  const box = $('stats'); box.textContent = '';
  for (const [k, v] of items) { const d = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span'); b.textContent = v; sp.textContent = k; d.append(b, sp); box.appendChild(d); }
  $('againB').hidden = win; $('againB').textContent = retryLabel();
  $('allB').textContent = win ? '처음부터 다시' : '처음부터';
  $('ov-end').classList.remove('hide');
}
function refreshTitle() {
  const sv = loadRun(), b = $('contB');
  b.hidden = !sv; if (sv) b.textContent = `이어하기 · ${ckptName(sv)}`;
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
  $('startB').addEventListener('click', play);
  $('contB').addEventListener('click', continueRun);
  $('againB').addEventListener('click', retryAct);
  $('allB').addEventListener('click', play);
  $('restartB').addEventListener('click', play);
  $('retryB').addEventListener('click', retryAct);
  $('stB').addEventListener('click', storyGo);
  $('resumeB').addEventListener('click', togglePause);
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
    const b = e.target.closest?.('.go, .pk'); if (!b || /^(startFsB|pauseFsB|fsGoB)$/.test(b.id)) return;
    if (fsGateNeeded()) toggleFs();
  }, true);
  $('startFsB').addEventListener('click', () => { if (!fsEl()) toggleFs(); loadRun() ? continueRun() : play(); });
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
