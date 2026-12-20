// audio.js: 효과음과 배경음악. 모두 WebAudio로 실시간 합성한다 (음원 파일 없음).
// 배경음악은 녹음된 곡을 반복하지 않는다. 막마다 정한 조성·악기·템포 안에서
// 코드 진행, 선율 동기, 반주 음형, 북 패턴, 구간(잔잔함/반주/선율/쉼)을 마디마다 새로 짓는다.
// 전투 강도(남은 적, 보스, 체력)에 따라 악기 층이 늘고 준다.

let actx = null, noiseBuf = null;
const AU = { hbT: 0, wt: 0 };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const apick = a => a[Math.floor(Math.random() * a.length)];
function wpick(L) { let r = Math.random() * L.reduce((s, x) => s + x[1], 0); for (const x of L) { r -= x[1]; if (r <= 0) return x[0]; } return L[0][0]; }

// 첫 터치·키 입력 때 소리를 켬 (브라우저 자동 재생 제한)
function audioInit() {
  if (actx) { if (actx.state === 'suspended' && !document.hidden) actx.resume().catch(() => { }); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { actx = new AC({ latencyHint: 'interactive' }); } catch (e) { actx = new AC(); }
    const sr = actx.sampleRate;
    noiseBuf = actx.createBuffer(1, sr * 2, sr);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    buildGraph();
    if (actx.state === 'suspended') actx.resume().catch(() => { });
    AU.timer = setInterval(audioTick, 25);
  } catch (e) { actx = null; }
}
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) addEventListener(ev, audioInit, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (!actx) return;
  if (document.hidden) actx.suspend().catch(() => { }); else actx.resume().catch(() => { });
});

// ---------- 신호 경로 ----------
function aGain(v, to) { const g = actx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
function aPan(p, to) { let n; if (actx.createStereoPanner) { n = actx.createStereoPanner(); n.pan.value = p; } else n = actx.createGain(); n.connect(to); return n; }
function aFlt(type, f, q, to) { const b = actx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
// 석실 잔향: 지수 감쇠 노이즈를 점점 어둡게 깎은 임펄스 응답
function makeIR(sec, dec) {
  const sr = actx.sampleRate, n = Math.floor(sr * sec), b = actx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0;
    for (let i = 0; i < n; i++) { const k = i / n, a = .55 - .45 * k; y += ((Math.random() * 2 - 1) - y) * a; d[i] = y * Math.pow(1 - k, dec); }
  }
  return b;
}
function buildGraph() {
  const comp = actx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
  comp.connect(actx.destination); AU.comp = comp;
  AU.master = aGain(.9, comp);
  AU.rev = actx.createConvolver(); AU.rev.buffer = makeIR(2.3, 3); AU.rev.connect(aGain(.6, AU.master));
  // 음악: 볼륨 → 덕킹 → 먹먹함(일시정지) → 마스터. 잔향 송신도 같은 볼륨을 따름
  AU.musF = aFlt('lowpass', 18000, .7, AU.master);
  AU.duck = aGain(1, AU.musF);
  AU.mus = aGain(0, AU.duck);
  AU.musWet = aGain(0, AU.rev);
  const mDry = aGain(1, AU.mus), mWet = aGain(1, AU.musWet);
  const mk = (p, w) => { const n = aPan(p, mDry); n.connect(aGain(w, mWet)); return n; };
  AU.mp = [mk(-.35, .12), mk(0, .12), mk(.35, .12)];     // 악기 자리: 왼쪽·가운데·오른쪽 (잔향 적게)
  AU.mpw = [mk(-.4, .5), mk(0, .5), mk(.4, .5)];         // 잔향 많이
  // 효과음: 화면 위치에 따라 다섯 자리로 나눔
  AU.sfx = aGain(settings.sfxVol, AU.master);
  AU.sfxWet = aGain(settings.sfxVol * .5, AU.rev);
  AU.sp = [-.6, -.3, 0, .3, .6].map(p => aPan(p, AU.sfx));
}

// ---------- 합성 부품 ----------
function aOsc(type, f, t, end, to, det = 0) { const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(to); o.start(t); o.stop(end + .05); return o; }
// 빠르게 올라갔다가 지수로 사라지는 음량
function aPerc(o, t, peak, dec, atk = .003) { const g = aGain(0, o); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + dec); return g; }
// 붙임·유지·놓음
function aEnv(g, t, a, peak, d, rel) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); const e = t + Math.max(a, d); g.gain.setValueAtTime(peak, e); g.gain.linearRampToValueAtTime(0, e + rel); return e + rel; }
function aTn(o, t, type, f0, f1, dur, vol, atk = .002) { const s = aOsc(type, f0, t, t + dur, aPerc(o, t, vol, dur, atk)); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); return s; }
function aNz(o, t, dur, vol, ft, f0, f1 = f0, q = 1, atk = .002) {
  const s = actx.createBufferSource(), fl = aFlt(ft, f0, q, aPerc(o, t, vol, dur, atk));
  fl.frequency.setValueAtTime(f0, t); if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  s.buffer = noiseBuf; s.connect(fl); s.start(t, Math.random() * 1.4); s.stop(t + dur + .05);
}
// 금속 울림: 정수배가 아닌 배음 여럿
function aMt(o, t, f, dur, vol, parts = [1, 2.76, 5.4, 8.9]) { parts.forEach((r, i) => aTn(o, t, 'sine', f * r, f * r * .997, dur / (1 + i * .5), vol / (1 + i * .7))); }
// FM 종소리
function aFm(o, t, f, ratio, idx, dur, vol) {
  const c = aOsc('sine', f, t, t + dur, aPerc(o, t, vol, dur, .003)), mg = aGain(0);
  aOsc('sine', f * ratio, t, t + dur, mg);
  mg.gain.setValueAtTime(f * idx, t); mg.gain.exponentialRampToValueAtTime(f * .02 + 1, t + dur); mg.connect(c.frequency);
}
function aDuck(to, dur) {
  if (!AU.duck) return; const g = AU.duck.gain, t = actx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + .06); g.setTargetAtTime(1, t + .25, dur / 3);
}

// ---------- 효과음 ----------
function aOut(t, vol, pan, wet) {
  const g = aGain(vol, AU.sp[pan]);
  if (wet) g.connect(aGain(wet, AU.sfxWet));
  return g;
}
const SGAP = { hit: .035, block: .05, swing: .03, eswing: .06, slam: .06, arrow: .06, fire: .07, spawn: .14, die: .05, telY: .08, telR: .08, cast: .15, bark: .15, fuse: .1, leap: .1,
  bell: .2, echo: .08, chain: .15, hz_lance: .08, dig: .2, breath: .3, shell: .2, boom: .06, hz_lava: .08, hz_shard: .08, hz_curse: .08, hzw_lava: .3, hzw_shard: .3, curse: .15, charge: .05, ui: .05 };
