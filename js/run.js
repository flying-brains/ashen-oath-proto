// run.js: 로그라이트 판 구조 — 갈림길 지도, 무작위 적 구성, 계열 각인, 휴식·상점·사건, 중단 저장
// 지도와 적 구성은 시드로 다시 만들 수 있으므로 저장에는 시드와 지나온 칸만 남김

// ---------- 시드 난수 ----------
function mkRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const rpick = (r, a) => a[Math.floor(r() * a.length)];
function rweight(r, items) {
  let t = 0; for (const [, w] of items) t += w;
  let x = r() * t; for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1][0];
}

// ---------- 지도 ----------
const NODE = {
  fight: { n: '전투', l: '전', col: '#d9c7ad' },
  elite: { n: '정예', l: '정', col: '#ff6a4a' },
  rest:  { n: '휴식', l: '휴', col: '#7dffb0' },
  shop:  { n: '상점', l: '상', col: '#ffd23f' },
  event: { n: '사건', l: '?', col: '#9fd4ff' },
  boss:  { n: '보스', l: '보', col: '#ff3a3a' },
};
const MAP_COLS = 6;
// 6열 + 보스. 첫 열은 전투, 마지막 열은 휴식·상점(보스 전 정비)
function genMap(seed, act) {
  if (ACTS[act].final) {   // 최종장: 휴식 → 상점 → 최종 보스
    const cols = [[{ id: '0-0', c: 0, i: 0, k: 'rest', y: .5, to: ['1-0'] }], [{ id: '1-0', c: 1, i: 0, k: 'shop', y: .5, to: ['B'] }]];
    const all = { B: { id: 'B', c: 2, i: 0, k: 'boss', y: .5, to: [] } }; for (const col of cols) for (const o of col) all[o.id] = o;
    return { cols, all };
  }
  const r = mkRng(seed * 31 + act * 7919 + 11), cols = [];
  for (let c = 0; c < MAP_COLS; c++) {
    const n = c === 0 || c === MAP_COLS - 1 ? 2 : r() < .6 ? 3 : 2, col = [];
    for (let i = 0; i < n; i++) {
      let k;
      if (c === 0) k = 'fight';
      else if (c === MAP_COLS - 1) k = i === 0 ? 'rest' : 'shop';
      else k = rweight(r, [['fight', 40], ['elite', c >= 2 ? 16 : 0], ['event', 26], ['shop', c >= 2 && c <= 3 ? 9 : 0], ['rest', c === 3 ? 10 : 0]]);
      col.push({ id: c + '-' + i, c, i, k, y: (i + .5) / n, to: [] });
    }
    if (c === 1 && !col.some(o => o.k === 'fight')) col[0].k = 'fight';   // 초반은 전투로 몸을 풂
    cols.push(col);
  }
  // 이웃한 열끼리 위치가 가까운 칸을 이음 (모든 칸에 들어오는 길이 하나 이상)
  for (let c = 0; c < MAP_COLS - 1; c++) {
    const A = cols[c], B = cols[c + 1];
    for (const a of A) {
      const j = Math.round(a.i * (B.length - 1) / Math.max(1, A.length - 1));
      a.to.push(B[j].id);
      if (r() < .45) { const j2 = clamp(j + (r() < .5 ? -1 : 1), 0, B.length - 1); if (!a.to.includes(B[j2].id)) a.to.push(B[j2].id); }
    }
    for (const b of B) if (!A.some(a => a.to.includes(b.id))) A.reduce((m, a) => Math.abs(a.y - b.y) < Math.abs(m.y - b.y) ? a : m).to.push(b.id);
  }
  for (const a of cols[MAP_COLS - 1]) a.to.push('B');
  const all = { B: { id: 'B', c: MAP_COLS, i: 0, k: 'boss', y: .5, to: [] } };
  for (const col of cols) for (const o of col) all[o.id] = o;
  return { cols, all };
}

