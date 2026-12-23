// 플레이어 기사를 3D로 만들고, 게임과 같은 쿼터뷰 각도에서 8방향으로 찍어 스프라이트 시트로 굽는다.
// 좌표: 모델 앞 +X, 위 +Y, 오른쪽 +Z. 게임 월드 (x, y)는 Three의 (X, Z)와 같은 축.
import * as THREE from './vendor/three.module.js';

const V = THREE.Vector3;
const ISO_EL = Math.asin(0.56);                         // 게임 투영(세로 0.56 압축)과 같은 카메라 고도
const R = 96;                                           // 시점 단위 1당 픽셀 (게임의 view.S에 대응)
const VIEW = { l: -1.45, r: 1.45, t: 2.0, b: -0.95 };   // 한 프레임이 담는 범위 (시점 단위)
const SS = 2;                                           // 초과 표본 배율 (부드러운 가장자리)
const FW = Math.round((VIEW.r - VIEW.l) * R), FH = Math.round((VIEW.t - VIEW.b) * R);
const AX = Math.round(-VIEW.l * R), AY = Math.round(VIEW.t * R);   // 발밑(기준점) 픽셀
const DIRS = 8;
const GAME_SCALE = 1.15;                                // 게임 속 크기 배율 (이등신 기사가 해골 적과 머리 높이가 맞도록)

// ---------- 렌더러·카메라·조명 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(FW * SS, FH * SS); renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(VIEW.l, VIEW.r, VIEW.t, VIEW.b, 0.1, 60);
{ const d = 20; cam.position.set(d * Math.cos(ISO_EL) / Math.SQRT2, d * Math.sin(ISO_EL), d * Math.cos(ISO_EL) / Math.SQRT2); cam.lookAt(0, 0, 0); }
scene.add(new THREE.HemisphereLight(0xa8b4d0, 0x3a2a24, 1.6));
const key = new THREE.DirectionalLight(0xffe6c8, 2.6); key.position.set(-.6, 2.2, 1.8); scene.add(key);       // 화면 왼쪽 위 앞
const rim = new THREE.DirectionalLight(0x9ab8ff, 2.0); rim.position.set(-1.8, 1.4, -1.6); scene.add(rim);       // 뒤쪽 테두리 빛
const fill = new THREE.DirectionalLight(0xff9a5a, .7); fill.position.set(1.6, .4, .2); scene.add(fill);         // 오른쪽 아래 화롯불 느낌

// ---------- 재질 ----------
const mat = (color, o = {}) => new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: o.sh ?? 25, specular: o.sp ?? 0x222222, emissive: o.em ?? 0, side: o.ds ? THREE.DoubleSide : THREE.FrontSide });
const STEEL = mat(0x8c95a6, { sh: 70, sp: 0x8a92a2 });
const STEEL_D = mat(0x515a6b, { sh: 50, sp: 0x5a6272 });
const CLOTH = mat(0x2f2c36);
const CAPE = mat(0x8e242c, { ds: true });
const LEATHER = mat(0x4c3527);
const GOLD = mat(0xb38c4c, { sh: 60, sp: 0x806030 });
const VISOR = mat(0x200800, { em: 0xff7a2a });
const BLADE = mat(0xcfd4de, { sh: 100, sp: 0xffffff });
const GRIP = mat(0x3a2a22);