const sLast = {};
let sBudget = 0, sBudgetT = 0;
// src: 소리가 나는 곳 (적·위험 지대). 화면 왼쪽이면 왼쪽에서 들림
function sfx(k, src, mul = 1) {
  if (!actx || actx.state !== 'running' || !(settings.sfxVol > 0)) return;
  const t = actx.currentTime;
  if (SGAP[k] && t - (sLast[k] || -9) < SGAP[k]) return;
  sLast[k] = t;
  if (t - sBudgetT > .1) { sBudgetT = t; sBudget = 0; }
  if (++sBudget > 14) return;   // 한꺼번에 너무 많이 겹치지 않게
  let pan = 2, vol = mul * rand(.85, 1.08);
  if (src && src !== G.p && view.W) {
    const [sx] = iso(src.x, src.y), u = clamp((sx / view.W - .5) * 1.6, -1, 1);
    pan = Math.round((u + 1) * 2);
    if (!onScreen(src.x, src.y, 0)) vol *= .6;
  }
  try { SFX[k] && SFX[k](t, rand(.94, 1.06), vol, pan); } catch (e) { }
}
// 적이 공격을 준비할 때: 노란 공격은 맑은 금속음, 빨간 공격은 낮게 빨아들이는 소리
function sfxTel(e, A) {
  const mul = e.T.boss ? 1.6 : e.T.elite ? 1.2 : .7;
  if (A.boom) sfx('fuse', e);
  else if (A.k === 'mark' || A.k === 'blink' || A.k === 'summon' || A.k === 'cage' || A.k === 'link') sfx('cast', e, mul);
  else if (e.type === 'hound') sfx('bark', e);
  else if (A.k === 'leap') sfx('leap', e, mul);
  else if (A.k === 'toll') sfx('telR', e, mul * 1.3);
  else if (A.k === 'burrow') sfx('dig', e, mul);
  else if (A.k === 'spears') sfx('cast', e, mul);
  else if (A.k === 'breath') { sfx('telR', e, mul); sfx('inhale', e, mul); }
  else if (A.k === 'shell') sfx('shell', e, mul * .7);
  else if (A.k === 'ward') sfx('cast', e, mul);
  else if (A.k === 'hop') return;
  else if (A.k === 'rain' || A.k === 'net') sfx('telR', e, mul);
  else if (A.k === 'snipe') sfx('telY', e, mul * .8);
  else if (A.k === 'toss' || A.k === 'string' || A.k === 'keg' || A.k === 'barrage') sfx('fuse', e, mul * .5);
  else sfx(A.par ? 'telY' : 'telR', e, mul);
}
const SFX = {
  swing(t, r, v, p) { aNz(aOut(t, v, p), t, .16, .2, 'bandpass', 700 * r, 2800 * r, 1.3, .035); },
  eswing(t, r, v, p) { aNz(aOut(t, v, p), t, .22, .17, 'bandpass', 350 * r, 1500 * r, 1.2, .06); },
  slam(t, r, v, p) { const o = aOut(t, v, p, .2); aTn(o, t, 'sine', 110 * r, 38, .35, .5); aNz(o, t, .35, .4, 'lowpass', 900, 160, .8); },
  leap(t, r, v, p) { aNz(aOut(t, v, p), t, .55, .16, 'bandpass', 220 * r, 1300 * r, 1.4, .35); },
  hit(t, r, v, p) { const o = aOut(t, v, p, .06); aTn(o, t, 'sine', 165 * r, 55, .1, .45); aNz(o, t, .07, .38, 'bandpass', 1400 * r, 700, 1); aNz(o, t, .03, .16, 'highpass', 3800, 3800, .7); },
  heavy(t, r, v, p) { const o = aOut(t, v, p, .18); aTn(o, t, 'sine', 125 * r, 36, .28, .6); aNz(o, t, .3, .5, 'lowpass', 1300, 260, .8); aNz(o, t, .05, .22, 'highpass', 2600, 2600, .7); },
  block(t, r, v, p) { const o = aOut(t, v, p, .15); aMt(o, t, 640 * r, .28, .08); aNz(o, t, .05, .24, 'highpass', 2600, 2600, .8); aTn(o, t, 'sine', 190, 120, .06, .2); },
  parry(t, r, v, p) { const o = aOut(t, v, p, .55); aMt(o, t, 1180 * r, .9, .11, [1, 2.41, 3.98, 6.2]); aFm(o, t, 2350 * r, 1.41, 2, .7, .045); aNz(o, t, .06, .32, 'highpass', 4500, 4500, .7); aTn(o, t, 'sine', 150, 70, .1, .3); },
  dodge(t, r, v, p) { aNz(aOut(t, v, p), t, .2, .15, 'bandpass', 380 * r, 1500 * r, 1.4, .05); },
  perfect(t, r, v, p) { const o = aOut(t, v, p, .5); aNz(o, t, .26, .16, 'bandpass', 300, 2100, 1.2, .05); aTn(o, t, 'sine', 440, 1320, .45, .12, .02); aTn(o, t + .05, 'sine', 880, 2640, .4, .045, .02); },
  hurt(t, r, v, p) { const o = aOut(t, v, p); aTn(o, t, 'sine', 100, 42, .2, .5); aNz(o, t, .15, .4, 'lowpass', 1000, 300, 1); aTn(aFlt('lowpass', 900, 1, o), t, 'sawtooth', 190 * r, 95 * r, .16, .12); },
  break(t, r, v, p) { const o = aOut(t, v, p, .3); aNz(o, t, .35, .33, 'highpass', 2400, 1200, .8); aMt(o, t, 330 * r, .6, .09, [1, 1.41, 2.3, 3.7]); aTn(o, t, 'sine', 115, 45, .3, .4); },
  exec(t, r, v, p) { const o = aOut(t, v, p, .45); aTn(o, t, 'sine', 95, 28, .8, .7); aNz(o, t, .7, .5, 'lowpass', 650, 120, .9); aMt(o, t + .02, 210 * r, 1, .07, [1, 1.5, 2.2, 3.1]); aNz(o, t, .08, .28, 'highpass', 3000, 3000, .7); aDuck(.45, 1.2); },
  skill(t, r, v, p) { const o = aOut(t, v, p, .15); aNz(o, t, .26, .26, 'bandpass', 500 * r, 3200 * r, 1.3, .03); aTn(aFlt('lowpass', 1500, 1, o), t, 'sawtooth', 160 * r, 480 * r, .22, .1, .03); },
  ult(t, r, v, p) { const o = aOut(t, v, p, .7); aTn(o, t, 'sine', 75, 24, 1.4, .7); aNz(o, t, 1.1, .45, 'lowpass', 520, 90, .8); aFm(o, t, 196, 1.5, 3, 1.6, .05); aFm(o, t, 294, 1.5, 2, 1.6, .04); aNz(o, t, .1, .26, 'highpass', 3000, 3000, .7); aDuck(.4, 1.8); },
  charge(t, r, v, p) { const o = aOut(t, v, p, .35), f = G.p && G.p.chargeLv === 2 ? 880 : 587; aTn(o, t, 'sine', f, f * 1.01, .3, .1); aFm(o, t, f * 2, 2, 1, .3, .02); },
  arrow(t, r, v, p) { const o = aOut(t, v, p); aNz(o, t, .14, .16, 'bandpass', 2800 * r, 1500 * r, 3, .01); aTn(o, t, 'triangle', 230, 150, .05, .12); },
  potion(t, r, v, p) { const o = aOut(t, v, p, .3); for (let i = 0; i < 5; i++) { const f = rand(380, 900); aTn(o, t + i * .05, 'sine', f, f * 1.7, .08, .09, .005); } aTn(o, t + .25, 'sine', 660, 990, .4, .07, .02); },
  boom(t, r, v, p) { const o = aOut(t, v, p, .3); aTn(o, t, 'sine', 85 * r, 28, .5, .65); aNz(o, t, .55, .5, 'lowpass', 1000, 150, .8); aNz(o, t + .05, .7, .06, 'bandpass', 3500, 2400, .8, .1); },
  blink(t, r, v, p) { const o = aOut(t, v, p, .5); aTn(o, t, 'sine', 900 * r, 300 * r, .28, .12); aTn(o, t + .03, 'triangle', 1400 * r, 500 * r, .22, .05); aNz(o, t, .2, .07, 'highpass', 5000, 5000, .7, .03); },
  cast(t, r, v, p) { const o = aOut(t, v, p, .5); aTn(o, t, 'triangle', 262 * r, 523 * r, .55, .06, .25); aTn(o, t, 'triangle', 370 * r, 740 * r, .55, .045, .25); aNz(o, t, .5, .06, 'bandpass', 1800, 4200, 3, .3); },
  curse(t, r, v, p) { const o = aOut(t, v, p, .4); aTn(o, t, 'triangle', 220 * r, 110 * r, .4, .1); aNz(o, t, .3, .14, 'bandpass', 650, 400, 1.5, .03); },
  fire(t, r, v, p) { const o = aOut(t, v, p, .15); aNz(o, t, .22, .2, 'bandpass', 900 * r, 2200 * r, 1, .02); aTn(o, t, 'sine', 320 * r, 170, .16, .09); },
  fuse(t, r, v, p) { const o = aOut(t, v, p); aNz(o, t, 1, .1, 'bandpass', 1500, 6000, 2, .8); aTn(o, t, 'sine', 200, 720, 1, .05, .85); },
  bark(t, r, v, p) { const o = aOut(t, v, p), fl = aFlt('bandpass', 950 * r, 2.5, o); for (const d of [0, .14]) { aTn(fl, t + d, 'sawtooth', 330 * r, 200 * r, .1, .35, .01); aNz(o, t + d, .08, .12, 'bandpass', 1200, 700, 2); } },
  telY(t, r, v, p) { aFm(aOut(t, v, p, .35), t, 1568, 3.01, 1.1, .4, .055); },
  telR(t, r, v, p) { const o = aOut(t, v, p, .2); aNz(o, t, .3, .16, 'bandpass', 180, 700, 1.8, .22); aTn(o, t, 'sine', 70, 110, .3, .2, .2); },
  roar(t, r, v, p) { const o = aOut(t, v, p, .45), fl = aFlt('lowpass', 750, 2, o); aTn(fl, t, 'sawtooth', 92, 58, 1.2, .3, .15); aTn(fl, t, 'sawtooth', 97, 61, 1.2, .25, .15); aNz(o, t, 1.1, .3, 'bandpass', 520, 260, 1.2, .2); aTn(o, t, 'sine', 55, 32, 1.2, .45, .1); aDuck(.5, 1.6); },
  die(t, r, v, p) { const o = aOut(t, v, p); aNz(o, t, .35, .18, 'bandpass', 900 * r, 250, 1.2, .01); aTn(o, t, 'sine', 130 * r, 55, .15, .22); for (let i = 0; i < 4; i++) aNz(o, t + .04 + Math.random() * .2, .025, .1, 'highpass', rand(2500, 4500)); },
  pdie(t, r, v, p) { const o = aOut(t, v, 2, .5); aTn(o, t, 'sine', 160, 36, 1.5, .5); aNz(o, t, 1.3, .38, 'lowpass', 700, 90, .8); aDuck(.2, 3); },
  bell(t, r, v, p) { const o = aOut(t, v, p, .8); aMt(o, t, 98 * r, 2.4, .16, [1, 2, 2.76, 4.07, 5.4]); aFm(o, t, 196 * r, 1.41, 1.5, 1.8, .05); aTn(o, t, 'sine', 70, 40, .45, .45); aNz(o, t, .08, .25, 'bandpass', 1800, 1200, 1); aDuck(.6, 1); },
  // 바르쿠스: 땅을 파고드는 낮은 우르릉, 화로 숨결(빨아들임 → 불길), 굳는 껍질(돌 갈리는 소리)
  dig(t, r, v, p) { const o = aOut(t, v, p, .2); aNz(o, t, .5, .32, 'lowpass', 300 * r, 90, .9, .05); aTn(o, t, 'sine', 52 * r, 38, .45, .4, .03); for (let i = 0; i < 3; i++) aNz(o, t + i * .09 + Math.random() * .05, .05, .1, 'bandpass', rand(500, 900), 400, 1.5); },
  // 카일의 사슬: 쇠고리가 촤르르 풀리는 소리 / 세라의 창날이 바닥에 꽂힘
  chain(t, r, v, p) { const o = aOut(t, v, p, .2); for (let i = 0; i < 7; i++) aFm(o, t + i * .03, rand(1400, 2600) * r, 1.41, .6, .09, .03); aNz(o, t, .25, .12, 'bandpass', 3000, 1500, 2, .02); },
  hz_lance(t, r, v, p) { const o = aOut(t, v, p, .3); aMt(o, t, 520 * r, .5, .07, [1, 2.3, 3.9]); aNz(o, t, .12, .2, 'highpass', 3000, 3000, .8); aTn(o, t, 'sine', 140, 60, .18, .3); },
  inhale(t, r, v, p) { const o = aOut(t, v, p, .2); aNz(o, t, .8, .14, 'bandpass', 500 * r, 1800 * r, 1.2, .7); },
  breath(t, r, v, p) { const o = aOut(t, v, p, .5); aNz(o, t, .75, .45, 'bandpass', 700 * r, 260, .7, .03); aNz(o, t, .7, .22, 'highpass', 2200, 1400, .7, .05); aTn(aFlt('lowpass', 500, 1, o), t, 'sawtooth', 70 * r, 50, .7, .22, .04); aDuck(.6, .8); },
  shell(t, r, v, p) { const o = aOut(t, v, p, .2); for (let i = 0; i < 5; i++) aNz(o, t + i * .06, .07, .2, 'bandpass', rand(300, 700) * r, 300, 2); aTn(o, t, 'sine', 90 * r, 55, .35, .35); },
  echo(t, r, v, p) { const o = aOut(t, v, p, .8); aMt(o, t, 196 * r, 1.1, .07, [1, 2.76, 5.4]); aNz(o, t, .25, .2, 'lowpass', 700, 150, .8); },
  hz_lava(t, r, v, p) { SFX.boom(t, r, v, p); aNz(aOut(t, v, p), t + .1, .9, .08, 'bandpass', 2500, 1500, .7, .2); },
  hz_shard(t, r, v, p) { const o = aOut(t, v, p, .5); for (let i = 0; i < 6; i++) aFm(o, t + i * .025, rand(1800, 4200), 1.5, 1, .5, .035); aNz(o, t, .18, .18, 'highpass', 5000, 5000, .7); aTn(o, t, 'sine', 120, 50, .2, .3); },
  hz_curse(t, r, v, p) { const o = aOut(t, v, p, .4); aTn(o, t, 'sine', 300, 70, .3, .3); aFm(o, t, 155, 1.7, 2, .5, .07); },
  hzw_lava(t, r, v, p) { const o = aOut(t, v, p); aNz(o, t, .9, .2, 'lowpass', 220, 120, .8, .5); aTn(o, t, 'sine', 48, 60, .9, .2, .5); },
  hzw_shard(t, r, v, p) { const o = aOut(t, v, p, .5); aFm(o, t, 2637, 1.5, .8, .9, .02); aNz(o, t, .8, .05, 'highpass', 6000, 6000, .7, .6); },
  spawn(t, r, v, p) { const o = aOut(t, v, p, .2); aNz(o, t, .35, .09, 'bandpass', 300, 950, 1.2, .1); aTn(o, t, 'sine', 95, 60, .3, .09, .05); },
  heart(t, r, v) { const o = aOut(t, v, 2); aTn(o, t, 'sine', 64, 42, .15, .5); aTn(o, t + .2, 'sine', 56, 38, .15, .32); },
  ui(t, r, v) { aTn(aOut(t, v, 2), t, 'triangle', 1100, 900, .06, .06); },
  // 음악과 같은 조로 울리는 신호음
  wave() { stinger('horn'); }, reinf() { stinger('reinf'); }, clear() { stinger('clear'); }, perk() { stinger('perk'); },
};