// ---------- 적 구성 ----------
const ECOST = { skel: 1, archer: 1.2, shield: 1.5, hound: .8, ghoul: 1.2, caster: 1.6, brute: 3.5, knight: 3.5, priest: 1.8, beetle: 2.2 };
const HEAVY_T = { brute: 1, knight: 1 }, RANGED_T = { archer: 1, caster: 1 };
// [등장하는 열, 종류]: 막 안에서 차례로 새 적을 소개
const INTRO = [
  [[0, 'skel'], [0, 'archer'], [1, 'shield'], [2, 'hound'], [3, 'brute']],
  [[0, 'skel'], [0, 'archer'], [0, 'shield'], [0, 'hound'], [0, 'ghoul'], [1, 'caster'], [1, 'beetle'], [2, 'brute'], [3, 'priest']],
  [[0, 'skel'], [0, 'archer'], [0, 'shield'], [0, 'hound'], [0, 'ghoul'], [0, 'caster'], [0, 'knight'], [0, 'beetle'], [1, 'priest'], [2, 'brute']],
];
const TIPS = {
  skel: '기본 콤보와 회피', archer: '궁수: 화살도 패링할 수 있습니다', shield: '방패병: 정면은 강공격으로',
  hound: '사냥개: 노란 돌진도 패링됩니다', brute: '광전사: 빨간 장판은 회피', ghoul: '구울: 빨간 원이 터지기 전에 벗어나세요',
  caster: '저주술사: 발밑 표식을 피하세요', knight: '기사: 연속 공격 끝의 빨간 일격을 조심',
  beetle: '잿껍질 갑충: 웅크리면 강공격으로 깨거나 물러나세요 (약공격은 가시에 찔림)',
  priest: '재의 사제: 보호 사슬은 사제를 치거나, 사슬을 굴러 통과하면 끊깁니다',
};
// 묶음 하나의 예산: [기본, 열마다 증가] (손으로 짠 예전 웨이브에서 잰 값)
const BUDGET = [[3, .3], [3.7, .3], [4.3, .5]];
function genEncounter(seed, act, col, elite, salt = 0) {
  const r = mkRng(seed * 131 + act * 977 + col * 53 + salt * 7 + (elite ? 5 : 0) + 3);
  const pool = INTRO[act].filter(([c]) => col >= c).map(([, t]) => t);
  const fresh = INTRO[act].filter(([c]) => c === col && c > 0).map(([, t]) => t);
  const [b0, inc] = BUDGET[act], B = (b0 + inc * col) * (elite ? 1.3 : 1);
  const lead = elite ? [[['brute']], [['brute', 'caster'], ['brute', 'ghoul'], ['brute', 'priest']], [['knight', 'knight'], ['knight', 'brute'], ['knight', 'priest']]][act] : null;
  const groups = [];
  for (let g = 0; g < 3; g++) {
    const grp = []; let left = B + (g === 2 ? .3 : 0);
    const put = t => { grp.push(t); left -= ECOST[t]; };
    if (g === 0 && lead) rpick(r, lead).forEach(put);
    if (g === 0) for (const t of fresh) if (!grp.includes(t) && (!HEAVY_T[t] || !grp.some(x => HEAVY_T[x]))) put(t);
    for (let guard = 0; left > .7 && grp.length < 5 && guard < 20; guard++) {
      const opts = pool.filter(t => ECOST[t] <= left + .3 && !(HEAVY_T[t] && grp.some(x => HEAVY_T[x]))
        && !(RANGED_T[t] && grp.filter(x => RANGED_T[x]).length >= 2)
        && !(t === 'priest' && grp.includes('priest')) && !(t === 'beetle' && grp.filter(x => x === 'beetle').length >= 2));
      if (!opts.length) break;
      put(rweight(r, opts.map(t => [t, HEAVY_T[t] ? .45 : t === 'skel' ? 1.4 : 1])));
    }
    groups.push(grp);
  }
  return { g: groups, elite: !!elite, hpK: elite ? 1.15 : 1 };
}
// ---------- 특수 전투 (2막부터, 일반 전투 칸만): 목표(제단 파괴·사냥), 등장 방식, 변형 규칙 ----------
const MODS = {
  fog: { n: '짙은 안개', d: '멀리 있는 적이 보이지 않습니다', ash: 12 },
  volatile: { n: '불안정한 불씨', d: '쓰러진 적이 잠시 뒤 터집니다', ash: 12 },
  frenzy: { n: '광란', d: '적이 빠르고 사납지만 체력이 낮습니다', ash: 12 },
  blood: { n: '피의 달', d: '적의 공격이 더 아프지만 재를 두 배로 줍니다', ash: 0, x2: 1 },
};
const FORMS = {
  ambush: { n: '매복', d: '시작부터 사방에서 포위됩니다' },
  flood: { n: '총공세', d: '적이 한꺼번에 몰려옵니다' },
  duo: { n: '두 강자', d: '강한 적 둘만 상대합니다' },
};
const OBJS = {
  altar: { n: '제단 파괴', d: '적을 불러내는 제단 3개를 부수면 이깁니다', ash: 10 },
  hunt: { n: '사냥', d: '표식이 붙은 대장을 쓰러뜨리면 나머지도 무너집니다', ash: 10 },
};
const isHeavy = t => !!HEAVY_T[t];
// W(genEncounter 결과)를 특수 전투로 바꿈. S: { obj } 또는 { form?, mod? }
function makeSpecial(W, act, S, r) {
  const O = OBJS[S.obj], F = FORMS[S.form], M = MODS[S.mod], light = W.g.map(g => g.filter(t => !isHeavy(t) && t !== 'priest'));
  Object.assign(W, S, { title: [O, F, M].filter(Boolean).map(x => x.n).join(' · '), sub: [O, F, M].filter(Boolean).map(x => x.d).join(' · ') });
  if (S.obj === 'altar') { W.g = [light[0].slice(0, 3)]; W.pool = act >= 2 ? ['skel', 'ghoul', 'hound', 'archer', 'shield'] : ['skel', 'skel', 'ghoul', 'hound', 'archer']; }
  if (S.obj === 'hunt') { W.chief = act >= 2 ? 'knight' : 'brute'; W.g = [[W.chief, ...light[0].slice(0, 3)], light[1], light[2]].filter(g => g.length); }
  if (S.form === 'ambush') W.g = [W.g[0].concat(W.g[1]).slice(0, 7), W.g[2]];
  if (S.form === 'flood') { let h = 0; W.g = [W.g.flat().filter(t => !isHeavy(t) || !h++).slice(0, 9)]; }
  if (S.form === 'duo') W.g = [act >= 2 ? rpick(r, [['knight', 'knight'], ['knight', 'brute'], ['brute', 'brute']]) : ['brute', 'brute']];
  return W;
}
// 칸마다 시드로 정해짐: 목표 30%, 나머지는 등장 방식 40%·변형 규칙 40%를 따로 굴림 (겹칠 수 있음)
function rollSpecial(seed, act, node) {
  if (act < 1 || node.k !== 'fight') return null;
  const h = n => hash01(seed, act, node.c, node.i, 500 + n), at = (o, x) => { const k = Object.keys(o); return k[Math.floor(x * k.length)]; };
  if (h(0) < .3) return { obj: at(OBJS, h(1)) };
  const S = {}; if (h(2) < .4) S.form = at(FORMS, h(3)); if (h(4) < .4) S.mod = at(MODS, h(5)); if (S.form === 'flood' && S.mod === 'frenzy') S.mod = 'fog';   // 총공세 + 광란은 너무 어려워 안개로 바꿈
  return S.form || S.mod ? S : null;
}
// 처음 보는 적이면 요령을 알려 줌 (판이 바뀌어도 한 번 본 적은 다시 안내하지 않음)
const SEEN_KEY = 'ashen-oath-seen';
function encounterSub(W) {
  let seen = {}; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch (e) { }
  const types = [...new Set(W.g.flat())], nu = types.find(t => TIPS[t] && !seen[t]);
  for (const t of types) seen[t] = 1;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) { }
  if (nu) return TIPS[nu];
  return W.elite ? '정예: 강한 적이 이끄는 무리입니다' : `적 ${types.length}종 · ${W.g.flat().length}마리`;
}

