// render.js: 캔버스 그리기 (바닥, 텔레그래프, 캐릭터, 이펙트, 화면 경고)

const cv = $('cv');
let ctx = cv.getContext('2d');   // 잔상을 그릴 때 잠깐 다른 캔버스로 바꿔 끼움
const cam = { x: 0, y: 0 };
const FONT = '"Black Han Sans","Noto Sans KR",sans-serif';
const BRAZIERS = [[-ARENA + 1.2, -ARENA + 1.2], [ARENA - 1.2, -ARENA + 1.2], [-ARENA + 1.2, ARENA - 1.2], [ARENA - 1.2, ARENA - 1.2]];
let floorImg = null, floorBase = null, vignette = null, bgLayers = null;
// 막마다 바뀌는 색 테마: 바닥·균열·화로·조명 바탕색·배경
const THEMES = [
  { tile: [33, 38], tint: [4, 0, 8], spec: 'rgba(120,110,120,.18)', crackN: 14, crack: ['rgba(255,90,30,.05)', 'rgba(255,140,60,.22)'], glyph: 'rgba(255,120,60,.10)',
    amb: 'rgb(122,110,142)', ambSlow: 'rgb(108,124,172)', fire: '255,128,48', flame: ['#ff6a2b', '#ffb35a'], edge: '#4a3a3f', cliff: ['#2a2128', '#0b090d'],
    bg: ['#0c0a12', '#120c10', '#2a120c'], haze: '255,90,30', spire: ['#16121b', '#1d1720'], pil: ['#241c24', '#3a3038', '#2e252d', '#433842', '#4b404a'], ash: 'rgba(200,190,180,.35)' },
  { tile: [27, 31], tint: [5, 1, 0], spec: 'rgba(130,95,80,.14)', crackN: 22, crack: ['rgba(255,90,20,.07)', 'rgba(255,150,60,.3)'], glyph: 'rgba(255,110,50,.12)',
    amb: 'rgb(118,102,108)', ambSlow: 'rgb(112,112,160)', fire: '255,96,36', flame: ['#ff4a1b', '#ff9a3a'], edge: '#5a2a22', cliff: ['#2e1612', '#0d0606'],
    bg: ['#140808', '#1e0a08', '#521806'], haze: '255,70,20', spire: ['#1e0f0e', '#281310'], pil: ['#2a1614', '#45241e', '#33191a', '#4f2a24', '#5a3028'], ash: 'rgba(255,150,90,.35)' },
  { tile: [37, 43], tint: [-7, 1, 14], spec: 'rgba(160,180,215,.16)', crackN: 10, crack: ['rgba(120,180,255,.05)', 'rgba(170,210,255,.26)'], glyph: 'rgba(150,200,255,.16)',
    amb: 'rgb(102,118,158)', ambSlow: 'rgb(96,124,184)', fire: '150,200,255', flame: ['#5aa8ff', '#d6ecff'], edge: '#3a4558', cliff: ['#1e2433', '#080a10'],
    bg: ['#0a0e18', '#101626', '#1c2a40'], haze: '120,170,255', spire: ['#131a28', '#1a2232'], pil: ['#1c2230', '#323c50', '#252d3d', '#3a465c', '#46536a'], ash: 'rgba(220,235,255,.4)' },
];
let TH = THEMES[0];
function setTheme(i) { TH = THEMES[i] || THEMES[0]; buildFloor(); bgLayers = null; pillarCache.clear(); }
const ash = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), s: rand(.5, 1.5), v: rand(.01, .04), w: rand(0, 9) }));

// 화질: high=선명(최대 2배), low=1배, auto=2배에서 시작해 느리면 낮춤 (main.js의 autoQuality)
let autoCap = 2;
function dprCap() { return settings.q === 'low' ? 1 : settings.q === 'high' ? 2 : autoCap; }
function resize() {
  view.dpr = Math.min(dprCap(), devicePixelRatio || 1); view.W = innerWidth; view.H = innerHeight;
  cv.width = Math.round(view.W * view.dpr); cv.height = Math.round(view.H * view.dpr);
  view.base = clamp(Math.min(view.W, view.H * 1.6) / 12.5, 34, 64);
  vignette = null; bgLayers = null; pillarCache.clear();
}

// 바닥은 한 번만 그려 두고 매 프레임 바닥 변환으로 찍음
function buildFloor() {
  const PX = 32, N = ARENA * 2, c = document.createElement('canvas'); c.width = c.height = N * PX;
  const g = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const v = rnd(), base = TH.tile[(i + j) % 2], l = base + v * 8;
    g.fillStyle = `rgb(${l + TH.tint[0]},${l + TH.tint[1]},${l + TH.tint[2]})`; g.fillRect(i * PX, j * PX, PX, PX);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * PX, j * PX + PX - 2, PX, 2); g.fillRect(i * PX + PX - 2, j * PX, 2, PX);
    if (v > .86) { g.fillStyle = TH.spec; g.fillRect(i * PX + 4, j * PX + 4, PX - 10, PX - 10); }
  }
  // 불씨가 새어 나오는 균열
  g.lineCap = 'round';
  for (let k = 0; k < TH.crackN; k++) {
    let x = rnd() * N * PX, y = rnd() * N * PX; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (rnd() - .5) * 60; y += (rnd() - .5) * 60; g.lineTo(x, y); }
    g.strokeStyle = TH.crack[0]; g.lineWidth = 6; g.stroke();
    g.strokeStyle = TH.crack[1]; g.lineWidth = 1.2; g.stroke();
  }
  // 중앙 맹세의 문양
  const C = N * PX / 2; g.strokeStyle = TH.glyph; g.lineWidth = 3;
  for (const r of [3.2, 2.6]) { g.beginPath(); g.arc(C, C, r * PX, 0, TAU); g.stroke(); }
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(C + Math.cos(a) * 2.6 * PX, C + Math.sin(a) * 2.6 * PX); g.lineTo(C + Math.cos(a + 2.4) * 2.6 * PX, C + Math.sin(a + 2.4) * 2.6 * PX); g.stroke(); }
  // 가장자리 잔해와 그을린 얼룩
  for (let k = 0; k < 70; k++) {
    const e = rnd() < .5, t = rnd() * N * PX, d = Math.pow(rnd(), 2) * 2.2 * PX, side = rnd() < .5;
    const x = e ? t : (side ? d : N * PX - d), y = e ? (side ? d : N * PX - d) : t;
    g.fillStyle = `rgba(${18 + rnd() * 20},${14 + rnd() * 16},${20 + rnd() * 20},.85)`;
    g.beginPath(); const r = 2 + rnd() * 6; g.moveTo(x + r, y); for (let i = 1; i < 6; i++) { const a = i / 6 * TAU, rr = r * (.6 + rnd() * .5); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill();
  }
  for (let k = 0; k < 10; k++) { const x = rnd() * N * PX, y = rnd() * N * PX, r = 20 + rnd() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(8,5,8,.28)'); gr.addColorStop(1, 'rgba(8,5,8,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  floorBase = c; resetFloor();
}
function resetFloor() {
  if (!floorBase) return;
  const c = document.createElement('canvas'); c.width = floorBase.width; c.height = floorBase.height;
  c.getContext('2d').drawImage(floorBase, 0, 0); floorImg = c;
}
// 전투 흔적을 바닥 이미지에 새김 (매 프레임 비용 없음)
function decal(x, y, kind, r = 1) {
  if (!floorImg) return;
  const PX = 32, g = floorImg.getContext('2d'), cx = (x + ARENA) * PX, cy = (y + ARENA) * PX, R = r * PX;
  g.save();
  if (kind === 'scorch') {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R); gr.addColorStop(0, 'rgba(6,3,4,.7)'); gr.addColorStop(.6, 'rgba(14,8,8,.4)'); gr.addColorStop(1, 'rgba(14,8,8,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    for (let i = 0; i < 10 * r; i++) { const a = rand(0, TAU), d = rand(.1, .8) * R; g.fillStyle = `rgba(255,${rand(80, 150) | 0},40,${rand(.15, .35)})`; g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2, 2); }
  } else if (kind === 'crack') {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0, n = 5 + (r * 2 | 0); i < n; i++) {
      let a = i / n * TAU + rand(-.3, .3), x0 = cx, y0 = cy; g.beginPath(); g.moveTo(x0, y0);
      const L = R * rand(.6, 1), segs = 4;
      for (let s2 = 1; s2 <= segs; s2++) { a += rand(-.5, .5); x0 += Math.cos(a) * L / segs; y0 += Math.sin(a) * L / segs; g.lineTo(x0, y0); }
      g.strokeStyle = 'rgba(4,2,4,.6)'; g.lineWidth = 2.4; g.stroke();
      g.strokeStyle = 'rgba(255,120,50,.28)'; g.lineWidth = 1; g.stroke();
    }
  } else if (kind === 'ash') {
    for (let i = 0; i < 9; i++) { const a = rand(0, TAU), d = rand(0, .7) * R, rr = rand(.15, .4) * R; g.fillStyle = `rgba(${rand(120, 160) | 0},${rand(110, 140) | 0},${rand(115, 150) | 0},.13)`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, TAU); g.fill(); }
    for (let i = 0; i < 5; i++) { const a = rand(0, TAU), d = rand(.2, 1) * R; g.fillStyle = 'rgba(220,210,190,.35)'; g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rand(2, 5), 2); }
  }
  g.restore();
}

function updateCamera(rdt) {
  const p = G.p; if (!p) return;
  const k = 1 - Math.exp(-7 * rdt);
  cam.x = lerp(cam.x, p.x, k); cam.y = lerp(cam.y, p.y, k);
  const boss = G.en.some(e => e.T.elite && e.st !== 'dead');
  view.zoom = lerp(view.zoom, boss ? .86 : 1, 1 - Math.exp(-2 * rdt));
  view.S = view.base * view.zoom;
  const a = isoA();
  view.shake = Math.max(0, view.shake - rdt * 30);
  const sh = view.shake;
  view.ox = view.W / 2 - (cam.x - cam.y) * a + rand(-sh, sh);
  view.oy = view.H * .44 - (cam.x + cam.y) * a * ISO_Y + rand(-sh, sh);   // 손가락에 가리지 않게 캐릭터를 약간 위로
}