// ---------- 악기 (음악) ----------
const INS = {
  pad(t, m, d, v, o) {
    const g = aGain(0, o), f = aFlt('lowpass', 600, .7, g), end = aEnv(g, t, .8, .04 * v, d, 1.4);
    f.frequency.setValueAtTime(450 + 400 * v, t); f.frequency.linearRampToValueAtTime(900 + 500 * v, t + Math.min(d, 3));
    aOsc('sawtooth', mtof(m), t, end, f, -8); aOsc('sawtooth', mtof(m), t, end, f, 8);
  },
  dark(t, m, d, v, o) {
    const g = aGain(0, o), f = aFlt('lowpass', 380, 3, g), end = aEnv(g, t, 1, .045 * v, d, 1.6);
    f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(700, t + d * .5); f.frequency.linearRampToValueAtTime(380, t + d + 1);
    aOsc('sawtooth', mtof(m), t, end, f, -5); aOsc('square', mtof(m) / 2, t, end, aGain(.35, f), 5);
  },
  choir(t, m, d, v, o) {
    const g = aGain(0, o), end = aEnv(g, t, .9, .13 * v, d, 1.5), sum = aGain(1);
    for (const [ff, q, a] of [[650, 5, 1], [1100, 7, .55], [2500, 9, .25]]) sum.connect(aFlt('bandpass', ff, q, aGain(a, g)));
    const lg = aGain(10), l = actx.createOscillator(); l.frequency.value = rand(4.6, 5.6); l.connect(lg); l.start(t); l.stop(end + .05);
    for (const det of [-7, 6]) lg.connect(aOsc('sawtooth', mtof(m), t, end, sum, det).detune);
  },
  harp(t, m, d, v, o) {
    const f = mtof(m), dec = clamp(1.8 + (70 - m) * .03, .8, 2.6);
    aOsc('triangle', f, t, t + dec, aPerc(o, t, .11 * v, dec)); aOsc('sine', f * 2, t, t + dec * .4, aPerc(o, t, .03 * v, dec * .4));
  },
  dulc(t, m, d, v, o) {
    const f = mtof(m), dec = 1.1, fl = aFlt('lowpass', 3200, 1.5, aPerc(o, t, .09 * v, dec));
    fl.frequency.setValueAtTime(3400, t); fl.frequency.exponentialRampToValueAtTime(500, t + .35);
    aOsc('sawtooth', f, t, t + dec, fl); aOsc('sawtooth', f, t, t + dec, fl, 7);
  },
  bell(t, m, d, v, o) { const f = mtof(m); aFm(o, t, f, 3.5, 2.2, 2.6, .065 * v); aOsc('sine', f * 2.01, t, t + 1.2, aPerc(o, t, .015 * v, 1.2)); },
  reed(t, m, d, v, o) {
    const g = aGain(0, o), end = aEnv(g, t, .06, .1 * v, d, .18), fl = aFlt('lowpass', 1200 + 500 * v, 2.5, g);
    const s = aOsc('sawtooth', mtof(m), t, end, fl), lg = aGain(0), l = actx.createOscillator();
    l.frequency.value = 5.2; l.connect(lg); lg.connect(s.detune); l.start(t); l.stop(end + .05);
    lg.gain.setValueAtTime(0, t + .15); lg.gain.linearRampToValueAtTime(10, t + .45);
  },
  brass(t, m, d, v, o) {
    const g = aGain(0, o), end = aEnv(g, t, .05, .085 * v, d, .15), fl = aFlt('lowpass', 400, 1.6, g);
    fl.frequency.setValueAtTime(350, t); fl.frequency.linearRampToValueAtTime(2200 + 800 * v, t + .07); fl.frequency.exponentialRampToValueAtTime(1000, t + .5);
    aOsc('sawtooth', mtof(m), t, end, fl, -8); aOsc('sawtooth', mtof(m), t, end, fl, 9);
  },
  bass(t, m, d, v, o) {
    const g = aGain(0, o), end = aEnv(g, t, .01, .1 * v, d * .92, .08), fl = aFlt('lowpass', 650, 1, g);
    aOsc('triangle', mtof(m), t, end, fl); aOsc('sawtooth', mtof(m), t, end, aGain(.25, fl));
  },
  bassD(t, m, d, v, o) {
    const dec = Math.min(.55, d + .12), fl = aFlt('lowpass', 1500, 3, aPerc(o, t, .18 * v, dec));
    fl.frequency.setValueAtTime(1500, t); fl.frequency.exponentialRampToValueAtTime(240, t + .22);
    aOsc('sawtooth', mtof(m), t, t + dec, fl); aOsc('square', mtof(m) / 2, t, t + dec, aGain(.35, fl));
  },
  drone(t, m, d, v, o) {
    const g = aGain(0, o), end = aEnv(g, t, 2.5, .04 * v, d, 2.5), fl = aFlt('lowpass', 230, 2, g);
    fl.frequency.setValueAtTime(180, t); fl.frequency.linearRampToValueAtTime(320, t + d / 2); fl.frequency.linearRampToValueAtTime(200, t + d);
    aOsc('sawtooth', mtof(m), t, end, fl, -4); aOsc('sawtooth', mtof(m + 7), t, end, fl, 4); aOsc('sine', mtof(m - 12), t, end, aGain(.8, g));
  },
};
const DR = {
  kick(t, v, o) { aTn(o, t, 'sine', 150, 46, .32, .55 * v); aNz(o, t, .012, .12 * v, 'highpass', 2500); },
  taiko(t, v, o) { aTn(o, t, 'sine', 105, 56, .7, .5 * v, .004); aNz(o, t, .25, .3 * v, 'lowpass', 320, 160, .8, .003); },
  frame(t, v, o) { aTn(o, t, 'sine', 190, 125, .14, .2 * v); aNz(o, t, .17, .22 * v, 'bandpass', 750, 500); },
  snare(t, v, o) { aNz(o, t, .17, .26 * v, 'highpass', 1300, 1000, .7); aTn(o, t, 'triangle', 210, 165, .08, .16 * v); },
  shaker(t, v, o) { aNz(o, t, .06, .07 * v, 'bandpass', 6500, 6500, 1.2, .01); },
  hat(t, v, o) { aNz(o, t, .035, .09 * v, 'highpass', 8000, 8000, .7); },
  tom(t, v, o, s) { const f = 190 - s * 6; aTn(o, t, 'sine', f, f * .62, .35, .32 * v); aNz(o, t, .05, .06 * v, 'lowpass', 800); },
  anvil(t, v, o) { aMt(o, t, 1046, .5, .035 * v, [1, 2.76, 5.4]); aNz(o, t, .02, .06 * v, 'highpass', 5000, 5000, .7); },
  crash(t, v, o) { aNz(o, t, 1.6, .12 * v, 'highpass', 4500, 3000, .6, .003); },
  gong(t, v, o) { aMt(o, t, 98, 3, .06 * v, [1, 1.48, 2.12, 2.9]); aNz(o, t, .4, .1 * v, 'lowpass', 400, 150, .8); },
};
const DPAN = { kick: 1, taiko: 1, frame: 0, snare: 1, shaker: 0, hat: 2, tom: 1, anvil: 2, crash: 2, gong: 1 };
const DWET = { taiko: 1, tom: 1, anvil: 1, crash: 1, gong: 1, frame: 1 };
const dOut = k => (DWET[k] ? AU.mpw : AU.mp)[DPAN[k]];
const GHOST = new Set(['shaker', 'hat', 'frame', 'snare']);

