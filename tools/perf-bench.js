// 성능 측정 도구 (게임에 넣지 않음): 게임 페이지 콘솔에서 이 파일을 불러 실행
//   await import('/tools/perf-bench.js').then(m => m.run({ frames: 300 }))
// 픽셀을 읽어 GPU를 기다리면 Chrome이 캔버스를 CPU 방식으로 바꿔 버리므로, 대신 한 단계씩 끄고
// 화면 갱신(rAF)마다 여러 번 그려 초당 몇 번 그리는지(처리량)를 비교해 단계별 비용(GPU 포함)을 구한다.
const W = window;   // 함수는 window에, let·const(G, ctx, input …)는 전역 이름으로 바로 씀
const STAGES = ['drawBackdrop', 'drawGround', 'drawEnemy', 'drawPlayer', 'drawBrazier', 'drawPillar', 'drawProjectiles', 'drawParticles',
  'lightPass', 'drawGhosts', 'drawPlayerXray', 'drawTrail', 'drawEnemyUI', 'drawTexts', 'drawEdgeMarks', 'drawOverlay'];

function flush() { ctx.getImageData(0, 0, 1, 1); }

// 무거운 장면: 3막, 적 여럿 + 엘리트, 봇이 싸우며 스킬·입자를 계속 만듦
export function setupScene({ act = 2, extra = 8, dpr = 2, seed = 12345 } = {}) {
  let sd = seed; Math.random = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  Object.defineProperty(W, 'devicePixelRatio', { get: () => dpr, configurable: true });
  resize();
  G.mode = 'play'; G.run = newRunState(); beginAct(act); startWave(Object.assign({ hpK: 1 }, ACTS[act].waves[5]));   // 손으로 짠 예전 웨이브 6을 그대로 써서 측정 장면을 고정
  G.p.iframe = 1e9;
  const types = Object.keys(ETYPES).filter(t => !ETYPES[t].boss);
  for (let i = 0; i < extra; i++) spawnEnemy(types[i % types.length]);
  for (let i = 0; i < 120; i++) botStep();
}

let botI = 0;
export function botStep(dt = 1 / 60) {
  const p = G.p;
  if (G.mode !== 'play') { if (G.mode === 'perk') document.querySelector('#perkC > *')?.click(); return; }
  const n = nearest(p, 30); input.mx = input.my = input.mag = 0;
  if (n) {
    const d = dist(p, n), a = angTo(p, n);
    if (d > 1.6) { input.mx = Math.cos(a); input.my = Math.sin(a); input.mag = 1; } else if (botI % 9 === 0) { pushAct('atk', true); pushAct('atk', false); }
    if (botI % 97 === 0) pushAct('dodge', true);
    if (botI % 233 === 0) { p.mom = 100; p.cd = [0, 0, 0]; pushAct('s2', true); }
  }
  p.hp = p.maxHp; botI++;
  handleQueue(); input.q.length = 0;
  if (G.hitstop > 0) G.hitstop -= dt; else step(dt);
  // 적이 줄면 다시 채움 (부하 유지)
  const alive = G.en.filter(e => e.st !== 'dead').length;
  if (alive < 8) { const types = Object.keys(ETYPES).filter(t => !ETYPES[t].boss); spawnEnemy(types[botI % types.length]); }
}

// 단계별 시간(ms/프레임) 측정
export function measure(frames = 300) {
  const acc = {}, orig = {};
  for (const s of STAGES) {
    orig[s] = W[s]; acc[s] = 0;
    W[s] = function (...a) { const t = performance.now(); const r = orig[s].apply(this, a); flush(); acc[s] += performance.now() - t; return r; };
  }
  // 읽기 자체의 비용 (빼 주기용)
  let ro = 0; for (let i = 0; i < 50; i++) { const t = performance.now(); flush(); ro += performance.now() - t; } ro /= 50;
  const calls = {}; for (const s of STAGES) calls[s] = 0;
  const cnt = {}; for (const s of STAGES) { const f = W[s]; W[s] = function (...a) { calls[s]++; return f.apply(this, a); }; }
  let tStep = 0, tTotal = 0, tAudio = 0;
  for (let i = 0; i < frames; i++) {
    let t = performance.now(); botStep(); tStep += performance.now() - t;
    t = performance.now(); updateCamera(1 / 60); render(1 / 60); flush(); tTotal += performance.now() - t;
    if (typeof audioTick === 'function') { t = performance.now(); audioTick(); tAudio += performance.now() - t; }
  }
  for (const s of STAGES) W[s] = orig[s];
  const out = {};
  for (const s of STAGES) out[s] = +Math.max(0, acc[s] / frames - ro * calls[s] / frames).toFixed(3);
  out._render_total = +(tTotal / frames).toFixed(2); out._logic = +(tStep / frames).toFixed(2); out._audioTick = +(tAudio / frames).toFixed(3);
  out._readback = +ro.toFixed(3); out._enemies = G.en.filter(e => e.st !== 'dead').length; out._parts = G.parts.length;
  return out;
}