// ---------- 계열 각인 ----------
const TAGS = {
  parry: { n: '패링', col: '#ffe7a0' }, dodge: { n: '회피', col: '#9fd4ff' },
  exec: { n: '처형', col: '#ff8a6a' }, mom: { n: '기세', col: '#ffb35a' },
};
// 한 계열에서 서로 다른 각인 OATH_NEED개를 모으면 그 계열의 맹세가 다음 선택지에 나옴
const OATH_NEED = 4;
const OATHS = {
  parry: { id: 'oath_parry', name: '불굴의 맹세', desc: '패링에 성공하면 1.5초 동안 피해 무효, 다음 공격 3번이 치명타', max: 1, tag: 'parry', oath: 1 },
  dodge: { id: 'oath_dodge', name: '잔영의 맹세', desc: '완벽 회피하면 회피 1회를 돌려받고, 그 자리에 잔영이 남아 주변을 3번 벰', max: 1, tag: 'dodge', oath: 1 },
  exec:  { id: 'oath_exec', name: '심판의 맹세', desc: '처형하면 체력 15% 회복, 4초 동안 각성', max: 1, tag: 'exec', oath: 1 },
  mom:   { id: 'oath_mom', name: '불꽃의 맹세', desc: '스킬 재사용 대기 -40%, 스킬을 쓰면 기세 1/3칸을 돌려받음', max: 1, tag: 'mom', oath: 1 },
};
const perkDef = id => PERKS.find(P => P.id === id) || Object.values(OATHS).find(P => P.id === id);
const tagCount = tag => PERKS.filter(P => P.tag === tag && pk(P.id)).length;
const oathReady = () => Object.entries(OATHS).filter(([t, O]) => tagCount(t) >= OATH_NEED && !pk(O.id)).map(([, O]) => O);
// 각인 3장: 맹세가 준비됐으면 한 장은 맹세. 이미 고른 계열은 더 자주 나옴
// 형태 각인은 스킬마다 하나 · 대가 각인(rare)은 정예·보스 보상에서만 · 맹세 말고 고른 것 중 하나는 플레이 방식을 바꾸는 각인(act)
// 해금 각인: 처음에는 숨겨져 있다가 막을 클리어하거나 조건을 채우면 선택지·상점·사건에 나옴 (판 밖에서 영구 저장)
// 처음에는 계열마다 맹세에 꼭 필요한 4종만 열려 있음 (전체의 약 30%가 잠김). hidden: 도감에서 조건까지 ???로 보임
// ctx: { act: 클리어한 막(아니면 -1), boss: 보스를 이긴 직후인지 }
const UNLOCK_KEY = 'ashen-oath-unlock';
const UNLOCKS = [
  { id: 'p_lunge', how: '1막 클리어', act: 0 },
  { id: 'd_rush', how: '2막 클리어', act: 1 },
  { id: 'x_burst', how: '3막 클리어', act: 2 },
  { id: 'm_over', how: '최종장 클리어', act: 3 },
  { id: 'f_endure', how: '불굴의 맹세(패링) 얻기', test: () => pk('oath_parry') },
  { id: 'pdcrit', how: '잔영의 맹세(회피) 얻기', test: () => pk('oath_dodge') },
  { id: 'f_shadow', how: '심판의 맹세(처형) 얻기', test: () => pk('oath_exec') },
  { id: 'f_vortex', how: '불꽃의 맹세(기세) 얻기', test: () => pk('oath_mom') },
  { id: 'p_mark', how: '한 판에서 패링 40번', test: () => G.stats.parry >= 40 },
  { id: 'chain', how: '한 판에서 처형 25번', test: () => G.stats.exec >= 25 },
  { id: 'whirl', how: '한 판에서 완벽 회피 20번', hidden: 1, test: () => G.stats.perfect >= 20 },
  { id: 'rechain', how: '보스전에서 피해를 40 이하로 받고 승리', hidden: 1, test: c => c.boss && G.stats.dmgTaken - (G.bossDmg0 || 0) <= 40 },
];
const unlockData = () => { try { return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '{}'); } catch (e) { return {}; } };
const unlockOf = id => UNLOCKS.find(u => u.id === id);
const isUnlocked = id => !unlockOf(id) || !!unlockData()[id];
// 막 클리어(act) 또는 전투가 끝날 때마다 조건 확인. 새로 풀린 각인 목록을 돌려줌 (연습·테스트·튜토리얼은 제외)
function checkUnlocks(c = { act: -1 }) {
  if (G.dev || G.tut || !G.run) return [];
  const d = unlockData(), got = UNLOCKS.filter(u => !d[u.id] && (u.act !== undefined ? u.act === c.act : u.test(c)));
  if (!got.length) return [];
  for (const u of got) d[u.id] = 1;
  try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(d)); } catch (e) { }
  return got.map(u => perkDef(u.id));
}
function rollPerks(n = 3, exclude = [], rare = false) {
  const out = oathReady().slice(0, 1);
  const forms = PERKS.filter(P => P.sk !== undefined && pk(P.id)).map(P => P.sk);
  let pool = PERKS.filter(P => pk(P.id) < P.max && !exclude.includes(P.id) && (!P.rare || rare) && isUnlocked(P.id) && !(P.sk !== undefined && forms.includes(P.sk)));
  while (out.length < n && pool.length) {
    const w = pool.map(P => P.tag ? 1 + (tagCount(P.tag) ? 2 : 0) : 1.2), tot = w.reduce((a, b) => a + b, 0);
    let x = Math.random() * tot, i = 0; while ((x -= w[i]) > 0 && i < pool.length - 1) i++;
    out.push(pool[i]); pool = pool.filter((_, j) => j !== i);
  }
  const mine = out.filter(P => !P.oath), alt = pool.filter(P => P.act);
  if (mine.length && !mine.some(P => P.act) && alt.length) out[out.indexOf(mine[mine.length - 1])] = alt[Math.floor(Math.random() * alt.length)];
  return out;
}
function perkLabel(P) {
  const lv = P.max > 1 ? `${pk(P.id) + 1} / ${P.max}단계` : '고유';
  if (P.oath) return `${TAGS[P.tag].n} 계열 완성 · 맹세`;
  if (P.rare) return '희귀 · 대가';
  if (P.sk !== undefined) return `${TAGS[P.tag].n} ${Math.min(OATH_NEED, tagCount(P.tag) + 1)}/${OATH_NEED} · 형태: ${SKILL_SHORT[P.sk][0]} 대체`;
  return P.tag ? `${TAGS[P.tag].n} ${Math.min(OATH_NEED, tagCount(P.tag) + (pk(P.id) ? 0 : 1))}/${OATH_NEED} · ${lv}` : `일반 · ${lv}`;
}