// 북 패턴 (16분음표 16칸): X 강, x 보통, o 약
const KITS = {
  taiko: {
    light: [['taiko', 'X.......x.......'], ['frame', '........o.......', .8]],
    main: [
      [['taiko', 'X.....x...X.....'], ['frame', '....x.......x.o.'], ['shaker', '..o...o...o...o.']],
      [['taiko', 'X.......X.x.....'], ['frame', '....x..o....x...'], ['shaker', 'o.o.o.o.o.o.o.o.']],
      [['taiko', 'X..x....X.......'], ['frame', '....x.......x..x'], ['shaker', '..x...x...x...x.', .7]],
      [['taiko', 'X.....X.....X...'], ['frame', '...o....x...o...'], ['shaker', 'o.o.o.o.o.o.o.o.']],
    ],
    fill: [['taiko', 'X.......X.x.XxXx'], ['frame', '....x...........']],
  },
  metal: {
    light: [['kick', 'X...............'], ['anvil', '........o.......']],
    main: [
      [['kick', 'X......x..X.....'], ['anvil', '....x.......x...'], ['shaker', 'o.o.o.o.o.o.o.o.', .8]],
      [['kick', 'X..x......x.....'], ['anvil', '......x.......x.'], ['frame', '....x.......x...']],
      [['taiko', 'X.......X.......'], ['anvil', '....x..o....x...'], ['frame', '..o...o...o...o.']],
    ],
    fill: [['tom', 'x.x.x.x.X.x.XxXx'], ['kick', 'X...............']],
  },
  march: {
    light: [['kick', 'X.......X.......'], ['hat', '..x...x...x...x.']],
    main: [
      [['kick', 'X.......X.......'], ['snare', '....X.......X...'], ['hat', 'x.x.x.x.x.x.x.x.']],
      [['kick', 'X..x....X.......'], ['snare', '....X..o....X...'], ['hat', 'x.xxx.x.x.xxx.x.']],
      [['kick', 'X.....x.X.......'], ['snare', '....X...o.o.X...'], ['hat', 'x.x.x.x.x.x.x.x.']],
      [['kick', 'X.......X..x....'], ['snare', '....X.......X.o.'], ['taiko', 'X...............', .6], ['hat', '..x...x...x...x.']],
    ],
    fill: [['snare', 'X.x.x.x.XxXxXxXx'], ['kick', 'X...............']],
  },
  boss: {
    light: [['taiko', 'X.......X.......'], ['frame', '....x.......x...']],
    main: [
      [['kick', 'X..x..x.X..x....'], ['snare', '....X.......X...'], ['hat', 'x.x.x.x.x.x.x.x.'], ['taiko', 'X...............']],
      [['kick', 'X.x...x.X.x...x.'], ['snare', '....X.......X..o'], ['hat', 'xxxxxxxxxxxxxxxx', .6]],
      [['taiko', 'X..X..X.X..X..X.'], ['snare', '....X.......X...'], ['hat', 'x.x.x.x.x.x.x.x.']],
      [['kick', 'X..x..x...x..x..'], ['snare', '....X.......X...'], ['tom', '..............xx'], ['hat', 'x.x.x.x.x.x.x.x.']],
    ],
    fill: [['tom', 'X.x.x.x.XxXxXxXx'], ['kick', 'X.......X.......']],
  },
  bossM: {
    light: [['taiko', 'X.......X.......'], ['anvil', '....o.......o...']],
    main: [
      [['kick', 'X..x..x...x..x..'], ['anvil', '....X.......X...'], ['tom', '..............xx'], ['shaker', 'o.o.o.o.o.o.o.o.']],
      [['taiko', 'X..x..x.X..x..x.'], ['anvil', '....x..x....x..x'], ['kick', 'X.......X.......']],
      [['kick', 'X.x...x.X.x...x.'], ['snare', '....X.......X...'], ['anvil', '......x.......x.']],
    ],
    fill: [['tom', 'X.x.x.x.XxXxXxXx'], ['taiko', 'X.......X.......']],
  },
};