// 렌더만 순수하게(단계별 flush 없이) 평균 시간
export function renderOnly(frames = 200) {
  let t0 = performance.now();
  for (let i = 0; i < frames; i++) { botStep(); }
  const tl = performance.now() - t0;
  t0 = performance.now();
  for (let i = 0; i < frames; i++) { updateCamera(1 / 60); render(1 / 60); }
  flush();
  return { render: +((performance.now() - t0) / frames).toFixed(2), logic: +(tl / frames).toFixed(2) };
}

export async function run(o = {}) { setupScene(o); return measure(o.frames || 300); }

// rAF 한 번에 k번 그리기 → 1회 그리기 평균 시간(ms, GPU 포함)
export let LIVE = false;   // false: 같은 장면을 반복해 그림 (차이만 보이게)
export function setLive(v) { LIVE = v; }
export function throughput(ms = 1500, k = 4) {
  return new Promise(res => {
    let n = 0, t0 = 0;
    const f = t => {
      if (!t0) t0 = t; else n += k;
      for (let i = 0; i < k; i++) { if (LIVE) botStep(); updateCamera(0); render(0); }
      if (t - t0 < ms) requestAnimationFrame(f); else res((t - t0) / n);
    };
    requestAnimationFrame(f);
  });
}
const NOOP = { drawBackdrop() { screenT(ctx); ctx.fillStyle = '#0b090d'; ctx.fillRect(0, 0, view.W, view.H); } };
// 단계별로 꺼 보며 비용 비교. 결과: 각 단계를 끄면 줄어드는 ms (켬/끔을 번갈아 여러 번 재서 중앙값)
const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export async function ablate(stages = STAGES, ms = 600, k = 2, reps = 5) {
  const out = {}, all = [];
  for (const s of stages) {
    const on = [], off = [], o = W[s];
    for (let r = 0; r < reps; r++) {
      on.push(await throughput(ms, k));
      W[s] = NOOP[s] || function () {}; off.push(await throughput(ms, k)); W[s] = o;
    }
    all.push(...on); out[s] = +(med(on) - med(off)).toFixed(2);
  }
  out._all = +med(all).toFixed(2);
  return out;
}

// 해상도 배율별 전체 그리기 시간
export async function byDpr(list = [2, 1.5, 1.25, 1]) {
  const out = {};
  for (const d of list) { Object.defineProperty(W, 'devicePixelRatio', { get: () => d, configurable: true }); resize(); await throughput(300); out[d] = +(await throughput(1500, 4)).toFixed(2); }
  return out;
}
// 메인 스레드(CPU) 시간: 게임 진행, 그리기 명령, 음악 스케줄러
export function cpuTimes(frames = 300) {
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < frames; i++) {
    let t = performance.now(); botStep(); a += performance.now() - t;
    t = performance.now(); updateCamera(1 / 60); render(1 / 60); b += performance.now() - t;
    if (typeof audioTick === 'function') { t = performance.now(); audioTick(); c += performance.now() - t; }
  }
  return { logic: +(a / frames).toFixed(3), renderJS: +(b / frames).toFixed(3), audioTick: +(c / frames).toFixed(3) };
}

// 단계별 CPU 시간(그리기 명령을 만드는 데 드는 메인 스레드 시간, GPU 대기 없음)
export function cpuStages(frames = 300) {
  const acc = {}, orig = {};
  for (const s of STAGES) { orig[s] = W[s]; acc[s] = 0; W[s] = function (...a) { const t = performance.now(); const r = orig[s].apply(this, a); acc[s] += performance.now() - t; return r; }; }
  let tot = 0;
  for (let i = 0; i < frames; i++) { if (LIVE) botStep(); const t = performance.now(); updateCamera(1 / 60); render(1 / 60); tot += performance.now() - t; }
  for (const s of STAGES) W[s] = orig[s];
  const out = { _total: +(tot / frames).toFixed(3) };
  for (const s of STAGES) out[s] = +(acc[s] / frames).toFixed(3);
  return out;
}

