// 각인의 기사 — 전투 프로토타입
// engine.js: 공용 유틸, 쿼터뷰 투영, 입력(터치/마우스/키보드), 햅틱 (소리는 audio.js)

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const $ = id => document.getElementById(id);

const settings = { haptic: true, sfxVol: .8, musVol: .6, nums: true, shake: true, fx: true, q: 'auto', fps: false, cap: 60 };

// ---------- 쿼터뷰 투영 ----------
// 월드 (x,y)는 바닥 평면 좌표(단위: m). 화면은 45° 회전 + 세로 압축.
const ISO_Y = 0.56;
const view = { W: 0, H: 0, dpr: 1, S: 48, ox: 0, oy: 0, shake: 0, zoom: 1 };
function isoA() { return 0.7071 * view.S; }
function iso(x, y) { const a = isoA(); return [(x - y) * a + view.ox, (x + y) * a * ISO_Y + view.oy]; }
// 바닥 평면에 바로 그릴 수 있는 변환 (원 → 타원, 부채꼴 → 기울어진 부채꼴)
function groundT(ctx) { const a = isoA() * view.dpr; ctx.setTransform(a, a * ISO_Y, -a, a * ISO_Y, view.ox * view.dpr, view.oy * view.dpr); }
function screenT(ctx) { ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); }
// 월드 방향각 → 화면 방향각
function dirToScreen(ang) { const c = Math.cos(ang), s = Math.sin(ang); return Math.atan2((c + s) * ISO_Y, c - s); }
// 화면 벡터(조이스틱) → 월드 단위 방향
function screenToWorld(dx, dy) {
  const u = dx, v = dy / ISO_Y, x = (u + v) / 2, y = (v - u) / 2, m = Math.hypot(x, y) || 1;
  return { x: x / m, y: y / m };
}
function onScreen(x, y, m = 30) { const [sx, sy] = iso(x, y); return sx > -m && sx < view.W + m && sy > -m - 40 && sy < view.H + m; }

// ---------- 입력 ----------
// 버튼 이벤트는 큐에 쌓고 게임 루프에서 처리. 누르고 있는 상태는 held에 기록.
const input = { mx: 0, my: 0, mag: 0, held: {}, q: [], keys: {}, aim: null, joyId: null };
function pushAct(act, down, extra) { input.q.push({ act, down, ...extra }); input.held[act] = down; }

function initInput() {
  const pad = $('pad'), joy = $('joy'), knob = $('knob'), R = 56;
  let ox = 0, oy = 0;
  const home = () => { joy.style.left = ''; joy.style.top = ''; knob.style.transform = ''; joy.classList.remove('on'); };
  pad.addEventListener('pointerdown', e => {
    if (input.joyId !== null) return;
    input.joyId = e.pointerId; pad.setPointerCapture(e.pointerId);
    ox = e.clientX; oy = e.clientY;
    joy.style.left = ox + 'px'; joy.style.top = oy + 'px'; joy.classList.add('on');
    audioInit();
  });
  pad.addEventListener('pointermove', e => {
    if (e.pointerId !== input.joyId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const mag = Math.min(1, m / R);
    if (mag < 0.15) { input.mag = 0; return; }
    const w = screenToWorld(dx, dy); input.mx = w.x; input.my = w.y; input.mag = mag < 0.6 ? 0.55 : 1;
  });
  const end = e => { if (e.pointerId !== input.joyId) return; input.joyId = null; input.mag = 0; home(); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);

  // 액션 버튼
  const aim = $('aim');
  document.querySelectorAll('#btns .b').forEach(b => {
    const act = b.dataset.a; let sx = 0, sy = 0, id = null;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); audioInit();
      id = e.pointerId; b.setPointerCapture(id); sx = e.clientX; sy = e.clientY;
      b.classList.add('dn'); input.aim = null; pushAct(act, true);
    });
    b.addEventListener('pointermove', e => {
      if (e.pointerId !== id || act !== 's1') return;
      const dx = e.clientX - sx, dy = e.clientY - sy, m = Math.hypot(dx, dy);
      if (m > 22) {
        input.aim = screenToWorld(dx, dy);
        aim.style.display = 'block'; aim.style.left = sx + 'px'; aim.style.top = sy + 'px';
        aim.style.width = Math.min(m * 1.6, 170) + 'px'; aim.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      } else { input.aim = null; aim.style.display = 'none'; }
    });
    const up = e => {
      if (e.pointerId !== id) return; id = null; b.classList.remove('dn'); aim.style.display = 'none';
      pushAct(act, false, { aim: input.aim }); input.aim = null;
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });

  // 키보드 (데스크톱 테스트용)
  const KM = { KeyJ: 'atk', KeyK: 'dodge', Space: 'dodge', KeyU: 's1', KeyI: 's2', KeyO: 's3', KeyL: 'ult', KeyH: 'pot' };
  addEventListener('keydown', e => {
    if (e.repeat) return; audioInit();
    if (e.code === 'Escape') { togglePause(); return; }
    input.keys[e.code] = true;
    if (KM[e.code]) { e.preventDefault(); pushAct(KM[e.code], true); }
  });
  addEventListener('keyup', e => {
    input.keys[e.code] = false;
    if (KM[e.code]) pushAct(KM[e.code], false, {});
  });
  addEventListener('blur', () => { input.keys = {}; for (const k in input.held) if (input.held[k]) pushAct(k, false, {}); });
}
// 키보드 이동을 조이스틱과 합침 (화면 기준 WASD)
function moveVec() {
  const k = input.keys; let dx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), dy = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0);
  if (dx || dy) { const w = screenToWorld(dx, dy); return { x: w.x, y: w.y, m: 1 }; }
  return { x: input.mx, y: input.my, m: input.mag };
}

// ---------- 햅틱 ----------
function buzz(p) { if (!settings.haptic || !navigator.vibrate) return; try { navigator.vibrate(p); } catch (e) { } }