// ---------- 작곡 규칙 ----------
const MODES = { aeo: [0, 2, 3, 5, 7, 8, 10], phr: [0, 1, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], hm: [0, 2, 3, 5, 7, 8, 11], ion: [0, 2, 4, 5, 7, 9, 11] };
// 막·장면별 음악 성격. degs: 쓰는 화음(음계 위 몇 번째 음에서 쌓는지), fav: 더 자주 쓰는 화음
const STY = {
  title: { root: 50, mode: 'aeo', bpm: 70, pad: 'pad', pl: 'harp', leads: ['reed'], degs: [0, 2, 3, 5, 6], calm: 1 },
  a0: { root: 50, mode: 'aeo', bpm: 94, kit: 'taiko', pad: 'pad', pl: 'harp', leads: ['reed', 'harp'], degs: [0, 2, 3, 4, 5, 6] },
  a1: { root: 48, mode: 'phr', bpm: 82, kit: 'metal', pad: 'dark', pl: 'dulc', leads: ['dulc', 'reed'], degs: [0, 1, 2, 3, 5, 6], fav: [1], drone: 1 },
  a2: { root: 52, mode: 'dor', bpm: 104, kit: 'march', pad: 'choir', pl: 'bell', leads: ['reed', 'bell'], degs: [0, 1, 2, 3, 4, 6], fav: [3] },
  b0: { root: 50, mode: 'hm', bpm: 128, kit: 'boss', pad: 'pad', pl: 'harp', leads: ['brass', 'reed'], degs: [0, 3, 4, 5], boss: 1 },
  b1: { root: 48, mode: 'hm', bpm: 118, kit: 'bossM', pad: 'dark', pl: 'dulc', leads: ['brass', 'dulc'], degs: [0, 3, 4, 5], boss: 1, drone: 1 },
  b2: { root: 52, mode: 'hm', bpm: 136, kit: 'boss', pad: 'choir', pl: 'bell', leads: ['brass', 'bell'], degs: [0, 3, 4, 5], boss: 1 },
  win: { root: 50, mode: 'ion', bpm: 66, pad: 'choir', pl: 'harp', leads: ['bell', 'reed'], degs: [0, 1, 3, 4, 5], calm: 1 },
  dirge: { root: 45, mode: 'aeo', bpm: 56, pad: 'dark', pl: 'harp', leads: [], degs: [0, 3, 5], calm: 1, sparse: 1 },
};
// 다음 화음 후보 (앞쪽일수록 자주)
const NEXT = { 0: [3, 5, 6, 2, 4, 1], 1: [4, 0, 6, 5], 2: [5, 3, 6, 0], 3: [0, 4, 6, 5, 1], 4: [0, 5, 3, 6], 5: [6, 3, 2, 4, 0, 1], 6: [0, 2, 5, 4, 3] };
// 선율 리듬: [시작 칸, 길이]
const RHY = [[[0, 4], [4, 2], [6, 2], [8, 6], [14, 2]], [[0, 6], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 8]],
  [[0, 8], [8, 4], [12, 2], [14, 2]], [[2, 2], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 4], [4, 4], [8, 4], [12, 4]], [[0, 6], [6, 6], [12, 4]]];