// ---------- 바닥 평면 요소 ----------
function sector(r0, r1, a0, a1) {
  ctx.beginPath();
  if (a1 - a0 >= TAU - .01) { ctx.arc(0, 0, r1, 0, TAU); if (r0 > 0) { ctx.moveTo(r0, 0); ctx.arc(0, 0, r0, 0, TAU, true); } return; }
  ctx.arc(0, 0, r1, a0, a1); ctx.arc(0, 0, r0, a1, a0, true); ctx.closePath();
}
function drawGround() {
  groundT(ctx);
  ctx.drawImage(floorImg, -ARENA, -ARENA, ARENA * 2, ARENA * 2);
  ctx.strokeStyle = TH.edge; ctx.lineWidth = .35; ctx.strokeRect(-ARENA - .17, -ARENA - .17, ARENA * 2 + .34, ARENA * 2 + .34);
  // 앞쪽 낭떠러지 면
  screenT(ctx);
  const L = iso(-ARENA - .35, ARENA + .35), B = iso(ARENA + .35, ARENA + .35), R = iso(ARENA + .35, -ARENA - .35), h = view.S * 1.2;
  const gr = ctx.createLinearGradient(0, B[1], 0, B[1] + h); gr.addColorStop(0, TH.cliff[0]); gr.addColorStop(1, TH.cliff[1]);
  ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(L[0], L[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(R[0], R[1]); ctx.lineTo(R[0], R[1] + h); ctx.lineTo(B[0], B[1] + h); ctx.lineTo(L[0], L[1] + h); ctx.fill();

  groundT(ctx);
  // 화로 빛 (조명 효과를 끄면 바닥에만 간단히)
  ctx.globalCompositeOperation = 'lighter';
  if (!settings.fx) for (const [x, y] of BRAZIERS) {
    const f = 2.6 + Math.sin(G.t * 9 + x) * .15, g = ctx.createRadialGradient(x, y, 0, x, y, f);
    g.addColorStop(0, `rgba(${TH.fire},.35)`); g.addColorStop(1, `rgba(${TH.fire},0)`); ctx.fillStyle = g; ctx.fillRect(x - f, y - f, f * 2, f * 2);
  }
  // 낙인 지대
  for (const z of G.zones) {
    const al = Math.min(1, (z.dur - z.t) / .6), g = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r);
    const tr = z.kind === 'trail' || z.kind === 'vortex';
    g.addColorStop(0, `rgba(255,100,40,${(tr ? .3 : .35) * al})`); g.addColorStop(.7, tr ? `rgba(255,70,20,${.18 * al})` : `rgba(170,70,255,${.25 * al})`); g.addColorStop(1, 'rgba(170,70,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
    if (z.kind === 'trail') continue;
    ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(G.t * (z.kind === 'vortex' ? -9 : .8)); ctx.strokeStyle = `rgba(255,180,90,${.6 * al})`; ctx.lineWidth = .07; ctx.setLineDash([.4, .25]);
    ctx.beginPath(); ctx.arc(0, 0, z.r * .82, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';

  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  const shadow = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
  for (const e of G.en) if (e.st !== 'dead' && !e.under) shadow(e.x, e.y, e.T.r * 1.15 * (1 - (e.z || 0) * .4));
  for (const e of G.en) if (e.under) drawBurrow(e);
  for (const e of G.en) {
    if (e.type === 'kail' && e.st !== 'dead' && e.st !== 'downed') {   // 맹세의 두 증인: 둘 사이의 사슬 같은 빛줄기
      const q = twinOf(e);
      if (q && q.st !== 'downed') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,214,140,${.28 + Math.sin(G.t * 4) * .08})`; ctx.lineWidth = .09;
        ctx.setLineDash([.28, .16]); ctx.lineDashOffset = -G.t * 1.5; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
      }
    }
    if (e.guard && e.st !== 'broken' && e.st !== 'dead') {   // 방패를 든 세라: 앞쪽이 막힘
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.face); ctx.strokeStyle = 'rgba(200,160,70,.7)'; ctx.lineWidth = .12;
      ctx.beginPath(); ctx.arc(0, 0, e.T.r + .35, -1.1, 1.1); ctx.stroke(); ctx.restore();
    }
  }
  if (G.p.st !== 'dead') shadow(G.p.x, G.p.y, .45 * (1 - (G.p.z || 0) * .25));
  for (const b of G.proj) {
    shadow(b.x, b.y, b.kind === 'blade' ? .22 : .12);
    if (!(b.hold > 0) || b.hold > .55) continue;   // 맹세의 검: 다음에 날아올 칼의 길을 노란 띠로 미리 보여 줌
    const f = 1 - b.hold / .55, L = Math.min(9, Math.hypot(G.p.x - b.x, G.p.y - b.y) + 1.5);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillStyle = `rgba(255,210,63,${.08 + f * .14})`; ctx.fillRect(.5, -.22, L, .44);
    ctx.fillStyle = `rgba(255,210,63,${.2 + f * .3})`; ctx.fillRect(.5, -.22, L * f, .44); ctx.restore();
  }

  // 적 공격 텔레그래프: 바깥 윤곽 → 안쪽이 채워지면 발동. 노랑=패링 가능, 빨강(점선)=패링 불가, 보라=주문 시전
  for (const e of G.en) {
    if (e.st !== 'wind') continue;
    const A = e.atk, f = clamp(e.t / A.wind, 0, 1), col = A.par ? '255,210,63' : '255,59,74';
    if (A.k === 'burrow' || A.k === 'shell' || A.k === 'ward' || A.k === 'hop' || A.k === 'blades') continue;   // 파고들기·껍질·무적: 바닥 표시 없음 (몸짓으로 보여 줌)
    if (A.k === 'mark' || A.k === 'blink' || A.k === 'summon' || A.k === 'cage' || A.k === 'rain' || A.k === 'link' || BOMB_K[A.k]) {
      ctx.strokeStyle = `rgba(190,110,255,${.4 + f * .5})`; ctx.lineWidth = .08; ctx.setLineDash([.25, .15]);
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(G.t * 3); ctx.beginPath(); ctx.arc(0, 0, .7 + f * .6, 0, TAU); ctx.stroke(); ctx.restore(); ctx.setLineDash([]);
      continue;
    }
    ctx.save();
    if (A.k === 'leap') ctx.translate(e.tx, e.ty); else ctx.translate(e.x, e.y);
    ctx.rotate(e.face + (A.k === 'tail' ? Math.PI : 0));   // 꼬리 휩쓸기는 등 뒤
    ctx.lineWidth = .09; ctx.setLineDash(A.par ? [] : [.3, .18]);
    if (A.k === 'line' || A.k === 'chain' || A.k === 'assist') {
      const w = A.proj || A.k === 'chain' ? .5 : 1.4, L = A.k === 'assist' ? assistLen(e) + .4 : A.proj ? A.r : A.r + .4;
      ctx.fillStyle = `rgba(${col},.10)`; ctx.fillRect(.4, -w / 2, L, w);
      ctx.fillStyle = `rgba(${col},.35)`; ctx.fillRect(.4, -w / 2, L * f, w);
      ctx.strokeStyle = `rgba(${col},.7)`; ctx.strokeRect(.4, -w / 2, L, w);
    } else if (A.k === 'snipe') {   // 저격: 가늘고 긴 조준선, 다 차면 발사
      ctx.fillStyle = `rgba(${col},${.06 + f * .2})`; ctx.fillRect(.6, -.09, A.r, .18);
      ctx.fillStyle = `rgba(${col},${.3 + f * .5})`; ctx.fillRect(.6, -.04, A.r * f, .08);
      ctx.strokeStyle = `rgba(${col},.6)`; ctx.lineWidth = .04; ctx.strokeRect(.6, -.09, A.r, .18);
    } else if (A.k === 'volley' || A.k === 'net') {
      const sp = (A.spread || 0) * Math.PI / 180, n = A.n || 1, wd = A.k === 'net' ? .5 : .18;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(n > 1 ? (i / (n - 1) - .5) * sp : 0);
        ctx.fillStyle = `rgba(${col},${.08 + f * .25})`; ctx.fillRect(.6, -wd, 7 * f, wd * 2);
        ctx.strokeStyle = `rgba(${col},.55)`; ctx.strokeRect(.6, -wd, 7, wd * 2); ctx.restore();
      }
    } else if (A.k === 'fissure' || A.k === 'cross') {   // 균열·십자 불길: 갈래마다 길쭉한 띠 (빨강 점선)
      const rays = A.k === 'cross' ? [0, 1, 2, 3].map(k => k * Math.PI / 2) : Array.from({ length: A.fan }, (_, k) => A.fan > 1 ? (k / (A.fan - 1) - .5) * .9 : 0);
      const w = A.k === 'cross' ? 1.1 : 1.6, L = A.r;
      for (const r of rays) {
        ctx.save(); ctx.rotate(r);
        ctx.fillStyle = `rgba(${col},.10)`; ctx.fillRect(.5, -w / 2, L, w);
        ctx.fillStyle = `rgba(${col},.32)`; ctx.fillRect(.5, -w / 2, L * f, w);
        ctx.strokeStyle = `rgba(${col},.7)`; ctx.strokeRect(.5, -w / 2, L, w); ctx.restore();
      }
    } else if (A.k === 'toll') {   // 종 울림: 점점 빨라지는 고리 + 깨진 종이면 틈 방향을 비워 둠
      const g = A.gap * Math.PI / 180, ga = (e.gapA || 0) - e.face;
      ctx.strokeStyle = `rgba(${col},${.45 + f * .45})`; ctx.lineWidth = .14;
      for (let i = 0; i < 3; i++) { const r = .9 + ((f * (1 + f * 2) + i / 3) % 1) * 3.4; ctx.beginPath(); if (g) ctx.arc(0, 0, r, ga + g / 2, ga - g / 2 + TAU); else ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
      if (g) { ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,240,200,.75)'; ctx.lineWidth = .07; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(Math.cos(ga + s * g / 2) * .9, Math.sin(ga + s * g / 2) * .9); ctx.lineTo(Math.cos(ga + s * g / 2) * 4.5, Math.sin(ga + s * g / 2) * 4.5); ctx.stroke(); } }
    } else if (A.k === 'shove') {   // 밀치기: 빨간 원 + 바깥으로 향한 화살촉 (밀려나는 방향)
      const R = A.r + .2;
      sector(0, R, -Math.PI, Math.PI); ctx.fillStyle = `rgba(${col},.12)`; ctx.fill(); ctx.strokeStyle = `rgba(${col},.85)`; ctx.stroke();
      sector(0, R * f, -Math.PI, Math.PI); ctx.fillStyle = `rgba(${col},${.25 + f * .25})`; ctx.fill();
      ctx.setLineDash([]); ctx.strokeStyle = `rgba(255,170,120,${.45 + f * .5})`; ctx.lineWidth = .1;
      for (let i = 0; i < 8; i++) {
        const b = i / 8 * TAU, r = R * (.45 + ((G.t * 1.6 + i * .5) % 1) * .45), c = Math.cos(b), sn = Math.sin(b), w = .28;
        ctx.beginPath(); ctx.moveTo(c * r - sn * w - c * w, sn * r + c * w - sn * w); ctx.lineTo(c * (r + w), sn * (r + w)); ctx.lineTo(c * r + sn * w - c * w, sn * r - c * w - sn * w); ctx.stroke();
      }
    } else if (A.k === 'ring' || A.k === 'vent' || A.k === 'spears') {
      ctx.strokeStyle = `rgba(${col},${.5 + f * .4})`; ctx.lineWidth = .12;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(0, 0, .8 + ((f + i * .5) % 1) * 2.6, 0, TAU); ctx.stroke(); }
    } else {
      const R = A.r + .2, h = A.arc && A.k !== 'circle' && A.k !== 'leap' ? A.arc / 2 * Math.PI / 180 : Math.PI;
      sector(0, R, -h, h); ctx.fillStyle = `rgba(${col},.12)`; ctx.fill(); ctx.strokeStyle = `rgba(${col},.85)`; ctx.stroke();
      sector(0, R * f, -h, h); ctx.fillStyle = `rgba(${col},${.25 + f * .25})`; ctx.fill();
    }
    ctx.setLineDash([]); ctx.restore();
  }
  // 바닥 위험 표식 (항상 빨강 점선 = 피해야 함)
  for (const h of G.hz) {
    if (h.kind === 'burn') {   // 오래 남는 불 장판: 일렁이는 불꽃 바닥, 사라지기 직전 흐려짐
      const al = Math.min(1, h.t / .25, (h.life - h.t) / .6), fl = .85 + Math.sin(G.t * 11 + h.seed) * .15;
      ctx.save(); ctx.translate(h.x, h.y); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, h.r * 1.1);
      g.addColorStop(0, `rgba(255,150,60,${.5 * al * fl})`); g.addColorStop(.6, `rgba(255,80,30,${.3 * al})`); g.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, h.r * 1.1, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(255,120,50,${.55 * al})`; ctx.lineWidth = .06; ctx.setLineDash([.2, .16]); ctx.rotate(G.t * .6 + h.seed);
      ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'source-over'; ctx.restore();
      if (Math.random() < .35 * al) G.parts.push({ x: h.x + rand(-h.r, h.r) * .7, y: h.y + rand(-h.r, h.r) * .7, z: 0, vx: 0, vy: 0, vz: rand(1.5, 3), life: 0, max: rand(.4, .8), col: Math.random() < .5 ? '#ffb35a' : '#ff5a2a', size: rand(2, 3.5) });
      continue;
    }
    if (h.kind === 'wave') {   // 퍼지는 종소리 고리: 두꺼운 띠, 틈은 비움
      if (h.t < 0) continue;
      const a = clamp(1 - (h.r - 9) / 6, 0, 1) * (h.grp && h.grp.hit ? .3 : 1), g = h.gap;   // 이미 한 번 맞았으면 남은 고리는 흐리게 (통과)
      ctx.save(); ctx.translate(h.x, h.y);
      const arc = () => { ctx.beginPath(); if (g) ctx.arc(0, 0, h.r, h.gapA + g / 2, h.gapA - g / 2 + TAU); else ctx.arc(0, 0, h.r, 0, TAU); };
      ctx.strokeStyle = `rgba(255,59,74,${.22 * a})`; ctx.lineWidth = .9; arc(); ctx.stroke();
      ctx.strokeStyle = `rgba(255,217,160,${.85 * a})`; ctx.lineWidth = .14; arc(); ctx.stroke();
      ctx.restore(); continue;
    }
    if (h.kind === 'bomb' && !h.done) {   // 시한폭탄: 떨어질 자리는 처음부터 보이고, 떨어진 뒤 심지가 타는 만큼 차오름. 되받아친 폭탄은 노랑
      const f = clamp((h.t - h.fly) / (h.wind - h.fly), 0, 1), c = h.kicked ? '255,210,63' : '255,59,74';
      ctx.save(); ctx.translate(h.x, h.y);
      ctx.fillStyle = `rgba(${c},${h.landed ? .12 : .06})`; ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.fill();
      if (h.landed) { ctx.fillStyle = `rgba(${c},${.15 + f * .35})`; ctx.beginPath(); ctx.arc(0, 0, h.r * f, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = `rgba(${c},${h.landed ? .9 : .45})`; ctx.lineWidth = h.big ? .12 : .08; ctx.setLineDash([.3, .18]); ctx.rotate(G.t * (h.big ? 1.2 : .5));
      ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore(); continue;
    }
    if (h.t < h.show) continue;   // 늦게 드러나는 표식 (십자 불길의 다음 갈래)
    const tint = hex2rgb(HZ_COL[h.kind]);
    ctx.save(); ctx.translate(h.x, h.y);
    if (h.done) {
      const k = (h.t - h.wind) / .35; ctx.globalAlpha = 1 - k; ctx.fillStyle = `rgba(${tint},.45)`; ctx.beginPath(); ctx.arc(0, 0, h.r * (1 + k * .3), 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.restore(); continue;
    }
    const f = clamp((h.t - h.show) / (h.wind - h.show), 0, 1);
    if (h.arc && h.arc < 360) {   // 부채꼴 메아리: 친 자리 모양 그대로
      const hh = h.arc / 2 * Math.PI / 180; ctx.rotate(h.face);
      sector(0, h.r + .2, -hh, hh); ctx.fillStyle = `rgba(${tint},.12)`; ctx.fill(); ctx.setLineDash([.3, .18]); ctx.strokeStyle = 'rgba(255,59,74,.85)'; ctx.lineWidth = .08; ctx.stroke(); ctx.setLineDash([]);
      sector(0, (h.r + .2) * f, -hh, hh); ctx.fillStyle = `rgba(255,59,74,${.15 + f * .3})`; ctx.fill();
      ctx.restore(); continue;
    }
    ctx.fillStyle = `rgba(${tint},.12)`; ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,59,74,${.15 + f * .3})`; ctx.beginPath(); ctx.arc(0, 0, h.r * f, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,59,74,.85)'; ctx.lineWidth = .08; ctx.setLineDash([.3, .18]); ctx.rotate(G.t * (h.kind === 'curse' ? 1.5 : .4));
    ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (h.kind === 'echo') { ctx.strokeStyle = `rgba(${tint},.55)`; ctx.lineWidth = .05; for (const k of [.45, .7]) { ctx.beginPath(); ctx.arc(0, 0, h.r * k, 0, TAU); ctx.stroke(); } }
    if (h.kind === 'curse') { ctx.strokeStyle = `rgba(${tint},.6)`; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * h.r * .8, Math.sin(a) * h.r * .8); ctx.lineTo(Math.cos(a + 2.1) * h.r * .8, Math.sin(a + 2.1) * h.r * .8); ctx.stroke(); } }
    ctx.restore();
  }
  // 플레이어 공격 궤적
  for (const f of G.fx) {
    if (f.k === 'slash') {
      // 바깥 선이 정확히 타격 사거리. 앞 35% 동안 휘두르는 방향으로 펼쳐지고 나머지는 사라짐
      const k = f.t / f.dur, full = f.arc >= 360, h = full ? Math.PI : f.arc / 2 * Math.PI / 180, sw = Math.min(1, k / .35), fade = 1 - Math.max(0, (k - .35) / .65);
      const a0 = -h, a1 = -h + 2 * h * sw;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
      sector(f.r * .6, f.r, a0, a1); ctx.fillStyle = f.col; ctx.globalAlpha = fade * (f.heavy ? .42 : .3); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, f.r, a0, a1); ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = f.heavy ? .11 : .08; ctx.globalAlpha = fade * .9; ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    } else if (f.k === 'dashline') {
      const k = f.t / f.dur; ctx.strokeStyle = f.col; ctx.globalAlpha = (1 - k) * .7; ctx.lineWidth = .5 * (1 - k * .5); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    } else if (f.k === 'chain') {   // 카일의 사슬: 뻗었다 감겨 돌아옴
      const k = f.t / f.dur, ext = k < .4 ? k / .4 : 1 - (k - .4) / .6, x1 = lerp(f.x0, f.x1, ext), y1 = lerp(f.y0, f.y1, ext);
      ctx.strokeStyle = '#9aa0ae'; ctx.lineWidth = .1; ctx.setLineDash([.14, .07]); ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#c8ccd6'; ctx.beginPath(); ctx.arc(x1, y1, .16, 0, TAU); ctx.fill();
    } else if (f.k === 'flame') {   // 화로 숨결: 앞으로 뻗어 나가는 불길
      const k = f.t / f.dur, h = f.arc / 2 * Math.PI / 180, R = f.r * Math.min(1, k / .2), al = 1 - Math.max(0, (k - .4) / .6);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, .3, 0, 0, Math.max(.4, R));
      g.addColorStop(0, `rgba(255,230,170,${.8 * al})`); g.addColorStop(.45, `rgba(255,140,50,${.6 * al})`); g.addColorStop(1, 'rgba(255,60,20,0)');
      for (let i = 0; i < 3; i++) { const w = Math.sin(G.t * 30 + i * 2) * .06; sector(0, R * (1 - i * .12), -h * (1 - i * .25) + w, h * (1 - i * .25) + w); ctx.fillStyle = g; ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over'; ctx.restore();
      if (k < .6) for (let i = 0; i < 3; i++) { const d = rand(.6, R), b = f.a + rand(-h, h); G.parts.push({ x: f.x + Math.cos(b) * d, y: f.y + Math.sin(b) * d, z: rand(.2, .8), vx: Math.cos(f.a) * 3, vy: Math.sin(f.a) * 3, vz: rand(1, 3), life: 0, max: rand(.25, .5), col: Math.random() < .5 ? '#ffd27a' : '#ff6a2a', size: rand(2.5, 4.5) }); }
    } else if (f.k === 'ring') {
      const k = f.t / f.dur; ctx.strokeStyle = f.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = .14;
      ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, k), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // 차지 링
  const p = G.p;
  if (p.st === 'charge' && !wepOf(p).heavy) drawChargeAim(p);
  else if (p.st === 'charge') {
    // 지금 놓으면 맞는 범위(1단계 부채꼴, 2단계 원). 1단계 전에는 다음 단계 범위를 흐린 점선으로
    const lv = p.chargeLv, H = HEAVY[Math.max(1, lv)], full = H.arc >= 360, h = full ? Math.PI : H.arc / 2 * Math.PI / 180;
    const col = lv === 2 ? '255,210,63' : '255,138,74', pulse = .85 + Math.sin(G.t * 14) * .15;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.face);
    sector(0, H.r, -h, h); if (lv) { ctx.fillStyle = `rgba(${col},${.13 * pulse})`; ctx.fill(); }
    ctx.lineWidth = lv ? .09 : .06; ctx.strokeStyle = lv ? `rgba(${col},${.85 * pulse})` : 'rgba(235,225,205,.55)';
    if (!lv) ctx.setLineDash([.3, .25]); ctx.stroke(); ctx.setLineDash([]);
    if (lv === 1) {   // 2단계(원) 범위를 흐린 점선으로 예고
      ctx.beginPath(); ctx.arc(0, 0, HEAVY[2].r, 0, TAU); ctx.strokeStyle = 'rgba(255,210,63,.25)'; ctx.lineWidth = .05; ctx.setLineDash([.3, .25]); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    // 단계 타이머: 발밑 작은 고리
    const pr = clamp(p.holdT / chargeK(), 0, 1);
    ctx.lineWidth = .1; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.arc(p.x, p.y, .7, 0, TAU); ctx.stroke();
    ctx.strokeStyle = lv === 2 ? '#ffd23f' : lv === 1 ? '#ff8a4a' : '#d0c4b0';
    ctx.beginPath(); ctx.arc(p.x, p.y, .7, -Math.PI / 2, -Math.PI / 2 + pr * TAU); ctx.stroke();
  }
  if (p.st === 'skill' && p.skill.k === 'leap' && !p.skill.done) {   // 해머가 떨어질 자리
    const S = p.skill, R = wepOf(p).leap[S.lv].r; ctx.strokeStyle = 'rgba(255,210,63,.8)'; ctx.lineWidth = .08; ctx.beginPath(); ctx.arc(S.x1, S.y1, R, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,210,63,.14)'; ctx.beginPath(); ctx.arc(S.x1, S.y1, R * Math.min(1, p.t / S.dur), 0, TAU); ctx.fill();
  }
  if (p.st === 'skill' && p.skill.k === 'stance') {
    ctx.strokeStyle = `rgba(255,210,63,${.5 + Math.sin(G.t * 30) * .3})`; ctx.lineWidth = .1; ctx.beginPath(); ctx.arc(p.x, p.y, 1.1, 0, TAU); ctx.stroke();
  }
}

// 해머·쌍검 차지: 떨어질 자리(원) 또는 꿰뚫을 길(띠). 1단계 전에는 1단계 범위를 흐린 점선으로
function drawChargeAim(p) {
  const W = wepOf(p), lv = p.chargeLv, n = Math.max(1, lv), col = lv === 2 ? '255,210,63' : '255,138,74', pulse = .85 + Math.sin(G.t * 14) * .15;
  ctx.save(); ctx.lineWidth = lv ? .09 : .06; ctx.strokeStyle = lv ? `rgba(${col},${.85 * pulse})` : 'rgba(235,225,205,.55)'; ctx.fillStyle = `rgba(${col},${.13 * pulse})`; if (!lv) ctx.setLineDash([.3, .25]);
  if (W.leap) {
    const L = leapSpot(n), r = W.leap[n].r;
    ctx.beginPath(); ctx.arc(L.x, L.y, r, 0, TAU); if (lv) ctx.fill(); ctx.stroke();
    ctx.setLineDash([.25, .2]); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(L.x, L.y); ctx.stroke();
  } else {
    const t = nearest(p, W.aim, e => Math.abs(angDiff(p.face, angTo(p, e))) < .3), { a, len } = pierceAim(t), w = W.pr.w;
    ctx.translate(p.x, p.y); ctx.rotate(a); ctx.beginPath(); ctx.rect(0, -w, len, w * 2); if (lv) ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); for (let i = 0; i < n; i++) { const x = len - .5 - i * .55; ctx.moveTo(x - .4, -.5); ctx.lineTo(x, 0); ctx.lineTo(x - .4, .5); } ctx.stroke();   // 화살표 수 = 돌진 횟수
  }
  ctx.restore();
  const pr = clamp(p.holdT / chargeK(), 0, 1);
  ctx.lineWidth = .1; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.arc(p.x, p.y, .7, 0, TAU); ctx.stroke();
  ctx.strokeStyle = lv === 2 ? '#ffd23f' : lv === 1 ? '#ff8a4a' : '#d0c4b0'; ctx.beginPath(); ctx.arc(p.x, p.y, .7, -Math.PI / 2, -Math.PI / 2 + pr * TAU); ctx.stroke();
}

// ---------- 캐릭터 ----------
const fl = (o, c) => (o.flash > 0 ? '#fff' : c);
function poly(pts, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); }
function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function blade(len, w, c, edge, glow) {
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 14; }
  poly([4, -w / 2, len, -w * .2, len + 6, 0, len, w * .2, 4, w / 2], c); ctx.shadowBlur = 0;
  ctx.fillStyle = edge; ctx.fillRect(6, -.8, len - 4, 1.6);
  ctx.fillStyle = '#3a2a22'; ctx.fillRect(-8, -2, 12, 4); ctx.fillStyle = '#8a7350'; ctx.fillRect(2, -6, 3, 12);
}

function playerSword(p, sf) {
  const as = spd();
  const side = Math.cos(sf) >= 0 ? 1 : -1;
  if (p.st === 'atk' || p.st === 'heavy') {
    const H = p.hit, t = p.t * as, s = clamp((t - H.st * .6) / (H.ac + H.st * .4 + .04), 0, 1);
    if (H.arc >= 360) return sf + s * TAU * side;
    if (H.arc < 90) return sf;
    const h = Math.min(H.arc, 150) / 2 * Math.PI / 180 * side * (p.combo % 2 ? -1 : 1);
    return sf - h + 2 * h * s;
  }
  if (p.st === 'charge') return sf + Math.PI * .8 * side;
  if (p.st === 'skill') {
    const S = p.skill;
    if (S.k === 'whirl') return p.t * 22 * side;
    if (S.k === 'ult') return p.t < .5 ? -Math.PI / 2 - side * .3 : sf + .4 * side;
    if (S.k === 'stance') return sf - side * 1.1;
    return sf;
  }
  if (p.st === 'exec') return p.t < .38 ? -Math.PI / 2 : sf + .5 * side;
  if (p.st === 'parry') return sf - side * 1.3;
  if (p.st === 'riposte') { const k = clamp(p.t / .1, 0, 1); return sf - side * 1.3 + side * 2.6 * k; }
  return -Math.PI / 2 - side * .7;
}
// ---------- 플레이어 스프라이트: tools/sprite-gen.html이 3D 모델을 8방향으로 구운 시트 ----------
// 무기마다 시트가 따로 있음. 그림은 처음 필요할 때(또는 무기 선택 화면에서) 불러옴
const PSETS = {
  great: typeof PLAYER_SPRITE !== 'undefined' ? PLAYER_SPRITE : null,
  hammer: typeof PLAYER_HAMMER !== 'undefined' ? PLAYER_HAMMER : null,
  twin: typeof PLAYER_TWIN !== 'undefined' ? PLAYER_TWIN : null,
};
const psImgs = {}, psOk = {};
function psLoad(w) { if (PSETS[w] && !psImgs[w]) psImgs[w] = PSETS[w].sheets.map(n => { const i = new Image(); i.src = 'assets/' + n; return i; }); return psImgs[w]; }
const psReady = w => psOk[w] || (psOk[w] = !!psLoad(w) && psImgs[w].every(i => i.complete && i.naturalWidth > 0));
psLoad('great');
const smashF = (s, r) => s <= 0 ? 0 : s < .18 ? 1 : s < .4 ? 2 : 3 + r;   // 해머 3타: 판정 순간(s 약 .42)에 망치가 땅에 닿아 있게
// 상태 → 동작 이름, 프레임(소수), 바라보는 월드 각도
function pFrame(p) {
  let a = 'idle', f = 0, face = p.face;
  const swing = H => { const t = p.t * spd(); return [(t - H.st * .6) / (H.ac + H.st * .4 + .04), clamp((t - H.st - H.ac) / H.rc, 0, 1)]; };
  const spin = (s, r) => { a = 'spin'; if (s <= 0) f = 0; else if (s < 1) { f = 1; face -= s * TAU; } else f = 1 + r; };
  const plunge = (t, up) => { a = 'plunge'; f = t < up ? t / up * 2 : 2 + clamp((t - up) / .12, 0, 2); };
  switch (p.st) {
    case 'idle':
      if (moveVec().m > 0) { a = 'run'; f = p.walk * 2.2 / TAU * 6; } else f = G.t / 1.6 * 4;
      break;
    case 'atk': case 'heavy': {
      const H = p.hit, [s, r] = swing(H);
      if (H.arc >= 360) spin(s, r);
      else if (H.arc < 90) { a = H.an || 'thrust'; f = H.an ? smashF(s, r) : s <= 0 ? 0 : s < 1 ? 1 + s : 3 + r; }
      else { a = p.st === 'heavy' ? 'heavy' : p.combo % 2 ? 'slashB' : 'slashA'; f = s <= 0 ? 0 : s < 1 ? 1 + s * 4 : 5; }
      break;
    }
    case 'charge': a = 'heavy'; break;
    case 'dodge': a = 'roll'; f = clamp(p.t / .4, 0, .99) * 5; face = Math.atan2(p.ddy, p.ddx); break;
    case 'parry': a = 'parry'; break;
    case 'riposte': a = 'slashA'; f = p.t < .1 ? 1 + p.t / .1 * 4 : 5; break;   // 패링 성공: 빠르게 되받아 벰
    case 'hurt': a = 'hurt'; break;
    case 'exec': plunge(p.t, .38); break;
    case 'dead': a = 'dead'; f = Math.min(3, p.t / .15); break;
    case 'skill': {
      const S = p.skill;
      if (S.k === 'dash') { a = 'thrust'; f = p.t < S.dur ? 2 : 3 + clamp((p.t - S.dur) / S.rec, 0, 1); }
      else if (S.k === 'whirl') { if (p.t < S.dur) { a = 'spin'; f = 1; face -= p.t * wepOf(p).whirl.rot; } }
      else if (S.k === 'stance') a = 'guard';
      else if (S.k === 'counter' || S.k === 'shadow') { a = 'slashB'; f = clamp(p.t / .22, 0, 1) * 5; }
      else if (S.k === 'throw') { a = 'slashA'; f = clamp(p.t / .2, 0, 1) * 5; }
      else if (S.k === 'ult') plunge(p.t, .5);
      else if (S.k === 'leap') { a = 'leap'; const k = p.t / S.dur; f = k < 1 ? (k < .22 ? 0 : k < .58 ? 1 : k < .9 ? 2 : 3) : 3 + clamp((p.t - S.dur) / .12, 0, 1); }
      else if (S.k === 'pierce') { a = 'pierce'; const u = (p.t - S.t0) / S.dd; f = u < .3 ? 0 : u < 1.05 ? 1 : 2; }
      else if (S.k === 'flurry') { if (!S.i) a = 'heavy'; else if (S.dur < 9) { a = 'spin'; f = 2; } else { a = S.i % 2 ? 'slashA' : 'slashB'; f = clamp((p.t - S.last) / .12, 0, 1) * 5; } }
      break;
    }
  }
  return { a, f, face };
}
// 동작·프레임·방향 → 시트의 한 칸 [시트, x, y, w, h, 기준점 x, y, 칼 밑동 x, y, 칼끝 x, y]
function psCell(PS, A, fi, d) {
  fi = A.loop ? ((fi % A.n) + A.n) % A.n : clamp(fi, 0, A.n - 1);
  return PS.frames[A.f + fi * PS.dirs + (((d % PS.dirs) + PS.dirs) % PS.dirs)];
}
let tintCv = null;
function drawPlayer(p, at) {
  const wk = WEAPONS[p.wep] ? p.wep : 'great', PS = PSETS[wk];
  if (!psReady(wk)) return drawPlayerShape(p, at);
  const [sx, sy] = at || iso(p.x, p.y), sc = view.S / PS.R, k = view.S / 48;
  const { a, f, face } = pFrame(p), A = PS.anims[a], dfl = face / (TAU / PS.dirs);
  const c = psCell(PS, A, Math.floor(f), Math.round(dfl)), img = psImgs[wk][c[0]];
  ctx.save(); ctx.translate(sx, sy - (p.z || 0) * 34 * k);
  if (p.awaken > 0) { ctx.globalCompositeOperation = 'lighter'; circ(0, -24 * k, (26 + Math.sin(G.t * 12) * 2) * k, 'rgba(255,110,40,.18)'); ctx.globalCompositeOperation = 'source-over'; }
  if (p.flash > 0) { const q = Math.min(1, p.flash / .12); ctx.scale(1 + .1 * q, 1 - .08 * q); }
  if (p.st === 'dead') ctx.globalAlpha = Math.max(.6, 1 - Math.max(0, p.t - .6) * .5);
  if (p.st === 'dodge' && p.t < .3) ctx.globalAlpha = .85;
  ctx.scale(sc, sc);
  ctx.drawImage(img, c[1], c[2], c[3], c[4], -c[5], -c[6], c[3], c[4]);
  // 맞았을 때 하얗게 번쩍
  if (p.flash > 0) {
    if (!tintCv) tintCv = document.createElement('canvas');
    if (tintCv.width < c[3] || tintCv.height < c[4]) { tintCv.width = Math.max(tintCv.width, c[3]); tintCv.height = Math.max(tintCv.height, c[4]); }
    const g = tintCv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c[3], c[4]);
    g.drawImage(img, c[1], c[2], c[3], c[4], 0, 0, c[3], c[4]); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c[3], c[4]);
    ctx.globalAlpha *= Math.min(1, p.flash / .12) * .85; ctx.drawImage(tintCv, 0, 0, c[3], c[4], -c[5], -c[6], c[3], c[4]); ctx.globalAlpha = 1;
  }
  // 차지·각성·스킬 중에는 칼날이 빛남
  const glow = p.awaken > 0 || p.chargeLv === 2 ? '255,210,63' : p.chargeLv === 1 || p.st === 'skill' ? '255,122,58' : null;
  if (glow) {
    const hm = wk === 'hammer', gx = hm ? (c[7] + c[9]) / 2 : c[7], gy = hm ? (c[8] + c[10]) / 2 : c[8];   // 해머는 머리 쪽만 빛남
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(${glow},.35)`; ctx.lineWidth = hm ? 24 : 9; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(c[9], c[10]); if (c.length > 11) { ctx.moveTo(c[11], c[12]); ctx.lineTo(c[13], c[14]); } ctx.stroke();
    ctx.strokeStyle = `rgba(${glow},.6)`; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
  }
  ctx.restore();
  if (p.st === 'parry') { ctx.globalCompositeOperation = 'lighter'; circ(sx + (c[7] + c[9]) / 2 * sc, sy + (c[8] + c[10]) / 2 * sc, 14 * k, 'rgba(255,240,170,.35)'); ctx.globalCompositeOperation = 'source-over'; }
}
// 스프라이트를 불러오기 전에 쓰는 코드 그림 플레이어
function drawPlayerShape(p, at) {
  const [sx, sy] = at || iso(p.x, p.y), k = view.S / 48, sf = dirToScreen(p.face), fx = Math.cos(sf) >= 0 ? 1 : -1, back = Math.sin(sf) < -.25;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
  if (p.flash > 0) { const f = Math.min(1, p.flash / .12); ctx.scale(1 + .14 * f, 1 - .12 * f); }
  if (p.st === 'dead') { ctx.globalAlpha = Math.max(.25, 1 - p.t); ctx.rotate(fx * Math.min(1.4, p.t * 3)); }
  if (p.st === 'dodge' && p.t < .3) { ctx.globalAlpha = .75; ctx.scale(1, .78); }
  if (p.awaken > 0) { ctx.globalCompositeOperation = 'lighter'; circ(0, -24, 26 + Math.sin(G.t * 12) * 2, 'rgba(255,110,40,.18)'); ctx.globalCompositeOperation = 'source-over'; }
  const sword = () => {
    ctx.save(); ctx.translate(fx * 6, -25); ctx.rotate(playerSword(p, sf));
    const thrust = p.st === 'atk' && p.hit.arc < 90 && p.t > p.hit.st * .6 ? 8 : 0; ctx.translate(thrust, 0);
    const glow = p.awaken > 0 || p.chargeLv === 2 ? '#ffd23f' : p.chargeLv === 1 ? '#ff7a3a' : (p.st === 'skill' ? '#ff7a3a' : null);
    blade(40, 7, fl(p, '#9ea3b0'), glow ? '#ffe08a' : '#ff8a4a', glow); ctx.restore();
  };
  if (back) sword();
  ctx.scale(fx, 1);
  const w = p.st === 'idle' && moveVec().m > 0 ? Math.sin(p.walk * 2.2) * 4 : 0, bob = Math.sin(G.t * 3) * .8;
  // 망토
  poly([-5, -33 + bob, -15 - Math.abs(w) * .5, -6, 3, -9], fl(p, '#6b1f24'));
  // 다리
  ctx.fillStyle = fl(p, '#2c2a33'); ctx.fillRect(-6 + w * .5, -15, 5, 15); ctx.fillRect(1 - w * .5, -15, 5, 15);
  // 몸통
  poly([-9, -35 + bob, 9, -35 + bob, 7, -14, -7, -14], fl(p, '#4d5566'));
  poly([-6, -33 + bob, 6, -33 + bob, 4, -22, -4, -22], fl(p, '#6a7385'));
  ctx.fillStyle = '#2a2224'; ctx.fillRect(-8, -18, 16, 3);
  circ(-8, -33 + bob, 4.5, fl(p, '#7a8394')); circ(8, -33 + bob, 4.5, fl(p, '#7a8394'));
  // 투구
  circ(0, -42 + bob, 7.5, fl(p, '#6b7385'));
  poly([-7.5, -42 + bob, 7.5, -42 + bob, 6, -36 + bob, -6, -36 + bob], fl(p, '#5a6272'));
  if (!back) { ctx.fillStyle = p.crit ? '#ffd23f' : '#ff7a3a'; ctx.fillRect(0, -43 + bob, 7, 2.2); }
  ctx.scale(fx, 1);
  if (!back) sword();
  if (p.st === 'parry') { ctx.globalCompositeOperation = 'lighter'; circ(fx * 10, -26, 14, 'rgba(255,240,170,.35)'); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
}

// 회피·돌격 잔상: 플레이어를 작은 캔버스에 그린 뒤 단색 실루엣으로 바꿔 더함.
// 잔상 하나는 사는 동안 모양이 같으므로 생길 때 한 번만 굽고, 매 프레임에는 찍기만 함
const ghosts = [], silPool = []; let lastGhost = -9;
function sampleGhost(p) {
  if (ghosts.length && G.t < ghosts[ghosts.length - 1].t) { for (const g of ghosts) silPool.push(g.b.cv); ghosts.length = 0; }
  const on = (p.st === 'dodge' && p.t < .32) || (p.st === 'skill' && /^(dash|pierce|flurry)$/.test(p.skill.k)) || (p.st === 'exec' && p.t < .16);
  if (!on || G.t - lastGhost < .035) return;
  lastGhost = G.t;
  const s = Object.assign({}, p, { flash: 0, awaken: 0 });
  ghosts.push({ s, t: G.t, b: bakeSil(s, p.st === 'dodge' ? '110,190,255' : '255,130,60', silPool.pop()) });
}
function drawGhosts() {
  while (ghosts.length && G.t - ghosts[0].t > .24) silPool.push(ghosts.shift().b.cv);
  for (const g of ghosts) drawSil(g.b, g.s, .45 * (1 - (G.t - g.t) / .24), 'lighter');
}
// 플레이어 모양을 단색 실루엣으로 구움 (잔상·가림 표시 공용)
function bakeSil(s, col, cv2) {
  const k = view.S / 48, size = Math.ceil(170 * k), d = view.dpr, px = Math.ceil(size * d);
  if (!cv2) cv2 = document.createElement('canvas');
  if (cv2.width < px) cv2.width = cv2.height = px;
  const gc = cv2.getContext('2d'); gc.setTransform(1, 0, 0, 1, 0, 0); gc.globalCompositeOperation = 'source-over'; gc.clearRect(0, 0, px, px);
  gc.setTransform(d, 0, 0, d, 0, 0);
  const main = ctx; ctx = gc; drawPlayer(s, [size / 2, size * .72]); ctx = main;
  gc.setTransform(1, 0, 0, 1, 0, 0); gc.globalCompositeOperation = 'source-in'; gc.fillStyle = `rgb(${col})`; gc.fillRect(0, 0, px, px);
  return { cv: cv2, px };
}
function drawSil(b, s, alpha, op) {
  const [sx, sy] = iso(s.x, s.y), size = 170 * view.S / 48;   // 구운 뒤 확대 배율이 바뀌어도 지금 크기로
  ctx.globalCompositeOperation = op; ctx.globalAlpha = alpha;
  ctx.drawImage(b.cv, 0, 0, b.px, b.px, sx - size / 2, sy - size * .72, size, size);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
let xrayCv = null;
function silhouette(s, col, alpha, op) { const b = bakeSil(s, col, xrayCv); xrayCv = b.cv; drawSil(b, s, alpha, op); }
// 앞에 선 적(특히 보스)에게 가려지면 플레이어 윤곽을 비춰 보여 줌
function drawPlayerXray() {
  const p = G.p; if (p.st === 'dead') return;
  const [px, py] = iso(p.x, p.y), k = view.S / 48, pd = p.x + p.y;
  const hidden = G.en.some(e => {
    if (e.st === 'dead' || e.under || e.x + e.y <= pd) return false;
    const [ex, ey] = iso(e.x, e.y), sc = e.T.scale || (e.T.elite ? 1.55 : 1);
    return Math.abs(ex - px) < 16 * sc * k && ey > py && ey - py < 46 * sc * k;
  });
  if (hidden) silhouette(Object.assign({}, p, { flash: 0 }), '150,210,255', .55, 'source-over');
}

// 바르쿠스 잠행: 땅 밑을 지나가는 흙더미와 갈라진 틈의 불빛. 멈추면(곧 솟구침) 불빛이 세지고 흔들림
function drawBurrow(e) {
  const r = e.T.r * 1.5, sv = e.surf ? Math.min(1, e.t / e.uA.pause) : 0, sh = e.surf ? Math.sin(G.t * 60) * .05 * (1 + sv) : 0;
  ctx.save(); ctx.translate(e.x + sh, e.y);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * .8, e.face, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(70,56,50,.9)'; for (let i = 0; i < 6; i++) { const b = i / 6 * TAU + e.walk * .4; ctx.beginPath(); ctx.arc(Math.cos(b) * r * .55, Math.sin(b) * r * .5, r * .28, 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,120,40,${.45 + sv * .5 + Math.sin(G.t * 9) * .1})`; ctx.lineWidth = .07 + sv * .06;
  for (let i = 0; i < 4; i++) { const b = i * 1.6 + e.id; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(b) * r * .5, Math.sin(b) * r * .5); ctx.lineTo(Math.cos(b + .4) * r * (.8 + sv * .4), Math.sin(b + .4) * r * (.8 + sv * .4)); ctx.stroke(); }
  ctx.globalCompositeOperation = 'source-over'; ctx.restore();
}
function enemyWeaponAng(e, sf, side) {
  if (e.st === 'wind') { const A = e.atk; if (A.k === 'circle' || A.k === 'leap' || A.k === 'ring' || A.k === 'toll' || A.k === 'fissure' || A.k === 'cross') return -Math.PI / 2 + Math.sin(G.t * 40) * .08; return sf - side * 2.2 * Math.min(1, e.t / (A.wind * .6)); }
  if (e.st === 'recover') return sf + side * 1.1;
  if (e.st === 'broken') return Math.PI / 2 + side * .6;
  return sf + side * .9;
}
// 오르덴의 종에 갇힘: 플레이어 위로 떨어져 덮인 재빛 종
// 재의 사제의 보호 사슬(사제 지팡이 → 아군, 아군은 금빛 막) · 웅크린 갑충의 남은 시간
function drawLinks() {
  const k = view.S / 48;
  for (const e of G.en) {
    if (e.st === 'curl' && e.T.curl) {
      const [sx, sy] = iso(e.x, e.y), f = clamp(e.t / e.T.curl.dur, 0, 1), r = 30 * k;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(1, .5); ctx.lineWidth = 3 * k;
      ctx.strokeStyle = 'rgba(216,210,200,.25)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = f > .75 ? 'rgba(255,90,70,.85)' : 'rgba(216,210,200,.8)'; ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      ctx.restore();
    }
    const q = e.link; if (!q || e.st === 'dead') continue;
    const [ax, ay] = iso(e.x, e.y), [bx, by] = iso(q.x, q.y), sc = typeScale(q.T), y0 = ay - 46 * k, y1 = by - 22 * k * sc, pulse = .6 + .4 * Math.sin(G.t * 8);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,214,120,${.25 * pulse})`; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.moveTo(ax + 8 * k, y0); ctx.lineTo(bx, y1); ctx.stroke();
    ctx.setLineDash([6 * k, 5 * k]); ctx.lineDashOffset = -G.t * 40 * k; ctx.strokeStyle = 'rgba(255,231,160,.9)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(ax + 8 * k, y0); ctx.lineTo(bx, y1); ctx.stroke();
    ctx.setLineDash([]);
    const R = (q.T.r + .5) * view.S * .75;
    ctx.fillStyle = `rgba(255,214,120,${.08 + .05 * pulse})`; ctx.strokeStyle = `rgba(255,231,160,${.45 + .3 * pulse})`; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.ellipse(bx, by - R * .55, R, R * 1.05, 0, Math.PI, 0); ctx.ellipse(bx, by, R, R * .5, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
function drawNetTrap(p) {   // 궁수장 그물: 몸 위에 덮인 붉은 그물
  const [sx, sy] = iso(p.x, p.y), k = view.S / 48, w = 18 * k, h = 34 * k;
  ctx.save(); ctx.translate(sx + Math.sin(G.t * 40) * k * .6, sy); ctx.strokeStyle = 'rgba(255,110,80,.9)'; ctx.lineWidth = 1.5 * k;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * w / 3, 2 * k); ctx.quadraticCurveTo(i * w / 5, -h * .7, 0, -h); ctx.stroke(); }
  for (let j = 1; j <= 3; j++) { const yy = -h * j / 4, ww = w * (1 - j / 5); ctx.beginPath(); ctx.ellipse(0, yy, ww, ww * .35, 0, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function drawTrapBell(p) {
  const Q = p.trap, [sx, sy] = iso(p.x, p.y), k = view.S / 48, drop = clamp((Q.t0 = Q.t0 || Q.t, Q.t0 - Q.t) / .12, 0, 1);
  const w = 21 * k, h = 50 * k, y0 = sy + 5 * k - (1 - drop) * 40 * k, sh = Math.sin(G.t * 50) * k * (Q.tick > .25 ? 1.5 : .3);
  ctx.save(); ctx.translate(sx + sh, y0);
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-w * .78, -h * .35, -w * .62, -h * .55, -w * .58, -h * .82);
  ctx.bezierCurveTo(-w * .5, -h * 1.02, w * .5, -h * 1.02, w * .58, -h * .82); ctx.bezierCurveTo(w * .62, -h * .55, w * .78, -h * .35, w, 0); ctx.closePath();
  const gr = ctx.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, 'rgba(60,46,40,.92)'); gr.addColorStop(.35, 'rgba(120,96,70,.92)'); gr.addColorStop(1, 'rgba(36,28,26,.94)');
  ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = '#1a1214'; ctx.stroke();
  ctx.fillStyle = 'rgba(40,30,28,.95)'; ctx.beginPath(); ctx.ellipse(0, 0, w, 4 * k, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(160,128,90,.9)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(-w * .86, -h * .14); ctx.quadraticCurveTo(0, -h * .1, w * .86, -h * .14); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,140,60,${.6 + Math.sin(G.t * 20) * .2})`; ctx.lineWidth = 1.6 * k;
  ctx.beginPath(); ctx.moveTo(w * .1, -h * .9); ctx.lineTo(-w * .05, -h * .62); ctx.lineTo(w * .18, -h * .45); ctx.lineTo(w * .02, -h * .22); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over'; ctx.restore();
}
// ---------- 적 스프라이트 (tools/blender_enemies.py → tools/bake_enemies.py) ----------
const ES = typeof ENEMY_SPRITE !== 'undefined' ? ENEMY_SPRITE : null;
const esImg = ES ? ES.sheets.map(n => { const i = new Image(); i.src = 'assets/' + n; return i; }) : [];
let esOk = false;
const esReady = () => esOk || (esOk = !!ES && esImg.every(i => i.complete && i.naturalWidth > 0));
const typeScale = T => T.scale || (T.elite ? 1.55 : 1);
// 상태 → [동작, 프레임]
function eFrame(e, M) {
  if (M.anims.dig) {   // 네발짐승(바르쿠스): 꼬리·숨결·파고들기 전용 동작
    const k = e.st === 'wind' ? e.atk.k : e.st === 'recover' ? e.recK : null;
    if (k === 'tail') return ['tail', e.st === 'wind' ? 0 : 1];
    if (k === 'breath') return ['breath', e.st === 'wind' ? 0 : 1];
    if (k === 'burrow') return e.st === 'wind' ? ['dig', 0] : ['wind', 1];
  }
  switch (e.st) {
    case 'move': return ['move', Math.floor(e.walk * 2.5 / TAU * 4)];
    case 'wind': return ['wind', e.t / e.atk.wind < .45 ? 0 : 1];
    case 'roar': return ['wind', 1];
    case 'recover': return ['rec', 0];
    case 'curl': return M.anims.curl ? ['curl', 0] : ['broken', 0];
    case 'broken': case 'dead': case 'downed': return ['broken', 0];
    default: return ['idle', Math.floor(G.t * 1.6 + e.x)];
  }
}
// 맞았을 때 하얗게 번쩍: 같은 칸을 흰색으로 칠해 위에 덧그림 (플레이어와 공용)
let flashCv = null;
function flashCell(img, c, a, col = '#fff') {
  if (!flashCv) flashCv = document.createElement('canvas');
  if (flashCv.width < c[3] || flashCv.height < c[4]) { flashCv.width = Math.max(flashCv.width, c[3]); flashCv.height = Math.max(flashCv.height, c[4]); }
  const g = flashCv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c[3], c[4]);
  g.drawImage(img, c[1], c[2], c[3], c[4], 0, 0, c[3], c[4]); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c[3], c[4]);
  const ga = ctx.globalAlpha; ctx.globalAlpha *= a; ctx.drawImage(flashCv, 0, 0, c[3], c[4], -c[5], -c[6], c[3], c[4]); ctx.globalAlpha = ga;
}
// 불씨 제단: 돌 받침 위 그릇에서 타는 보랏빛 불. 맞을수록 금이 가고 불이 작아짐
function drawAltar(e) {
  const [sx, sy] = iso(e.x, e.y), k = view.S / 48 * e.T.scale, hp = clamp(e.hp / e.maxHp, 0, 1), t = G.t + e.id;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
  if (e.st === 'spawn') { const f = Math.min(1, e.t / .7); ctx.globalAlpha = f; ctx.translate(0, (1 - f) * 14); }
  if (e.st === 'dead') { ctx.globalAlpha = Math.max(0, 1 - e.t / .7); ctx.translate(0, e.t * 14); }
  if (e.flash > 0) ctx.translate(Math.sin(G.t * 90) * 1.5, 0);
  poly([-20, 0, 0, -10, 20, 0, 0, 10], '#2b2530'); poly([-20, 0, 0, 10, 0, 15, -20, 5], '#1c1820'); poly([20, 0, 0, 10, 0, 15, 20, 5], '#141118');
  poly([-11, -2, -8, -26, 0, -22, 0, 4], fl(e, '#4a4352')); poly([11, -2, 8, -26, 0, -22, 0, 4], fl(e, '#332d3a'));
  poly([-15, -28, 0, -21, 0, -16, -13, -23], fl(e, '#5a5264')); poly([15, -28, 0, -21, 0, -16, 13, -23], fl(e, '#3f3848')); poly([-15, -28, 0, -35, 15, -28, 0, -21], fl(e, '#241d2c'));
  ctx.strokeStyle = `rgba(200,120,255,${.55 + Math.sin(t * 3) * .25})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-4, -10); ctx.lineTo(-7, -5); ctx.moveTo(5, -15); ctx.lineTo(4, -8); ctx.lineTo(7, -4); ctx.stroke();
  if (hp < .7) { ctx.strokeStyle = '#0b080f'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-9, -24); ctx.lineTo(-3, -14); ctx.lineTo(-8, -3); if (hp < .35) { ctx.moveTo(9, -24); ctx.lineTo(3, -12); ctx.lineTo(8, -2); } ctx.stroke(); }
  if (e.st !== 'dead') {
    ctx.globalCompositeOperation = 'lighter'; const h = .55 + hp * .45;
    circ(0, -36, 15 * h, 'rgba(150,70,255,.2)');
    for (let i = 0; i < 3; i++) { const w = (8 - i * 2.2) * h, H = (24 - i * 6 + Math.sin(t * (9 + i * 3)) * 3) * h, x = Math.sin(t * (6 + i)) * 1.5; ctx.fillStyle = ['rgba(120,50,220,.75)', 'rgba(190,110,255,.8)', 'rgba(240,215,255,.9)'][i]; ctx.beginPath(); ctx.moveTo(-w, -28); ctx.quadraticCurveTo(-w, -28 - H * .5, x, -28 - H); ctx.quadraticCurveTo(w, -28 - H * .5, w, -28); ctx.quadraticCurveTo(0, -24, -w, -28); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}
// 짙은 안개: 플레이어 주변만 보임. 투사체와 공격 경고(!)는 안개 위에 그려 피할 수 있게 함
const FOG_R = 5;
function drawFog() {
  const [sx, sy] = iso(G.p.x, G.p.y), S = view.S, R = FOG_R * S * 1.25, g = ctx.createRadialGradient(0, 0, R * .45, 0, 0, R);
  g.addColorStop(0, 'rgba(38,36,48,0)'); g.addColorStop(.6, 'rgba(38,36,48,.7)'); g.addColorStop(1, 'rgba(38,36,48,.97)');
  ctx.save(); ctx.translate(sx, sy - S * .3); ctx.scale(1, .7); ctx.fillStyle = g; ctx.fillRect(-view.W * 2, -view.H * 3, view.W * 4, view.H * 6); ctx.restore();
}
function drawEnemy(e) {
  if (e.T.still) return drawAltar(e);
  if (e.under) return;   // 땅속: 바닥의 흙더미만 (drawBurrow)
  const T = e.T, t = T.draw || e.type, M = ES && ES.types[t];
  if (!M || !esReady()) return drawEnemyShape(e);
  const [sx, sy] = iso(e.x, e.y), k = view.S / 48, sc = view.S / M.R * typeScale(T) / typeScale(ETYPES[t]);
  const [a, fi] = eFrame(e, M), A = M.anims[a], d = ((Math.round(e.face / (TAU / M.dirs)) % M.dirs) + M.dirs) % M.dirs;
  const c = M.frames[A.f + (((fi % A.n) + A.n) % A.n) * M.dirs + d], img = esImg[c[0]];
  ctx.save(); ctx.translate(sx, sy);
  if (e.z) ctx.translate(0, -e.z * 34 * k * typeScale(T));
  if (e.st === 'roar') { const r = Math.min(1, e.t / .35); ctx.translate(Math.sin(e.t * 70) * 1.2 * k, 0); ctx.scale(1 + .08 * r, 1 + .08 * r); }
  if (e.st === 'wind' && e.atk.k === 'blink') ctx.globalAlpha = 1 - clamp(e.t / e.atk.wind, 0, 1) * .85;
  if (e.flash > 0) { const f = e.flash / .12; ctx.scale(1 + .1 * f, 1 - .08 * f); }
  else if (e.st === 'wind') { const f = clamp(e.t / e.atk.wind, 0, 1); ctx.scale(1 - .03 * f, 1 + .04 * f); }
  if (e.st === 'spawn') { const f = Math.min(1, e.t / .7); ctx.globalAlpha = f; ctx.translate(0, (1 - f) * 12 * k); }
  if (e.st === 'dead') { ctx.globalAlpha = Math.max(0, 1 - e.t / .7); ctx.translate(0, e.t * 14 * k); }
  if (e.st === 'downed') ctx.globalAlpha = .5 + Math.sin(G.t * 3) * .08;
  if (e.st === 'stagger') ctx.translate(Math.sin(e.t * 60) * 1.5 * k, 0);
  if (t === 'witch') ctx.translate(0, Math.sin(G.t * 2.4) * 2.5 * k);
  if (T.boss && (e.p2 || e.st === 'roar')) { ctx.globalCompositeOperation = 'lighter'; circ(0, -24 * k * typeScale(T), (30 + Math.sin(G.t * 10) * 3) * k * typeScale(T), t === 'witch' ? 'rgba(190,90,255,.16)' : 'rgba(255,70,30,.16)'); ctx.globalCompositeOperation = 'source-over'; }
  ctx.scale(sc, sc);
  ctx.drawImage(img, c[1], c[2], c[3], c[4], -c[5], -c[6], c[3], c[4]);
  if (e.ward > 0) flashCell(img, c, Math.min(1, e.ward / .4) * (.35 + Math.sin(G.t * 8) * .1), '#ffe7a0');   // 불멸의 맹세: 금빛으로 번뜩임
  if (e.shell > 0) flashCell(img, c, Math.min(1, e.shell / .4) * (.42 + Math.sin(G.t * 3) * .05), '#9d978f');   // 식은 껍질: 잿빛 돌처럼
  if (e.flash > 0) flashCell(img, c, Math.min(1, e.flash / .12) * .85);
  // 빛나는 부분 (구슬·손불꽃·부푼 몸): 프레임마다 내보낸 표시점에 더하기로
  const f = e.st === 'wind' ? clamp(e.t / e.atk.wind, 0, 1) : 0, fx = i => [c[7 + i * 2], c[8 + i * 2]];
  ctx.globalCompositeOperation = 'lighter';
  if (t === 'caster' && c.length > 7) { const [x, y] = fx(0); circ(x, y, (3.5 + f * 3.5) / sc * k, `rgba(190,110,255,${.35 + f * .35})`); }
  else if (t === 'ghoul' && c.length > 7 && f > 0) { const [x, y] = fx(0); circ(x, y, (14 + f * 8) / sc * k, `rgba(255,110,40,${.12 + f * .35})`); }
  else if (t === 'witch' && c.length > 9) for (let i = 0; i < 2; i++) { const [x, y] = fx(i); circ(x, y, (4 + f * 5 + Math.sin(G.t * 14 + i * 3)) / sc * k * 1.5, `rgba(255,${e.p2 ? 90 : 140},50,${.5 + f * .4})`); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}
// 스프라이트가 없거나 아직 못 불러왔을 때의 예전 벡터 그림
function drawEnemyShape(e) {
  const [sx, sy] = iso(e.x, e.y), sf = dirToScreen(e.face), fx = Math.cos(sf) >= 0 ? 1 : -1, back = Math.sin(sf) < -.25, T = e.T;
  const k = view.S / 48 * (T.scale || (T.elite ? 1.55 : 1));
  ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
  if (e.z) ctx.translate(0, -e.z * 34);
  if (e.st === 'roar') { const r = Math.min(1, e.t / .35); ctx.translate(Math.sin(e.t * 70) * 1.2, 0); ctx.scale(1 + .08 * r, 1 + .08 * r); }
  if (e.st === 'wind' && e.atk.k === 'blink') ctx.globalAlpha = 1 - clamp(e.t / e.atk.wind, 0, 1) * .85;
  if (e.flash > 0) { const f = e.flash / .12; ctx.scale(1 + .16 * f, 1 - .14 * f); }
  else if (e.st === 'wind') { const f = clamp(e.t / e.atk.wind, 0, 1); ctx.scale(1 - .05 * f, 1 + .07 * f); }
  if (e.st === 'spawn') { const f = Math.min(1, e.t / .7); ctx.globalAlpha = f; ctx.translate(0, (1 - f) * 12); }
  if (e.st === 'dead') { ctx.globalAlpha = Math.max(0, 1 - e.t / .7); ctx.translate(0, e.t * 14); }
  if (e.st === 'broken') { ctx.translate(0, 5); ctx.rotate(fx * .15); }
  if (e.st === 'stagger') ctx.translate(Math.sin(e.t * 60) * 1.5, 0);
  const w = e.st === 'move' ? Math.sin(e.walk * 2.5) * 3.5 : 0, wa = enemyWeaponAng(e, sf, fx);
  const weapon = (draw) => { ctx.save(); ctx.translate(fx * 6, -22); ctx.rotate(wa); draw(); ctx.restore(); };
  const t = T.draw || e.type;
  if (T.boss && (e.p2 || e.st === 'roar')) { ctx.globalCompositeOperation = 'lighter'; circ(0, -24, 30 + Math.sin(G.t * 10) * 3, t === 'witch' ? 'rgba(190,90,255,.16)' : 'rgba(255,70,30,.16)'); ctx.globalCompositeOperation = 'source-over'; }
  if (t === 'skel') {
    const sword = () => weapon(() => blade(24, 5, fl(e, '#8a6a4a'), '#b8906a'));
    if (back) sword();
    ctx.scale(fx, 1);
    ctx.strokeStyle = fl(e, '#d9d1bd'); ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, -13); ctx.lineTo(-4 + w, 0); ctx.moveTo(3, -13); ctx.lineTo(4 - w, 0); ctx.stroke();
    poly([-6, -15, 6, -15, 4, -11, -4, -11], fl(e, '#cfc6b0'));
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(0, -32);
    for (let i = 0; i < 4; i++) { ctx.moveTo(-7 + i * .5, -30 + i * 4); ctx.lineTo(7 - i * .5, -30 + i * 4); } ctx.stroke();
    circ(0, -39, 7, fl(e, '#e6dfcc')); ctx.fillStyle = fl(e, '#cfc6b0'); ctx.fillRect(-4, -34, 8, 4);
    if (!back) { circ(2, -40, 2, '#1a0f10'); circ(-2.5, -40, 2, '#1a0f10'); circ(2, -40, 1, '#ff3b4a'); circ(-2.5, -40, 1, '#ff3b4a'); }
    ctx.scale(fx, 1);
    if (!back) sword();
  } else if (t === 'shield') {
    const shield = () => { ctx.save(); ctx.translate(Math.cos(sf) * 11, -20 + Math.sin(sf) * 5); poly([-8, -14, 8, -14, 8, 6, 0, 13, -8, 6], fl(e, '#3b4250')); ctx.strokeStyle = '#8a93a3'; ctx.lineWidth = 2; ctx.stroke(); circ(0, -2, 3.5, '#c0583a'); ctx.restore(); };
    const spear = () => weapon(() => blade(22, 4, fl(e, '#7a8090'), '#c8ccd6'));
    if (back) { spear(); }
    ctx.scale(fx, 1);
    ctx.fillStyle = fl(e, '#2c2f38'); ctx.fillRect(-7 + w * .5, -15, 6, 15); ctx.fillRect(1 - w * .5, -15, 6, 15);
    poly([-11, -36, 11, -36, 9, -13, -9, -13], fl(e, '#5a6472'));
    circ(0, -43, 8, fl(e, '#6c7685')); ctx.fillStyle = '#1b1d22'; if (!back) ctx.fillRect(-1, -45, 8, 2.5);
    poly([-2, -51, 2, -51, 6, -58, -6, -58], '#c0583a');
    ctx.scale(fx, 1);
    if (!back) spear();
    if (e.st !== 'broken') shield();
  } else if (t === 'archer') {
    ctx.scale(fx, 1);
    ctx.fillStyle = fl(e, '#2a2c22'); ctx.fillRect(-5 + w * .5, -14, 4, 14); ctx.fillRect(1 - w * .5, -14, 4, 14);
    poly([-9, -31, 9, -31, 10, -9, -10, -9], fl(e, '#3d4a2f'));
    poly([-8, -36, 0, -50, 8, -36, 6, -30, -6, -30], fl(e, '#4f5d3a'));
    if (!back) { circ(0, -37, 4.5, '#14120f'); circ(-1.5, -38, 1, '#ffd23f'); circ(2, -38, 1, '#ffd23f'); }
    ctx.scale(fx, 1);
    // 활
    ctx.save(); ctx.translate(Math.cos(sf) * 9, -24 + Math.sin(sf) * 4); ctx.rotate(sf);
    const pull = e.st === 'wind' ? Math.min(1, e.t / (e.atk.wind * .7)) * 7 : 0;
    ctx.strokeStyle = fl(e, '#8a6a3a'); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(-4, 0, 12, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(Math.cos(-1.2) * 12 - 4, Math.sin(-1.2) * 12); ctx.lineTo(-pull, 0); ctx.lineTo(Math.cos(1.2) * 12 - 4, Math.sin(1.2) * 12); ctx.stroke();
    if (pull) { ctx.fillStyle = '#c9b48a'; ctx.fillRect(-pull, -.7, 18, 1.4); }
    ctx.restore();
  } else if (t === 'brute') {
    const axe = () => weapon(() => {
      ctx.fillStyle = '#3a2a22'; ctx.fillRect(-6, -2, 34, 4);
      poly([22, -2, 34, -13, 37, 0, 34, 13, 22, 2], fl(e, '#6e6a70')); ctx.fillStyle = '#ff7a3a'; ctx.fillRect(33, -10, 2, 20);
    });
    if (back) axe();
    ctx.scale(fx, 1);
    ctx.fillStyle = fl(e, '#3a2522'); ctx.fillRect(-8 + w * .5, -14, 7, 14); ctx.fillRect(1 - w * .5, -14, 7, 14);
    poly([-13, -38, 13, -38, 12, -12, -12, -12], fl(e, '#8a4a3a'));
    poly([-12, -24, 12, -24, 11, -12, -11, -12], fl(e, '#4a2c26'));
    circ(-13, -35, 6, fl(e, '#5a5a62')); circ(13, -35, 6, fl(e, '#5a5a62'));
    circ(0, -45, 8, fl(e, '#4a4a52'));
    poly([-7, -49, -15, -60, -11, -47], '#d9d1bd'); poly([7, -49, 15, -60, 11, -47], '#d9d1bd');
    if (!back) { ctx.fillStyle = '#ff5a2a'; ctx.fillRect(-4, -46, 3, 2); ctx.fillRect(2, -46, 3, 2); }
    ctx.scale(fx, 1);
    if (!back) axe();
  } else if (t === 'hound') {
    const crouch = e.st === 'wind' ? clamp(e.t / e.atk.wind, 0, 1) : 0, run = e.st === 'move' ? Math.sin(e.walk * 3.5) : 0;
    ctx.scale(fx, 1); ctx.translate(-crouch * 3, crouch * 2);
    ctx.strokeStyle = fl(e, '#3a2e30'); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    for (const [lx, ph] of [[-10, 0], [-6, 1], [6, 1], [10, 0]]) { const sw = (ph ? run : -run) * 4; ctx.moveTo(lx, -10); ctx.lineTo(lx + sw, 0); }
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, -13); ctx.quadraticCurveTo(-20, -18 - run * 2, -24, -15); ctx.stroke();
    poly([-15, -13, -5, -18, 9, -17, 14, -12, 8, -8, -12, -8], fl(e, '#3d3034'));
    ctx.strokeStyle = `rgba(255,122,58,${.45 + crouch * .5})`; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < 4; i++) { ctx.moveTo(-6 + i * 3.5, -16); ctx.lineTo(-7 + i * 3.5, -10); } ctx.stroke();
    poly([9, -18, 20, -17, 24, -12, 13, -9], fl(e, '#4a3c40')); poly([10, -18, 12, -23, 14, -18], fl(e, '#4a3c40'));
    circ(18, -15, 1.4, '#ffb35a');
    ctx.scale(fx, 1);
  } else if (t === 'ghoul') {
    const f = e.st === 'wind' ? clamp(e.t / e.atk.wind, 0, 1) : 0, swell = 1 + f * .25 + (f > .7 ? Math.sin(G.t * 60) * .04 : 0);
    ctx.scale(fx, 1);
    ctx.fillStyle = fl(e, '#2e2220'); ctx.fillRect(-6 + w * .5, -10, 5, 10); ctx.fillRect(1 - w * .5, -10, 5, 10);
    ctx.save(); ctx.translate(0, -19); ctx.scale(swell, swell);
    circ(0, 0, 11, fl(e, '#3b2a26'));
    ctx.strokeStyle = `rgba(255,${120 + f * 100 | 0},50,${.55 + f * .45})`; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(-6, -6); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6); ctx.moveTo(4, -7); ctx.lineTo(2, -1); ctx.lineTo(7, 3); ctx.stroke();
    if (f > 0) { ctx.globalCompositeOperation = 'lighter'; circ(0, 0, 12 + f * 6, `rgba(255,110,40,${.15 + f * .35})`); ctx.globalCompositeOperation = 'source-over'; }
    ctx.restore();
    ctx.strokeStyle = fl(e, '#3b2a26'); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(8, -22); ctx.lineTo(13, -6 + w); ctx.moveTo(-8, -22); ctx.lineTo(-12, -7 - w); ctx.stroke();
    circ(6, -31, 5.5, fl(e, '#4a3630')); circ(8, -32, 1.2, '#ffd23f'); circ(4.5, -32, 1.2, '#ffd23f');
    ctx.scale(fx, 1);
  } else if (t === 'caster') {
    const f = e.st === 'wind' ? clamp(e.t / e.atk.wind, 0, 1) : 0;
    ctx.scale(fx, 1);
    poly([-10, 0, 10, 0, 6, -30, -6, -30], fl(e, '#2a1f35'));
    poly([-10, 0, -4, -3, 0, 0, 4, -3, 10, 0, 7, -10, -7, -10], fl(e, '#1e1628'));
    poly([-7, -29, 0, -46, 7, -29, 4, -26, -4, -26], fl(e, '#3a2a4a'));
    if (!back) { circ(0, -31, 4.2, '#0d0912'); circ(-1.5, -32, 1, '#c77dff'); circ(2, -32, 1, '#c77dff'); }
    ctx.scale(fx, 1);
    // 지팡이와 구슬
    ctx.save(); ctx.translate(fx * 11, 0);
    ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -40 - f * 6); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; circ(0, -43 - f * 6, 4 + f * 4, `rgba(190,110,255,${.5 + f * .5})`); ctx.globalCompositeOperation = 'source-over';
    circ(0, -43 - f * 6, 2.5, '#e8d0ff'); ctx.restore();
  } else if (t === 'knight') {
    const sword = () => weapon(() => blade(40, 7, fl(e, '#7a808e'), e.st === 'wind' && !e.atk.par ? '#ff5a5a' : '#c8ccd6'));
    if (back) sword();
    ctx.scale(fx, 1);
    poly([-5, -33, -14, -4, 4, -8], fl(e, '#3c3c46'));
    ctx.fillStyle = fl(e, '#23252c'); ctx.fillRect(-6 + w * .5, -15, 5, 15); ctx.fillRect(1 - w * .5, -15, 5, 15);
    poly([-10, -36, 10, -36, 8, -14, -8, -14], fl(e, '#3e4350'));
    poly([-7, -34, 7, -34, 5, -22, -5, -22], fl(e, '#555b6a'));
    circ(-9, -34, 5, fl(e, '#4a505e')); circ(9, -34, 5, fl(e, '#4a505e'));
    circ(0, -43, 7.5, fl(e, '#4a505e')); poly([-7.5, -43, 7.5, -43, 6, -36, -6, -36], fl(e, '#3a3f4b'));
    if (!back) { ctx.fillStyle = '#cfe3ff'; ctx.fillRect(0, -44, 7, 1.8); }
    poly([-1, -50, 1, -50, 3, -58, -3, -56], '#8a8f9c');
    ctx.scale(fx, 1);
    if (!back) sword();
  } else if (t === 'witch') {
    const bob = Math.sin(G.t * 2.4) * 2.5, f = e.st === 'wind' ? clamp(e.t / e.atk.wind, 0, 1) : 0;
    ctx.translate(0, -8 + bob);
    ctx.scale(fx, 1);
    // 해진 옷자락
    ctx.fillStyle = fl(e, '#2a1414'); ctx.beginPath(); ctx.moveTo(-12, -30);
    for (let i = 0; i <= 6; i++) ctx.lineTo(-13 + i * 4.3, 2 + Math.sin(G.t * 6 + i * 1.7) * 2.5 + (i % 2 ? -4 : 0));
    ctx.lineTo(12, -30); ctx.fill();
    poly([-9, -40, 9, -40, 11, -22, -11, -22], fl(e, '#4a1e18'));
    ctx.strokeStyle = 'rgba(255,140,60,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -8); ctx.stroke();
    circ(0, -46, 6.5, fl(e, '#d9c9b0'));
    ctx.fillStyle = fl(e, '#1c0c0c'); ctx.beginPath(); ctx.moveTo(-7, -46); ctx.quadraticCurveTo(-12, -30, -9, -22); ctx.lineTo(-5, -40); ctx.fill();
    if (!back) { circ(2.2, -46, 1.2, '#ff7a3a'); circ(-2, -46, 1.2, '#ff7a3a'); }
    for (let i = 0; i < 5; i++) poly([-6 + i * 3, -51, -4.5 + i * 3, -58 - (i % 2) * 4, -3 + i * 3, -51], '#ffb35a');
    ctx.scale(fx, 1);
    // 양손의 불꽃
    ctx.globalCompositeOperation = 'lighter';
    for (const hx of [-14, 14]) circ(hx, -26 - f * 6, 4 + f * 5 + Math.sin(G.t * 14 + hx) * 1, `rgba(255,${e.p2 ? 90 : 140},50,${.5 + f * .4})`);
    ctx.globalCompositeOperation = 'source-over';
  } else if (t === 'oath') {
    const sword = () => weapon(() => {
      ctx.fillStyle = '#2a1a12'; ctx.fillRect(-10, -2.5, 14, 5); ctx.fillStyle = '#8a6a3a'; ctx.fillRect(2, -8, 3, 16);
      ctx.shadowColor = '#ff6a2b'; ctx.shadowBlur = e.p2 ? 18 : 10;
      poly([4, -5, 50, -3, 58, 0, 50, 3, 4, 5], fl(e, '#3a3236')); ctx.shadowBlur = 0;
      ctx.fillStyle = e.st === 'wind' && !e.atk.par ? '#ff3b4a' : '#ff8a3a'; ctx.fillRect(8, -1, 44, 2);
    });
    if (back) sword();
    ctx.scale(fx, 1);
    poly([-6, -34, -17, -2, -6, -6, 0, 0, 5, -8], fl(e, '#3a1010'));
    ctx.fillStyle = fl(e, '#1b1b22'); ctx.fillRect(-7 + w * .5, -15, 6, 15); ctx.fillRect(1 - w * .5, -15, 6, 15);
    poly([-11, -37, 11, -37, 9, -13, -9, -13], fl(e, '#26262f'));
    ctx.strokeStyle = `rgba(255,110,40,${e.p2 ? .9 : .5})`; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(-1, -26); ctx.lineTo(-4, -18); ctx.moveTo(5, -33); ctx.lineTo(2, -24); ctx.stroke();
    circ(-10, -35, 6, fl(e, '#33333d')); circ(10, -35, 6, fl(e, '#33333d'));
    circ(0, -45, 8, fl(e, '#2e2e38')); poly([-8, -45, 8, -45, 6.5, -38, -6.5, -38], fl(e, '#22222a'));
    poly([-6, -50, -14, -58, -12, -62, -4, -52], '#4a4450'); poly([6, -50, 14, -58, 12, -62, 4, -52], '#4a4450');
    if (!back) { ctx.fillStyle = '#ffd23f'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8; ctx.fillRect(-1, -46, 8, 2); ctx.shadowBlur = 0; }
    ctx.scale(fx, 1);
    if (!back) sword();
  }
  ctx.restore();
}

function drawEnemyUI(e) {
  if (e.st === 'downed') {   // 되살아나기까지 남은 시간
    const [sx, sy] = iso(e.x, e.y), k = view.S / 48, y = sy - 40 * k;
    ctx.fillStyle = '#e8dcc8'; ctx.font = `${Math.round(12 * k)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`부활 ${Math.ceil(e.down - e.t)}`, sx, y);
    return;
  }
  if (e.st === 'dead' || e.st === 'spawn' || e.under) return;
  if (G.W && G.W.mod === 'fog' && e.st !== 'wind' && dist(e, G.p) > FOG_R) return;   // 안개 속 적은 체력바도 숨김
  const [sx, sy] = iso(e.x, e.y), k = view.S / 48, T = e.T, sc = T.scale || (T.elite ? 1.55 : 1), top = sy - (44 * sc + 18 + (e.z || 0) * 34 * sc) * k;
  const W = (T.elite ? 60 : 34) * k;
  if (!T.boss && (e.hp < e.maxHp || e.brk < e.maxBrk || T.elite || e.st === 'broken')) {
    ctx.fillStyle = '#000a'; ctx.fillRect(sx - W / 2 - 1, top - 1, W + 2, 8 * k + 2);
    ctx.fillStyle = '#c3202e'; ctx.fillRect(sx - W / 2, top, W * Math.max(0, e.hp / e.maxHp), 5 * k);
    const bf = e.st === 'broken' ? 1 - e.t / e.bdur : e.brk / e.maxBrk;
    if (!T.still) { ctx.fillStyle = e.st === 'broken' ? '#ffd23f' : '#9fc3ff'; ctx.fillRect(sx - W / 2, top + 5.5 * k, W * Math.max(0, bf), 2.5 * k); }
  }
  if (e.chief && e.st !== 'broken' && e.st !== 'wind') {   // 사냥 대상 표식
    const y = top - (13 + Math.sin(G.t * 5) * 2) * k; poly([sx - 9 * k, y - 8 * k, sx + 9 * k, y - 8 * k, sx, y + 6 * k], '#ff6a4a');
    ctx.fillStyle = '#ffd9c8'; ctx.font = `${Math.round(11 * k)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('대장', sx, y - 15 * k);
  }
  if (e.st === 'wind' && !['mark', 'blink', 'summon'].includes(e.atk.k)) {
    const red = !e.atk.par, r = (8 + Math.sin(G.t * 25) * 1) * k, y = top - 12 * k;
    circ(sx, y, r, red ? '#ff3b4a' : '#ffd23f'); ctx.fillStyle = '#1a0b05'; ctx.font = `${Math.round(13 * k)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', sx, y + 1);
  }
  if (e.mark > 0) {   // 응징의 표식
    const mx = sx + W / 2 + 8 * k, my = top + 3 * k, s = (5 + Math.sin(G.t * 12) * .8) * k;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffe7a0'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10; ctx.fillRect(-s, -s, s * 2, s * 2); ctx.restore();
  }
  if (e.st === 'broken') {
    const y = top - 16 * k, s = (9 + Math.sin(G.t * 14) * 1.5) * k;
    ctx.save(); ctx.translate(sx, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffd23f'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 12; ctx.fillRect(-s, -s, s * 2, s * 2); ctx.restore();
    ctx.fillStyle = '#1a0b05'; ctx.font = `${Math.round(10 * k)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('처형', sx, y + 1);
  }
}

function drawBrazier(x, y) {
  const [sx, sy] = iso(x, y), k = view.S / 48;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
  poly([-7, 0, 7, 0, 5, -24, -5, -24], '#3a2f36'); poly([-12, -24, 12, -24, 8, -32, -8, -32], '#4a3d44');
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) { const h = 16 + Math.sin(G.t * 11 + i * 2 + x) * 4; poly([-7 + i * 4, -31, -3 + i * 4, -31 - h + i * 3, 1 + i * 4, -31], i === 1 ? TH.flame[1] : TH.flame[0]); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

const BOMB_K = { toss: 1, string: 1, keg: 1, barrage: 1 };
// 시한폭탄 몸체: 날아가는 동안은 포물선 높이와 그림자, 떨어진 뒤에는 심지가 짧아지고 깜박임이 빨라짐
function drawBombs(k) {
  for (const h of G.hz) {
    if (h.kind !== 'bomb' || h.done) continue;
    const u = clamp(h.t / h.fly, 0, 1), x = h.landed ? h.x : lerp(h.x0, h.x, u), y = h.landed ? h.y : lerp(h.y0, h.y, u);
    const z = h.landed ? 0 : Math.sin(Math.PI * u) * (1.2 + Math.hypot(h.x - h.x0, h.y - h.y0) * .25);
    const [sx, sy] = iso(x, y), R = (h.big ? 13 : 9) * k, f = h.landed ? clamp((h.t - h.fly) / (h.wind - h.fly), 0, 1) : 0;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(sx, sy, R * 1.1, R * .5, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(sx, sy - R * .9 - z * 34 * k); ctx.rotate(h.landed ? Math.sin(G.t * 30) * f * .12 : G.t * 9);
    if (h.big) {   // 술통: 나무 몸통 + 쇠테 + 불씨 표식
      ctx.fillStyle = '#5a3a24'; ctx.beginPath(); ctx.ellipse(0, 0, R, R * 1.05, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.2 * k; ctx.stroke();
      ctx.strokeStyle = '#8a8e96'; ctx.lineWidth = 2 * k; for (const yy of [-.55, .55]) { ctx.beginPath(); ctx.moveTo(-R * .9, yy * R); ctx.quadraticCurveTo(0, yy * R + 3 * k, R * .9, yy * R); ctx.stroke(); }
      ctx.fillStyle = '#ff7a3a'; ctx.beginPath(); ctx.arc(0, 0, R * .28, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = '#2a2628'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(-R * .35, -R * .35, R * .3, 0, TAU); ctx.fill();
    }
    if (h.landed && Math.sin(G.t * (8 + f * 40)) > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,60,40,${.35 + f * .4})`; ctx.beginPath(); ctx.arc(0, 0, R * 1.05, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    const L = R * (1.1 - f * .8);   // 심지: 탈수록 짧아짐
    ctx.strokeStyle = '#c8a070'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(0, -R); ctx.quadraticCurveTo(L * .4, -R - L * .6, L * .5, -R - L); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = h.kicked ? '#ffe070' : '#ffb35a'; ctx.beginPath(); ctx.arc(L * .5, -R - L, (2.5 + Math.random() * 2) * k, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
}
// 맹세의 검: 검은 날에 금빛 심. 떠 있을 땐 흔들리며 겨누고, 날아가면 꼬리빛. 되받아치면 하얗게 빛남
function drawBlade(b, sx, sy, a, k) {
  const held = b.hold > 0, on = clamp((G.t - b.born) / .25, 0, 1); if (on <= 0) return;
  const hot = held && b.hold < .3 ? 1 - b.hold / .3 : 0, glow = b.friendly ? '#fff3b0' : '#ffd23f';
  ctx.save(); ctx.translate(sx, sy - (20 + b.z * 42 + (held ? Math.sin(G.t * 5 + b.side * 2) * 2 : 0)) * k); ctx.rotate(a); ctx.scale(k * (.9 + on * .6), k * (.9 + on * .6)); ctx.globalAlpha = on;
  if (held) ctx.translate(-hot * 7, 0);   // 날아가기 직전 뒤로 당김
  else { ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(-70, 0, 0, 0); g.addColorStop(0, 'rgba(255,180,60,0)'); g.addColorStop(1, b.friendly ? 'rgba(255,240,170,.75)' : 'rgba(255,190,70,.6)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(0, -5); ctx.lineTo(0, 5); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.shadowColor = glow; ctx.shadowBlur = 8 + hot * 14;
  poly([-13, -4, 20, -3.2, 29, 0, 20, 3.2, -13, 4], b.friendly ? '#ffd23f' : '#3a3236'); ctx.shadowBlur = 0;
  ctx.strokeStyle = glow; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = b.friendly ? '#fff' : hot > .3 ? '#fff3b0' : '#ffb35a'; ctx.fillRect(-11, -.8, 32, 1.6);
  ctx.fillStyle = '#b08a4a'; ctx.fillRect(-16, -8, 3.5, 16); ctx.fillStyle = '#2a1a12'; ctx.fillRect(-26, -1.8, 10, 3.6); circ(-27, 0, 2.6, '#b08a4a');
  ctx.restore();
}
function drawProjectiles() {
  const k = view.S / 48;
  drawBombs(k);
  for (const b of G.proj) {
    const [sx, sy] = iso(b.x, b.y), a = dirToScreen(Math.atan2(b.vy, b.vx));
    if (b.kind === 'crescent') {
      ctx.save(); ctx.translate(sx, sy - 18 * k); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, b.life / .2);
      ctx.fillStyle = 'rgba(255,170,70,.85)'; ctx.beginPath(); ctx.arc(-6 * k, 0, 18 * k, -1.1, 1.1); ctx.arc(-14 * k, 0, 16 * k, 1.0, -1.0, true); ctx.fill();
      ctx.restore(); continue;
    }
    if (b.kind === 'fire') {
      const col = b.friendly ? ['#ffd23f', '#fff3b0'] : b.par ? ['#ff8a3a', '#ffe0a0'] : ['#ff2f6a', '#ffc0d0'];
      ctx.save(); ctx.translate(sx, sy - 18 * k); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = col[0]; ctx.globalAlpha = .45; ctx.beginPath(); ctx.ellipse(-5 * k, 0, 11 * k, 5 * k, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; circ(0, 0, 4.5 * k, col[0]); circ(0, 0, 2.3 * k, col[1]);
      ctx.restore(); continue;
    }
    if (b.kind === 'blade') { drawBlade(b, sx, sy, a, k); continue; }
    if (b.kind === 'net') {   // 그물: 돌며 날아오는 붉은 그물
      ctx.save(); ctx.translate(sx, sy - 16 * k); ctx.rotate(G.t * 7); ctx.strokeStyle = b.friendly ? '#ffd23f' : '#ff5a4a'; ctx.lineWidth = 1.6 * k;
      ctx.beginPath(); for (let j = 0; j < 6; j++) { const q = j / 6 * TAU; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(q) * 11 * k, Math.sin(q) * 7 * k); } ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 11 * k, 7 * k, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 6 * k, 3.8 * k, 0, 0, TAU); ctx.stroke();
      ctx.restore(); continue;
    }
    const L = b.big ? (b.big > 1 ? 1.9 : 1.4) : 1;   // 궁수장 화살: 길고 불씨 촉
    ctx.save(); ctx.translate(sx, sy - 20 * k); ctx.rotate(a);
    if (b.big && !b.friendly) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,150,60,.35)'; ctx.fillRect(-26 * k * L, -1.5 * k, 22 * k * L, 3 * k); ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = b.friendly ? '#ffd23f' : '#d8c39a'; ctx.fillRect(-14 * k * L, -1 * k, 18 * k * L, 2 * k);
    if (b.big && !b.friendly) poly([4 * k, -3.5 * k, 11 * k, 0, 4 * k, 3.5 * k], '#ffb35a'); else
    poly([4 * k, -3 * k, 9 * k, 0, 4 * k, 3 * k], b.friendly ? '#ffd23f' : '#c0c4cc');
    if (b.friendly) { ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10; ctx.fillRect(-14 * k, -1 * k, 18 * k, 2 * k); ctx.shadowBlur = 0; }
    ctx.restore();
  }
}
const isHot = c => c.charCodeAt(1) === 102 && c.charCodeAt(2) === 102;   // '#ff….' 불씨 색은 더해서 빛나게
function drawParticles(hot) {
  const k = view.S / 48;
  if (hot) ctx.globalCompositeOperation = 'lighter';
  for (const q of G.parts) { if (isHot(q.col) !== hot) continue; const [sx, sy] = iso(q.x, q.y); ctx.globalAlpha = 1 - q.life / q.max; ctx.fillStyle = q.col; const s = q.size * k; ctx.fillRect(sx - s / 2, sy - q.z * 22 * k - s / 2, s, s); }
  ctx.globalAlpha = 1;
  if (hot) ctx.globalCompositeOperation = 'source-over';
  if (hot !== settings.fx) return;   // 섬광은 조명이 켜지면 빛 처리 뒤에, 꺼지면 앞에서 그림
  for (const f of G.fx) {
    if (f.k !== 'spark') continue;
    const [sx, sy] = iso(f.x, f.y), kk = f.t / f.dur, r = (10 + kk * 22) * k;
    ctx.strokeStyle = f.blk ? '#cfe3ff' : '#fff3b0'; ctx.globalAlpha = 1 - kk; ctx.lineWidth = 2.5 * k; ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; ctx.moveTo(sx + Math.cos(a) * r * .35, sy - 24 * k + Math.sin(a) * r * .35); ctx.lineTo(sx + Math.cos(a) * r, sy - 24 * k + Math.sin(a) * r); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
}
// 기절한 적 머리 위를 도는 별
function drawDizzy() {
  const k = view.S / 48; ctx.fillStyle = '#ffe08a'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.5;
  for (const e of G.en) {
    if (!(e.dizzy > G.t) || e.st !== 'stagger') continue;
    const [sx, sy] = iso(e.x, e.y), sc = e.T.scale || (e.T.elite ? 1.55 : 1), y0 = sy - (50 * sc + 4) * k;
    for (let i = 0; i < 3; i++) { const a = G.t * 6 + i / 3 * TAU, x = sx + Math.cos(a) * 13 * sc * k, y = y0 + Math.sin(a) * 5 * sc * k, r = (4 + Math.sin(a)) * k;
      ctx.beginPath(); for (let j = 0; j < 10; j++) { const q = j / 10 * TAU + G.t * 3, R = j % 2 ? r * .45 : r; ctx.lineTo(x + Math.cos(q) * R, y + Math.sin(q) * R); } ctx.closePath(); ctx.stroke(); ctx.fill(); }
  }
}
function drawTexts() {
  const k = view.S / 48; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const n of G.nums) {
    const [sx, sy] = iso(n.x, n.y), y = sy - 50 * k - n.t * 40 * k, a = 1 - Math.max(0, n.t - .5) / .4;
    const st = { n: [13, '#e8e0d0'], crit: [22, '#ffd23f'], exec: [30, '#ffb35a'], block: [12, '#9fb6d6'], hurt: [17, '#ff4a5a'] }[n.k];
    const sc = n.k === 'crit' || n.k === 'exec' ? 1 + Math.max(0, .15 - n.t) * 4 : 1;
    ctx.globalAlpha = a; ctx.font = `${Math.round(st[0] * sc * Math.max(.85, k))}px ${FONT}`;
    ctx.lineWidth = 3; ctx.strokeStyle = '#000'; const v = typeof n.v === 'number' ? Math.round(n.v) : n.v, txt = n.k === 'block' ? `막힘 ${v}` : String(v);
    ctx.strokeText(txt, sx, y); ctx.fillStyle = st[1]; ctx.fillText(txt, sx, y);
  }
  for (const f of G.fx) {
    if (f.k !== 'text') continue;
    const [sx, sy] = iso(f.x, f.y), kk = f.t / f.dur, y = sy - 80 * k - kk * 26 * k;
    ctx.globalAlpha = 1 - Math.max(0, kk - .6) / .4; ctx.font = `${Math.round((f.big ? 24 : 16) * Math.max(.85, k) * (1 + Math.max(0, .1 - f.t) * 3))}px ${FONT}`;
    ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(f.txt, sx, y); ctx.fillStyle = f.col; ctx.fillText(f.txt, sx, y);
  }
  ctx.globalAlpha = 1;
}
// 화면 밖 적 방향 경고
function drawEdgeMarks() {
  const cx = view.W / 2, cy = view.H / 2, m = 22;
  for (const e of G.en) {
    if (e.st === 'dead' || e.st === 'spawn' || onScreen(e.x, e.y, -6)) continue;
    const [sx, sy] = iso(e.x, e.y), dx = sx - cx, dy = sy - 20 - cy;
    const s = Math.min((cx - m) / Math.abs(dx || 1), (cy - m) / Math.abs(dy || 1)), x = cx + dx * s, y = cy + dy * s, a = Math.atan2(dy, dx);
    const hot = e.st === 'wind', r = hot ? 12 + Math.sin(G.t * 25) * 2 : 8;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); poly([r, 0, -r * .7, -r * .8, -r * .7, r * .8], hot ? (e.atk.par ? '#ffd23f' : '#ff3b4a') : e.chief ? '#ff6a4a' : e.T.still ? '#be6eff' : 'rgba(230,220,200,.55)'); ctx.restore();
  }
}
// 가장자리 어둡게: 1/4 크기로 구워 늘려 찍음
function vignetteImg() {
  if (vignette) return vignette;
  const W = view.W, H = view.H; vignette = document.createElement('canvas'); const vw = vignette.width = Math.ceil(W / 4), vh = vignette.height = Math.ceil(H / 4), g = vignette.getContext('2d'); g.scale(vw / W, vh / H);
  const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.65)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H); return vignette;
}
function drawOverlay(rdt) {
  const W = view.W, H = view.H, p = G.p;
  // 떠다니는 재
  ctx.fillStyle = TH.ash; ctx.beginPath();   // 재 36개를 한 번에 채움
  for (const a of ash) { a.y -= a.v * rdt; a.w += rdt; if (a.y < -.02) { a.y = 1.02; a.x = Math.random(); } ctx.rect((a.x + Math.sin(a.w) * .01) * W, a.y * H, a.s * 1.6, a.s * 1.6); }
  ctx.fill();
  if (!settings.fx) ctx.drawImage(vignetteImg(), 0, 0, W, H);   // 조명이 켜져 있으면 빛 지도에 이미 섞여 있음
  if (p && p.awaken > 0) { ctx.strokeStyle = `rgba(255,120,40,${.25 + Math.sin(G.t * 8) * .1})`; ctx.lineWidth = 16; ctx.strokeRect(0, 0, W, H); }
  if (G.slowT > 0) { ctx.fillStyle = 'rgba(80,140,255,.10)'; ctx.fillRect(0, 0, W, H); }
  if (G.hurtFlash > 0) { ctx.fillStyle = `rgba(255,30,40,${G.hurtFlash * .5})`; ctx.fillRect(0, 0, W, H); }
  if (p && p.hp / p.maxHp < .3 && p.st !== 'dead') { ctx.strokeStyle = `rgba(255,30,40,${.25 + Math.sin(G.t * 6) * .15})`; ctx.lineWidth = 26; ctx.strokeRect(0, 0, W, H); }
  // 콤보 카운터
  const c = G.stats && G.stats.combo;
  if (c >= 3) {
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.font = `${Math.round(Math.min(44, H * .09))}px ${FONT}`;
    const x = W - 24, y = H * .36; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(c + ' HIT', x, y);
    ctx.fillStyle = c >= 30 ? '#ffd23f' : c >= 15 ? '#ffb35a' : '#efe6d6'; ctx.fillText(c + ' HIT', x, y);
  }
}

// ---------- 배경: 심연 위에 뜬 투기장 + 멀리 무너진 첨탑 (시차 스크롤) ----------
function buildBackdrop() {
  const W = view.W, H = view.H, d = Math.min(view.dpr, 1.5), TW = 900;
  const mk = (col, n, hMin, hMax, seed) => {
    const y0 = Math.max(0, Math.floor(H * (1 - hMax) - 50));   // 첨탑이 닿지 않는 위쪽은 잘라 내 칠하는 면적을 줄임
    const c = document.createElement('canvas'); c.width = TW * d; c.height = Math.ceil((H - y0) * d); const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, -y0 * d);
    let sd = seed; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const x = r() * TW, w = 14 + r() * 34, h = H * (hMin + r() * (hMax - hMin)), top = H - h, broken = r() < .7;
      g.beginPath(); g.moveTo(x - w / 2, H); g.lineTo(x - w / 2 * .8, top + w * .4);
      if (broken) { g.lineTo(x - w * .2, top + r() * 18); g.lineTo(x + w * .05, top + 10 + r() * 14); g.lineTo(x + w * .25, top - r() * 10); }
      else { g.lineTo(x, top - w * .9); }
      g.lineTo(x + w / 2 * .8, top + w * .4); g.lineTo(x + w / 2, H); g.fill();
      if (r() < .4) { g.fillRect(x - w * .9, top + h * .3, w * 1.8, 4); }
    }
    return { c, y0 };
  };
  // 하늘 그라데이션과 심연의 열기는 부드러운 색이라 1/4 크기로 구워 늘려 찍어도 티가 나지 않음
  const sw = Math.ceil(W / 4), sh = Math.ceil(H / 4), soft = paint => {
    const c = document.createElement('canvas'); c.width = sw; c.height = sh; const g = c.getContext('2d'); g.scale(sw / W, sh / H); paint(g); return c;
  };
  const sky = soft(g => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, TH.bg[0]); gr.addColorStop(.6, TH.bg[1]); gr.addColorStop(1, TH.bg[2]); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
  const haze = soft(g => { const gr = g.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * .9); gr.addColorStop(0, `rgba(${TH.haze},.22)`); gr.addColorStop(1, `rgba(${TH.haze},0)`); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
  bgLayers = { sky, haze, hy: Math.floor(H * .25), far: mk(TH.spire[0], 16, .35, .7, 11), near: mk(TH.spire[1], 9, .25, .55, 29), TW };
}
// 투기장 바닥과 앞쪽 낭떠러지가 확실히 덮는 화면 영역 (조금 안쪽으로 잡아 틈이 생기지 않게)
function floorCover() {
  const A = ARENA, h = view.S * 1.2 - 2, L = iso(-A - .3, A + .3), B = iso(A + .3, A + .3), R = iso(A + .3, -A - .3);
  return [iso(-A, -A), iso(A, -A), R, [R[0], R[1] + h], [B[0], B[1] + h], [L[0], L[1] + h], L, iso(-A, A)];
}
function drawBackdrop() {
  const W = view.W, H = view.H;
  if (!bgLayers) buildBackdrop();
  ctx.save();   // 화면 사각형에서 바닥 영역을 뺀 곳만 칠함 (보통 화면의 절반 넘게 절약)
  ctx.beginPath(); ctx.rect(0, 0, W, H); const P = floorCover(); ctx.moveTo(P[0][0], P[0][1]); for (const [x, y] of P) ctx.lineTo(x, y); ctx.closePath(); ctx.clip('evenodd');
  drawBackdropLayers(W, H);
  ctx.restore();
}
function drawBackdropLayers(W, H) {
  ctx.drawImage(bgLayers.sky, 0, 0, W, H);
  if (!settings.fx) return;
  const a = isoA(), cx = (cam.x - cam.y) * a, cy = (cam.x + cam.y) * a * ISO_Y;
  for (const [L, f, alpha] of [[bgLayers.far, .08, .9], [bgLayers.near, .18, 1]]) {
    const TW = bgLayers.TW, off = ((-cx * f) % TW + TW) % TW - TW, oy = -cy * f * .5 + H * .08 + L.y0;
    ctx.globalAlpha = alpha;
    for (let x = off; x < W; x += TW) ctx.drawImage(L.c, x, oy, TW, H - L.y0);
  }
  ctx.globalAlpha = 1;
  // 심연에서 올라오는 열기 (화면 위 1/4에는 없으므로 그 아래만)
  const hz = bgLayers.haze, hy = bgLayers.hy, k = hz.height / H;
  ctx.drawImage(hz, 0, hy * k, hz.width, hz.height - hy * k, 0, hy, W, H - hy);
}

// 뒤쪽 가장자리의 부서진 기둥 (화면 위쪽에만 있어 시야를 가리지 않음)
const PILLARS = [[-ARENA - .4, -7, 1.0, 0], [-ARENA - .4, -1, .7, 1], [-ARENA - .4, 5, .9, 1], [-7, -ARENA - .4, .8, 1], [0, -ARENA - .4, 1.05, 0], [6, -ARENA - .4, .65, 1]];
// 기둥은 움직이지 않으므로 기본 확대 배율로 한 번 그려 두고 찍음 (보스전 확대·축소는 이미지 크기로)
const pillarCache = new Map();
function drawPillar(x, y, h, broken) {
  const key = h + ':' + broken; let c = pillarCache.get(key);
  const kb = view.base / 48, d = view.dpr, W2 = 36, top = 12 + 120 * h + 16, bot = 12;   // 기둥 그림 범위 (기본 단위)
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(W2 * kb * d); c.height = Math.ceil((top + bot) * kb * d);
    const g = c.getContext('2d'), main = ctx; g.setTransform(kb * d, 0, 0, kb * d, W2 / 2 * kb * d, top * kb * d);
    ctx = g; pillarShape(h, broken); ctx = main; pillarCache.set(key, c);
  }
  const [sx, sy] = iso(x, y), k = view.S / 48;
  ctx.drawImage(c, sx - W2 / 2 * k, sy - top * k, W2 * k, (top + bot) * k);
}
function pillarShape(h, broken) {
  const H = 120 * h;
  ctx.save();
  const P = TH.pil; poly([-18, 0, 0, 9, 18, 0, 18, -8, 0, 1, -18, -8], P[0]); poly([-18, -8, 0, -17, 18, -8, 0, 1], P[1]);
  const top = -12 - H;
  poly([-11, -10, 0, -5, 0, top + 6, -11, top], P[2]); poly([0, -5, 11, -10, 11, top, 0, top + 6], P[3]);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 1; i < 4; i++) ctx.fillRect(-11, -10 - H * i / 4, 22, 2);
  if (broken) { poly([-11, top, -4, top - 9, 2, top - 2, 7, top - 14, 11, top, 0, top + 6], P[4]); }
  else { poly([-15, top - 2, 0, top - 9, 15, top - 2, 0, top + 5], P[4]); poly([-15, top - 2, 0, top + 5, 0, top + 10, -15, top + 3], P[2]); poly([0, top + 5, 15, top - 2, 15, top + 3, 0, top + 10], P[1]); }
  ctx.restore();
}

// ---------- 조명: 어두운 바탕에 빛을 더한 뒤 곱하기로 덮음 ----------
const LS = .5, LIGHTS = [], spriteCache = new Map();
let lightCv = null, lightCtx = null;
const hex2rgb = h => `${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)}`;
function lightSprite(col) {
  let c = spriteCache.get(col); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(.3, `rgba(${col},.6)`); gr.addColorStop(.65, `rgba(${col},.18)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); spriteCache.set(col, c); return c;
}
function addLight(x, y, r, col, a, glow = 0, h = .5) { if (a > .01) LIGHTS.push([x, y, r, col, Math.min(1, a), glow, h]); }
function collectLights() {
  LIGHTS.length = 0; const p = G.p;
  if (p.st !== 'dead') addLight(p.x, p.y, 6.2, '255,226,196', .9);
  if (p.awaken > 0) addLight(p.x, p.y, 3.4, '255,120,40', .55 + Math.sin(G.t * 12) * .1, .12);
  if (p.chargeLv) addLight(p.x, p.y, 2.2, p.chargeLv === 2 ? '255,210,63' : '255,138,74', .5, .15);
  for (const [x, y] of BRAZIERS) addLight(x, y, 5 + Math.sin(G.t * 9 + x) * .25, TH.fire, .95, .2, .7);
  for (const z of G.zones) { const al = Math.min(1, (z.dur - z.t) / .6); addLight(z.x, z.y, z.r + 1.5, '255,110,50', .55 * al, .1, 0); addLight(z.x, z.y, z.r, '170,80,255', .4 * al, .06, 0); }
  for (const e of G.en) {
    if (e.st === 'dead') continue;
    const t = e.T.draw || e.type;
    if (t === 'altar') addLight(e.x, e.y, 3.4 + Math.sin(G.t * 8 + e.id) * .2, '190,110,255', .75, .14, .9);
    else if (t === 'caster') addLight(e.x, e.y, 2, '190,110,255', .45, .06, .9);
    else if (t === 'ghoul' || t === 'hound') addLight(e.x, e.y, 1.4, '255,120,50', .35);
    else if (t === 'witch') addLight(e.x, e.y, 3.5, '255,120,60', .6, .1, .9);
    else if (t === 'orden') addLight(e.x, e.y, 3, '255,170,90', e.p2 ? .65 : .4, e.p2 ? .1 : 0, .9);   // 금 간 종에서 새는 빛
    else if (t === 'sera' && e.st !== 'downed') addLight(e.x, e.y, 2.4, '220,235,255', .3, 0, .8);
    else if (t === 'oath') addLight(e.x, e.y, 3, '255,110,40', e.p2 ? .7 : .45, e.p2 ? .12 : 0, .8);
    else if (t === 'varkus') { if (e.under) addLight(e.x, e.y, 2.2, '255,110,40', e.surf ? .8 : .4, e.surf ? .12 : 0, 0); else if (!(e.shell > 0)) addLight(e.x, e.y, 3.2, '255,120,50', e.p2 ? .75 : .35 + Math.sin(G.t * 2.2) * .12, e.p2 ? .14 : 0, .6); }   // 갈라진 틈이 숨 쉬듯
    if (e.st === 'wind') {
      const A = e.atk, f = clamp(e.t / A.wind, 0, 1);
      if (A.k === 'mark' || A.k === 'blink' || A.k === 'summon' || A.k === 'cage' || A.k === 'rain' || A.k === 'link' || BOMB_K[A.k]) { addLight(e.x, e.y, 2.6, '190,110,255', .4 + .5 * f, .15 * f, .5); continue; }
      const col = A.par ? '255,210,63' : '255,59,74';
      if (A.k === 'leap') { addLight(e.tx, e.ty, A.r + 1.4, col, .3 + .5 * f, .08 * f, 0); continue; }
      if (A.k === 'toll') { addLight(e.x, e.y, 4.5, '255,200,120', .3 + .5 * f, .1 * f, 0); continue; }
      if (A.k === 'burrow' || A.k === 'shell' || A.k === 'ward' || A.k === 'hop' || A.k === 'blades') continue;
      if (A.k === 'chain' || A.k === 'assist') { const L = A.k === 'chain' ? A.r : assistLen(e); addLight(e.x + Math.cos(e.face) * L * .5, e.y + Math.sin(e.face) * L * .5, L * .6 + 1.2, col, .3 + .5 * f, .08 * f, 0); continue; }
      if (A.k === 'tail') { addLight(e.x - Math.cos(e.face) * A.r * .45, e.y - Math.sin(e.face) * A.r * .45, A.r + 1.4, col, .3 + .5 * f, .08 * f, 0); continue; }
      if (A.k === 'breath') { addLight(e.x + Math.cos(e.face) * .8, e.y + Math.sin(e.face) * .8, 2 + f * 1.5, '255,140,50', .4 + .6 * f, .2 * f, .5); }
      if (A.k === 'cross') { addLight(e.x, e.y, A.r * .7 + 1.4, col, .3 + .5 * f, .08 * f, 0); continue; }
      const off = A.k === 'line' || A.k === 'fissure' ? A.r * .5 : A.k === 'cone' || A.k === 'breath' ? A.r * .45 : A.k === 'volley' ? 3 : 0;
      addLight(e.x + Math.cos(e.face) * off, e.y + Math.sin(e.face) * off, (A.k === 'line' || A.k === 'fissure' ? A.r * .6 : A.k === 'volley' ? 3.5 : A.k === 'ring' ? 3.5 : A.r) + 1.4, col, .3 + .5 * f, .08 * f, 0);
    } else if (e.st === 'broken') addLight(e.x, e.y, 2, '255,210,63', .35 + Math.sin(G.t * 14) * .1);
  }
  for (const h of G.hz) if (h.kind === 'burn') addLight(h.x, h.y, h.r + 1.2, '255,110,40', .5 * Math.min(1, (h.life - h.t) / .6), .08, 0);
  for (const h of G.hz) if (h.kind !== 'wave' && h.kind !== 'burn' && !h.done && h.t >= h.show) { const f = clamp(h.t / h.wind, 0, 1); addLight(h.x, h.y, h.r + 1, h.kind === 'lava' ? '255,110,40' : '255,59,74', .25 + .45 * f, .06 * f, 0); }
  for (const b of G.proj) addLight(b.x, b.y, b.friendly ? 2 : b.kind === 'fire' ? 1.8 : 1.4, b.friendly ? '255,210,63' : b.kind === 'fire' ? (b.par ? '255,150,60' : '255,60,110') : '255,226,170', b.kind === 'fire' ? .7 : .55, b.friendly || b.kind === 'fire' ? .25 : 0);
  for (const f of G.fx) {
    const k = f.t / f.dur;
    if (f.k === 'spark') addLight(f.x, f.y, f.blk ? 1.8 : 2.6, f.blk ? '190,215,255' : '255,232,170', (1 - k), .3);
    else if (f.k === 'ring') addLight(f.x, f.y, f.r1 + 1, hex2rgb(f.col), (1 - k) * .8, .18, .2);
    else if (f.k === 'slash') addLight(f.x + Math.cos(f.a) * f.r * .5, f.y + Math.sin(f.a) * f.r * .5, f.r * .9, hex2rgb(f.col), (1 - k) * .5, .05, .2);
    else if (f.k === 'light') addLight(f.x, f.y, f.r, f.col, (1 - k) * f.a, f.a * .4 * (1 - k));
    else if (f.k === 'flame') addLight(f.x + Math.cos(f.a) * f.r * .5, f.y + Math.sin(f.a) * f.r * .5, f.r * .7, '255,130,40', (1 - k) * .9, .2 * (1 - k), .3);
  }
}
function lightPass() {
  const w = Math.ceil(view.W * LS), h = Math.ceil(view.H * LS);
  if (!lightCv) { lightCv = document.createElement('canvas'); lightCtx = lightCv.getContext('2d'); }
  if (lightCv.width !== w || lightCv.height !== h) { lightCv.width = w; lightCv.height = h; }
  const L = lightCtx, S = view.S;
  collectLights();
  L.globalCompositeOperation = 'source-over'; L.globalAlpha = 1;
  L.fillStyle = G.slowT > 0 ? TH.ambSlow : TH.amb;   // 그림자는 푸른 보랏빛, 빛은 따뜻하게 → 색 보정 역할
  L.fillRect(0, 0, w, h);
  L.globalCompositeOperation = 'lighter';
  for (const [x, y, r, col, a, , hh] of LIGHTS) {
    const [sx, sy] = iso(x, y), rx = r * S, ry = r * S * .7, cy = sy - hh * S * .5;
    if (sx + rx < 0 || sx - rx > view.W || cy + ry < 0 || cy - ry > view.H) continue;
    L.globalAlpha = a; L.drawImage(lightSprite(col), (sx - rx) * LS, (cy - ry) * LS, rx * 2 * LS, ry * 2 * LS);
  }
  L.globalAlpha = 1;
  L.globalCompositeOperation = 'source-over'; L.drawImage(vignetteImg(), 0, 0, w, h);   // 비네트도 여기서 같이 곱해짐
  screenT(ctx);
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(lightCv, 0, 0, view.W, view.H);
  // 강한 빛은 한 번 더 더해서 번지는 느낌(블룸 흉내)
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, col, , glow, hh] of LIGHTS) {
    if (!glow) continue;
    const [sx, sy] = iso(x, y), rx = r * S * .55, ry = r * S * .45, cy = sy - hh * S * .5;
    ctx.globalAlpha = glow; ctx.drawImage(lightSprite(col), sx - rx, cy - ry, rx * 2, ry * 2);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

function render(rdt) {
  screenT(ctx);
  if (!G.p) { ctx.fillStyle = '#0b090d'; ctx.fillRect(0, 0, view.W, view.H); return; }   // 게임 중에는 배경이 화면 전체를 덮음
  drawBackdrop();
  drawGround();
  screenT(ctx);
  const list = G.en.map(e => [e.x + e.y, () => drawEnemy(e)]);
  list.push([G.p.x + G.p.y + .01, () => G.p.trap && G.p.trap.kind !== 'net' ? drawTrapBell(G.p) : (drawPlayer(G.p), G.p.trap && drawNetTrap(G.p))]);   // 종에 갇히면 종만 보임, 그물은 몸 위에 덮임
  for (const [x, y] of BRAZIERS) list.push([x + y, () => drawBrazier(x, y)]);
  for (const [x, y, h, b] of PILLARS) list.push([x + y, () => drawPillar(x, y, h, b)]);
  list.sort((a, b) => a[0] - b[0]); for (const [, f] of list) f();
  if (G.W && G.W.mod === 'fog' && G.mode === 'play') drawFog();
  drawLinks(); drawProjectiles(); drawParticles(false);
  if (settings.fx) { lightPass(); sampleGhost(G.p); drawGhosts(); }
  drawPlayerXray();
  drawParticles(true);
  for (const e of G.en) drawEnemyUI(e);
  drawDizzy(); drawTexts(); drawEdgeMarks(); drawOverlay(rdt);
}