// ---------- 모델 ----------
const mesh = (geo, m, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const cyl = (rt, rb, h, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// 이등신 기사: 몸은 예전 비율의 0.7배, 머리와 칼은 크게. 관절 이름·위치는 Blender 모델(tools/blender_knight.py)과 같아야 함
const M = .7;
const SKIN = mat(0xf2c8a8), HAIR = mat(0x6b3a22), RED = mat(0xc8283a, { ds: true }), BLACK = mat(0x24222a);
function buildKnight() {
  const K = {};
  K.root = new THREE.Group(); scene.add(K.root);
  K.roll = grp(K.root);                 // 구르기·쓰러짐 회전축
  K.body = grp(K.roll);
  const pel = K.pelvis = grp(K.body, 0, .42, 0);
  mesh(box(.17, .12, .24), BLACK, pel, 0, -.02, 0);
  mesh(box(.19, .04, .26), LEATHER, pel, 0, .035, 0);
  mesh(box(.03, .05, .06), GOLD, pel, .1, .035, 0);
  const sp = K.spine = grp(pel, 0, .04, 0);
  const torso = mesh(cyl(.15, .12, .22, 8), STEEL, sp, 0, .11, 0); torso.scale.set(.8, 1, 1.1);
  mesh(cyl(.08, .1, .05, 8), RED, sp, 0, .24, 0);                                // 붉은 목도리
  for (const s of [1, -1]) { const pa = mesh(new THREE.SphereGeometry(.085, 8, 6, 0, Math.PI * 2, 0, Math.PI * .62), STEEL, sp, 0, .215, .16 * s); pa.rotation.x = -s * .4; }
  const nk = K.neck = grp(sp, 0, .26, 0); nk.scale.setScalar(.75);   // 머리 75% (Blender 쪽 HEAD와 같게)
  mesh(new THREE.SphereGeometry(.13, 10, 8), SKIN, nk, .03, .12, 0);               // 얼굴
  mesh(new THREE.SphereGeometry(.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * .62), STEEL, nk, -.01, .14, 0);   // 투구
  mesh(box(.04, .12, .26), STEEL, nk, .17, .2, 0);                                   // 면갑(세로 틈)
  mesh(box(.12, .14, .04), RED, nk, -.04, .38, 0);                                   // 깃털 장식
  for (const [s, n] of [[1, 'R'], [-1, 'L']]) {                                   // 팔: 어깨 → 위팔 → 팔꿈치 → 아래팔 → 손
    const sh = K['sh' + n] = grp(sp, 0, .21, .16 * s);
    const ua = K['ua' + n] = grp(sh);
    mesh(cyl(.045, .04, .14), BLACK, ua, 0, -.07, 0);
    const el = K['el' + n] = grp(ua, 0, -.14, 0);
    const fa = K['fa' + n] = grp(el);
    mesh(cyl(.05, .045, .12), STEEL, fa, 0, -.07, 0);
    const hd = K['hand' + n] = grp(fa, 0, -.14, 0);
    mesh(box(.065, .07, .065), BLACK, hd);
  }
  // 칼: 로컬 +X가 칼끝, Y가 칼날 너비, Z가 칼등 두께. 몸에 비해 큰 대검
  const sw = K.sword = grp(K.handR);
  mesh(cyl(.022, .022, .2), GRIP, sw).rotation.z = Math.PI / 2;
  mesh(box(.04, .26, .045), GOLD, sw, .12, 0, 0);
  mesh(box(.86, .12, .025), BLADE, sw, .57, 0, 0);
  K.sBase = grp(sw, .16, 0, 0); K.sTip = grp(sw, 1.0, 0, 0);
  // 쌍검의 왼손 칼 (다른 무기에서는 비어 있음)
  const sl = K.swordL = grp(K.handL); K.sBaseL = grp(sl, .12, 0, 0); K.sTipL = grp(sl, .64, 0, 0);
  for (const [s, n] of [[1, 'R'], [-1, 'L']]) {                                   // 다리: 엉덩이 → 허벅지 → 무릎 → 정강이 → 발목
    const hp = K['hip' + n] = grp(pel, 0, -.035, .075 * s);
    const th = K['th' + n] = grp(hp);
    mesh(cyl(.05, .045, .18), BLACK, th, 0, -.09, 0);
    const kn = K['kn' + n] = grp(th, 0, -.18, 0);
    const sn = K['sn' + n] = grp(kn);
    mesh(cyl(.055, .05, .175), STEEL, sn, 0, -.09, 0);
    const an = K['an' + n] = grp(sn, 0, -.175, 0);
    const ft = K['foot' + n] = grp(an);
    mesh(box(.16, .07, .09), STEEL, ft, .03, -.02, 0);
  }
  const c1 = K.cape1 = grp(sp, -.1, .22, 0);                                      // 망토 두 마디
  mesh(box(.02, .2, .3), RED, c1, 0, -.1, 0);
  const c2 = K.cape2 = grp(c1, 0, -.2, 0);
  mesh(box(.02, .2, .38), RED, c2, 0, -.1, 0);
  return K;
}
const K = buildKnight();
// ---------- 무기 세트: great 대검 · hammer 해머 · twin 쌍검 ----------
// 로컬 +X가 무기 끝, ±Y가 때리는 쪽(칼날·망치 면). 모양은 자세 확인용이고 실제 그림은 Blender 모델
const WMESH = { great: K.sword.children.filter(o => o.isMesh), hammer: [], twin: [] };
{ const h = (g, m, x, y, z) => WMESH.hammer.push(mesh(g, m, K.sword, x, y, z)), t = (g, m, p, x) => WMESH.twin.push(mesh(g, m, p, x, 0, 0));
  h(box(.94, .04, .04), GRIP, .28, 0, 0); h(box(.19, .4, .19), STEEL, .75, 0, 0);
  for (const p of [K.sword, K.swordL]) { t(box(.14, .035, .035), GRIP, p, 0); t(box(.03, .14, .04), GOLD, p, .085); t(box(.54, .085, .02), BLADE, p, .37); } }
let WSET = 'great';
function useSet(w) {
  WSET = w; for (const k in WMESH) for (const o of WMESH[k]) o.visible = k === w;
  K.sBase.position.x = { great: .16, hammer: .54, twin: .12 }[w]; K.sTip.position.x = { great: 1, hammer: .86, twin: .64 }[w];
}
useSet('great');

// ---------- 자세 풀이 (손발 목표 → 관절, 두 마디 IK) ----------
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), DOWN = new V(0, -1, 0);
const wpos = o => o.getWorldPosition(new V());
function aim(g, from, to) {   // g의 -Y 축이 from→to 를 향하게
  g.quaternion.identity(); g.updateMatrixWorld(true);
  const dir = to.clone().sub(from).normalize();
  g.parent.getWorldQuaternion(_q); dir.applyQuaternion(_q.invert());
  g.quaternion.setFromUnitVectors(DOWN, dir); g.updateMatrixWorld(true);
}
function ik(base, upper, mid, lower, target, a, b, pole) {
  const S = wpos(base), d = target.clone().sub(S);
  let L = clamp(d.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3); const dir = d.normalize();
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
  const E = S.clone().addScaledVector(dir, x).addScaledVector(pp, h), H = S.clone().addScaledVector(dir, L);
  aim(upper, S, E); aim(lower, wpos(mid), H);
}
function orient(g, X, Yhint) {  // g의 월드 방향: 로컬 X → X, 로컬 Y → Yhint(직교화)
  const x = X.clone().normalize(), y = Yhint.clone().sub(x.clone().multiplyScalar(Yhint.dot(x))); if (y.lengthSq() < 1e-6) y.set(0, 1, 0).sub(x.clone().multiplyScalar(x.y)); y.normalize();
  const z = new V().crossVectors(x, y), m = new THREE.Matrix4().makeBasis(x, y, z);
  _q.setFromRotationMatrix(m); g.quaternion.identity(); g.updateMatrixWorld(true);
  g.parent.getWorldQuaternion(_q2); g.quaternion.copy(_q2.invert().multiply(_q)); g.updateMatrixWorld(true);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const vec = a => new V(a[0], a[1], a[2]);

// 자세 값: dy 골반 높이, py 골반 방향, lean 앞숙임, twist 상체 비틀기(+ 왼쪽), side 옆 기울기, bx 몸 앞뒤 이동, by 몸 들어올림
// hR 오른손 위치, sD 칼끝 방향, sU 칼날 너비 방향, hL 왼손 위치('grip'이면 두 손 잡기), fR/fL 발목 위치, cape 망토 펄럭임, roll 구르기 각, rollY 회전축 높이
const BASE = { dy: 0, py: 0, lean: .08, twist: 0, side: 0, bx: 0, by: 0, hd: [0, 0], hR: [.22, .78, .22], sD: [.55, .8, .05], sU: [-.8, .5, 0], hL: [.06, .66, -.26],
  fR: [-.05, .06, .13], fL: [.08, .06, -.12], cape: -.08, roll: 0, rollY: .45, rx: 0 };
function applyPose(P0) {
  const P = Object.assign({}, BASE, P0);
  for (const k of ['hR', 'hL', 'fR', 'fL']) if (Array.isArray(P[k])) P[k] = P[k].map(v => v * M);
  for (const k of ['dy', 'bx', 'by', 'rollY', 'rx']) P[k] *= M;
  K.root.rotation.set(0, 0, 0); K.roll.rotation.set(0, 0, 0); K.roll.position.set(0, 0, 0); K.body.position.set(0, 0, 0);
  K.body.position.set(P.bx, P.by, 0);
  K.pelvis.position.y = .42 + P.dy; K.pelvis.rotation.set(0, P.py, 0);
  K.spine.rotation.set(P.side, P.twist, -P.lean, 'YXZ');
  K.neck.rotation.set(0, -P.twist * .55 + P.hd[0], -P.hd[1] + P.lean * .4, 'YXZ');
  K.cape1.rotation.set(0, 0, P.lean * .8 + P.cape); K.cape2.rotation.set(0, 0, P.cape * .7);
  K.root.updateMatrixWorld(true);
  // 다리
  const fwd = new V(Math.cos(P.py), 0, -Math.sin(P.py));
  for (const n of ['R', 'L']) {
    const T = vec(P['f' + n]).add(new V(P.bx, P.by, 0));
    ik(K['hip' + n], K['th' + n], K['kn' + n], K['sn' + n], T, .18, .175, fwd.clone().add(new V(0, .2, 0)));
    const fy = P['fy' + n] ?? P.py;
    orient(K['foot' + n], new V(Math.cos(fy), 0, -Math.sin(fy)), new V(0, 1, 0));
  }
  // 오른팔과 칼
  const off = new V(P.bx, P.by, 0), HR = vec(P.hR).add(off), D = vec(P.sD).normalize();
  ik(K.shR, K.uaR, K.elR, K.faR, HR, .14, .14, new V(-.4, -1, .9));
  orient(K.handR, D, vec(P.sU));
  // 왼팔: 두 손 잡기면 칼자루 아래쪽
  const HL = P.hL === 'grip' ? wpos(K.handR).addScaledVector(D, WSET === 'hammer' ? -.13 : -.09) : vec(P.hL).add(off);
  ik(K.shL, K.uaL, K.elL, K.faL, HL, .14, .14, new V(-.4, -1, -.9));
  if (P.sDL) orient(K.handL, vec(P.sDL), vec(P.sUL || [1, 0, 0])); else orient(K.handL, D, new V(0, 1, 0));
  // 구르기·쓰러짐: 몸을 축 둘레로 돌림
  if (P.roll) { K.roll.position.set(P.rx, P.rollY, 0); K.body.position.y += -P.rollY; K.roll.rotation.z = P.roll; }
  K.root.updateMatrixWorld(true);
}

// ---------- 동작 정의 ----------
const D2R = Math.PI / 180, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const dirAz = (az, y = 0) => [Math.cos(az * D2R), y, Math.sin(az * D2R)];   // az: 0 앞, +90 오른쪽, -90 왼쪽
// 수평 베기: az 각도에 손과 칼, 상체가 따라감
function slash(az, o = {}) {
  const r = o.r ?? .37, hy = o.hy ?? 0, a = az * D2R, dirS = o.dir ?? -1;
  return { dy: -.09, lean: .22, twist: -a * .5, hR: [Math.cos(a) * r + .03, .9 + hy, Math.sin(a) * r + .04], sD: dirAz(az, o.sy ?? -.06),
    sU: [Math.sin(a) * dirS, 0, -Math.cos(a) * dirS], hL: o.hL ?? [.02, .84, -.34], fR: [-.14, .06, .19], fL: [.22, .06, -.15], cape: -.35, ...o.extra };
}
// 내려치기: 앞-위 평면에서 th 각도 (0 앞 수평, 90 위, 120 머리 뒤)
function chop(th, o = {}) {
  const a = th * D2R, r = o.r ?? .42;
  return { dy: o.dy ?? -.1, lean: o.lean ?? .2, twist: o.twist ?? .1, hR: [.06 + Math.cos(a) * r, .95 + Math.sin(a) * r, o.z ?? .04], sD: [Math.cos(a), Math.sin(a), o.sz ?? -.12],
    sU: [-Math.sin(a), Math.cos(a), 0], hL: 'grip', fR: [-.16, .06, .15], fL: [.24, .06, -.13], cape: o.cape ?? -.3 };
}
// 대기·달리기: 대검을 오른 어깨에 얹어 칼날이 뒤쪽 위로 (손은 가슴 앞, 날(너비 방향)은 앞을 향함)
const CARRY = { hR: [.22, .86, .21], sD: [-.845, .528, .085], sU: [1, 0, 0] };
const IDLE = u => { const b = Math.sin(u * TAU); return { ...CARRY, dy: -.05 + b * .01, lean: .06, twist: -.12, hR: [.22, .86 + b * .012, .21],
  hL: [.06, .6 + b * .01, -.3], fR: [-.05, .06, .17], fL: [.1, .06, -.17], cape: -.1 + b * .04 }; };
const ANIMS = {
  idle: { n: 4, loop: 1, f: u => IDLE(u) },
  run: { n: 6, loop: 1, f: u => {
    const p = u * TAU, s = Math.sin(p), c = Math.cos(p);
    return { ...CARRY, dy: -.06 + .03 * Math.abs(c), lean: .25, twist: -.1 + .12 * s, hd: [0, -.12],
      fR: [.26 * s, .06 + .14 * Math.max(0, c), .12], fL: [-.26 * s, .06 + .14 * Math.max(0, -c), -.12],
      hR: [.23, .86 + .02 * Math.abs(c), .21], hL: [.06 + .2 * s, .64, -.28], cape: -.6 + .12 * Math.sin(p * 2) };
  } },
  // 4타 콤보 1타: 오른쪽에서 왼쪽으로 / 2타: 왼쪽에서 오른쪽으로
  slashA: { n: 6, keys: [slash(128, { hy: .14, sy: .25 }), slash(100, { hy: .08 }), slash(38, { hy: .02 }), slash(-28, { hy: -.03 }), slash(-88, { hy: -.08 }), slash(-108, { hy: -.12, sy: -.2 })] },
  slashB: { n: 6, keys: [slash(-112, { r: .26, hy: .1, sy: .2, dir: 1 }), slash(-88, { r: .3, hy: .06, dir: 1 }), slash(-25, { hy: .02, dir: 1 }), slash(40, { hy: -.02, dir: 1 }), slash(95, { hy: -.06, dir: 1 }), slash(112, { hy: -.1, sy: -.22, dir: 1 })] },
  // 3타·돌격: 찌르기
  thrust: { n: 5, keys: [
    { dy: -.05, lean: .1, twist: -.55, hR: [-.1, .86, .3], sD: [1, .04, -.1], sU: [0, 1, 0], hL: [.2, .86, -.24], fR: [-.12, .06, .15], fL: [.2, .06, -.13], cape: -.2 },
    { dy: -.12, lean: .3, twist: .2, bx: .06, hR: [.36, .86, .1], sD: [1, .02, -.05], sU: [0, 1, 0], hL: [-.12, .82, -.3], fR: [-.24, .06, .15], fL: [.32, .06, -.12], cape: -.45 },
    { dy: -.14, lean: .36, twist: .35, bx: .1, hR: [.46, .84, .04], sD: [1, 0, -.03], sU: [0, 1, 0], hL: [-.2, .8, -.3], fR: [-.28, .06, .15], fL: [.36, .06, -.12], cape: -.55 },
    { dy: -.13, lean: .34, twist: .3, bx: .1, hR: [.44, .82, .05], sD: [1, -.05, -.03], sU: [0, 1, 0], hL: [-.18, .78, -.3], fR: [-.28, .06, .15], fL: [.36, .06, -.12], cape: -.4 },
    { dy: -.08, lean: .2, twist: 0, bx: .04, hR: [.3, .8, .12], sD: [.8, .3, 0], sU: [0, 1, 0], hL: [0, .7, -.28], fR: [-.15, .06, .14], fL: [.22, .06, -.12], cape: -.25 },
  ] },
  // 4타·차지 2단계·회오리: 칼을 옆으로 뻗고 방향을 돌려 회전을 표현
  spin: { n: 3, keys: [slash(128, { hy: .14, sy: .25 }), { ...slash(25, { hy: -.02, r: .4 }), dy: -.13, lean: .16, hL: [-.08, .92, -.36], cape: -.75 }, slash(-60, { hy: -.06 })] },
  // 차지 1단계: 대각선 내려치기
  // 강공격(차지): 칼을 몸 뒤 오른쪽 아래로 빼고 낮게 버텼다가(0 = 차지 중 자세) 두 손으로 크게 가로 베기
  heavy: { n: 6, keys: [
    slash(160, { r: .3, hy: -.16, sy: -.22, hL: 'grip', extra: { dy: -.17, lean: .18, twist: -.85, fR: [-.22, .06, .18], fL: [.22, .06, -.16], cape: -.15 } }),
    slash(115, { r: .34, hy: -.1, sy: -.08, hL: 'grip', extra: { dy: -.15, lean: .2, twist: -.55, fR: [-.22, .06, .18], fL: [.24, .06, -.16], cape: -.3 } }),
    slash(55, { r: .4, hy: -.04, hL: 'grip', extra: { dy: -.16, lean: .28, twist: -.15, fR: [-.24, .06, .18], fL: [.26, .06, -.16], cape: -.5 } }),
    slash(-10, { r: .42, hy: -.06, hL: 'grip', extra: { dy: -.18, lean: .34, twist: .2, fR: [-.26, .06, .17], fL: [.28, .06, -.16], cape: -.6 } }),
    slash(-70, { r: .36, hy: -.1, sy: -.12, hL: 'grip', extra: { dy: -.2, lean: .36, twist: .5, fR: [-.26, .06, .17], fL: [.28, .06, -.16], cape: -.45 } }),
    slash(-92, { r: .32, hy: -.12, sy: -.18, hL: 'grip', extra: { dy: -.2, lean: .34, twist: .6, fR: [-.26, .06, .17], fL: [.28, .06, -.16], cape: -.3 } })] },
  guard: { n: 1, keys: [{ dy: -.12, lean: .04, twist: -.05, hR: [.36, .84, .06], sD: [.3, 1, -.12], sU: [1, 0, 0], hL: 'grip', fR: [-.12, .06, .2], fL: [.16, .06, -.18], cape: -.12 }] },
  parry: { n: 1, keys: [{ dy: -.06, lean: -.06, twist: .2, hR: [.32, .96, .2], sD: [.5, .7, -.5], sU: [.9, -.2, .3], hL: [-.05, .74, -.3], fR: [-.18, .06, .14], fL: [.14, .06, -.13], cape: -.2 }] },
  hurt: { n: 1, keys: [{ dy: -.05, lean: -.28, twist: .25, hd: [0, .25], bx: -.04, hR: [.05, .62, .32], sD: [.4, -.55, .4], sU: [0, 0, 1], hL: [-.08, .76, -.32], fR: [-.06, .06, .14], fL: [.12, .06, -.12], cape: .1 }] },
  // 처형·낙인: 칼을 높이 들었다가 땅에 꽂음
  plunge: { n: 5, keys: [
    { dy: -.02, lean: -.12, twist: 0, hR: [.3, 1.14, .06], sD: [.25, 1, -.05], sU: [1, 0, 0], hL: 'grip', fR: [-.08, .06, .14], fL: [.14, .06, -.12], cape: -.2 },
    { dy: .02, by: .1, lean: -.18, twist: 0, hR: [.28, 1.22, .05], sD: [.08, 1, -.03], sU: [1, 0, 0], hL: 'grip', fR: [-.05, .16, .12], fL: [.12, .2, -.12], cape: -.5 },
    { dy: -.18, lean: .45, twist: 0, hR: [.32, .72, .02], sD: [.4, -1, -.02], sU: [1, .4, 0], hL: 'grip', fR: [-.22, .06, .15], fL: [.26, .06, -.13], cape: -.6 },
    { dy: -.3, lean: .55, twist: 0, hR: [.38, .55, .02], sD: [.15, -1, -.02], sU: [1, .15, 0], hL: 'grip', fR: [-.3, .1, .14], fL: [.28, .06, -.14], cape: -.3 },
    { dy: -.3, lean: .5, twist: 0, hR: [.37, .56, .02], sD: [.15, -1, -.02], sU: [1, .15, 0], hL: 'grip', fR: [-.3, .1, .14], fL: [.28, .06, -.14], cape: -.15 },
  ] },
  // 회피: 앞으로 구르기
  roll: { n: 5, f: u => {
    const ang = -TAU * clamp(u * 1.25, 0, 1), up = u >= .8;
    const tuck = { dy: -.3, lean: .95, twist: 0, hd: [0, -.4], hR: [.22, .52, .16], sD: [-.7, .25, .35], sU: [0, 1, 0], hL: [.22, .56, -.15], fR: [.06, .32, .12], fL: [.06, .32, -.12], cape: .3, roll: ang, rollY: .42 };
    return up ? { dy: -.16, lean: .4, twist: -.1, hR: [.28, .7, .22], sD: [.6, .6, .2], hL: [.1, .64, -.28], fR: [-.14, .06, .16], fL: [.18, .06, -.14], cape: -.3 } : tuck;
  } },
  dead: { n: 4, keys: [
    { dy: -.06, lean: -.3, twist: .2, hd: [0, .3], hR: [.0, .6, .34], sD: [.3, -.7, .4], sU: [0, 0, 1], hL: [-.1, .74, -.34], cape: .05 },
    { dy: -.3, lean: .35, twist: .05, hd: [0, -.2], hR: [.18, .38, .3], sD: [.6, -.75, .2], sU: [0, 0, 1], hL: [.15, .4, -.28], fR: [-.3, .12, .14], fL: [-.28, .12, -.14], cape: .05 },
    { dy: -.14, lean: .25, twist: .05, hd: [0, -.3], hR: [.3, .75, .3], sD: [.5, .3, .8], sU: [0, 1, 0], hL: [.3, .78, -.3], fR: [-.14, .1, .13], fL: [-.1, .12, -.13], cape: .1, roll: -.75, rollY: .2 },
    { dy: -.03, lean: .02, twist: 0, hd: [.9, 0], hR: [.05, .78, .38], sD: [.15, .3, 1], sU: [0, 1, 0], hL: [.0, .8, -.36], fR: [-.02, .06, .12], fL: [.03, .07, -.14], cape: .02, roll: -1.5, rollY: .13, rx: -.25 },
  ] },
};
// ---------- 해머: 두 손으로 크게 휘두르고 내려찍음 ----------
const grip2 = (az, o = {}, e = {}) => slash(az, { ...o, hL: 'grip', extra: { dy: -.13, lean: .22, fR: [-.22, .06, .19], fL: [.24, .06, -.17], cape: -.4, ...e } });
const HCARRY = { hR: [.25, .84, .26], sD: [-.8, .56, .2], sU: [1, .3, 0] };
const HIDLE = u => ({ ...IDLE(u), ...HCARRY, hR: [.25, .84 + Math.sin(u * TAU) * .012, .26], fR: [-.07, .06, .19], fL: [.12, .06, -.19] });
const slam = (dy, th, e = {}) => ({ ...chop(th, { dy, lean: .5, r: .44, cape: -.4 }), fR: [-.3, .06, .17], fL: [.3, .06, -.16], ...e });
const HAMMER = {
  idle: { n: 4, loop: 1, f: HIDLE },
  run: { n: 6, loop: 1, f: u => ({ ...ANIMS.run.f(u), ...HCARRY, hR: [.26, .84 + .02 * Math.abs(Math.cos(u * TAU)), .25], lean: .3 }) },
  slashA: { n: 6, keys: [grip2(140, { r: .32, hy: .08, sy: .2 }, { twist: -.75 }), grip2(105, { r: .36, hy: .02 }, { twist: -.5 }), grip2(45, { r: .42, hy: -.06 }, { twist: -.1 }), grip2(-20, { r: .42, hy: -.1 }, { twist: .3 }), grip2(-75, { r: .36, hy: -.08 }, { twist: .6 }), grip2(-100, { r: .32, hy: -.02, sy: .05 }, { twist: .75 })] },
  slashB: { n: 6, keys: [grip2(-120, { r: .28, hy: .06, sy: .15, dir: 1 }, { twist: .85 }), grip2(-90, { r: .32, hy: .02, dir: 1 }, { twist: .65 }), grip2(-28, { r: .4, hy: -.06, dir: 1 }, { twist: .25 }), grip2(35, { r: .42, hy: -.08, dir: 1 }, { twist: -.15 }), grip2(90, { r: .36, hy: -.04, dir: 1 }, { twist: -.5 }), grip2(115, { r: .32, hy: .02, sy: .1, dir: 1 }, { twist: -.65 })] },
  // 3타: 머리 위로 들어 땅을 내려침
  smash: { n: 5, keys: [chop(128, { r: .36, lean: -.12, dy: -.03 }), chop(98, { lean: .02, dy: -.03 }), chop(38, { lean: .3, dy: -.12 }), slam(-.24, -30), slam(-.22, -26, { cape: -.2 })] },
  // 돌격: 망치를 가로로 들고 어깨로 밀고 나감
  thrust: { n: 5, keys: [0, .5, 1, .9, .3].map(k => ({ dy: -.08 - .08 * k, lean: .15 + .42 * k, twist: .35 * k, bx: .08 * k, hR: [.3 + .06 * k, .84, .24], sD: [.25, .42, -1], sU: [1, .2, 0], hL: [.3 + .1 * k, .92, -.2], fR: [-.14 - .16 * k, .06, .16], fL: [.18 + .16 * k, .06, -.14], cape: -.25 - .4 * k })) },
  spin: { n: 3, keys: [grip2(140, { r: .32, hy: .08, sy: .2 }, { twist: -.75 }), grip2(20, { r: .44, hy: -.06 }, { dy: -.18, lean: .1, twist: -.1, cape: -.8 }), grip2(-70, { r: .38, hy: -.08 }, { twist: .5 })] },
  // 차지: 망치를 뒤로 끌며 몸을 낮춤 (뛰어오르기 직전)
  heavy: { n: 1, keys: [grip2(158, { r: .3, hy: -.12, sy: -.12 }, { dy: -.24, lean: .32, twist: -.85, fR: [-.26, .06, .2], fL: [.24, .06, -.17], cape: -.1 })] },
  // 도약 내려찍기: 0 솟구침 · 1 꼭대기 · 2 내려오는 중 · 3 땅을 침 · 4 버팀
  leap: { n: 5, keys: [
    { ...chop(118, { r: .4, lean: -.05, dy: 0 }), fR: [-.2, .12, .14], fL: [.16, .24, -.13], cape: .2 },
    { ...chop(132, { r: .38, lean: -.28, dy: .02 }), fR: [-.16, .24, .14], fL: [.2, .32, -.13], cape: -.3 },
    { ...chop(70, { r: .44, lean: .25, dy: -.02 }), fR: [-.26, .22, .14], fL: [.18, .26, -.13], cape: -.9 },
    slam(-.3, -30, { cape: -.7 }), slam(-.28, -27, { cape: -.2 })] },
  guard: { n: 1, keys: [{ dy: -.12, lean: .06, twist: -.05, hR: [.36, .8, .1], sD: [.22, 1, -.2], sU: [1, -.2, 0], hL: 'grip', fR: [-.14, .06, .2], fL: [.16, .06, -.18], cape: -.12 }] },
  plunge: { n: 5, keys: [chop(110, { r: .4, lean: -.1, dy: -.02 }), { ...chop(125, { r: .38, lean: -.24, dy: .02 }), by: .12, fR: [-.05, .16, .12], fL: [.12, .2, -.12], cape: -.5 }, chop(30, { lean: .35, dy: -.14, cape: -.7 }), slam(-.3, -30), slam(-.3, -29, { cape: -.15 })] },
};
// ---------- 쌍검: 두 손에 짧은 양날 칼. 왼손 칼은 sDL(칼끝)·sUL(칼날 너비) ----------
const TREADY = { hR: [.25, .7, .3], sD: [.5, .82, .12], sU: [.9, -.5, 0], hL: [.3, .66, -.27], sDL: [.62, .74, -.1], sUL: [.8, -.6, 0] };
// 한 손 베기: 오른손은 az 그대로, 왼손은 좌우를 뒤집음. 쉬는 손은 뒤로 뺌
function cut(hand, az, o = {}, e = {}) {
  const A = slash(az, { r: .4, ...o }), low = { h: [-.04, .66, .32], d: [-.55, -.2, .75], u: [.6, .5, .5] }, fz = v => [v[0], v[1], -v[2]];
  if (hand === 'R') return { ...A, hL: fz(low.h), sDL: fz(low.d), sUL: fz(low.u), lean: .3, dy: -.14, fR: [-.16, .06, .18], fL: [.26, .06, -.15], ...e };
  return { ...A, twist: -A.twist, hL: fz(A.hR), sDL: fz(A.sD), sUL: fz(A.sU), hR: low.h, sD: low.d, sU: low.u, lean: .3, dy: -.14, fR: [.26, .06, .15], fL: [-.16, .06, -.18], ...e };
}
const both = (az, o = {}, e = {}) => { const R = slash(az, { r: .4, ...o }), f = v => [v[0], v[1], -v[2]]; return { ...R, twist: 0, hL: f(R.hR), sDL: f(R.sD), sUL: f(R.sU), dy: -.14, lean: .3, ...e }; };
const stab = (x, k) => ({ dy: -.08 - .06 * k, lean: .1 + .28 * k, twist: 0, bx: .1 * k, hR: [x, .84, .14], sD: [1, .02, -.1], sU: [0, 1, 0], hL: [x - .03, .8, -.14], sDL: [1, .04, .1], sUL: [0, 1, 0], fR: [-.12 - .16 * k, .06, .15], fL: [.2 + .15 * k, .06, -.13], cape: -.2 - .3 * k });
const TWIN = {
  idle: { n: 4, loop: 1, f: u => { const b = Math.sin(u * TAU) * .012; return { ...IDLE(u), ...TREADY, dy: -.1 + b, lean: .16, twist: 0, hR: [.25, .7 + b, .3], hL: [.3, .66 - b, -.27], fR: [-.1, .06, .17], fL: [.14, .06, -.16] }; } },
  run: { n: 6, loop: 1, f: u => { const s = Math.sin(u * TAU); return { ...ANIMS.run.f(u), ...TREADY, lean: .4, hR: [.22 - .12 * s, .7, .3], hL: [.24 + .12 * s, .68, -.28] }; } },
  slashA: { n: 6, keys: [[125, .1, .2], [95, .05, 0], [35, 0, 0], [-25, -.04, 0], [-70, -.08, -.1], [-90, -.1, -.2]].map(([a, hy, sy]) => cut('R', a, { hy, sy })) },
  slashB: { n: 6, keys: [[125, .1, .2], [95, .05, 0], [35, 0, 0], [-25, -.04, 0], [-70, -.08, -.1], [-90, -.1, -.2]].map(([a, hy, sy]) => cut('L', a, { hy, sy })) },
  thrust: { n: 5, keys: [stab(-.02, 0), stab(.36, .7), stab(.46, 1), stab(.44, .9), stab(.3, .3)] },
  spin: { n: 3, keys: [both(125, { hy: .06, sy: .1 }), both(88, { hy: 0, r: .42 }, { dy: -.16, lean: .12, cape: -.8 }), both(60, { hy: -.04 })] },
  // 차지: 두 칼을 뒤로 뺀 낮은 출발 자세
  heavy: { n: 1, keys: [both(150, { r: .32, hy: -.1, sy: -.1 }, { dy: -.26, lean: .62, fR: [-.34, .06, .16], fL: [.24, .06, -.14], cape: -.15 })] },
  // 관통 돌진: 0 튀어나감(칼을 앞에서 엇갈림) · 1 날개처럼 벌려 벰 · 2 멈추며 미끄러짐
  pierce: { n: 3, keys: [both(-20, { r: .4 }, { dy: -.18, lean: .6, fR: [-.42, .12, .14], fL: [.3, .08, -.12], cape: -.9 }), both(80, { r: .44, hy: -.04 }, { dy: -.22, lean: .62, bx: .08, fR: [-.46, .12, .13], fL: [.36, .06, -.12], cape: -1.1 }), both(120, { r: .4, hy: -.12, sy: -.15 }, { dy: -.26, lean: .4, fR: [-.32, .06, .18], fL: [.34, .06, -.16], cape: -.3 })] },
  guard: { n: 1, keys: [{ dy: -.14, lean: .08, twist: 0, hR: [.34, .78, .13], sD: [.25, .8, -.62], sU: [1, -.1, .2], hL: [.38, .76, -.13], sDL: [.25, .8, .62], sUL: [1, -.1, -.2], fR: [-.14, .06, .2], fL: [.16, .06, -.18], cape: -.12 }] },
  parry: { n: 1, keys: [{ dy: -.08, lean: -.04, twist: .2, hR: [.34, .94, .18], sD: [.4, .75, -.5], sU: [.9, -.2, .3], hL: [.3, .74, -.22], sDL: [.6, .5, .5], sUL: [.6, -.7, 0], fR: [-.18, .06, .14], fL: [.14, .06, -.13], cape: -.2 }] },
  plunge: { n: 5, keys: ANIMS.plunge.keys.map((P, i) => ({ ...P, hR: [P.hR[0], P.hR[1] - (i < 2 ? .06 : .1), .16], hL: [P.hR[0], P.hR[1] - (i < 2 ? .06 : .1), -.16], sDL: [P.sD[0], P.sD[1], .05], sUL: P.sU })) },
};
for (const n of ['hurt', 'roll', 'dead']) { const A = ANIMS[n]; TWIN[n] = { n: A.n, f: u => { const P = poseAt(A, Math.round(u * Math.max(1, A.n - 1))); return { ...P, sDL: [P.sD[0], P.sD[1], -P.sD[2]], sUL: P.sU }; } }; }
const SETS = { great: ANIMS, hammer: { ...ANIMS, ...HAMMER }, twin: { ...ANIMS, ...TWIN } };
const orderOf = w => ORDER.concat(Object.keys(SETS[w]).filter(n => !ORDER.includes(n)));
const ORDER = ['idle', 'run', 'slashA', 'slashB', 'thrust', 'spin', 'heavy', 'guard', 'parry', 'hurt', 'plunge', 'roll', 'dead'];
const poseAt = (A, i) => A.f ? A.f(A.loop ? i / A.n : i / Math.max(1, A.n - 1)) : A.keys[i];

// ---------- 한 프레임 찍기 ----------
const work = document.createElement('canvas'); work.width = FW; work.height = FH;
const wctx = work.getContext('2d', { willReadFrequently: true });
function projPx(o) { const v = wpos(o).project(cam); return [(v.x + 1) / 2 * FW, (1 - v.y) / 2 * FH]; }
function shoot(A, i, dir) {
  applyPose(poseAt(A, i));
  K.root.rotation.y = -dir * TAU / DIRS;                 // 게임 월드 방향각 → 모델 회전
  K.root.updateMatrixWorld(true);
  renderer.render(scene, cam);
  wctx.clearRect(0, 0, FW, FH); wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(renderer.domElement, 0, 0, FW * SS, FH * SS, 0, 0, FW, FH);
  const img = wctx.getImageData(0, 0, FW, FH); outline(img);
  // 투명 여백을 잘라 냄
  const d = img.data; let x0 = FW, y0 = FH, x1 = -1, y1 = -1;
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (d[(y * FW + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = AX; y0 = AY; x1 = AX; y1 = AY; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  wctx.putImageData(img, 0, 0); const crop = wctx.getImageData(x0, y0, w, h);
  const [bx, by] = projPx(K.sBase), [tx, ty] = projPx(K.sTip);
  const r1 = v => Math.round(v * 10) / 10;
  return { img: crop, w, h, ox: AX - x0, oy: AY - y0, sw: [r1(bx - AX), r1(by - AY), r1(tx - AX), r1(ty - AY)] };
}
// 어두운 바닥 위에서도 보이게 1픽셀 테두리
function outline(img) {
  const d = img.data, w = img.width, h = img.height, a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (a[i] > 90) continue;
    const m = Math.max(a[i - 1], a[i + 1], a[i - w], a[i + w]); if (m < 150) continue;
    const o = i * 4, k = 210 / 255, src = d[o + 3] / 255;
    // 기존의 옅은 가장자리 위에 어두운 테두리를 깔기
    d[o] = Math.round(d[o] * src + 16 * (1 - src)); d[o + 1] = Math.round(d[o + 1] * src + 10 * (1 - src)); d[o + 2] = Math.round(d[o + 2] * src + 14 * (1 - src));
    d[o + 3] = Math.round(255 * Math.max(src, k));
  }
}

// ---------- 미리보기 ----------
const out = document.getElementById('out'), octx = out.getContext('2d'), log = document.getElementById('log');
const selA = document.getElementById('anim'), selD = document.getElementById('dir');
for (const n of ORDER) selA.add(new Option(`${n} (${ANIMS[n].n})`, n)); selA.add(new Option('전체 (한 방향)', '*'));
for (let i = 0; i < DIRS; i++) selD.add(new Option(`방향 ${i} (${i * 45}°)`, i));
selD.value = '1';
function preview(name = selA.value, dir = +selD.value, w = 'great') {
  useSet(w); const ANIMS = SETS[w], list = Array.isArray(name) ? name : name === '*' ? orderOf(w) : [name], dirs = dir < 0 ? [...Array(DIRS).keys()] : [dir];
  const cells = []; for (const n of list) for (const d of dirs) for (let i = 0; i < ANIMS[n].n; i++) cells.push([n, d, i]);
  const cw = FW, ch = FH, cols = Math.min(cells.length, name === '*' || dir < 0 ? 8 : 6), rows = Math.ceil(cells.length / cols);
  out.width = cols * cw; out.height = rows * ch;
  octx.fillStyle = '#2a2427'; octx.fillRect(0, 0, out.width, out.height);
  cells.forEach(([n, d, i], k) => {
    const f = shoot(ANIMS[n], i, d), x = (k % cols) * cw, y = Math.floor(k / cols) * ch;
    octx.strokeStyle = '#3a3236'; octx.strokeRect(x + .5, y + .5, cw - 1, ch - 1);
    // 게임 바닥 격자 느낌의 기준 타원
    octx.strokeStyle = 'rgba(255,255,255,.12)'; octx.beginPath(); octx.ellipse(x + AX, y + AY, R * .5, R * .28, 0, 0, Math.PI * 2); octx.stroke();
    const tmp = document.createElement('canvas'); tmp.width = f.w; tmp.height = f.h; tmp.getContext('2d').putImageData(f.img, 0, 0);
    octx.drawImage(tmp, x + AX - f.ox, y + AY - f.oy);
    octx.strokeStyle = '#ffd23f'; octx.beginPath(); octx.moveTo(x + AX + f.sw[0], y + AY + f.sw[1]); octx.lineTo(x + AX + f.sw[2], y + AY + f.sw[3]); octx.globalAlpha = .5; octx.stroke(); octx.globalAlpha = 1;
    octx.fillStyle = '#9a8f80'; octx.fillText(`${n} ${d} #${i}`, x + 4, y + 12);
  });
  log.textContent = `프레임 ${FW}×${FH}px, 시점 단위당 ${R}px`;
}

// ---------- 굽기: 모든 프레임 → 시트 묶기 → 저장 ----------
async function bake() {
  const t0 = performance.now(), frames = [], meta = { R: Math.round(R / GAME_SCALE * 100) / 100, fw: FW, fh: FH, dirs: DIRS, anims: {}, sheets: [], frames: [] };
  for (const n of ORDER) {
    const A = ANIMS[n]; meta.anims[n] = { n: A.n, f: frames.length, loop: A.loop ? 1 : 0 };
    for (let i = 0; i < A.n; i++) for (let d = 0; d < DIRS; d++) frames.push(shoot(A, i, d));
  }
  return packAndSave(frames, meta, t0);
}
async function packAndSave(frames, meta, t0, w = 'great') {
  const base = w === 'great' ? 'player' : 'player-' + w, vname = w === 'great' ? 'PLAYER_SPRITE' : 'PLAYER_' + w.toUpperCase();
  // 선반 묶기: 키 큰 순서로 줄을 채우고, 시트가 차면 새 시트
  const S = 2048, P = 2, idx = frames.map((f, i) => i).sort((a, b) => frames[b].h - frames[a].h);
  const sheets = []; let sh = null, x = 0, y = 0, rowH = 0;
  const newSheet = () => { const c = document.createElement('canvas'); c.width = S; c.height = S; sh = { c, g: c.getContext('2d'), used: 0 }; sheets.push(sh); x = P; y = P; rowH = 0; };
  newSheet();
  for (const i of idx) {
    const f = frames[i];
    if (x + f.w + P > S) { x = P; y += rowH + P; rowH = 0; }
    if (y + f.h + P > S) newSheet();
    sh.g.putImageData(f.img, x, y); f.at = [sheets.length - 1, x, y]; sh.used = Math.max(sh.used, y + f.h + P);
    x += f.w + P; rowH = Math.max(rowH, f.h);
  }
  // 마지막 시트는 쓴 높이만큼만
  for (let s = 0; s < sheets.length; s++) {
    const src = sheets[s].c, hgt = s === sheets.length - 1 ? Math.ceil(sheets[s].used / 4) * 4 : S;
    const c = document.createElement('canvas'); c.width = S; c.height = hgt; c.getContext('2d').drawImage(src, 0, 0);
    const name = `${base}-${s}.webp`; meta.sheets.push(name);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', .92));   // PNG의 약 40% 크기, 알파는 무손실
    await fetch('/save/assets/' + name, { method: 'POST', body: blob });
    sheets[s].bytes = blob.size; sheets[s].h = hgt;
  }
  meta.frames = frames.map(f => [f.at[0], f.at[1], f.at[2], f.w, f.h, f.ox, f.oy, ...f.sw]);
  await fetch(`/save/assets/${base}.js`, { method: 'POST', body: '// tools/sprite-gen.html이 만든 파일: 플레이어 스프라이트 시트 정보\nconst ' + vname + ' = ' + JSON.stringify(meta) + ';\n' });
  const res = { frames: frames.length, sheets: sheets.map(s => `${S}x${s.h} ${(s.bytes / 1024).toFixed(0)}KB`), ms: Math.round(performance.now() - t0) };
  log.textContent = '저장 완료: ' + JSON.stringify(res);
  return res;
}
// ---------- Blender용 자세 내보내기: 프레임마다 관절의 로컬 위치·회전 (Three 좌표, 쿼터니언 x y z w) ----------
async function exportPoses(w = 'great') {
  useSet(w); const ANIMS = SETS[w], ORDER = orderOf(w);
  const names = Object.keys(K).filter(n => n !== 'root'), nameOf = new Map(Object.entries(K).map(([n, o]) => [o, n]));
  const out = { weapon: w, order: ORDER, dirs: DIRS, R, view: VIEW, fw: FW, fh: FH, ss: SS, el: ISO_EL, nodes: names.map(n => [n, nameOf.get(K[n].parent) || 'root']), frames: [] };
  const r5 = v => Math.round(v * 1e5) / 1e5;
  for (const n of ORDER) { const A = ANIMS[n];
    for (let i = 0; i < A.n; i++) {
      applyPose(poseAt(A, i));
      out.frames.push({ a: n, i, t: names.map(k => { const o = K[k]; return [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w].map(r5); }) });
    } }
  await fetch(`/save/tools/build/poses${w === 'great' ? '' : '-' + w}.json`, { method: 'POST', body: JSON.stringify(out) });
  return { nodes: names.length, frames: out.frames.length };
}
// ---------- Blender가 렌더한 프레임(tools/build/frames/)을 다듬어 시트로 굽기 ----------
async function bakeBlender(w = 'great') {
  const ANIMS = SETS[w], ORDER = orderOf(w), dir = w === 'great' ? 'frames' : 'frames-' + w, ends = w === 'twin' ? [['baseL', 'tipL']] : [];   // 쌍검은 왼손 칼 위치도 저장
  const t0 = performance.now(), info = await (await fetch(`build/${dir}.json`)).json();
  const frames = [], meta = { R: Math.round(R / GAME_SCALE * 100) / 100, fw: FW, fh: FH, dirs: DIRS, anims: {}, sheets: [], frames: [] };
  for (const n of ORDER) {
    const A = ANIMS[n]; meta.anims[n] = { n: A.n, f: frames.length, loop: A.loop ? 1 : 0 };
    for (let i = 0; i < A.n; i++) for (let d = 0; d < DIRS; d++) {
      const key = `${n}_${i}_${d}`, im = new Image(); im.src = `build/${dir}/${key}.png`; await im.decode();
      wctx.clearRect(0, 0, FW, FH); wctx.imageSmoothingQuality = 'high'; wctx.drawImage(im, 0, 0, im.width, im.height, 0, 0, FW, FH);
      const img = wctx.getImageData(0, 0, FW, FH), dd = img.data; let x0 = FW, y0 = FH, x1 = -1, y1 = -1;
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (dd[(y * FW + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = x1 = AX; y0 = y1 = AY; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, F = info[key], ax = F.anchor[0], ay = F.anchor[1], r1 = v => Math.round(v * 10) / 10;
      frames.push({ img: wctx.getImageData(x0, y0, w, h), w, h, ox: ax - x0, oy: ay - y0, sw: [r1(F.base[0] - ax), r1(F.base[1] - ay), r1(F.tip[0] - ax), r1(F.tip[1] - ay), ...ends.flatMap(([a, b]) => [r1(F[a][0] - ax), r1(F[a][1] - ay), r1(F[b][0] - ax), r1(F[b][1] - ay)])] });
    }
  }
  return packAndSave(frames, meta, t0, w);
}
document.getElementById('prevB').onclick = () => preview();
document.getElementById('bakeB').onclick = () => bake();
window.SG = { preview, bake, exportPoses, bakeBlender, SETS, useSet, ANIMS, K, applyPose, shoot, cam, renderer };
preview('*', 1);