const RHY_CALM = [[[0, 8], [8, 8]], [[0, 12], [12, 4]], [[0, 6], [6, 10]], [[4, 4], [8, 8]], [[0, 16]], [[0, 4], [4, 12]]];
const RHY_BOSS = [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2]], [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 6], [14, 2]]];
const CAD = [[[0, 4], [4, 12]], [[0, 12], [12, 4]], [[0, 2], [2, 2], [4, 12]], [[0, 16]]];
// 한 악절(4마디) 선율 배치: A 동기, A2 변형, B 둘째 동기, C 마침, R 쉼
const PLANS = [['A', 'A2', 'B', 'C'], ['A', 'R', 'A2', 'C'], ['A', 'A', 'B', 'C'], ['B', 'A', 'A2', 'R'], ['A', 'A2', 'R', 'R'], ['R', 'A', 'R', 'A2'], ['A', 'B', 'A2', 'C']];
const PLANS_CALM = [['A', 'R', 'A2', 'R'], ['R', 'A', 'R', 'C'], ['A', 'R', 'R', 'R'], ['R', 'R', 'A', 'A2']];
const ARPS = [[0, 1, 2, 3, 2, 1, 0, 1], [0, 2, 1, 2, 0, 2, 1, 2], [0, -1, 1, 2, -1, 1, 3, -1], [3, 2, 1, 0, 1, 2, 3, 2], [0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 3, 2, 4, 3, 2, 1], [0, -1, 2, -1, 1, -1, 3, -1]];
const BASS = {
  hold: [[0, 16, 'r']], half: [[0, 8, 'r'], [8, 8, 'r']], walk: [[0, 6, 'r'], [6, 2, 'r'], [8, 6, 'f'], [14, 2, 'r']],
  sync: [[0, 3, 'r'], [3, 3, 'r'], [6, 2, 'o'], [8, 6, 'r'], [14, 2, 'f']],
  drive: [[0, 2, 'r'], [2, 2, 'r'], [4, 2, 'o'], [6, 2, 'r'], [8, 2, 'r'], [10, 2, 'r'], [12, 2, 'f'], [14, 2, 'o']],
  gallop: [[0, 1, 'r'], [1, 1, 'r'], [2, 2, 'r'], [4, 1, 'r'], [5, 1, 'r'], [6, 2, 'f'], [8, 1, 'r'], [9, 1, 'r'], [10, 2, 'r'], [12, 1, 'o'], [13, 1, 'o'], [14, 2, 'f']],
};

const MU = { sty: null, id: '', p2: false, mode: MODES.aeo, root: 50, tr: 0, trBase: 0, tm: 1, sd: .16, next: 0, step: 0, bar: 0, ph: 0,
  int: 0, sec: null, secLeft: 0, secPh: 0, prog: [0, 0, 0, 0], hist: [], motif: null, motifB: null, li: 9, ev: null, want: null };

// 음계 위치 (0 = 으뜸음, 7 = 한 옥타브 위) → MIDI 음
function deg2m(i) { const o = Math.floor(i / 7), k = ((i % 7) + 7) % 7; return MU.root + MU.tr + o * 12 + MU.mode[k]; }
function nearestChord(i, d, rootOnly) {
  let best = i, bd = 99;
  for (let o = -2; o <= 3; o++) for (const c of rootOnly ? [d] : [d, d + 2, d + 4]) { const j = c + o * 7, dd = Math.abs(j - i); if (dd < bd) { bd = dd; best = j; } }
  return best;
}
// 화음 구성음을 으뜸음 한 옥타브 위 근처에 모음 (자연스러운 성부 진행)
function voicing(d) {
  const c = MU.root + MU.tr + 10;
  return [d, d + 2, d + 4].map(i => { let m = deg2m(i); while (m < c - 5) m += 12; while (m >= c + 7) m -= 12; return m; }).sort((a, b) => a - b);
}
function nextDeg(d) {
  const S = MU.sty, L = (NEXT[d] || [0]).filter(x => S.degs.includes(x) && x !== d);
  if (!L.length) return 0;
  return wpick(L.map((x, i) => [x, (1 / (1 + i * .6)) * (S.fav && S.fav.includes(x) ? 2 : 1)]));
}
function genProg() {
  const n = MU.hr === 2 ? 2 : 4; let pr;
  for (let k = 0; k < 10; k++) {
    pr = [MU.secPh === 0 ? MU.start : Math.random() < .55 ? 0 : nextDeg(MU.prog[3])];
    while (pr.length < n) pr.push(nextDeg(pr[pr.length - 1]));
    if (!MU.hist.includes(pr.join(''))) break;   // 최근 진행과 똑같으면 다시
  }
  MU.hist.push(pr.join('')); if (MU.hist.length > 6) MU.hist.shift();
  MU.secPh++;
  return n === 2 ? [pr[0], pr[0], pr[1], pr[1]] : pr;
}
function genMotif(calm) {
  const S = MU.sty, R = apick(S.boss ? RHY_BOSS.concat(RHY) : calm ? RHY_CALM : RHY);
  return { R, c: R.map(() => apick([-1, -1, 1, 1, 2, -2, 0, 3, -3, 1, -1])) };
}
function genArp() {
  if (Math.random() < .3) return Array.from({ length: 8 }, () => apick([0, 1, 2, 3, 4, -1]));
  return apick(ARPS);
}
function setTempo() { MU.sd = 60 / (MU.sty.bpm * MU.tm * (MU.p2 ? 1.08 : 1)) / 4; }