// A/B: on()/off() 로 바꿔 가며 번갈아 재고 중앙값 비교 (ms/회, 같은 장면 반복)
export async function ab(on, off, reps = 7, ms = 400, k = 4) {
  const a = [], b = [];
  for (let r = 0; r < reps; r++) { off(); b.push(await throughput(ms, k)); on(); a.push(await throughput(ms, k)); }
  off();
  return { on: +med(a).toFixed(2), off: +med(b).toFixed(2), save: +(med(b) - med(a)).toFixed(2) };
}

// 노이즈 없는 지표: 단계별 그리기 명령 수, 경로 점 수, 채운 면적(기기 픽셀, 대략), 다른 캔버스를 원본으로 그린 횟수
export function opCounts(frames = 60) {
  const P = CanvasRenderingContext2D.prototype, DRAW = ['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText', 'clearRect'],
    PATH = ['moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'quadraticCurveTo', 'bezierCurveTo'], GRAD = ['createLinearGradient', 'createRadialGradient'];
  const saved = {}; let cur = '_other'; const st = {};
  const S = n => st[n] || (st[n] = { draw: 0, path: 0, area: 0, canvasSrc: 0, grad: 0, text: 0, composite: 0 });
  // 화면(캔버스) 안에 들어오는 넓이만 셈 (회전 없는 변환 기준)
  const area = (c, w, h, x = 0, y = 0) => { const m = c.getTransform(), cw = c.canvas.width, ch = c.canvas.height;
    let x0 = m.a * x + m.e, x1 = m.a * (x + w) + m.e, y0 = m.d * y + m.f, y1 = m.d * (y + h) + m.f; if (m.b || m.c) return Math.abs(w * h * (m.a * m.d - m.b * m.c));
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0];
    return Math.max(0, Math.min(cw, x1) - Math.max(0, x0)) * Math.max(0, Math.min(ch, y1) - Math.max(0, y0)); };
  for (const k of [...DRAW, ...PATH, ...GRAD]) {
    saved[k] = P[k];
    P[k] = function (...a) {
      if (this.canvas === cv || this.canvas === (typeof lightCv !== 'undefined' && lightCv) || true) {
        const s = S(cur);
        if (DRAW.includes(k)) { s.draw++; if (k === 'fillText' || k === 'strokeText') s.text++;
          if (this.globalCompositeOperation !== 'source-over') s.composite++;
          if (k === 'fillRect' || k === 'clearRect') s.area += area(this, a[2], a[3], a[0], a[1]);
          if (k === 'drawImage') { const n = a.length, x = n >= 9 ? a[5] : a[1], y = n >= 9 ? a[6] : a[2], w = n >= 9 ? a[7] : n >= 5 ? a[3] : a[0].width, h = n >= 9 ? a[8] : n >= 5 ? a[4] : a[0].height; s.area += area(this, w, h, x, y); if (a[0] instanceof HTMLCanvasElement) s.canvasSrc++; } }
        else if (PATH.includes(k)) s.path++; else s.grad++;
      }
      return saved[k].apply(this, a);
    };
  }
  const orig = {};
  for (const s of STAGES) { orig[s] = W[s]; W[s] = function (...a) { const p = cur; cur = s; try { return orig[s].apply(this, a); } finally { cur = p; } }; }
  for (let i = 0; i < frames; i++) { if (LIVE) botStep(); updateCamera(1 / 60); render(1 / 60); }
  for (const s of STAGES) W[s] = orig[s];
  for (const k in saved) P[k] = saved[k];
  const out = {};
  for (const n in st) { const s = st[n]; out[n] = { draw: +(s.draw / frames).toFixed(1), path: +(s.path / frames).toFixed(1), Mpx: +(s.area / frames / 1e6).toFixed(2), canvasSrc: +(s.canvasSrc / frames).toFixed(1), grad: +(s.grad / frames).toFixed(1), text: +(s.text / frames).toFixed(1), comp: +(s.composite / frames).toFixed(1) }; }
  return out;
}