// ---------- 판 상태 ----------
const RUN_KEY = 'ashen-oath-run2';
function newRunState() { return { v: 2, seed: (Math.random() * 2 ** 31) >>> 0, act: 0, pos: null, done: [], inNode: null, ash: 0 }; }
function runMap() { const R = G.run; if (!R._map || R._mapAct !== R.act) { R._map = genMap(R.seed, R.act); R._mapAct = R.act; } return R._map; }
function reachable() {
  const R = G.run, M = runMap();
  if (!R.pos) return M.cols[0].map(o => o.id);
  return M.all[R.pos].to.slice();
}
function runSnapshot() {
  const p = G.p, R = G.run;
  return { v: 2, seed: R.seed, act: R.act, pos: R.pos, done: R.done.slice(), inNode: R.inNode, ash: R.ash,
    wep: p.wep, perks: Object.assign({}, p.perks), hp: Math.ceil(p.hp), maxHp: p.maxHp, potions: p.potions, stats: Object.assign({}, G.stats) };
}
function loadRun() { try { const s = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); return s && s.v === 2 ? s : null; } catch (e) { return null; } }
function saveRun() { try { localStorage.setItem(RUN_KEY, JSON.stringify(runSnapshot())); } catch (e) { } }
function clearRun() { try { localStorage.removeItem(RUN_KEY); localStorage.removeItem('ashen-oath-run'); } catch (e) { } }
function gainAsh(v) { G.run.ash += v; }
// 일반 전투 중 일부는 각인 없이 재만 줌 (막 첫 칸은 언제나 각인). 지도에는 표시하지 않음. 시드로 정해져 다시 불러와도 바뀌지 않음
const ASH_ONLY = .7;   // 한 판에서 각인을 얻는 기회가 약 15번 → 13.5번 (10% 줄임)
const hash01 = (...v) => { let h = 2166136261; for (const x of v) { h = Math.imul(h ^ (x >>> 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; } return (h >>> 0) / 4294967296; };   // 이웃한 칸끼리도 고르게 섞이는 해시
const ashOnly = node => node.k === 'fight' && node.c > 0 && hash01(G.run.seed, G.run.act, node.c, node.i, 77) < ASH_ONLY;
// 상점 각인 값: 막이 지날수록 비싸짐
const shopPrice = () => [55, 80, 105][G.run.act] || 105;
// 판의 중간 보스 순서: 1막은 고르반·마녀 중 하나, 2·3막은 나머지 보스 중 서로 다른 둘 (시드로 정해짐)
function runBosses(seed) {
  const r = mkRng(seed * 97 + 13), first = ACT1_BOSSES[Math.floor(r() * ACT1_BOSSES.length)];
  const rest = MID_BOSSES.map(W => W.boss).filter(b => !ACT1_BOSSES.includes(b)).map(b => [b, r()]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  return [first, ...rest];
}
function nodeEncounter(node) {
  const R = G.run;
  if (node.k === 'boss') {
    if (ACTS[R.act].final) { const W = FINAL_BOSS; return Object.assign({ hpK: 1 }, W, { g: W.g.map(x => x.slice()) }); }   // 최종장 보스는 고정
    const W = bossWave(runBosses(R.seed)[R.act]);
    return Object.assign({ hpK: 1 }, W, { g: W.g.map(x => x.slice()), bk: W.home === R.act ? null : bossScale(W.home, R.act) });
  }
  const W = genEncounter(R.seed, R.act, node.c, node.k === 'elite', node.i + (node.salt || 0)), S = rollSpecial(R.seed, R.act, node);
  return S ? makeSpecial(W, R.act, S, mkRng(R.seed * 7 + R.act * 101 + node.c * 13 + node.i)) : W;
}

// ---------- 사건 ----------
const EVENTS = [
  { id: 'altar', t: '불씨 제단', d: '꺼져 가는 제단에 피를 바치면 불씨가 응답한다.',
    o: [{ n: '피를 바친다', d: '체력 25%를 잃고 각인 하나를 고름', ok: () => G.p.hp > G.p.maxHp * .26, fn: done => { G.p.hp -= Math.round(G.p.maxHp * .25); openPerks(done, '제단의 응답'); return 'wait'; } },
        { n: '지나간다', d: '아무 일도 없음', fn: () => { } }] },
  { id: 'pack', t: '버려진 배낭', d: '쓰러진 기사의 배낭이 남아 있다. 하나만 챙길 수 있다.',
    o: [{ n: '포션', d: '포션 +1', fn: () => { G.p.potions++; } }, { n: '재 주머니', d: '재 +35', fn: () => { gainAsh(35); } }] },
  { id: 'spring', t: '재의 샘', d: '미지근한 재가 샘처럼 솟는다. 몸에 바르면 상처가 아문다.',
    o: [{ n: '깊이 들이마신다', d: '최대 체력 +20', fn: () => { G.p.maxHp += 20; G.p.hp += 20; } },
        { n: '상처를 씻는다', d: '체력 모두 회복', fn: () => { G.p.hp = G.p.maxHp; } }] },
  { id: 'ghost', t: '떠도는 기사의 유령', d: '맹세를 지키지 못한 기사가 결투를 청한다.',
    o: [{ n: '결투한다', d: '정예 전투. 이기면 재 +50과 각인 1개 (대가 각인도 나옴)', fn: () => 'fight' }, { n: '피한다', d: '아무 일도 없음', fn: () => { } }] },
  { id: 'dice', t: '해골 도박꾼', d: '"재 40이면 무엇이든 하나 주지. 무엇일지는 나도 몰라."',
    o: [{ n: '건다', d: '재 40을 내고 무작위 각인 하나', ok: () => G.run.ash >= 40, fn: () => { G.run.ash -= 40; const P = rollPerks(1)[0]; if (P) { applyPerk(P.id); return `「${P.name}」을(를) 얻었습니다.`; } } },
        { n: '거절한다', d: '아무 일도 없음', fn: () => { } }] },
];