function switchStyle(w, t) {
  const old = MU.sty, S = STY[w.s], p2Only = old && MU.id === w.s;
  MU.id = w.s; MU.sty = S; MU.p2 = w.p2; MU.mode = MODES[S.mode]; MU.root = S.root;
  MU.bar = 0; MU.secLeft = 0; MU.sec = null; MU.tm = 1; MU.trBase = MU.p2 ? 1 : 0; MU.tr = MU.trBase;
  if (!p2Only) { MU.motif = null; MU.li = 9; MU.prog = [0, 0, 0, 0]; }
  if (S.boss) MU.int = 1;
  else if (old && old.boss) MU.int = Math.min(MU.int, .15);   // 보스가 쓰러지면 곧바로 잦아듦
  setTempo();
  if (S.boss && (!old || !old.boss)) bossHit(t, false);
  else if (p2Only && MU.p2) bossHit(t, true);
  else if (old && old.boss && !S.boss && w.down) triumph(t);
}
function newSection() {
  const S = MU.sty, I = MU.int, prev = MU.sec && MU.sec.k;
  const opts = S.calm ? [['calm', 3], ['lift', 2]]
    : S.boss ? [['drive', 4], ['lift', 3], ['break', prev === 'break' || !prev ? 0 : 1]]
    : I > .5 ? [['groove', 3], ['lift', 3], ['break', prev === 'break' || !prev ? 0 : 1]]
    : [['calm', 3], ['groove', 2], ['lift', 1]];
  const k = wpick(opts.filter(x => x[1] > 0));
  MU.sec = { k }; MU.secLeft = k === 'break' ? 1 : 1 + Math.floor(Math.random() * (S.calm ? 2 : 3)); MU.secPh = 0;
  if (!MU.motif || Math.random() < .65) MU.motif = genMotif(k === 'calm' || S.calm);
  MU.arp = genArp(); MU.kitV = Math.floor(Math.random() * 8); MU.lead = S.leads.length ? apick(S.leads) : null;
  MU.bassP = S.boss ? apick(['drive', 'gallop', 'sync', 'drive']) : k === 'calm' ? 'hold' : apick(['half', 'walk', 'sync', 'half']);
  MU.hr = (k === 'calm' || S.calm) && Math.random() < .6 ? 2 : 1;   // 잔잔할 때는 화음을 두 마디씩
  MU.tm = 1 + rand(-.03, .03); setTempo();                         // 구간마다 빠르기를 조금씩 흔듦
  MU.tr = MU.trBase + (k === 'lift' && !S.boss && Math.random() < .3 ? apick([2, -2, 3]) : 0);   // 가끔 조를 옮겨 분위기 전환
  MU.start = Math.random() < .65 ? 0 : apick(S.degs);
}
function phraseStart(t) {
  const S = MU.sty;
  if (MU.secLeft <= 0) newSection();
  MU.secLeft--; MU.ph++;
  MU.prog = genProg();
  const k = MU.sec.k, calm = k === 'calm' || S.calm;
  if (!MU.motifB || Math.random() < .5) MU.motifB = genMotif(calm);
  MU.plan = apick(calm ? PLANS_CALM : PLANS);
  MU.leadOn = !!MU.lead && (k === 'lift' || (k === 'break' && Math.random() < .6) || (k === 'drive' && Math.random() < .3) || (k === 'groove' && Math.random() < .2) || (k === 'calm' && Math.random() < (S.calm ? .4 : .2)));
  if (Math.random() < .35) MU.arp = genArp();
  if (Math.random() < .3) MU.kitV++;
  if (S.drone) INS.drone(t, deg2m(0) - 12, MU.sd * 64, 1, AU.mpw[1]);
}
function leadBar(at, type, d, sd) {
  if (!MU.leadOn || type === 'R') return;
  const S = MU.sty, ins = MU.lead, hiOct = ins === 'bell' || ins === 'harp' ? 7 : 0;
  let R, c;
  if (type === 'C') { R = apick(CAD); c = R.map((_, j) => j ? apick([-1, 1]) : 0); }
  else { const mo = type === 'B' ? MU.motifB : MU.motif; R = mo.R; c = type === 'A2' ? mo.c.map((x, j) => j === mo.c.length - 1 ? -x : x) : mo.c; }
  let li = nearestChord(MU.li, d);
  R.forEach(([s, len], j) => {
    if (j) li += c[j];
    li = clamp(li, 6, 15);
    if (s === 0 || s === 8) li = nearestChord(li, d);              // 센박은 화음 구성음
    if (type === 'C' && j === R.length - 1) li = nearestChord(li, d, true);   // 마침은 으뜸음으로
    const m = deg2m(li + hiOct), dur = len * sd * (ins === 'brass' && S.boss ? .8 : .95), v = rand(.75, 1) * (s % 4 === 0 ? 1 : .85);
    at(s, tt => INS[ins](tt, m, dur, v, AU.mp[1]));
  });
  MU.li = li;
}
function drumBar(at, lvl, fill) {
  const K = KITS[MU.sty.kit]; if (!K || !lvl) return;
  const pat = fill ? K.fill : lvl === 1 ? K.light : K.main[MU.kitV % K.main.length];
  for (const [ins, str, v0 = 1] of pat) {
    for (let s = 0; s < 16; s++) {
      let ch = str[s];
      if (ch === 'o' && Math.random() < .25) ch = '.';                       // 약한 타를 가끔 빼고
      else if (ch === '.' && GHOST.has(ins) && Math.random() < .05) ch = 'o'; // 가끔 더함
      if (ch === '.') continue;
      const v = (ch === 'X' ? 1 : ch === 'x' ? .75 : .4) * v0 * rand(.88, 1.06);
      at(s, tt => DR[ins](tt + rand(0, .006), v, dOut(ins), s));
    }
  }
}
function buildBar(t) {
  const S = MU.sty, sd = MU.sd, I = MU.int, k = MU.sec.k, bi = MU.bar % 4, d = MU.prog[bi];
  const ev = MU.ev = Array.from({ length: 16 }, () => []), at = (s, f) => ev[s].push(f), bar = sd * 16;
  // 북: 0 없음, 1 가볍게, 2 전부
  const dl = !S.kit ? 0 : S.boss ? (k === 'break' ? 1 : 2) : k === 'calm' ? (I > .5 ? 1 : 0) : k === 'break' ? 0 : I > .55 ? 2 : I > .28 ? 1 : 0;
  // 화음: 같은 화음이 이어지면 한 번에 길게
  if (bi === 0 || MU.prog[bi - 1] !== d) {
    let n = 1; while (bi + n < 4 && MU.prog[bi + n] === d) n++;
    const pv = dl === 2 ? .7 : 1;
    voicing(d).forEach((m, i) => at(0, tt => INS[S.pad](tt, m, bar * n - .05, pv, AU.mpw[i])));
  }
  // 베이스
  const bassOn = S.boss ? (k !== 'break' || bi >= 2) : k === 'calm' ? MU.ph % 2 === 1 && !S.sparse : I > .2 && k !== 'break' || k === 'break' && bi >= 2;
  if (bassOn) {
    const P = BASS[S.boss || k !== 'calm' ? MU.bassP : 'hold'], root = deg2m(d) - 12, fifth = deg2m(d + 4) - 12, ins = S.boss ? 'bassD' : 'bass';
    for (const [s, len, w] of P) { const m = w === 'f' ? fifth : w === 'o' ? root + 12 : root; at(s, tt => INS[ins](tt, m, len * sd, s === 0 ? 1 : .8, AU.mp[1])); }
  }
  // 반주 음형 (아르페지오) 또는 드문드문 퉁기는 하프
  const tones = voicing(d).map(m => m + 12); tones.push(tones[0] + 12, tones[1] + 12);
  const arpOn = k !== 'calm' && k !== 'break' && (S.boss || I > .38 || k === 'lift');
  if (arpOn) {
    const rate = S.boss ? 1 : 2, pat = MU.arp;
    for (let j = 0; j < 16 / rate; j++) {
      const x = pat[j % pat.length]; if (x < 0) continue;
      const m = tones[x] - (S.pl === 'bell' ? 12 : 0), v = (j * rate) % 4 === 0 ? .9 : .6;   // 종은 한 옥타브 낮게
      at(j * rate, tt => INS[S.pl](tt, m, rate * sd * 1.8, v, AU.mpw[2]));
    }
  } else {
    const p = S.sparse ? .12 : .2;
    for (let j = 0; j < 8; j++) if (Math.random() < p) { const m = apick(tones), v = rand(.35, .7); at(j * 2, tt => INS.harp(tt, m, 1, v, AU.mpw[2])); }
    if (Math.random() < .35) at(0, tt => voicing(d).forEach((m, i) => INS.harp(tt + i * .07, m, 1, .55, AU.mpw[0])));   // 화음 굴려 퉁기기
  }
  leadBar(at, MU.plan[bi], d, sd);
  if (dl) {
    const fill = dl === 2 && bi === 3 && Math.random() < (MU.secLeft === 0 ? .8 : .25);
    drumBar(at, dl, fill);
    if (bi === 0 && MU.secPh === 1 && dl === 2 && Math.random() < .7) at(0, tt => DR.crash(tt, .8, dOut('crash')));
    if (bi === 0 && MU.secPh === 1 && (S.kit === 'metal' || S.kit === 'bossM') && Math.random() < .5) at(0, tt => DR.gong(tt, .8, dOut('gong')));
  }
}
function barStart(t) {
  const w = MU.want;
  if (!MU.sty || w.s !== MU.id || w.p2 !== MU.p2) switchStyle(w, t);
  MU.int += (w.i - MU.int) * (w.i > MU.int ? .6 : .3);   // 강도는 빨리 오르고 천천히 내려감
  if (MU.bar % 4 === 0) phraseStart(t);
  buildBar(t);
  MU.bar++;
}
function musStep(t) {
  const w = MU.want;
  if ((!MU.sty || w.s !== MU.id || w.p2 !== MU.p2) && MU.step % 4 === 0) MU.step = 0;   // 장면이 바뀌면 다음 박에서 곧바로
  if (MU.step === 0) barStart(t);
  for (const f of MU.ev[MU.step]) f(t);
  MU.step = (MU.step + 1) % 16;
}
// 지금 게임 상황에서 원하는 음악
function musWant() {
  const m = G.mode, p = G.p;
  if (m === 'title') return { s: 'title', i: 0, p2: false };
  if (m === 'story') return { s: 'a' + storyAct, i: 0, p2: false };
  if (m === 'end') return { s: G.result ? 'win' : 'dirge', i: 0, p2: false, down: G.result };
  let boss = null, th = 0, down = false;
  for (const e of G.en) {
    if (e.T.boss) { if (e.st === 'dead') down = true; else boss = e; }
    if (e.st !== 'dead') th += e.T.elite ? 2.2 : 1;
  }
  if (boss) return { s: 'b' + Math.min(G.act, 2), i: 1, p2: !!boss.p2 };
  if (m !== 'play' || G.cleared) return { s: 'a' + Math.min(G.act, 2), i: .08, p2: false, down };
  th += G.pending.length * .6 + G.groups.length * .4;
  let i = clamp(.2 + th / 8, 0, 1);
  if (p && p.hp < p.maxHp * .35) i = Math.max(i, .75);
  return { s: 'a' + Math.min(G.act, 2), i, p2: false, down };
}
function curDeg() { return MU.prog ? MU.prog[(MU.bar + 3) % 4] : 0; }
function bossHit(t, p2) {
  const o = AU.mpw[1], r = deg2m(0) - 12;
  DR.taiko(t, 1.3, o); DR.crash(t, 1, AU.mpw[2]); DR.gong(t, p2 ? 1.2 : 1, o);
  for (const m of [r, r + 7, r + 12]) INS.brass(t, m, MU.sd * 12, 1, o);
}
function triumph(t) {
  const o = AU.mpw[1], r = deg2m(0);
  DR.crash(t, 1, AU.mpw[2]); DR.taiko(t, 1, o);
  for (const m of [r - 12, r, r + 4, r + 7]) INS.brass(t, m, 2.2, .8, o);   // 장3도로 밝게 끝맺음
  [r + 12, r + 16, r + 19, r + 24].forEach((m, i) => INS.bell(t + .15 + i * .12, m, 2, .8, o));
}
// 웨이브 시작·클리어·각인 선택: 지금 울리는 화음에 맞춘 짧은 신호
function stinger(k) {
  if (!MU.sty) return;
  const t = actx.currentTime + .01, o = aOut(t, 1, 2, .5), d = curDeg();
  if (k === 'clear') { [0, 2, 4, 7].forEach((x, i) => INS.harp(t + i * .08, deg2m(d + x + 7), 1, 1.3, o)); INS.bell(t + .32, deg2m(d + 14), 2, 1.1, o); }
  if (k === 'perk') { INS.harp(t, deg2m(d + 9), 1, 1.2, o); INS.bell(t + .07, deg2m(d + 11), 1.6, .9, o); }
  if (k === 'horn') { const r = deg2m(d) - 12; INS.brass(t, r, .9, 1.3, o); INS.brass(t, r + 7, .9, 1, o); }
  if (k === 'reinf') { const r = deg2m(d) - 12; INS.brass(t, r, .35, 1.2, o); INS.brass(t + .22, r, .7, 1.2, o); }
}

// ---------- 주변음 (바람·불씨·먼 종소리) ----------
const AMB = [
  { ft: 'bandpass', f: 420, q: .6, v: .05, crk: .012 },                 // 1막 투기장: 바람
  { ft: 'lowpass', f: 170, q: .7, v: .12, crk: .05 },                   // 2막 지하묘지: 낮은 울림, 불씨 튀는 소리
  { ft: 'bandpass', f: 1300, q: .45, v: .035, crk: .006, chime: .004 }, // 3막 첨탑: 높은 바람, 먼 종
];
function ambUpdate(now) {
  if (!AU.ambS) {
    const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    AU.ambG = aGain(0, AU.sfx); AU.ambF = aFlt('bandpass', 400, .6, AU.ambG); s.connect(AU.ambF); s.start(); AU.ambS = s;
  }
  const m = G.mode, a = m === 'title' ? 0 : m === 'story' ? storyAct : G.act, C = AMB[Math.min(a, 2)] || AMB[0];
  if (AU.amb !== C) { AU.amb = C; AU.ambF.type = C.ft; AU.ambF.Q.value = C.q; AU.ambT = 0; }
  if (now > AU.ambT) {   // 바람이 일었다 잦아들게
    AU.ambT = now + rand(1.2, 3);
    const v = C.v * (m === 'end' ? 0 : paused ? .4 : 1) * rand(.6, 1.15);
    AU.ambF.frequency.setTargetAtTime(C.f * rand(.75, 1.35), now, 1.2); AU.ambG.gain.setTargetAtTime(v, now, 1.2);
  }
}
function mixUpdate(now) {
  const m = G.mode, dead = m === 'play' && G.p && G.p.st === 'dead';
  const mv = settings.musVol * .6 * (dead ? .2 : 1) * (paused ? .6 : 1);
  AU.mus.gain.setTargetAtTime(mv, now, .3); AU.musWet.gain.setTargetAtTime(mv * .8, now, .3);
  AU.musF.frequency.setTargetAtTime(paused ? 650 : m === 'perk' || m === 'map' || m === 'choice' || m === 'dev' ? 2600 : 18000, now, .25);
  AU.sfx.gain.setTargetAtTime(settings.sfxVol, now, .05); AU.sfxWet.gain.setTargetAtTime(settings.sfxVol * .5, now, .05);
}
function audioTick() {
  if (!actx || actx.state !== 'running') return;
  const now = actx.currentTime;
  if (!MU.want || ++AU.wt % 6 === 0) { MU.want = musWant(); mixUpdate(now); ambUpdate(now); }
  const p = G.p, live = G.mode === 'play' && !paused && p && p.st !== 'dead';
  // 체력이 낮으면 심장 소리
  if (live && p.hp < p.maxHp * .3 && now >= AU.hbT) { sfx('heart', null, .9); AU.hbT = now + (p.hp < p.maxHp * .15 ? .7 : .95); }
  const C = AU.amb;
  if (C && G.mode !== 'end' && !paused && settings.sfxVol > 0) {
    if (Math.random() < C.crk) aNz(aOut(now, rand(.3, 1), Math.floor(Math.random() * 5)), now + .02, .02, .08, 'highpass', rand(1500, 4000));
    if (C.chime && Math.random() < C.chime) { const o = aOut(now, .5, Math.floor(Math.random() * 5), 1); INS.bell(now + .02, 76 + apick([0, 3, 5, 7, 10, 12]), 2, .35, o); }
  }
  if (MU.next < now - .2) { MU.next = now + .06; MU.step = 0; }   // 멈췄다 돌아오면 마디 처음부터
  while (MU.next < now + .12) { musStep(MU.next); MU.next += MU.sd; }
}
