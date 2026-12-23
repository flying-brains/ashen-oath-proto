// game.js: 플레이어·적 상태 머신, 전투 판정, 기세·붕괴·처형, 웨이브

const ARENA = 11;            // 투기장 반경 (월드 단위, 정사각 → 화면상 마름모)
const MOM_BAR = 100 / 3;     // 기세 1칸

// 약공격 4타: st 선딜, ac 판정, rc 후딜(초). r 사거리, arc 각도, lunge 전진 거리
const P_HITS = [
  { st: .10, ac: .08, rc: .22, r: 1.8, arc: 120, dmg: 10, brk: 4, lunge: .35, kb: 2 },
  { st: .10, ac: .08, rc: .22, r: 1.8, arc: 120, dmg: 11, brk: 4, lunge: .35, kb: 2 },
  { st: .12, ac: .08, rc: .26, r: 2.3, arc: 50, dmg: 14, brk: 6, lunge: 1.1, kb: 3 },
  { st: .22, ac: .10, rc: .38, r: 2.2, arc: 360, dmg: 22, brk: 12, lunge: .2, kb: 7, heavy: 1 },
];
const HEAVY = [null,
  { st: .08, ac: .1, rc: .34, r: 2.8, arc: 110, dmg: 30, brk: 26, kb: 6 },
  { st: .10, ac: .12, rc: .44, r: 3.2, arc: 360, dmg: 48, brk: 42, kb: 9, stun: 1 },
];
const SKILLS = [
  { name: '균열 돌격', cost: MOM_BAR, cd: 6 },
  { name: '잿불 회오리', cost: MOM_BAR, cd: 10 },
  { name: '맹세의 자세', cost: 0, cd: 12 },
];

// 적 정의. par: 패링 가능(노랑) / 0이면 패링 불가(빨강)
// 공격 종류 k: cone 부채꼴 · circle 원 · line 직선(proj면 투사체, 아니면 돌진) · leap 도약 내려찍기
//             volley 부채꼴 탄막 · ring 원형 탄막 · mark 바닥 표식 · blink 순간이동 · summon 소환
// fin: 연속 공격의 마지막 타를 다른 공격으로 바꿈 · w/rmin/rmax: 보스의 공격 선택 가중치와 거리 조건
const ETYPES = {
  skel: { name: '해골 병사', hp: 45, brk: 30, spd: 2.2, r: .42, role: 'm',
    atk: [{ k: 'cone', r: 1.7, arc: 90, wind: .7, dmg: 17, par: 1, cd: 1.6 }] },
  shield: { name: '방패병', hp: 90, brk: 70, spd: 1.6, r: .5, role: 'm', guard: 1,
    atk: [{ k: 'cone', r: 1.7, arc: 70, wind: .85, dmg: 22, par: 1, cd: 2.2, lunge: .8 }] },
  archer: { name: '궁수', hp: 32, brk: 24, spd: 2.0, r: .4, role: 'r',
    atk: [{ k: 'line', r: 10, wind: .95, dmg: 15, par: 1, cd: 2.8, proj: 1 }] },
  brute: { name: '광전사', hp: 420, brk: 170, spd: 2.4, r: .75, role: 'm', elite: 1,
    atk: [{ k: 'circle', r: 2.7, wind: 1.15, dmg: 38, par: 0, cd: 2.4 },
          { k: 'cone', r: 2.3, arc: 120, wind: .65, dmg: 24, par: 1, cd: 1.8, combo: 3 }] },
  altar: { name: '불씨 제단', hp: 150, brk: 999, spd: 0, r: .7, role: 'still', elite: 1, still: 1, scale: 1.3, atk: [] },   // 제단 파괴 전투: 움직이지 않고 적을 불러냄
  hound: { name: '잿불 사냥개', hp: 36, brk: 24, spd: 3.4, r: .45, role: 'm',
    atk: [{ k: 'line', r: 4.2, wind: .6, dmg: 16, par: 1, cd: 2.4 }] },
  ghoul: { name: '잿불 구울', hp: 40, brk: 28, spd: 2.5, r: .45, role: 'm', notok: 1,
    atk: [{ k: 'circle', r: 1.9, wind: 1.0, dmg: 30, par: 0, cd: 1, boom: 1 }] },
  caster: { name: '저주술사', hp: 48, brk: 32, spd: 1.8, r: .42, role: 'r',
    atk: [{ k: 'mark', r: 1.5, n: 1, wind: .8, delay: 1.05, dmg: 22, par: 0, cd: 3.6 }] },
  knight: { name: '잿빛 기사', hp: 260, brk: 130, spd: 2.5, r: .6, role: 'm', elite: 1, guard: 1, scale: 1.3,
    atk: [{ k: 'cone', r: 2.1, arc: 100, wind: .55, dmg: 19, par: 1, cd: 2.0, combo: 3, fin: { k: 'circle', r: 2.4, wind: .8, dmg: 28, par: 0 } },
          { k: 'line', r: 5, wind: .9, dmg: 28, par: 0, cd: 2.6 }] },
  // 재의 사제: 뒤에서 아군 하나에 보호 사슬(그동안 그 적은 피해 무효). 사슬을 거는 동안은 공격하지 않음
  //   사제가 맞거나 쓰러지면, 또는 사슬을 굴러서 통과하면 끊김 → 사제를 먼저 노리거나 사슬을 끊어야 함
  priest: { name: '재의 사제', hp: 55, brk: 34, spd: 2.1, r: .42, role: 'r', priest: 1,
    atk: [{ k: 'mark', r: 1.3, n: 1, wind: .8, delay: 1.0, dmg: 18, par: 0, cd: 3.4 }],
    link: { k: 'link', wind: .85, cd: 2.6, range: 8 } },
  // 잿껍질 갑충: 짧은 시간에 여러 번 맞으면 껍질에 웅크림. 웅크린 동안 약공격은 튕겨 나오며 가시에 다침
  //   강공격(차지·반격·스킬)은 껍질을 깨 바로 붕괴. 웅크림이 끝나면 몸을 펴며 주위를 휩쓺(빨강) → 물러나 기다리거나 강공격
  beetle: { name: '잿껍질 갑충', hp: 120, brk: 80, spd: 2.1, r: .55, role: 'm',
    atk: [{ k: 'cone', r: 1.7, arc: 80, wind: .6, dmg: 18, par: 1, cd: 1.6 },
          { k: 'line', r: 4.5, wind: .85, dmg: 22, par: 0, cd: 2.8 }],
    curl: { hits: 3, win: 1.4, dur: 2.2, cd: 4, thorn: 9, unroll: { k: 'circle', r: 2.3, wind: .5, dmg: 24, par: 0, cd: 1.6 } } },
  // 수련장 전용: 수련 기사 (tutorial.js가 움직임·공격을 정함, 쓰러지지 않음)
  tdummy: { name: '수련 기사', draw: 'knight', tut: 1, hp: 6000, brk: 400, spd: 2.2, r: .6, role: 'tut', scale: 1.3,
    atk: [{ k: 'cone', r: 2.4, arc: 110, wind: .95, dmg: 8, par: 1, cd: 2.0 },
          { k: 'cone', r: 2.6, arc: 140, wind: 1.1, dmg: 10, par: 0, cd: 2.2 }] },
  // ---------- 보스 ----------
  warlord: { name: '광전사 대장 고르반', draw: 'brute', boss: 1, elite: 1, scale: 1.9, hp: 1700, brk: 360, spd: 2.5, r: .85, role: 'b',
    atk: [{ k: 'circle', r: 3, wind: 1.1, dmg: 36, par: 0, cd: 2.0, w: 1, rmax: 2.6 },
          { k: 'cone', r: 2.5, arc: 120, wind: .6, dmg: 22, par: 1, cd: 1.6, combo: 3, w: 2, rmax: 2.4 },
          { k: 'leap', r: 2.6, wind: 1.15, dmg: 32, par: 0, cd: 2.4, w: 1.4 },
          { k: 'fissure', n: 6, fan: 1, r: 7.5, wind: .95, dmg: 30, par: 0, cd: 2.6, w: 1.1, rmin: 2.8 }],
    p2: { at: .5, msg: '광분', spd: 1.2, rec: .35, atk: [
          { k: 'circle', r: 3.4, wind: 1.0, dmg: 38, par: 0, cd: 1.8, w: 1, rmax: 2.8 },
          { k: 'cone', r: 2.6, arc: 130, wind: .5, dmg: 22, par: 1, cd: 1.4, combo: 4, w: 2, rmax: 2.4, fin: { k: 'circle', r: 3, wind: .85, dmg: 34, par: 0 } },
          { k: 'leap', r: 3, wind: 1.0, dmg: 34, par: 0, cd: 2, w: 1.6 },
          { k: 'fissure', n: 7, fan: 3, r: 8.6, wind: .85, dmg: 32, par: 0, cd: 2.4, w: 1.2, rmin: 2.5 },
          { k: 'summon', sum: ['skel', 'skel'], wind: 1.0, cd: 3, w: .6, max: 3 }] } },
  // 잿빛 종지기: 종을 울려 퍼지는 파동 고리(굴러서 통과), 친 자리가 한 번 더 터지는 메아리, 종을 덮어씌워 가둠
  orden: { name: '잿빛 종지기 오르덴', boss: 1, elite: 1, scale: 1.85, hp: 1900, brk: 380, spd: 2.3, r: .85, role: 'b',
    atk: [{ k: 'cone', r: 2.5, arc: 110, wind: .6, dmg: 17, par: 1, cd: 1.7, combo: 3, w: 2, rmax: 2.4, fin: { k: 'circle', r: 2.7, wind: .8, dmg: 28, par: 0, echo: 1.4 } },
          { k: 'toll', n: 1, speed: 6, gap: 0, gapT: .7, wind: 1.05, dmg: 22, par: 0, cd: 2.4, w: 1.1, rest: 1.0 },
          { k: 'cone', r: 3.2, arc: 70, wind: .8, dmg: 24, par: 1, lunge: .8, echo: 1.3, cd: 2, w: 1.1, rmax: 3.4 },
          { k: 'leap', r: 2.3, wind: 1.2, dmg: 20, par: 0, cd: 2.6, w: 1.3, trap: 1.1 }],
    p2: { at: .5, msg: '깨진 종', spd: 1.15, rec: .35, atk: [
          { k: 'cone', r: 2.6, arc: 120, wind: .55, dmg: 18, par: 1, cd: 1.5, combo: 3, w: 2, rmax: 2.4, echo: 1.2, fin: { k: 'circle', r: 3, wind: .75, dmg: 30, par: 0, echo: 1.2 } },
          { k: 'toll', n: 2, speed: 7, gap: 90, gapT: .7, wind: .95, dmg: 24, par: 0, cd: 2.2, w: 1.2, echoAt: 2, rest: .9 },
          { k: 'cone', r: 3.4, arc: 70, wind: .7, dmg: 26, par: 1, lunge: .9, echo: 1.1, cd: 1.8, w: 1.1, rmax: 3.6 },
          { k: 'leap', r: 2.6, wind: 1.05, dmg: 22, par: 0, cd: 2.2, w: 1.4, trap: 1.3, after: 1 }] } },
  witch: { name: '재의 마녀 이셀', boss: 1, elite: 1, scale: 1.5, hp: 2300, brk: 400, spd: 2.2, r: .6, role: 'b', ranged: 1, dmgK: 1.35,   // 피해 ×1.35
    atk: [{ k: 'volley', n: 3, spread: 30, speed: 9, wind: .85, dmg: 17, par: 1, cd: 1.8, w: 2 },
          { k: 'mark', r: 1.6, n: 5, wind: 1.0, delay: 1.1, dmg: 24, par: 0, cd: 2.6, w: 1.4 },
          { k: 'blink', wind: .45, cd: .4, near: 3.2 },
          { k: 'cage', n: 10, r: 2.3, gap: 2, wind: .9, delay: 1.05, dmg: 26, par: 0, cd: 3, w: 1 },
          { k: 'summon', sum: ['ghoul', 'ghoul'], wind: 1.1, cd: 3, w: .7, max: 4 }],
    p2: { at: .5, msg: '불꽃의 장막', spd: 1.15, rec: .35, atk: [
          { k: 'volley', n: 5, spread: 60, speed: 10, wind: .75, dmg: 17, par: 1, cd: 1.5, w: 2 },
          { k: 'ring', n: 14, speed: 6.5, wind: 1.1, dmg: 20, par: 0, cd: 2.4, w: 1.2 },
          { k: 'mark', r: 1.7, n: 7, wind: .9, delay: 1.0, dmg: 24, par: 0, cd: 2.4, w: 1.2 },
          { k: 'blink', wind: .4, cd: .3, near: 3.2 },
          { k: 'cage', n: 12, r: 2.6, gap: 2, wind: .8, delay: .95, dmg: 28, par: 0, cd: 2.6, w: 1.1, after: 1 },
          { k: 'summon', sum: ['ghoul', 'hound'], wind: 1.0, cd: 3, w: .6, max: 4 }] } },
  // 잿불 궁수장: 거리를 벌리고 쏘는 원거리 보스. 부채꼴 화살, 길게 겨누는 저격(노랑), 발밑에 쏟아지는 화살비, 맞으면 묶이는 그물(빨강),
  // 붙으면 뒤로 뛰며 덫을 깔고, 가까이서는 발차기(노랑). 2페이즈는 불화살: 화살비가 불 장판을 남기고 저격이 두 번
  hunter: { name: '잿불 궁수장 하르벤', boss: 1, elite: 1, scale: 1.75, hp: 1800, brk: 330, spd: 2.7, r: .7, role: 'b', ranged: 1,
    atk: [{ k: 'volley', n: 3, spread: 26, speed: 12, wind: .7, dmg: 16, par: 1, cd: 1.4, w: 2, arrow: 1 },
          { k: 'snipe', r: 14, speed: 24, wind: 1.25, dmg: 30, par: 1, cd: 2.2, w: 1.2 },
          { k: 'rain', n: 5, r: 1.35, delay: 1.0, wind: .8, dmg: 22, par: 0, cd: 2.6, w: 1.2 },
          { k: 'net', speed: 9, wind: .75, dmg: 10, par: 0, cd: 3, w: .8, trap: 1.0 },
          { k: 'hop', wind: .3, cd: .5, near: 2.8, dmg: 20 },
          { k: 'cone', r: 2, arc: 100, wind: .5, dmg: 18, par: 1, cd: 1.2, w: 0, kick: 1 }],
    p2: { at: .5, msg: '불화살', spd: 1.15, rec: .35, atk: [
          { k: 'volley', n: 5, spread: 44, speed: 13, wind: .65, dmg: 17, par: 1, cd: 1.3, w: 2, arrow: 1 },
          { k: 'snipe', r: 14, speed: 26, wind: 1.1, dmg: 30, par: 1, cd: 2.2, w: 1.3, combo: 2 },
          { k: 'rain', n: 7, r: 1.35, delay: .95, wind: .75, dmg: 24, par: 0, cd: 2.4, w: 1.3, burn: 3.5 },
          { k: 'net', speed: 10, wind: .7, dmg: 12, par: 0, cd: 2.6, w: .9, trap: 1.2 },
          { k: 'hop', wind: .28, cd: .4, near: 3, dmg: 24, burn: 3 },
          { k: 'cone', r: 2, arc: 100, wind: .45, dmg: 20, par: 1, cd: 1.1, w: 0, kick: 1 },
          { k: 'summon', sum: ['archer', 'hound'], wind: 1.0, cd: 3, w: .5, max: 3 }] } },
  // 잿불 폭약쟁이 기즈: 거리를 벌리며 시한폭탄을 마구 던지는 고블린. 폭탄은 떨어진 뒤 심지가 다 타면 터짐(빨강).
  // 큰 술통 폭탄은 때리면 굴러가 적에게 닿는 순간 터짐 → 되돌려 보내 큰 피해와 붕괴. 붙으면 발밑에 폭탄을 두고 뛰어 물러나고, 못 뛰면 단검(노랑)
  goblin: { name: '잿불 폭약쟁이 기즈', boss: 1, elite: 1, scale: 1.65, hp: 1750, brk: 320, spd: 3.1, r: .6, role: 'b', ranged: 1,
    atk: [{ k: 'toss', n: 3, r: 1.5, fly: .6, fuse: 1.05, wind: .55, dmg: 22, par: 0, cd: 1.2, w: 2.2 },
          { k: 'string', n: 6, r: 1.25, gap: 1.35, fly: .5, fuse: .95, step: .16, wind: .75, dmg: 22, par: 0, cd: 2.1, w: 1.2 },
          { k: 'keg', r: 3, fly: .8, fuse: 2.6, wind: .9, dmg: 38, par: 0, cd: 2.6, w: .9 },
          { k: 'hop', wind: .3, cd: .5, near: 3, dmg: 22, bomb: 1 },
          { k: 'cone', r: 1.9, arc: 110, wind: .45, dmg: 16, par: 1, cd: 1.1, w: 0, kick: 1 }],
    p2: { at: .5, msg: '불붙은 폭약 가방', spd: 1.2, rec: .3, atk: [
          { k: 'toss', n: 5, r: 1.5, fly: .55, fuse: 1.0, wind: .5, dmg: 23, par: 0, cd: 1.1, w: 2, burn: 2.5 },
          { k: 'string', n: 6, r: 1.25, gap: 1.35, fly: .5, fuse: .9, step: .14, wind: .7, dmg: 23, par: 0, cd: 2, w: 1.2, fan: 2, spread: 36 },
          { k: 'keg', r: 3, fly: .75, fuse: 2.4, wind: .85, dmg: 40, par: 0, cd: 2.4, w: .9, cluster: 5 },
          { k: 'barrage', n: 12, r: 1.4, fly: .6, fuse: .9, step: .09, wind: 1.0, dmg: 24, par: 0, cd: 3, w: 1 },
          { k: 'hop', wind: .28, cd: .4, near: 3.2, dmg: 24, bomb: 1, burn: 2.5 },
          { k: 'cone', r: 1.9, arc: 110, wind: .42, dmg: 18, par: 1, cd: 1, w: 0, kick: 1 }] } },
  // 꺼진 화로의 짐승: 땅속으로 숨어 그림자로 쫓아와 솟구침, 꼬리 휩쓸기, 화로 숨결, 불기둥(남는 불 장판), 식은 껍질(피해 감소)
  varkus: { name: '꺼진 화로의 짐승 바르쿠스', boss: 1, elite: 1, scale: 2.0, hp: 2300, brk: 420, spd: 2.6, r: 1.0, role: 'b', hug: 2,   // 2초 넘게 붙어 있으면 몸을 털어 밀쳐냄
    atk: [{ k: 'cone', r: 2.6, arc: 120, wind: .65, dmg: 20, par: 1, cd: 1.6, combo: 2, w: 2, rmax: 2.4, fin: { k: 'circle', r: 2.9, wind: .8, dmg: 28, par: 0 } },
          { k: 'tail', r: 3.4, arc: 200, wind: .8, dmg: 24, par: 1, cd: 2, w: 1.3, rmax: 3.2 },
          { k: 'breath', r: 6.8, arc: 34, wind: 1.0, dmg: 30, par: 0, cd: 2.4, w: 1.2, rmin: 2.2, rmax: 7.5 },
          { k: 'burrow', wind: .65, track: 2.1, chase: 4.6, pause: .7, r: 2.6, dmg: 32, par: 0, cd: 2.4, w: 1.2, rmin: 4 },
          { k: 'vent', n: 4, r: 1.3, delay: 1.2, burn: 6, wind: .85, dmg: 26, par: 0, cd: 2.6, w: .9 },
          { k: 'shell', dur: 6, wind: .75, cd: .8, w: .6 },
          // 몸털기: 화로 열기를 터뜨려 밀쳐낸 뒤 곧바로 숨결
          { k: 'shove', r: 3.2, wind: .6, dmg: 16, par: 0, push: 24, cd: 2, w: 1, rmax: 2.6, then: [{ k: 'breath', r: 6.8, arc: 40, wind: .75, dmg: 30, par: 0, cd: 2.2 }] }],
    p2: { at: .5, msg: '다시 타오름', spd: 1.2, rec: .35, trail: 1, atk: [
          { k: 'cone', r: 2.7, arc: 130, wind: .55, dmg: 21, par: 1, cd: 1.4, combo: 3, w: 2, rmax: 2.4, fin: { k: 'circle', r: 3.1, wind: .75, dmg: 30, par: 0 } },
          { k: 'tail', r: 3.6, arc: 220, wind: .7, dmg: 26, par: 1, cd: 1.8, w: 1.3, rmax: 3.4 },
          { k: 'breath', r: 7.4, arc: 38, wind: .9, dmg: 32, par: 0, cd: 2.2, w: 1.2, rmin: 2.2, rmax: 8, burn: 1 },
          { k: 'burrow', wind: .55, track: 2.3, chase: 5, pause: .65, r: 2.8, dmg: 34, par: 0, cd: 2.2, w: 1.4, rmin: 3.5, ring: 7 },
          { k: 'vent', n: 6, r: 1.35, delay: 1.1, burn: 7, wind: .8, dmg: 28, par: 0, cd: 2.4, w: 1 },
          { k: 'shove', r: 3.5, wind: .5, dmg: 18, par: 0, push: 26, cd: 1.8, w: 1.2, rmax: 2.8, burn: 1,
            then: [{ k: 'breath', r: 7.4, arc: 42, wind: .65, dmg: 32, par: 0, cd: 2, burn: 1 }, { k: 'burrow', wind: .45, track: 1.6, chase: 5, pause: .6, r: 2.8, dmg: 34, par: 0, cd: 2.2, ring: 7 }] }] } },
  // 맹세의 두 증인: 둘을 동시에 상대. 하나가 붕괴하면 다른 하나가 지키러 달려옴. 하나가 쓰러지면 남은 쪽이 상대 무기까지 들고(solo), 쓰러진 쪽은 잠시 뒤 되살아남
  kail: { name: '맹세의 증인 카일', boss: 1, elite: 1, guard: 1, twin: 'sera', scale: 1.7, hp: 1500, brk: 340, spd: 2.4, r: .75, role: 'b',
    atk: [{ k: 'cone', r: 2.3, arc: 110, wind: .6, dmg: 20, par: 1, cd: 1.7, combo: 2, w: 2, rmax: 2.2 },
          { k: 'line', bash: 1, r: 4.2, wind: .8, dmg: 18, par: 0, cd: 2.4, w: 1.2, rmax: 4.6 },
          { k: 'chain', r: 7.5, wind: .85, dmg: 10, par: 0, cd: 3.2, w: 1.6, rmin: 2.2 }],
    solo: { msg: '사슬 철퇴', spd: 1.15, atk: [
          { k: 'cone', r: 2.4, arc: 120, wind: .55, dmg: 21, par: 1, cd: 1.5, combo: 3, w: 2, rmax: 2.3 },
          { k: 'circle', r: 3.4, wind: .8, dmg: 26, par: 0, cd: 2.2, combo: 2, w: 1.4, rmax: 3 },
          { k: 'line', bash: 1, r: 4.6, wind: .7, dmg: 20, par: 0, cd: 2.2, w: 1.1, rmax: 5 },
          { k: 'chain', r: 8.5, wind: .75, dmg: 12, par: 0, cd: 2.6, w: 1.6, rmin: 2.2 }] } },
  sera: { name: '맹세의 증인 세라', boss: 1, elite: 1, twin: 'kail', scale: 1.6, hp: 1300, brk: 300, spd: 3.0, r: .6, role: 'b',
    atk: [{ k: 'cone', r: 3.0, arc: 40, wind: .5, dmg: 16, par: 1, cd: 1.5, combo: 3, w: 2, rmax: 2.8 },
          { k: 'line', r: 6.5, wind: .75, dmg: 24, par: 1, cd: 2.2, w: 1.4, rmin: 3, rmax: 7 },
          { k: 'spears', n: 6, r: 1.1, delay: 1.0, wind: .9, dmg: 22, par: 0, cd: 2.8, w: 1 }],
    assist: { k: 'assist', wind: .5, dmg: 22, par: 1, cd: 1.5 },   // 합격: 카일이 끌어온 자리로 찔러 들어감
    solo: { msg: '카일의 방패', spd: 1.15, guard: 1, atk: [
          { k: 'cone', r: 3.1, arc: 50, wind: .45, dmg: 17, par: 1, cd: 1.3, combo: 4, w: 2, rmax: 2.9 },
          { k: 'line', r: 7, wind: .7, dmg: 26, par: 1, cd: 1.9, combo: 2, w: 1.4, rmin: 3, rmax: 7.5 },
          { k: 'spears', n: 10, r: 1.15, delay: .95, wind: .8, dmg: 24, par: 0, cd: 2.4, w: 1.2 }] } },
  oath: { name: '맹세를 깬 자', boss: 1, elite: 1, scale: 1.75, hp: 3128, brk: 460, spd: 3.0, r: .8, role: 'b', dmgK: 1.3, parN: 2, cdK: .65, rec: .28,   // 최종 보스: 피해 ×1.3, 패링 2번에 경직, 공격 간격 ×0.65
    atk: [{ k: 'cone', r: 2.5, arc: 110, wind: .5, dmg: 19, par: 1, cd: 1.3, combo: 3, w: 2.4, rmax: 2.4 },
          { k: 'line', r: 6, wind: .85, dmg: 32, par: 0, cd: 1.8, w: 1.2, rmin: 2.5 },
          { k: 'leap', r: 2.8, wind: 1.05, dmg: 34, par: 0, cd: 2.2, w: 1 },
          { k: 'volley', n: 5, spread: 50, speed: 10, wind: .7, dmg: 18, par: 1, cd: 1.8, w: .8, rmin: 4 },
          // 맹세의 검: 곁에 띄운 칼을 하나씩 날림. 패링하면 보스에게 되돌아가 back만큼 피해
          { k: 'blades', n: 2, gap: .45, speed: 15, wind: .95, dmg: 18, back: 70, par: 1, cd: 2, w: 1.1, rest: .8 },
          { k: 'cross', waves: 2, r: 6.2, wind: .85, dmg: 28, par: 0, cd: 2.6, w: .9, rmax: 4 },
          // 밀치기: 충격파로 멀리 밀어낸 뒤 곧바로 내려찍기(빨강) 또는 돌진(노랑)으로 쫓아옴
          { k: 'shove', r: 3.2, wind: .7, dmg: 12, par: 0, push: 30, cd: 2.4, w: 1.1, rmax: 2.8,
            then: [{ k: 'leap', r: 2.8, wind: .95, dmg: 32, par: 0, cd: 2 }, { k: 'line', r: 8, wind: .75, dmg: 28, par: 1, cd: 2 }] }],
    p2: { at: .7, msg: '꺼지지 않는 맹세', spd: 1.15, rec: .2, atk: [
          { k: 'cone', r: 2.6, arc: 120, wind: .45, dmg: 18, par: 1, cd: 1.2, combo: 4, w: 2.4, rmax: 2.4, fin: { k: 'circle', r: 3.2, wind: .8, dmg: 34, par: 0 } },
          { k: 'line', r: 7, wind: .75, dmg: 34, par: 0, cd: 1.6, w: 1.3, combo: 2 },   // 2단 돌진: 붙어 있어도 씀
          { k: 'ward', dur: 4.5, wind: .8, cd: .6, w: .5 },   // 불멸의 맹세: 잠시 모든 피해 무효, 그동안 더 빨라짐
          { k: 'leap', r: 3, wind: .95, dmg: 36, par: 0, cd: 2, w: 1, after: 1 },
          { k: 'ring', n: 16, speed: 7, wind: .9, dmg: 20, par: 1, cd: 2, w: .8 },
          { k: 'volley', n: 6, spread: 66, speed: 11, wind: .65, dmg: 17, par: 1, cd: 1.6, w: .8, rmin: 4 },
          { k: 'blades', n: 3, gap: .4, speed: 16, wind: .85, dmg: 18, back: 70, par: 1, cd: 1.8, w: 1.2, rest: 1.1 },
          { k: 'cross', waves: 3, r: 7.2, wind: .75, dmg: 30, par: 0, cd: 2.3, w: 1, rmax: 4.5 },
          { k: 'shove', r: 3.6, wind: .6, dmg: 14, par: 0, push: 32, cd: 2.2, w: 1.3, rmax: 3,
            then: [{ k: 'leap', r: 3, wind: .9, dmg: 34, par: 0, cd: 1.8, after: 1 }, { k: 'line', r: 9, wind: .7, dmg: 30, par: 1, cd: 1.8, combo: 2 }] }] } },
};

// 3막 구성. 막마다 일반 웨이브 7 + 보스. g: 증원 묶음 (앞 묶음이 거의 정리되면 다음 묶음 등장)
// hp·dmg: 일반 적 체력·피해 배율, cd: 공격 간격 배율 (보스는 배율 없음)
const ACTS = [
  { sub: '1막', name: '잿빛 투기장', theme: 0, hp: 1.1, dmg: 1, cd: 1, env: null,
    story: '맹세를 지키지 못한 기사들은 재가 되어 이 투기장을 떠돈다. 마지막 남은 맹세의 불씨를 품고, 첫 번째 문을 연다.',
    waves: [
      { g: [['skel', 'skel', 'skel'], ['skel', 'skel', 'skel'], ['skel', 'skel', 'archer']], sub: '기본 콤보와 회피' },
      { g: [['skel', 'skel', 'archer'], ['skel', 'archer', 'skel'], ['skel', 'skel', 'skel']], sub: '궁수: 화살도 패링할 수 있습니다' },
      { g: [['shield', 'skel', 'skel'], ['shield', 'archer', 'skel'], ['skel', 'skel', 'archer']], sub: '방패병: 정면은 강공격으로' },
      { g: [['hound', 'hound', 'skel'], ['hound', 'skel', 'archer'], ['hound', 'hound', 'skel']], sub: '사냥개: 노란 돌진도 패링됩니다' },
      { g: [['skel', 'skel', 'shield', 'archer'], ['hound', 'hound', 'skel'], ['shield', 'shield', 'archer']], sub: '혼전: 공격 토큰을 읽으세요' },
      { g: [['brute'], ['skel', 'skel', 'archer'], ['skel', 'skel']], sub: '광전사: 빨간 장판은 회피' },
      { g: [['shield', 'shield', 'archer', 'archer'], ['hound', 'hound', 'hound', 'skel'], ['brute', 'skel']], sub: '투기장의 마지막 시험' },
      { g: [['warlord'], ['skel', 'skel'], ['skel', 'archer'], ['skel', 'skel'], ['hound', 'hound']], boss: 'warlord', sub: '멀어지면 도약해 내려찍습니다' },
    ],
    alt: [{ g: [['orden']], boss: 'orden', sub: '종소리 고리는 굴러서 통과하세요' }] },
  { sub: '2막', name: '불타는 지하묘지', theme: 1, hp: 1.45, dmg: 1.2, cd: .92, env: 'lava',
    story: '투기장 아래, 불타는 지하묘지. 누군가 죽은 자들을 불씨로 일으켜 세우고 있다. 갈라진 바닥에서는 용암이 솟는다.',
    waves: [
      { g: [['ghoul', 'ghoul', 'skel', 'skel'], ['ghoul', 'skel', 'skel'], ['ghoul', 'ghoul', 'skel']], sub: '구울: 빨간 원이 터지기 전에 벗어나세요' },
      { g: [['caster', 'skel', 'skel'], ['caster', 'hound', 'hound'], ['skel', 'skel', 'skel']], sub: '저주술사: 발밑 표식을 피하세요' },
      { g: [['shield', 'shield', 'ghoul', 'archer'], ['skel', 'skel', 'ghoul', 'archer'], ['ghoul', 'ghoul', 'ghoul']], sub: '앞은 막고 뒤는 터진다' },
      { g: [['hound', 'hound', 'hound', 'caster'], ['ghoul', 'ghoul', 'ghoul', 'skel'], ['hound', 'hound', 'caster']], sub: '사냥 무리' },
      { g: [['brute', 'caster'], ['archer', 'archer', 'ghoul', 'ghoul'], ['skel', 'skel', 'skel', 'caster']], sub: '광전사가 다시 나타났습니다' },
      { g: [['caster', 'caster', 'shield', 'shield'], ['ghoul', 'ghoul', 'hound', 'hound'], ['archer', 'archer', 'skel', 'skel']], sub: '묘지의 파수꾼' },
      { g: [['brute', 'brute'], ['ghoul', 'ghoul', 'caster'], ['hound', 'hound', 'skel', 'skel']], sub: '두 광전사' },
      { g: [['witch']], boss: 'witch', sub: '가까이 가면 순간이동합니다' },
    ],
    alt: [{ g: [['varkus']], boss: 'varkus', sub: '그림자가 멈추면 곧 솟구칩니다' },
          { g: [['hunter'], ['skel', 'skel', 'shield'], ['hound', 'hound', 'skel']], boss: 'hunter', sub: '거리를 좁히면 뒤로 물러나며 덫을 깝니다' },
          { g: [['goblin']], boss: 'goblin', sub: '큰 폭탄은 때려서 되돌려 보낼 수 있습니다' },
          { g: [['kail', 'sera']], boss: 'kail', title: '맹세의 두 증인 카일 & 세라', sub: '둘을 함께 쓰러뜨려야 끝납니다' }] },
  { sub: '3막', name: '맹세의 첨탑', theme: 2, hp: 1.8, dmg: 1.4, cd: .85, env: 'shard',
    story: '첨탑을 오른다. 맹세를 깬 자에게 무릎 꿇은 자들이 계단마다 길을 막는다. 하늘에서는 식은 빛의 파편이 떨어진다.',
    waves: [
      { g: [['knight', 'skel', 'skel'], ['archer', 'archer', 'skel'], ['skel', 'skel', 'skel']], sub: '기사: 연속 공격 끝의 빨간 일격을 조심' },
      { g: [['shield', 'shield', 'caster', 'hound'], ['ghoul', 'ghoul', 'hound', 'caster'], ['skel', 'skel', 'skel', 'archer']], sub: '첨탑의 문지기' },
      { g: [['knight', 'knight'], ['skel', 'skel', 'archer', 'skel'], ['ghoul', 'ghoul', 'ghoul']], sub: '두 기사' },
      { g: [['brute', 'caster', 'caster'], ['knight', 'archer', 'archer'], ['hound', 'hound', 'hound']], sub: '돌과 주문' },
      { g: [['hound', 'hound', 'ghoul', 'ghoul', 'archer'], ['shield', 'knight', 'caster'], ['brute']], sub: '맹세를 저버린 자들' },
      { g: [['knight', 'brute'], ['caster', 'caster', 'archer', 'archer'], ['ghoul', 'ghoul', 'hound', 'hound']], sub: '첨탑 경비대' },
      { g: [['knight', 'knight', 'caster'], ['brute', 'archer', 'archer'], ['knight', 'ghoul', 'ghoul']], sub: '마지막 계단' },
    ] },
  // 최종장: 휴식 → 상점 → 최종 보스 (일반 전투 없음)
  { sub: '최종장', name: '꺼지지 않는 불꽃', theme: 2, hp: 1.8, dmg: 1.4, cd: .85, env: 'shard', final: 1,
    story: '첨탑 꼭대기에서 맹세를 깬 자가 기다린다. 한때 너와 같은 불꽃 앞에서 맹세했던 자. 마지막으로 숨을 고르고, 문을 연다.',
    waves: [{ g: [['oath']], boss: 'oath', sub: '모든 것을 걸고' }] },
];
// 중간 보스: 최종장(마지막 막)을 뺀 모든 막의 보스. 판마다 막별로 무작위 (같은 판에서 겹치지 않음)
// home: 원래 설계된 막. 다른 막에 나오면 그 막의 적 배율 비율만큼 체력·피해·공격 간격·붕괴 게이지를 맞춤
const MID_BOSSES = ACTS.slice(0, -1).flatMap((A, i) => [A.waves[A.waves.length - 1], ...(A.alt || [])].filter(W => W && W.boss).map(W => Object.assign({ home: i }, W)));
const ACT1_BOSSES = ['warlord', 'witch'];   // 1막 보스는 이 둘 중 하나, 나머지 보스는 2·3막에 무작위
const FINAL_BOSS = Object.assign({ home: ACTS.length - 1 }, ACTS[ACTS.length - 1].waves[0]);
const bossWave = key => key === 'oath' ? FINAL_BOSS : MID_BOSSES.find(W => W.boss === key || W.g[0].includes(key));
function bossScale(home, act) {
  const H = ACTS[home], A = ACTS[act], hp = A.hp / H.hp;
  return { hp, dmg: A.dmg / H.dmg, cd: A.cd / H.cd, brk: 1 + (hp - 1) * .6 };
}
const VICTORY_TEXT = '맹세를 깬 자가 무너지고, 첨탑의 불꽃이 다시 타오른다. 재가 된 기사들의 맹세도 이제 쉴 곳을 얻었다.';

// 각인: 전투를 이기면 셋 중 하나를 고름. tag: 계열(run.js의 TAGS) — 한 계열 3개를 모으면 맹세 각인
const PERKS = [
  { id: 'atk', name: '잿불 칼날', desc: '모든 공격 피해 +15%', max: 5 },
  { id: 'hp', name: '강철 맹세', desc: '최대 체력 +40, 체력 모두 회복', max: 4 },
  { id: 'parry', name: '반사 신경', desc: '패링 판정 시간 +0.07초', max: 2, tag: 'parry' },
  { id: 'dodge', name: '세 번째 발걸음', desc: '회피 충전 +1, 완벽 회피 판정이 조금 길어짐', max: 1, tag: 'dodge' },
  { id: 'trail', name: '불꽃 발자국', desc: '회피한 자리에 불길이 남아 적을 태움', max: 2, tag: 'dodge', act: 1 },
  { id: 'pblast', name: '맹세의 메아리', desc: '패링 성공 시 주변에 충격파', max: 3, tag: 'parry', act: 1 },
  { id: 'chain', name: '처형의 여세', desc: '처형하면 5초 동안 공격 피해 +20%', max: 2, tag: 'exec', act: 1 },
  { id: 'mom', name: '타오르는 기세', desc: '기세 획득량 +30%', max: 3, tag: 'mom' },
  { id: 'awk', name: '긴 각성', desc: '각성 지속 시간 +3초', max: 2, tag: 'mom' },
  { id: 'pot', name: '포션 주머니', desc: '포션 +2개', max: 3 },
  { id: 'heal', name: '치유의 재', desc: '전투 승리 회복 +10%', max: 3 },
  { id: 'brk', name: '부수는 자', desc: '붕괴 피해 +15%', max: 3, tag: 'exec' },
  { id: 'long', name: '처형인의 시간', desc: '붕괴 상태가 1초 더 지속', max: 2, tag: 'exec' },
  { id: 'last', name: '마지막 맹세', desc: '막마다 한 번, 쓰러질 피해를 견딤', max: 1 },
  { id: 'wave', name: '잿불 초승달', desc: '4타째 공격이 관통하는 불꽃 참격을 날림', max: 3, act: 1 },
  { id: 'dash', name: '균열 가속', desc: '돌격·암습 재사용 대기 -35%, 피해 2배', max: 1, tag: 'mom' },
  { id: 'whirl', name: '큰 회오리', desc: '회오리·소용돌이 범위 +30%, 타격 +1회', max: 1, tag: 'mom' },
  { id: 'stance', name: '흔들림 없는 자세', desc: '자세 재사용 대기 -40%, 반격·폭발 피해 +60%', max: 1, tag: 'parry' },
  { id: 'crit', name: '날카로운 눈', desc: '치명타 확률 +10%', max: 3, tag: 'exec' },
  { id: 'reflect', name: '되받아치기', desc: '튕겨낸 투사체 피해 2배, 관통', max: 1, tag: 'parry', act: 1 },
  { id: 'thorn', name: '가시 갑옷', desc: '맞으면 주변 적에게 반사 피해', max: 2, act: 1 },
  { id: 'charge', name: '빠른 차지', desc: '차지 시간 -30%', max: 1, tag: 'exec' },
  { id: 'vamp', name: '피의 맹세', desc: '적을 때릴 때마다 체력 1 회복', max: 3 },
  { id: 'start', name: '불씨 간직', desc: '전투 시작 시 기세 1칸', max: 1, tag: 'mom' },
  { id: 'drec', name: '바람의 발', desc: '회피 충전 시간 -35%', max: 1, tag: 'dodge' },
  { id: 'pdcrit', name: '그림자 걸음', desc: '완벽 회피 후 다음 공격 3번이 치명타', max: 1, tag: 'dodge', act: 1 },
  // 형태 각인: 스킬 동작 자체를 바꿈 (sk: 스킬 번호, 스킬마다 하나만). 강화 각인(균열 가속·큰 회오리·흔들림 없는 자세)은 어느 형태에도 적용
  { id: 'f_shadow', name: '암습', desc: '돌격 대신 적의 등 뒤로 순간이동해 벰. 치명타 확정, 붕괴 피해 2배, 공격 준비를 끊음', max: 1, tag: 'exec', sk: 0, act: 1 },
  { id: 'f_vortex', name: '불꽃 소용돌이', desc: '회오리를 앞으로 날려 보냄. 적을 끌어모으며 4번 베고, 그동안 자유롭게 움직임', max: 1, tag: 'mom', sk: 1, act: 1 },
  { id: 'f_endure', name: '인내의 자세', desc: '자세 중 받은 공격을 흡수했다가 끝날 때 폭발. 많이 흡수할수록 강함', max: 1, tag: 'parry', sk: 2, act: 1 },
  { id: 'rechain', name: '이어 찢기', desc: '돌격·암습이 적을 맞히면 1초 안에 기세·대기 없이 한 번 더', max: 1, tag: 'mom', act: 1 },
  { id: 'p_lunge', name: '칼끝 응수', desc: '패링에 성공하면 그 적에게 순간이동하며 벰 (탄을 쏜 적에게도)', max: 1, tag: 'parry', act: 1 },
  { id: 'p_mark', name: '응징의 표식', desc: '패링당한 적에게 표식. 그 적에게 주는 다음 공격의 붕괴 피해 3배', max: 1, tag: 'parry', act: 1 },
  { id: 'd_rush', name: '잿불 질주', desc: '회피가 지나가는 적을 베는 돌진이 됨', max: 1, tag: 'dodge', act: 1 },
  { id: 'd_flow', name: '이어 딛기', desc: '회피 직후 공격하면 4타째 마무리 공격이 바로 나감', max: 1, tag: 'dodge', act: 1 },
  { id: 'x_burst', name: '잿불 폭발', desc: '처형한 적이 터져 주변 적에게 피해', max: 2, tag: 'exec', act: 1 },
  { id: 'm_over', name: '넘치는 불꽃', desc: '기세가 가득 찬 동안 공격이 맞을 때마다 작은 화염 폭발', max: 2, tag: 'mom', act: 1 },
  // 대가가 있는 각인: 정예·보스 보상으로만 나옴
  { id: 'glass', name: '유리 맹세', desc: '최대 체력 -40%, 모든 피해 +50%', max: 1, rare: 1, act: 1 },
];
const SKILL_SHORT = [['돌격', '암습'], ['회오리', '소용돌이'], ['자세', '인내']];
const skillShort = i => SKILL_SHORT[i][pk(['f_shadow', 'f_vortex', 'f_endure'][i]) ? 1 : 0];

const G = { mode: 'title', t: 0, p: null, en: [], proj: [], fx: [], parts: [], nums: [], zones: [], hz: [],
  act: 0, wave: 0, groups: [], pending: [], spawnT: 0, nextT: 0, envT: 0, cleared: false, hitstop: 0, slowT: 0, tokens: { m: 0, r: 0 },
  hurtFlash: 0, stats: null, swId: 0, buzzed: false, run: null, W: null };
let eid = 0;
const pk = id => (G.p && G.p.perks[id]) || 0;
const maxDodges = () => 2 + pk('dodge');
const chargeK = () => pk('charge') ? .7 : 1;
// 차지 공격: 1단계 기세 반 칸, 2단계 한 칸을 떼는 순간 씀. 시간은 앞 동작이 끝나고 차지 자세가 된 뒤부터 셈
const CHARGE_COST = [0, MOM_BAR / 2, MOM_BAR], canCharge = lv => G.p.mom >= CHARGE_COST[lv] - .01;
const chargePr = p => clamp(p.t / chargeK(), 0, canCharge(2) ? 1 : .5);   // 고리 진행도: 2단계 기세가 없으면 절반에서 멈춤
const holding = () => input.held.atk && G.p.holdT > .25;
const skillCd = i => SKILLS[i].cd * (i === 0 ? wp().dash.cd : 1) * (i === 0 && pk('dash') ? .65 : i === 2 && pk('stance') ? .6 : 1) * (pk('oath_mom') ? .6 : 1);
const dodgeT = () => 1.5 * (pk('drec') ? .65 : 1);

// save: run.js의 판 저장 (없으면 새 판)
function newGame(save, wep = 'great') {   // wep: 무기 (weapons.js). 이어하기는 저장된 무기
  Object.assign(G, { t: 0, en: [], proj: [], fx: [], parts: [], nums: [], zones: [], hz: [], hitstop: 0, slowT: 0, hurtFlash: 0,
    tokens: { m: 0, r: 0 }, nextT: 0, endT: 0, swId: 0, groups: [], pending: [], cleared: false, result: false });
  G.stats = { kills: 0, parry: 0, perfect: 0, exec: 0, combo: 0, comboT: 0, maxCombo: 0, dmgTaken: 0, time: 0 };
  G.p = { x: 0, y: 0, face: .785, hp: 200, maxHp: 200, st: 'idle', t: 0, combo: 0, comboWin: 0, hit: null, hitDone: false, queued: false,
    dodges: 2, dodgeRe: 0, iframe: 0, dodgeAt: -9, ddx: 0, ddy: 0, mom: 0, momSw: -1, lastHitT: -9, awaken: 0, crit: false,
    potions: 3, potCd: 0, cd: [0, 0, 0], holdT: -1, chargeLv: 0, sarmor: false, skill: null, kx: 0, ky: 0, flash: 0, execE: null, walk: 0,
    wep: save ? save.wep || 'great' : wep, z: 0, perks: {}, lastOath: false, critN: 0, echo: null, rewin: 0 };
  if (save) {
    G.p.perks = Object.assign({}, save.perks); G.p.maxHp = save.maxHp; G.p.potions = save.potions;
    Object.assign(G.stats, save.stats, { combo: 0, comboT: 0 });
  }
  beginAct(save ? save.act : 0);
  if (save) G.p.hp = Math.min(G.p.maxHp, save.hp || G.p.maxHp);
}
function beginAct(i) {
  const p = G.p;
  Object.assign(G, { act: i, wave: 0, en: [], proj: [], zones: [], hz: [], fx: [], parts: [], nums: [], groups: [], pending: [], cleared: false, tokens: { m: 0, r: 0 } });
  p.x = p.y = 0; p.kx = p.ky = 0; p.st = 'idle'; p.mom = 0; p.awaken = 0; p.execT = 0; p.cd = [0, 0, 0]; p.dodges = maxDodges();
  p.potions = Math.max(p.potions, 3); p.lastOath = pk('last') > 0; p.crit = false;
  setTheme(ACTS[i].theme);
}

// ---------- 공용 ----------
const alive = () => G.en.filter(e => e.st !== 'dead' && e.st !== 'spawn');
const untouch = e => e.under || e.st === 'downed';   // 땅속(바르쿠스)·쓰러져 되살아나는 중(쌍둥이): 맞지도, 조준되지도 않음
const twinOf = e => e.T.twin && G.en.find(o => o.type === e.T.twin && o.st !== 'dead');
function nearest(from, maxD, filter) {
  let best = null, bd = maxD;
  for (const e of G.en) { if (e.st === 'dead' || e.st === 'spawn' || untouch(e) || (filter && !filter(e))) continue; const d = dist(from, e); if (d < bd) { bd = d; best = e; } }
  return best;
}
function addFx(o) { o.t = 0; G.fx.push(o); }
function addLightFx(x, y, r, col, a, dur) { addFx({ k: 'light', x, y, r, col, a, dur }); }
function addText(x, y, txt, col, big) { addFx({ k: 'text', x, y, txt, col, big, dur: big ? 1.0 : .8 }); }
function addNum(x, y, v, k) { if (k === 'n' && !settings.nums) return; G.nums.push({ x: x + rand(-.3, .3), y: y + rand(-.3, .3), v, k, t: 0 }); }
function burst(x, y, n, col, spd = 4, up = 4) {
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(.3, 1) * spd;
    G.parts.push({ x, y, z: rand(.3, 1), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(.5, 1) * up, life: 0, max: rand(.35, .8), col, size: rand(2, 4) }); }
}
function hitstop(s) { G.hitstop = Math.max(G.hitstop, s); }
function shake(v) { if (settings.shake) view.shake = Math.max(view.shake, v); }
function hbuzz(p) { if (G.buzzed) return; G.buzzed = true; buzz(p); }
function releaseTok(e) { if (e.tok) { G.tokens[e.tok]--; e.tok = null; } }
function inArea(e, A, p, m = 0) {
  const d = dist(e, p);
  if (A.k === 'circle' || A.k === 'leap' || A.k === 'shove') return d <= A.r + .35 + m;
  if (A.k === 'line' && !A.proj) { const c = Math.cos(e.face), s = Math.sin(e.face), dx = p.x - e.x, dy = p.y - e.y, al = dx * c + dy * s; return al > -.4 && al < A.r + .4 + m && Math.abs(dy * c - dx * s) < .75 + m * .5; }
  if (A.k === 'cone') return d <= A.r + .35 + m && (d < .9 || Math.abs(angDiff(e.face, angTo(e, p))) <= A.arc / 2 * Math.PI / 180 + .15);
  return false;
}
function keepIn(o) { o.x = clamp(o.x, -ARENA, ARENA); o.y = clamp(o.y, -ARENA, ARENA); }

// ---------- 플레이어 ----------
function canAct() {
  const p = G.p;
  if (p.st === 'idle' || p.st === 'charge') return true;
  if (p.st === 'atk') return p.t >= p.hit.st * .5;       // 콤보 중 스킬 캔슬
  if (p.st === 'dodge') return p.t >= .22;
  return false;
}
function spd() { return G.p.awaken > 0 ? 1.3 : 1; }
// 자동 조준: 이동 입력 방향 ±50° 안의 가까운 적 > 가장 가까운 적 > 입력 방향
function autoFace(range) {
  const p = G.p, mv = moveVec();
  let tgt = null;
  if (mv.m > 0) { const ia = Math.atan2(mv.y, mv.x); tgt = nearest(p, range, e => Math.abs(angDiff(ia, angTo(p, e))) < .87); }
  if (!tgt) tgt = nearest(p, range);
  if (tgt) p.face = angTo(p, tgt); else if (mv.m > 0) p.face = Math.atan2(mv.y, mv.x);
  return tgt;
}
function startLight(force) {
  const p = G.p, idx = force ?? (p.comboWin > 0 || p.st === 'atk' ? (p.combo + 1) % 4 : 0);
  if (idx === 3 && G.tut) tutEv('combo');
  p.combo = idx; p.st = 'atk'; p.t = 0; p.hit = wp().hits[idx]; p.hitDone = false; p.queued = false; p.comboWin = 0;
  autoFace(3.2); sfx(wp().sw);
}
function execTarget() { return nearest(G.p, 2.6, e => e.st === 'broken'); }
function pressAttack() {
  const p = G.p;
  const ex = execTarget();
  if (ex && (canAct() || p.st === 'atk')) { startExec(ex); return; }
  p.holdT = 0;
  // 이어 딛기: 회피 끝무렵·직후의 공격은 4타째 마무리로
  if (pk('d_flow') && !p.flowUsed && (p.st === 'dodge' ? p.t >= .15 : p.st === 'idle' && G.t - p.dodgeAt < .8)) { p.flowUsed = true; startLight(3); burst(p.x, p.y, 8, '#9fd4ff', 3, 3); return; }
  if (p.st === 'idle' || (p.st === 'dodge' && p.t >= .3) || (p.st === 'riposte' && p.t >= .12)) startLight();
  else if (p.st === 'atk') p.queued = true;
}
function releaseAttack() {
  const p = G.p; p.holdT = -1;
  if (p.st === 'charge') {
    while (p.chargeLv > 0 && !canCharge(p.chargeLv)) p.chargeLv--;
    p.mom = Math.max(0, p.mom - CHARGE_COST[p.chargeLv]);
    if (p.chargeLv >= 1 && !wp().heavy) { if (G.tut) tutEv('charge'); startCharged(p.chargeLv); }   // 해머 도약·쌍검 돌진
    else if (p.chargeLv >= 1) { if (G.tut) tutEv('charge'); p.st = 'heavy'; p.t = 0; p.hit = HEAVY[p.chargeLv]; p.hitDone = false; p.sarmor = p.chargeLv === 2; autoFace(3.6); sfx('swing'); }
    else p.st = 'idle';
    p.chargeLv = 0;
  }
}
const parryWin = () => .25 + .07 * pk('parry');
function parryWindow() {
  const p = G.p;
  const win = parryWin();
  for (const e of G.en) {
    if (e.st !== 'wind' || !e.atk.par) continue;
    const A = e.atk, left = A.wind - e.t;
    if (A.proj || A.k === 'volley' || A.k === 'snipe') {   // 쏘기 직전: 쏘는 순간까지 + 날아오는 시간이 판정 안이면 미리 패링 (바로 앞에서도 받아칠 수 있게)
      const d = dist(e, p), sp = A.proj ? 12 : A.speed, ang = angTo(e, p);
      const n = A.k === 'volley' ? A.n : 1, spr = (A.spread || 0) * Math.PI / 180;
      let aim = false;
      for (let i = 0; i < n && !aim; i++) { const da = angDiff(e.face + (n > 1 ? (i / (n - 1) - .5) * spr : 0), ang); aim = Math.abs(Math.sin(da)) * d < .8 && Math.cos(da) > 0; }
      if (aim && left + Math.max(0, d - .6) / sp <= win) return true;
      continue;
    }
    if (left <= win && inArea(e, A, p, .4)) return true;
  }
  for (const b of G.proj) {
    if (b.friendly || !b.par) continue;
    const dx = p.x - b.x, dy = p.y - b.y, sp = Math.hypot(b.vx, b.vy), along = (dx * b.vx + dy * b.vy) / sp;
    const lat = Math.abs(dx * b.vy - dy * b.vx) / sp;
    if (along > -.3 && lat < .8 && (b.hold || 0) + (along - .5) / sp <= win) return true;
  }
  return false;
}
function pressDodge() {
  const p = G.p;
  if (p.st === 'dead' || p.st === 'exec' || p.st === 'parry' || (p.st === 'riposte' && p.t < .12)) return;
  if (p.st === 'skill' && (p.skill.k === 'ult' || p.skill.k === 'counter' || p.skill.k === 'flurry' || (/^(dash|leap|pierce)$/.test(p.skill.k) && p.t < p.skill.dur))) return;
  if (p.st === 'hurt' && p.t < .2) return;
  // 회피 버튼에 통합된 패링: 방향을 누르고 있으면 언제나 회피, 손을 떼고 누를 때만 패링. 패링을 시작하는 순간 0.12초 무적(동시에 들어온 빨간 공격 대비)
  if (moveVec().m <= 0 && parryWindow()) { p.st = 'parry'; p.t = 0; p.holdT = -1; p.iframe = Math.max(p.iframe, .12); return; }
  if (p.dodges <= 0) return;
  p.dodges--; p.holdT = -1; p.chargeLv = 0; p.sarmor = false;
  const mv = moveVec(); let a;
  if (mv.m > 0) a = Math.atan2(mv.y, mv.x);
  else { const n = nearest(p, 6); a = n ? angTo(n, p) : p.face + Math.PI; }
  p.ddx = Math.cos(a); p.ddy = Math.sin(a); p.st = 'dodge'; p.t = 0; p.iframe = .3; p.dodgeAt = G.t; p.perfectUsed = false; p.trailN = 0; p.flowUsed = false;
  if (pk('d_rush')) { p.dhit = new Set(); p.dsw = ++G.swId; }
  sfx('dodge');
}
function perfectDodge() {
  const p = G.p; if (p.perfectUsed) return; p.perfectUsed = true;
  G.slowT = .5; p.crit = true; gainMom(15); G.stats.perfect++;
  if (pk('pdcrit')) p.critN = Math.max(p.critN, 3);
  if (pk('oath_dodge')) { p.echo = { x: p.x, y: p.y, n: 3, t: .12 }; p.dodges = Math.min(maxDodges(), p.dodges + 1); }
  addText(p.x, p.y, '완벽 회피', '#9fd4ff', true); addLightFx(p.x, p.y, 4.5, '120,180,255', .7, .5); sfx('perfect'); hbuzz(25);
}
function gainMom(v) { const p = G.p; const was = p.mom; v *= 1 + .3 * pk('mom'); p.mom = Math.min(100, p.mom + v); if (was < 100 && p.mom >= 100) { addText(p.x, p.y, '기세 최대', '#ffd23f', true); buzz([20, 40, 20]); } }

function useSkill(i, aim) {
  const p = G.p, S = SKILLS[i];
  if (!canAct()) return;
  const free = i === 0 && p.rewin > 0;   // 이어 찢기: 기세·대기 없이 한 번 더
  if (!free && (p.cd[i] > 0 || p.mom < S.cost - .01)) { buzz(8); return; }
  if (free) p.rewin = 0; else { p.mom -= S.cost * (pk('oath_mom') ? 2 / 3 : 1); p.cd[i] = skillCd(i); }
  p.holdT = -1; p.chargeLv = 0; p.st = 'skill'; p.t = 0; sfx('skill'); if (G.tut) tutEv('s' + i);
  if (i === 0 && pk('f_shadow')) shadowStep(aim, !free);
  else if (i === 1 && pk('f_vortex')) {
    autoFace(8); const big = pk('whirl') > 0, c = Math.cos(p.face), s = Math.sin(p.face);
    G.zones.push({ kind: 'vortex', x: p.x + c * .8, y: p.y + s * .8, vx: c * 4.5, vy: s * 4.5, R: big ? 1.3 : 1, r: 2 * (big ? 1.3 : 1), t: 0, dur: big ? 1.6 : 1.35, tick: .1, n: big ? 5 : 4 });
    p.skill = { k: 'throw', dur: .2, rec: .12 };
  } else if (i === 0) {
    const D = wp().dash; let a, len = Math.min(5, D.max);
    if (aim) a = Math.atan2(aim.y, aim.x);
    else { const n = nearest(p, 7); if (n) { a = angTo(p, n); len = clamp(dist(p, n) + D.len, 2, D.max); } else a = p.face; }
    p.face = a; p.iframe = D.dur + .04;
    p.skill = { k: 'dash', dur: D.dur, rec: .22, dx: Math.cos(a), dy: Math.sin(a), sp: len / D.dur, hit: new Set(), sw: ++G.swId, re: !free };
  } else if (i === 1) {
    const V = wp().whirl, big = pk('whirl') > 0, n = big ? V.n2 : V.n, g = big ? V.gap2 : V.gap;
    p.skill = { k: 'whirl', dur: big ? V.dur2 : V.dur, rec: .1, ticks: Array.from({ length: n }, (_, j) => .12 + j * g), ti: 0, R: big ? 1.3 : 1 }; p.sarmor = true;
  } else {
    p.skill = pk('f_endure') ? { k: 'stance', dur: 1.2, rec: 0, endure: true, n: 0 } : { k: 'stance', dur: 1.0, rec: 0 }; addFx({ k: 'ring', x: p.x, y: p.y, r0: 1.4, r1: .6, dur: .3, col: '#ffd23f' });
  }
}
// 암습: 겨눈 쪽(없으면 가장 가까운) 적의 등 뒤로 순간이동. 적이 없으면 짧게 순간이동만
function shadowStep(aim, re) {
  const p = G.p, x0 = p.x, y0 = p.y; let tgt = null;
  if (aim) { const ia = Math.atan2(aim.y, aim.x); tgt = nearest(p, 9, e => Math.abs(angDiff(ia, angTo(p, e))) < .6); }
  else tgt = nearest(p, 8);
  if (tgt) { const b = tgt.face + Math.PI, d = tgt.T.r + .75; p.x = tgt.x + Math.cos(b) * d; p.y = tgt.y + Math.sin(b) * d; keepIn(p); p.face = angTo(p, tgt); }
  else { const a = aim ? Math.atan2(aim.y, aim.x) : p.face; p.x += Math.cos(a) * 3.5; p.y += Math.sin(a) * 3.5; keepIn(p); p.face = a; }
  p.iframe = .35; p.skill = { k: 'shadow', dur: .26, rec: .16, tgt, done: false, re };
  burst(x0, y0, 14, '#8d8392', 3, 3); burst(p.x, p.y, 12, '#c77dff', 3, 4);
  addFx({ k: 'ring', x: x0, y: y0, r0: .9, r1: .2, dur: .25, col: '#c77dff' }); addLightFx(p.x, p.y, 3, '199,125,255', .7, .3);
}
// 인내의 자세: 흡수한 만큼 커지는 폭발
function endureBlast(n) {
  const p = G.p, r = 2.4 + .3 * Math.min(n, 4), sw = ++G.swId, k = pk('stance') ? 1.6 : 1;
  for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(p, e) < r + e.T.r)
    dealDamage(e, (22 + 26 * n) * k * wp().endure.dmg, (14 + 20 * n) * wp().endure.brk, { kb: 5, heavy: n >= 1 ? 1 : 0, stun: n >= 2 ? 1 : 0, mom: 0, nocrit: 1, sw, hs: n ? .1 : .04 });
  if (n) gainMom(8 * n);
  addFx({ k: 'ring', x: p.x, y: p.y, r0: .5, r1: r, dur: .35, col: '#ffe7a0' }); addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r, arc: 360, dur: .35, col: '#ffd23f', heavy: 1 });
  burst(p.x, p.y, 16 + 10 * n, '#ffe7a0', 5, 5); addLightFx(p.x, p.y, 3 + n, '255,220,140', .9, .4); shake(3 + 2 * Math.min(n, 3)); buzz([20, 20, 30 + 10 * n]); sfx(n ? 'heavy' : 'swing');
  if (n >= 2) addText(p.x, p.y, '인내 ' + n, '#ffe7a0', true);
}
// 불꽃 소용돌이: 앞으로 날아가며 적을 끌어모으고 일정 간격으로 벰
function vortexTick(z, dt) {
  z.t += dt; z.x += z.vx * dt; z.y += z.vy * dt; keepIn(z); const dec = Math.pow(.3, dt); z.vx *= dec; z.vy *= dec;
  for (const e of G.en) {
    if (e.st === 'dead' || e.st === 'spawn' || e.T.elite) continue; const d = dist(z, e);
    if (d < 3.4 * z.R && d > .35) { const a = angTo(e, z), m = Math.min(d - .3, 3.8 * dt); e.x += Math.cos(a) * m; e.y += Math.sin(a) * m; }
  }
  if ((z.tick -= dt) <= 0 && z.n > 0) {
    z.n--; z.tick = .26; const sw = ++G.swId;
    for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(z, e) < z.r + e.T.r) dealDamage(e, wp().vortex.dmg, wp().vortex.brk, { kb: 0, mom: 0, sw, hs: .02 });
    addFx({ k: 'slash', x: z.x, y: z.y, a: z.t * 9, r: z.r, arc: 360, dur: .24, col: '#ff7a3a' }); sfx('swing', z);
    if (z.n <= 0) z.t = Math.max(z.t, z.dur - .3);
  }
  for (let i = 0; i < 2; i++) { const a = rand(0, TAU), r = rand(.3, z.r); G.parts.push({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r, z: rand(.2, 1), vx: -Math.sin(a) * 5, vy: Math.cos(a) * 5, vz: rand(.5, 2), life: 0, max: .4, col: '#ff7a3a', size: 3 }); }
}
function useUlt() {
  const p = G.p; if (p.mom < 100 || !canAct()) { if (p.mom < 100) buzz(8); return; }
  if (G.tut) tutEv('ult');
  p.mom = 0; p.awaken = 8 + 3 * pk('awk'); p.st = 'skill'; p.t = 0; p.iframe = 1.0; p.holdT = -1; p.chargeLv = 0;
  if (p.wep === 'twin') { p.skill = { k: 'flurry', dur: 9, rec: .22, i: 0, next: .3, last: -1, x0: p.x, y0: p.y, cnt: new Map() }; addFx({ k: 'ring', x: p.x, y: p.y, r0: 2.4, r1: .4, dur: .3, col: '#ffd23f' }); }
  else p.skill = { k: 'ult', dur: .9, rec: .15, done: false };
  autoFace(5); sfx('skill'); addText(p.x, p.y, '각성', '#ffd23f', true);
}
function usePotion() {
  const p = G.p; if (p.potions <= 0 || p.potCd > 0 || p.st === 'dead' || p.hp >= p.maxHp) { buzz(8); return; }
  p.potions--; p.potCd = 1; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .35);
  addFx({ k: 'ring', x: p.x, y: p.y, r0: .4, r1: 1.6, dur: .5, col: '#7dffb0' }); burst(p.x, p.y, 14, '#7dffb0', 1.5, 5); sfx('potion');
}
function startExec(e) {
  const p = G.p; p.st = 'exec'; p.t = 0; p.execE = e; p.iframe = 1; p.holdT = -1; p.chargeLv = 0;
  const a = angTo(e, p); p.ex0 = p.x; p.ey0 = p.y; p.ex1 = e.x + Math.cos(a) * 1.1; p.ey1 = e.y + Math.sin(a) * 1.1; p.done = false;
  e.execLock = true; G.slowT = .35;
}
// 넘치는 불꽃: 기세가 가득 찬 동안 맞힌 자리에서 작은 폭발
function overflow(first) {
  const p = G.p, L = pk('m_over'); if (!first || !L || p.mom < 100) return;
  const sw2 = ++G.swId;
  for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(first, e) < 1.7 + e.T.r) dealDamage(e, 6 + 6 * L, 6, { kb: 1, mom: 0, nocrit: 1, sw: sw2, hs: .01 });
  addFx({ k: 'ring', x: first.x, y: first.y, r0: .3, r1: 1.7, dur: .25, col: '#ffb35a' }); burst(first.x, first.y, 10, '#ffb35a', 4, 4);
}
// 플레이어 공격 판정
function swingHit(H, sw, opts = {}) {
  const p = G.p; let n = 0, first = null;
  for (const e of G.en) {
    if (e.st === 'dead' || e.st === 'spawn' || untouch(e)) continue;
    const d = dist(p, e);
    if (d > H.r + e.T.r) continue;
    if (H.arc < 360 && d > .8 && Math.abs(angDiff(p.face, angTo(p, e))) > H.arc / 2 * Math.PI / 180 + .2) continue;
    dealDamage(e, H.dmg, H.brk, { kb: H.kb, heavy: H.heavy || opts.heavy, stun: H.stun, mom: opts.mom ?? 3, sw, hs: opts.hs ?? (H.heavy ? .07 : .03) });
    n++; first = first || e;
  }
  overflow(first);
  kickBombs(H);
  addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: H.r, arc: H.arc, dur: H.heavy || opts.heavy ? .32 : .24, col: p.awaken > 0 ? '#ffd23f' : '#ff7a3a', heavy: H.heavy || opts.heavy });
  return n;
}

function updatePlayer(dt) {
  const p = G.p;
  p.t += dt; p.iframe = Math.max(0, p.iframe - dt); p.potCd = Math.max(0, p.potCd - dt); p.flash = Math.max(0, p.flash - dt);
  for (let i = 0; i < 3; i++) p.cd[i] = Math.max(0, p.cd[i] - dt);
  if (p.dodges < maxDodges()) { p.dodgeRe += dt; if (p.dodgeRe >= dodgeT()) { p.dodges++; p.dodgeRe = 0; } }
  if (p.z && !(p.st === 'skill' && p.skill.k === 'leap')) p.z = 0;
  if (p.awaken > 0) p.awaken -= dt;
  if (p.rewin > 0) p.rewin -= dt;
  if (p.execT > 0) p.execT -= dt;
  if (p.echo && (p.echo.t -= dt) <= 0) {   // 잔영의 맹세: 완벽 회피한 자리에서 주변을 3번 벰
    const E = p.echo, sw = ++G.swId; E.n--; E.t = .22;
    for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(E, e) < 2.7 + e.T.r) dealDamage(e, 20, 12, { kb: 2, mom: 0, nocrit: 1, sw, hs: .02 });
    addFx({ k: 'slash', x: E.x, y: E.y, a: E.n * 2.1, r: 2.7, arc: 360, dur: .24, col: '#9fd4ff' }); sfx('swing');
    if (E.n <= 0) p.echo = null;
  }
  if (p.comboWin > 0) p.comboWin -= dt;
  if (G.t - p.lastHitT > 8 && p.st !== 'charge' && p.mom > 0 && p.mom < 100) p.mom = Math.max(0, p.mom - 6 * dt);
  p.x += p.kx * dt; p.y += p.ky * dt; const dec = Math.pow(.002, dt); p.kx *= dec; p.ky *= dec;
  if (p.trap) {
    const Q = p.trap; Q.t -= dt; Q.tick -= dt;
    if (p.st === 'dead' || Q.t <= 0) { p.trap = null; if (p.st !== 'dead') { p.st = 'idle'; p.iframe = Math.max(p.iframe, .4); burst(p.x, p.y, 16, '#ffd9a0', 4, 4); sfx('echo', p); } }
    else {
      p.x = Q.x; p.y = Q.y; p.kx = p.ky = 0; p.st = 'hurt'; p.t = 0; p.holdT = -1;
      if (Q.tick <= 0) { Q.tick = .35; p.hp = Math.max(1, p.hp - Q.dmg); G.stats.dmgTaken += Q.dmg; addNum(p.x, p.y, Q.dmg, 'hurt'); shake(2); hbuzz(20); }
      return;
    }
  }
  if (p.pull) {   // 카일의 사슬에 끌려가는 중: 회피하면 끊음
    const Q = p.pull, s = Q.src;
    if (p.st === 'dodge' || p.st === 'dead' || s.st === 'dead' || s.st === 'downed') {
      if (p.st === 'dodge') {
        if (s.st !== 'dead' && s.st !== 'downed' && s.st !== 'broken') { releaseTok(s); s.st = 'stagger'; s.stun = 1.4; s.t = 0; s.atk = null; }
        addText(p.x, p.y, '사슬 끊음', '#ffd23f', true); sfx('parry'); gainMom(10); hitstop(.08); burst(p.x, p.y, 14, '#c8ccd6', 4, 3);
      }
      p.pull = null;
    } else {
      Q.t += dt; const k = Math.min(1, Q.t / Q.dur), f = 1 - (1 - k) * (1 - k);
      p.x = lerp(Q.x0, Q.tx, f); p.y = lerp(Q.y0, Q.ty, f); p.kx = p.ky = 0; keepIn(p);
      p.st = 'hurt'; p.t = .21; p.holdT = -1;
      if (k >= 1) { p.pull = null; p.st = 'idle'; p.t = 0; }
      return;
    }
  }
  if (p.st === 'dead') return;

  // 길게 누르면 차지로 전환
  if (input.held.atk && p.holdT >= 0) {
    p.holdT += dt;
    if (holding() && p.st === 'idle') {
      if (canCharge(1)) { p.st = 'charge'; p.t = 0; p.chargeLv = 0; p.noMom = false; }
      else { p.holdT = -1; addText(p.x, p.y, '기세 부족', '#c9b8a4'); buzz(8); }
    }
  }
  const mv = moveVec(), as = spd();
  switch (p.st) {
    case 'idle': {
      if (mv.m > 0) { const s = 5.2 * mv.m; p.x += mv.x * s * dt; p.y += mv.y * s * dt; p.face = Math.atan2(mv.y, mv.x); p.walk += dt * s; }
      break;
    }
    case 'atk': {
      const H = p.hit, t = p.t * as;
      if (t < H.st + H.ac) { const k = H.lunge / (H.st + H.ac); p.x += Math.cos(p.face) * k * dt * as; p.y += Math.sin(p.face) * k * dt * as; }
      if (!p.hitDone && t >= H.st) {
        p.hitDone = true; swingHit(H, ++G.swId, { mom: wp().mom });
        if (H.crack) { decal(p.x + Math.cos(p.face) * 1.3, p.y + Math.sin(p.face) * 1.3, 'crack', .8); burst(p.x + Math.cos(p.face) * 1.3, p.y + Math.sin(p.face) * 1.3, 8, '#c9b59a', 3, 3); shake(2.5); }
        if (p.combo === 3 && pk('wave')) { const c = Math.cos(p.face), s2 = Math.sin(p.face);
          G.proj.push({ x: p.x + c * .6, y: p.y + s2 * .6, vx: c * 13, vy: s2 * 13, life: .55, dmg: (14 + 10 * pk('wave')) * wp().waveK, brk: 10 * wp().waveK, friendly: true, pierce: true, hit: new Set(), kind: 'crescent' }); }
      }
      if (p.queued && !(holding() && canCharge(1)) && t >= H.st + H.ac + H.rc * .45) { startLight(); break; }
      if (t >= H.st + H.ac + H.rc) { p.st = 'idle'; p.comboWin = .35; if (p.combo === 3) p.comboWin = 0; }
      break;
    }
    case 'charge': {
      const ck = chargeK(), full = p.t >= 1.0 * ck, lv = full && canCharge(2) ? 2 : p.t >= .5 * ck && canCharge(1) ? 1 : 0;
      if (full && lv < 2 && !p.noMom) { p.noMom = true; addText(p.x, p.y, '기세 부족', '#c9b8a4'); buzz(8); }
      if (lv > p.chargeLv) { p.chargeLv = lv; sfx('charge'); buzz(lv === 2 ? 25 : 12); if (lv === 2) addFx({ k: 'ring', x: p.x, y: p.y, r0: 2, r1: .5, dur: .25, col: '#ffd23f' }); }
      p.sarmor = lv === 2;
      if (mv.m > 0) { p.x += mv.x * 1.3 * dt; p.y += mv.y * 1.3 * dt; }
      autoFace(wp().aim);
      if (!input.held.atk) releaseAttack();
      break;
    }
    case 'heavy': {
      const H = p.hit, t = p.t * as;
      if (!p.hitDone && t >= H.st) { p.hitDone = true; swingHit(H, ++G.swId, { mom: 0, heavy: 1, hs: H.stun ? .1 : .08 }); shake(H.stun ? 6 : 3); buzz(H.stun ? 35 : 25); if (H.stun) decal(p.x + Math.cos(p.face) * 1.3, p.y + Math.sin(p.face) * 1.3, 'crack', 1); }
      if (t >= H.st + H.ac + H.rc) { p.st = 'idle'; p.sarmor = false; }
      break;
    }
    case 'dodge': {
      if (p.t < .3) { const s = 10 * (1 - p.t / .3) * 1.7; p.x += p.ddx * s * dt; p.y += p.ddy * s * dt; }
      if (pk('d_rush') && p.t < .3) for (const e of G.en) if (!p.dhit.has(e) && e.st !== 'dead' && e.st !== 'spawn' && dist(p, e) < .9 + e.T.r) {
        p.dhit.add(e); dealDamage(e, 26, 10, { kb: 2, mom: 2, sw: p.dsw, hs: .02 }); addFx({ k: 'spark', x: e.x, y: e.y, dur: .14 });
      }
      if (pk('d_rush') && p.t < .3 && Math.random() < .7) G.parts.push({ x: p.x, y: p.y, z: .4, vx: rand(-1, 1), vy: rand(-1, 1), vz: 1, life: 0, max: .35, col: '#ff7a3a', size: 3 });
      if (pk('trail') && (p.trailN || 0) < 2 && p.t >= .08 + (p.trailN || 0) * .16) { p.trailN = (p.trailN || 0) + 1; G.zones.push({ x: p.x, y: p.y, r: 1.1, t: 0, dur: 3, tick: 0, dmg: 4 + 4 * pk('trail'), kind: 'trail' }); }
      if (p.t >= .4) p.st = 'idle';
      break;
    }
    case 'parry': if (p.t >= Math.max(.3, parryWin() + .06)) p.st = 'idle'; break;
    case 'riposte': if (p.t >= .3) p.st = 'idle'; break;   // 패링 성공 후 되받아 베는 동작 (0.12초부터 공격·회피로 끊을 수 있음)
    case 'hurt': if (p.t >= .3) p.st = 'idle'; break;
    case 'exec': {
      const e = p.execE, k = Math.min(1, p.t / .15);
      p.x = lerp(p.ex0, p.ex1, k); p.y = lerp(p.ey0, p.ey1, k); p.face = angTo(p, e);
      if (!p.done && p.t >= .4) {
        p.done = true; e.execLock = false;
        dealDamage(e, e.T.boss ? e.maxHp * .06 + 40 : Math.max(90, e.maxHp * .45), 0, { exec: 1, heavy: 1, kb: 6, hs: .16, nocrit: 1 });
        if (pk('chain')) p.execT = 5;   // 처형의 여세
        if (pk('x_burst')) {
          const sw = ++G.swId, L = pk('x_burst');
          for (const o of G.en) if (o !== e && o.st !== 'dead' && o.st !== 'spawn' && dist(o, e) < 3.2 + o.T.r) dealDamage(o, 22 + 18 * L, 12, { kb: 6, mom: 0, nocrit: 1, sw, hs: .03 });
          addFx({ k: 'ring', x: e.x, y: e.y, r0: .5, r1: 3.2, dur: .35, col: '#ff7a3a' }); burst(e.x, e.y, 30, '#ff7a3a', 7, 6); decal(e.x, e.y, 'scorch', 2.6);
        }
        if (e.st !== 'dead' && e.st !== 'roar') { e.st = 'stagger'; e.stun = 1; e.t = 0; e.brk = e.maxBrk; }
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (pk('oath_exec') ? .23 : .08)); gainMom(30); G.stats.exec++; if (G.tut) tutEv('exec');
        if (pk('oath_exec')) p.awaken = Math.max(p.awaken, 4);
        shake(8); buzz([40, 30, 70]); sfx('exec'); burst(e.x, e.y, 30, '#ffb35a', 6, 7);
        addFx({ k: 'ring', x: e.x, y: e.y, r0: .3, r1: 3, dur: .4, col: '#ffd23f' }); addText(e.x, e.y, '처형', '#ffd23f', true);
        decal(e.x, e.y, 'scorch', 1.4); decal(e.x, e.y, 'crack', 1.2); addLightFx(e.x, e.y, 5.5, '255,200,90', 1, .5);
      }
      if (p.t >= .75) p.st = 'idle';
      break;
    }
    case 'skill': updateSkill(dt, mv); break;
  }
  keepIn(p);
}

function updateSkill(dt, mv) {
  const p = G.p, S = p.skill, W = wp();
  if (S.k === 'leap') {
    if (p.t < S.dur) { const k = p.t / S.dur; p.x = lerp(S.x0, S.x1, k); p.y = lerp(S.y0, S.y1, k); p.z = Math.sin(Math.PI * Math.min(1, k * .92)) * 1.2; }
    else if (!S.done) { p.x = S.x1; p.y = S.y1; leapLand(S); }
  } else if (S.k === 'pierce') piercing(S, dt);
  else if (S.k === 'flurry') flurryTick(S);
  else if (S.k === 'dash') {
    if (p.t < S.dur) {
      p.x += S.dx * S.sp * dt; p.y += S.dy * S.sp * dt;
      for (const e of G.en) if (!S.hit.has(e) && e.st !== 'dead' && e.st !== 'spawn' && dist(p, e) < 1.1 + e.T.r) {
        S.hit.add(e); dealDamage(e, W.dash.dmg * (pk('dash') ? 2 : 1), W.dash.brk, { kb: W.dash.kb, mom: 0, sw: S.sw, hs: .05 });
        if (S.re && pk('rechain')) { p.rewin = 1.2; S.re = false; addText(p.x, p.y, '이어 찢기', '#ffb35a'); }
      }
      if (Math.random() < .8) G.parts.push({ x: p.x, y: p.y, z: .5, vx: rand(-1, 1), vy: rand(-1, 1), vz: 1, life: 0, max: .4, col: '#ff7a3a', size: 3 });
    }
  } else if (S.k === 'whirl') {
    if (mv.m > 0) { p.x += mv.x * W.whirl.mv * dt; p.y += mv.y * W.whirl.mv * dt; }
    if (S.ti < S.ticks.length && p.t >= S.ticks[S.ti]) {
      S.ti++; const sw = ++G.swId, V = W.whirl, out = V.out && S.ti === S.ticks.length;   // 해머: 마지막 바퀴는 끌어당기지 않고 밖으로 밀어냄
      for (const e of G.en) {
        if (e.st === 'dead' || e.st === 'spawn') continue; const d = dist(p, e);
        if (d < 3.6 * S.R && !e.T.elite && !out) { const a = angTo(e, p), m = Math.min(V.pull, d - .8); if (m > 0) { e.x += Math.cos(a) * m; e.y += Math.sin(a) * m; } }
        if (dist(p, e) < V.r * S.R + e.T.r) dealDamage(e, V.dmg, V.brk, { kb: out ? V.out : 0, heavy: V.out ? 1 : 0, mom: 0, sw, hs: .03 });
      }
      addFx({ k: 'slash', x: p.x, y: p.y, a: p.face + S.ti * 2.1, r: V.r * S.R, arc: 360, dur: .26, col: '#ff7a3a' }); sfx(W.sw);
    }
  } else if (S.k === 'ult') {
    if (!S.done && p.t >= .5 && p.wep === 'hammer') { S.done = true; hammerUlt(); shake(12); buzz([30, 40, 80]); sfx('ult'); sfx('heavy'); }
    else if (!S.done && p.t >= .5) {
      S.done = true; const sw = ++G.swId;
      for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(p, e) < 4.3 + e.T.r) dealDamage(e, 90, 100, { kb: 9, heavy: 1, stun: 1, mom: 0, sw, hs: .2 });
      G.zones.push({ x: p.x, y: p.y, r: 3.6, t: 0, dur: 6, tick: 0 });
      addFx({ k: 'ring', x: p.x, y: p.y, r0: .5, r1: 4.3, dur: .35, col: '#ffd23f' }); addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 4.3, arc: 360, dur: .45, col: '#ffd23f', heavy: 1 }); burst(p.x, p.y, 50, '#ff7a3a', 8, 9);
      decal(p.x, p.y, 'scorch', 4); decal(p.x, p.y, 'crack', 2.2); addLightFx(p.x, p.y, 8, '255,170,70', 1, .7);
      shake(10); buzz([30, 40, 80]); sfx('ult');
    }
  } else if (S.k === 'shadow') {
    if (!S.done && p.t >= .08) {
      S.done = true; const e = S.tgt;
      if (e && e.st !== 'dead' && e.st !== 'spawn') {
        p.face = angTo(p, e);
        dealDamage(e, W.shadow.dmg * (pk('dash') ? 2 : 1), W.shadow.brk, { kb: 3, crit: 1, heavy: 1, stun: e.T.elite ? 0 : 1, mom: 0, hs: .09 });
        if (S.re && pk('rechain')) { p.rewin = 1.2; addText(p.x, p.y, '이어 찢기', '#ffb35a'); }
        shake(4); buzz([15, 25]);
      }
      addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 1.9, arc: 140, dur: .26, col: '#c77dff', heavy: 1 }); sfx('swing');
    }
  } else if (S.k === 'counter') {
    // 반격 연출 중 무적
  }
  if (S.k === 'stance' && S.endure && !S.boom && p.t >= S.dur) { S.boom = true; endureBlast(S.n); p.iframe = Math.max(p.iframe, .3); }
  if (p.t >= S.dur + S.rec) { p.st = 'idle'; p.sarmor = false; p.z = 0; p.skill = null; }
}

function hurtPlayer(dmg, src) {
  const p = G.p; if (p.st === 'dead') return;
  if (pk('thorn')) for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(e, p) < 2.6) dealDamage(e, 18 * pk('thorn'), 12, { kb: 4, mom: 0, nocrit: 1, thorn: 1 });
  p.hp -= dmg; G.stats.dmgTaken += dmg;
  if (((G.dev && G.dev.god) || G.tut) && p.hp <= 0) p.hp = p.maxHp;   // 개발자 테스트: 무적이면 쓰러지는 대신 다시 채움
  if (p.hp <= 0 && p.lastOath) { p.lastOath = false; p.hp = 1; p.iframe = 2; G.slowT = .6; addText(p.x, p.y, '마지막 맹세', '#ffd23f', true); addLightFx(p.x, p.y, 6, '255,210,63', 1, .8); sfx('perfect'); } p.mom = Math.max(0, p.mom - 5); p.flash = .25; G.hurtFlash = .35; p.iframe = Math.max(p.iframe, .45);
  G.stats.combo = 0; addNum(p.x, p.y, dmg, 'hurt'); hbuzz(45); sfx('hurt'); shake(4);
  if (!p.sarmor && p.st !== 'skill') { p.st = 'hurt'; p.t = 0; p.holdT = -1; p.chargeLv = 0; const a = angTo(src, p); p.kx = Math.cos(a) * 6; p.ky = Math.sin(a) * 6; }
  if (p.hp <= 0) { p.hp = 0; p.st = 'dead'; p.t = 0; G.endT = 1.6; G.result = false; sfx('pdie'); burst(p.x, p.y, 30, '#ff3b4a', 4, 6); }
}
// 적의 공격이 플레이어에게 닿을 때: 자세 > 패링 > 무적(회피) > 피격 순서로 판정
function resolvePlayerHit(src, dmg, par, proj) {
  const p = G.p;
  if (p.st === 'dead') return 'none';
  if (p.st === 'skill' && p.skill.k === 'stance') {
    if (p.skill.endure) { const S = p.skill; S.n++; addText(p.x, p.y, '흡수 ' + S.n, '#ffe7a0'); addFx({ k: 'ring', x: p.x, y: p.y, r0: 1.4, r1: .7, dur: .2, col: '#ffe7a0' }); hitstop(.05); buzz(15); sfx('block'); return 'counter'; }
    counter(proj ? src.src : src); return 'counter';
  }
  if (p.st === 'skill' && p.skill.k === 'counter') return 'dodge';
  if (p.st === 'parry' && par) { parrySuccess(proj ? null : src, proj); return 'parry'; }
  if (p.iframe > 0) { if (p.st === 'dodge' && G.t - p.dodgeAt <= .18 + .05 * pk('dodge')) perfectDodge(); return 'dodge'; }
  hurtPlayer(dmg, proj || src);
  return 'hit';
}
function parrySuccess(e, proj) {
  const p = G.p;
  if (G.tut) tutEv('parry');
  if (proj) { proj.vx *= -1.4; proj.vy *= -1.4; proj.friendly = true; proj.life = 1.2; proj.dmg = Math.max(24, proj.dmg * 1.4) * (pk('reflect') ? 2 : 1); if (pk('reflect')) { proj.pierce = true; proj.hit = new Set(); }
    if (proj.kind === 'blade') { proj.dmg = proj.back * (pk('reflect') ? 2 : 1); proj.brk = 40; proj.home = proj.src; proj.life = 2; const a = angTo(p, proj.src); proj.vx = Math.cos(a) * 22; proj.vy = Math.sin(a) * 22; } }
  else {
    dealDamage(e, 8, 40, { mom: 0, nocrit: 1 });
    // parN: 경직까지 필요한 패링 수 (최종 보스 2). 3초 안에 이어서 패링해야 쌓임
    const need = e.T.parN || 1; e.parC = G.t - (e.parT || -9) < 3 ? (e.parC || 0) + 1 : 1; e.parT = G.t;
    if (e.parC >= need) { e.parC = 0; releaseTok(e); if (e.st !== 'broken' && e.st !== 'dead') { e.st = 'stagger'; e.stun = 1.1; e.t = 0; e.atk = null; } }
    else addText(e.x, e.y - .9, `막아냄 ${e.parC}/${need}`, '#ffe7a0');
  }
  p.crit = true; gainMom(20); G.stats.parry++; p.iframe = .3;
  const rt = e || (proj && proj.src);   // 되받아치기 동작: 공격한 적 쪽으로 칼을 휘두름 (투사체면 쏜 쪽)
  p.st = 'riposte'; p.t = 0; p.holdT = -1; if (rt) p.face = angTo(p, rt);
  addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 1.8, arc: 150, dur: .2, col: '#ffe7a0', heavy: 1 });
  const foe = e || (proj && proj.src), live = foe && foe.T && foe.st !== 'dead' && foe.st !== 'spawn';
  if (live && pk('p_mark')) foe.mark = 5;
  if (live && pk('p_lunge') && dist(p, foe) < 10) {   // 칼끝 응수: 그 적 앞으로 순간이동하며 벰 (치명타 보상은 남겨 둠)
    const x0 = p.x, y0 = p.y, a = angTo(foe, p), d = foe.T.r + .8;
    if (dist(p, foe) > d) { p.x = foe.x + Math.cos(a) * d; p.y = foe.y + Math.sin(a) * d; keepIn(p); burst(x0, y0, 10, '#fff3b0', 3, 3); }
    p.face = angTo(p, foe); p.iframe = .4;
    dealDamage(foe, 28, 24, { kb: 3, mom: 0, nocrit: 1, hs: .05 });
    addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: 1.9, arc: 130, dur: .24, col: '#ffe7a0', heavy: 1 });
  }
  if (pk('oath_parry')) { p.iframe = 1.5; p.critN = 3; addText(p.x, p.y, '불굴', '#ffe7a0', true); }
  if (pk('pblast')) { const sw = ++G.swId; for (const o of G.en) if (o.st !== 'dead' && o.st !== 'spawn' && dist(o, p) < 3) dealDamage(o, 20 * pk('pblast'), 22 * pk('pblast'), { kb: 5, mom: 0, nocrit: 1, sw }); addFx({ k: 'ring', x: p.x, y: p.y, r0: .5, r1: 3, dur: .3, col: '#fff3b0' }); }
  const t = proj || e; addText(t.x, t.y, '패링!', '#ffd23f', true);
  addFx({ k: 'spark', x: (p.x + t.x) / 2, y: (p.y + t.y) / 2, dur: .3 }); addLightFx((p.x + t.x) / 2, (p.y + t.y) / 2, 4.5, '255,240,170', .9, .35); burst((p.x + t.x) / 2, (p.y + t.y) / 2, 16, '#fff3b0', 5, 4);
  hitstop(.15); shake(3); buzz([20, 30, 40]); sfx('parry');
}
function counter(src) {
  if (G.tut) tutEv('counter');
  const p = G.p, C = wp().counter; p.skill = { k: 'counter', dur: .45, rec: 0 }; p.t = 0; p.iframe = .5;
  const tgt = src && src.T && dist(p, src) < 3.5 ? src : nearest(p, 3.5);
  if (tgt && C.behind && !tgt.T.still) {   // 쌍검: 공격한 적의 등 뒤로 돌아가 베고, 다음 두 번은 치명타
    const x0 = p.x, y0 = p.y, b = tgt.face + Math.PI, d = tgt.T.r + .75; p.x = tgt.x + Math.cos(b) * d; p.y = tgt.y + Math.sin(b) * d; keepIn(p);
    p.critN = Math.max(p.critN, 2); addFx({ k: 'dashline', x0, y0, x1: p.x, y1: p.y, dur: .25, col: '#ffd23f' });
  }
  if (tgt) { p.face = angTo(p, tgt); dealDamage(tgt, C.dmg * (pk('stance') ? 1.6 : 1), C.brk, { kb: 6, heavy: 1, stun: 1, mom: 0, nocrit: 1 }); }
  const sw = ++G.swId;
  for (const e of G.en) if (e !== tgt && e.st !== 'dead' && e.st !== 'spawn' && dist(p, e) < C.r) dealDamage(e, C.dmg2, C.brk2, { kb: C.kb2, mom: 0, sw });
  gainMom(15); addText(p.x, p.y, '반격', '#ffd23f', true); addFx({ k: 'slash', x: p.x, y: p.y, a: p.face, r: C.r, arc: 360, dur: .3, col: '#ffd23f', heavy: 1 });
  hitstop(.12); shake(4); buzz([20, 20, 40]); sfx('parry'); sfx('heavy');
}

// ---------- 피해 처리 ----------
function dealDamage(e, dmg, brk, o = {}) {
  if (e.st === 'dead' || e.st === 'spawn' || e.st === 'roar' || untouch(e)) return;   // 땅속(바르쿠스 잠행)은 맞지 않음
  const p = G.p, T = e.T;
  let blocked = false;
  const front = Math.abs(angDiff(e.face, angTo(e, p))) < 1.1;
  if ((T.guard || e.guard) && front && e.st !== 'broken' && e.st !== 'stagger' && !o.exec && !o.env) {
    if (o.heavy) brk *= 1.5; else { dmg *= .2; brk *= .5; blocked = true; }
  }
  if (e.linkBy && !o.exec) {   // 재의 사제의 보호 사슬: 피해·붕괴 무효
    if (!o.dot) { addNum(e.x, e.y, 0, 'block'); addFx({ k: 'spark', x: e.x, y: e.y, dur: .14, blk: 1 }); sfx('block', e); hitstop(.02); if ((e.wardTxt || 0) < G.t) { e.wardTxt = G.t + .8; addText(e.x, e.y - .8, '보호 사슬', '#ffe7a0'); } }
    return;
  }
  if (T.priest && e.link && !o.dot) unlink(e, '사슬 끊김');   // 사제가 맞으면 사슬이 끊김
  if (T.curl && e.st === 'curl' && !o.exec) {   // 잿껍질: 강공격은 껍질을 깨고, 약공격은 튕겨 나오며 가시에 찔림
    if (o.heavy && !o.thorn) {
      e.st = 'move'; burst(e.x, e.y, 30, '#8d877f', 5, 5); addText(e.x, e.y - .8, '껍질 파괴', '#ffd23f', true); shake(4); breakEnemy(e); brk = 0;
    } else {
      if (!o.dot) { addNum(e.x, e.y, 0, 'block'); addFx({ k: 'spark', x: e.x, y: e.y, dur: .14, blk: 1 }); sfx('block', e); hitstop(.03); }
      if (!o.dot && !o.thorn && dist(p, e) < 3.2 && (e.thornT || 0) < G.t && p.iframe <= 0 && p.st !== 'dead') {
        e.thornT = G.t + .45; addText(p.x, p.y - .6, '가시', '#ff9a6a'); hurtPlayer(Math.round(T.curl.thorn * (e.dmgMul || 1)), e);
      }
      return;
    }
  }
  if (T.curl && !o.dot && e.st !== 'broken') { (e.hitLog || (e.hitLog = [])).push(G.t); }
  if (e.ward > 0 && !o.exec) {   // 불멸의 맹세: 모든 피해·붕괴 무효
    if (!o.dot) { addNum(e.x, e.y, 0, 'block'); addFx({ k: 'spark', x: e.x, y: e.y, dur: .14, blk: 1 }); sfx('block', e); hitstop(.02); if ((e.wardTxt || 0) < G.t) { e.wardTxt = G.t + .6; addText(e.x, e.y - .8, '무적', '#ffe7a0'); } }
    return;
  }
  let crit = false;
  if (!o.env) {
    dmg *= (1 + .15 * pk('atk')) * (pk('glass') ? 1.5 : 1); brk *= 1 + .15 * pk('brk'); if (p.execT > 0) dmg *= 1 + .2 * pk('chain');
    if (e.mark > 0 && !o.dot && !o.exec) { brk *= 3; e.mark = 0; addText(e.x, e.y, '응징', '#ffe7a0'); }
    if (o.crit) { dmg *= 2; crit = true; }   // 확정 치명타(암습): 쌓아 둔 치명타는 쓰지 않음
    else if (!o.nocrit && !o.dot && (p.crit || p.critN > 0 || Math.random() < .1 * pk('crit'))) { dmg *= 2; crit = true; if (p.crit) p.crit = false; else if (p.critN > 0) p.critN--; }
    if (p.awaken > 0) brk *= 1.5;
  }
  if (T.boss) brk *= .5;   // 보스는 붕괴 저항
  if (T.still) brk = 0;
  if (e.st === 'broken' && !o.exec) dmg *= 1.5;
  const shell = e.shell > 0 && e.st !== 'broken' && !o.exec;   // 식은 껍질: 피해는 크게 줄지만 붕괴는 그대로 (강공격은 더 잘 깸)
  if (shell) { dmg *= .3; if (o.heavy) brk *= 1.4; }
  dmg = Math.max(1, Math.round(dmg * rand(.95, 1.05)));
  e.hp -= dmg; e.flash = .12; e.lastHit = G.t;
  if (e.st !== 'broken') e.brk -= brk;
  if (!o.dot) {
    p.lastHitT = G.t;
    if (o.mom && o.sw !== p.momSw) { p.momSw = o.sw; gainMom(o.mom); }
    G.stats.combo++; G.stats.comboT = 2.2; G.stats.maxCombo = Math.max(G.stats.maxCombo, G.stats.combo);
    if (pk('vamp') && p.st !== 'dead') p.hp = Math.min(p.maxHp, p.hp + pk('vamp'));
  }
  addNum(e.x, e.y, dmg, o.exec ? 'exec' : crit ? 'crit' : blocked || shell ? 'block' : 'n');
  if (!o.dot) { burst(e.x, e.y, blocked ? 6 : o.heavy ? 10 : 5, blocked ? '#cfe3ff' : '#ffb35a', 4, 3); addFx({ k: 'spark', x: e.x, y: e.y, dur: .14, blk: blocked }); }
  if (o.kb && !T.still && !(T.elite && e.st === 'wind' && !o.stun)) { const a = angTo(p, e), k = o.kb * (T.boss ? .15 : T.elite ? .35 : blocked ? .4 : 1); e.kx = Math.cos(a) * k; e.ky = Math.sin(a) * k; }
  if (!o.dot) { hitstop(o.hs || .03); sfx(blocked ? 'block' : o.heavy ? 'heavy' : 'hit', e); hbuzz(o.heavy ? 28 : 10); }
  // 보스 페이즈 전환
  if (T.p2 && !e.p2 && e.hp > 0 && e.hp <= e.maxHp * T.p2.at) { enterPhase(e); return; }
  // 경직: 일반 적은 이동 중 약공격에 움찔, 강공격·기절기는 공격 준비도 끊음 (엘리트는 기절기만, 보스의 도약은 못 끊음)
  if (e.st === 'move' && !T.elite && !blocked && !o.dot) { e.st = 'stagger'; e.stun = .22; e.t = 0; }
  if (e.st === 'wind' && e.atk.k !== 'leap' && (o.stun || (o.heavy && !T.elite && !blocked))) { releaseTok(e); e.st = 'stagger'; e.stun = T.boss ? .4 : .6; e.t = 0; e.atk = null; e.z = 0; }
  if (e.brk <= 0 && e.st !== 'broken' && e.hp > 0) breakEnemy(e);
  if (e.hp <= 0) killEnemy(e);
}
function breakEnemy(e) {
  releaseTok(e); e.st = 'broken'; e.t = 0; e.brk = 0; e.atk = null; e.z = 0; e.bdur = (e.T.boss ? 3 : 4) + pk('long');
  addText(e.x, e.y, '붕괴!', '#ffd23f', true); sfx('break', e); buzz([15, 20, 15]); hitstop(.1);
  if (e.shell > 0) { e.shell = 0; burst(e.x, e.y, 30, '#8d877f', 5, 5); addText(e.x, e.y - .8, '껍질 파괴', '#d8d2c8'); }
  const q = e.T.twin && twinOf(e);
  if (q && (q.st === 'move' || q.st === 'recover')) {   // 쌍둥이: 짝이 지키러 달려와 바로 돌진
    q.st = 'move'; q.t = 0; q.rush = 3; q.cd = 0; q.next = q.atks.find(A => A.k === 'line') || null;
    addText(q.x, q.y, '지켜라!', '#ffd23f', true); sfx('telY', q, 1.6);
  }
  addFx({ k: 'ring', x: e.x, y: e.y, r0: .3, r1: 2, dur: .35, col: '#ffd23f' });
}
// 쌍둥이: 짝이 살아 있으면 죽지 않고 쓰러짐 → 짝은 상대 무기까지 들고(solo), 일정 시간 뒤 되살아남
function setSolo(e, on) {
  const S = e.T.solo; if (!S) return;
  e.solo = on; e.atks = on ? S.atk : e.T.atk; e.spdMul = on ? S.spd : 1; e.guard = on && S.guard ? 1 : 0; e.next = null;
  if (on) { releaseTok(e); if (e.st !== 'broken') { e.st = 'roar'; e.t = 0; e.atk = null; e.z = 0; e.roared = false; }
     showBanner(S.msg, e.T.name); addText(e.x, e.y, S.msg, '#ff5a3a', true); sfx('break'); shake(6); }
}
function downTwin(e, q) {
  releaseTok(e); e.st = 'downed'; e.t = 0; e.down = 12; e.atk = null; e.z = 0; e.hp = 0; e.brk = e.maxBrk; e.shell = 0;
  addText(e.x, e.y, '쓰러짐', '#c8c4be', true); burst(e.x, e.y, 30, '#8d8392', 3, 5); shake(6); sfx('break', e); buzz([30, 30, 50]);
  setSolo(q, true);
}
const REVIVE_HP = [.4, .25, .15, .1];   // 쌍둥이 부활 체력: 부활할수록 낮아짐 (네 번째부터 10%)
function reviveTwin(e) {
  e.revN = (e.revN || 0) + 1; const k = REVIVE_HP[Math.min(e.revN, REVIVE_HP.length) - 1];
  e.hp = Math.round(e.maxHp * k); e.brk = e.maxBrk; e.st = 'roar'; e.t = 0; e.roared = false; e.cd = 1;
  addText(e.x, e.y, `다시 일어섬 · 체력 ${Math.round(k * 100)}%`, '#ffd23f', true); addLightFx(e.x, e.y, 5, '255,210,120', 1, .6);
  const q = twinOf(e); if (q && q.solo) { setSolo(q, false); addText(q.x, q.y, '맹세의 두 증인', '#ffe7a0'); }
}
function killEnemy(e, quiet) {
  if (e.T.twin && !quiet) { const q = twinOf(e); if (q && q.st !== 'downed') { downTwin(e, q); return; } }
  releaseTok(e); e.st = 'dead'; e.t = 0; e.atk = null; e.z = 0; if (!quiet) { G.stats.kills++; if (!e.T.boss) sfx('die', e, e.T.elite ? 1.4 : 1); }
  burst(e.x, e.y, e.T.elite ? 60 : 22, '#8d8392', 3, 5); burst(e.x, e.y, 10, '#ff7a3a', 3, 6);
  decal(e.x, e.y, 'ash', e.T.elite ? 1.8 : .9); addLightFx(e.x, e.y, e.T.elite ? 5 : 3, '255,130,60', .6, .4);
  if (e.T.boss && !quiet) {
    // 보스가 쓰러지면 남은 졸개도 함께 무너짐 (쌍둥이면 쓰러져 있던 짝도)
    for (const o of G.en) if (o !== e && o.st !== 'dead') killEnemy(o, true);
    G.groups = []; G.pending = []; G.hz = []; G.proj = G.proj.filter(b => b.friendly);
    G.slowT = 1.2; shake(12); buzz([60, 40, 120]); sfx('ult');
    addText(e.x, e.y, '격파', '#ffd23f', true); burst(e.x, e.y, 80, '#ffb35a', 7, 9);
    decal(e.x, e.y, 'scorch', 3); addLightFx(e.x, e.y, 9, '255,200,90', 1, 1.2);
  }
  if (!quiet) specialKill(e);
}
function enterPhase(e) {
  const P = e.T.p2;
  if (e.shell > 0) { e.shell = 0; burst(e.x, e.y, 40, '#ff7a3a', 5, 6); }
  releaseTok(e); e.p2 = true; e.atks = P.atk; e.spdMul = P.spd || 1; e.rec0 = P.rec; e.next = null;
  e.st = 'roar'; e.t = 0; e.atk = null; e.z = 0; e.roared = false; e.brk = e.maxBrk; e.execLock = false;
  addText(e.x, e.y, P.msg, '#ff5a3a', true); showBanner(P.msg, e.T.name); sfx('break'); shake(6); buzz([30, 30, 60]);
}

// ---------- 적 ----------
function spawnEnemy(type, near, at) {
  const T = ETYPES[type], p = G.p, A = ACTS[G.act]; let x, y, tries = 0;
  const c = near || p, d0 = near ? 1.4 : T.boss ? 6 : 6, d1 = near ? 2.6 : T.boss ? 7 : 8.5;
  do { const a = rand(0, TAU), d = rand(d0, d1); x = c.x + Math.cos(a) * d; y = c.y + Math.sin(a) * d; tries++; }
  while ((Math.abs(x) > ARENA - .5 || Math.abs(y) > ARENA - .5) && tries < 30);
  if (at) { x = at.x; y = at.y; }
  x = clamp(x, -ARENA + .5, ARENA - .5); y = clamp(y, -ARENA + .5, ARENA - .5);
  const bk = T.boss && G.W && G.W.bk;   // 중간 보스가 원래 막이 아닌 곳에 나오면 그 막에 맞춘 배율
  const hp = Math.round(T.hp * (T.boss ? (bk ? bk.hp : 1) : A.hp * ((G.W && G.W.hpK) || 1))), brk = Math.round(T.brk * (bk ? bk.brk : 1));
  G.en.push({ id: ++eid, type, T, x, y, hp, maxHp: hp, brk, maxBrk: brk, st: 'spawn', t: 0, cd: rand(.6, 1.6),
    face: angTo({ x, y }, p), atk: null, tok: null, kx: 0, ky: 0, flash: 0, orbit: Math.random() < .5 ? 1 : -1, lastHit: -9, walk: rand(0, 9), held: 0,
    dmgMul: T.boss ? (bk ? bk.dmg : 1) * (T.dmgK || 1) : A.dmg, cdMul: T.boss ? (bk ? bk.cd : 1) * (T.cdK || 1) : A.cd, atks: T.atk, bdur: 4, z: 0, minion: !!near });
  const e = G.en[G.en.length - 1], W = G.W || {};
  if (T.still) { e.hx = x; e.hy = y; }
  if (W.mod === 'frenzy') { e.hp = e.maxHp = Math.round(e.hp * .6); e.spdMul = 1.2; e.cdMul *= .85; }
  if (W.mod === 'blood') e.dmgMul *= 1.3;
  if (W.form === 'duo') e.hp = e.maxHp = Math.round(e.hp * 1.5);
  if (W.chief === type && !G.chiefOn) { G.chiefOn = true; e.chief = 1; e.hp = e.maxHp = Math.round(e.hp * 1.5); addText(x, y, '대장', '#ff9a6a', true); }
  burst(x, y, 16, '#ff7a3a', 2, 5); if (!T.boss) sfx('spawn', { x, y });
  if (T.boss) { G.en[G.en.length - 1].cd = 1.6; addLightFx(x, y, 6, '255,120,60', 1, 1); shake(5); }
}
function turn(e, a, rate, dt) { const d = angDiff(e.face, a); e.face += clamp(d, -rate * dt, rate * dt); }
function emove(e, a, s, dt) { e.x += Math.cos(a) * s * dt; e.y += Math.sin(a) * s * dt; e.walk += s * dt; }
function startWind(e, A) {
  e.st = 'wind'; e.t = 0; e.atk = A; e.combo = A.combo || 1; e.z = 0; e.rush = 0;
  if (A.k === 'leap') { e.tx = G.p.x; e.ty = G.p.y; }
  if (A.k === 'toll') e.gapA = rand(0, TAU);
  if (A.k === 'blades') callBlades(e, A);
  sfxTel(e, A);
  if (!onScreen(e.x, e.y, 0)) buzz(12);   // 화면 밖 위협은 짧은 진동으로 알림
}
const minions = boss => G.en.filter(o => o !== boss && o.st !== 'dead').length;
function pickAtk(e, d) {
  const L = e.atks.filter(A => A.w && (!A.rmin || d >= A.rmin) && (A.k !== 'summon' || ((e.sumCd || 0) <= 0 && minions(e) < A.max)) && (A.k !== 'shell' || !(e.shell > 0)) && ((A.k !== 'ward' && A.k !== 'blades') || !(e.ward > 0)));
  if (!L.length) return e.atks.find(A => A.w && !A.rmin) || e.atks[0];
  let r = Math.random() * L.reduce((s, A) => s + A.w, 0);
  for (const A of L) { r -= A.w; if (r <= 0) return A; }
  return L[0];
}
// 보스: 토큰 없이 자기 차례를 고르고, 근접 공격은 사거리까지 다가감
function bossThink(e, d, a, dt) {
  const T = e.T, rush = (e.rush = (e.rush || 0) - dt) > 0, sp = T.spd * (e.spdMul || 1) * (rush ? 1.9 : 1);
  e.bcd = (e.bcd || 0) - dt; e.sumCd = (e.sumCd || 0) - dt;
  const bl = e.atks.find(A => A.k === 'blink' || A.k === 'hop');
  if (bl && d < bl.near && e.bcd <= 0 && e.cd <= .3) { e.bcd = bl.k === 'hop' ? 3.5 : 4.5; e.next = null; startWind(e, bl); return; }
  const kick = e.atks.find(A => A.kick);
  if (kick && d < 2.2 && e.cd <= 0) { e.next = null; startWind(e, kick); return; }   // 궁수장: 붙어 있고 뒤로 뛸 수 없으면 발차기
  if (T.hug) {   // 바르쿠스: 오래 붙어 있으면 대기 시간을 끊고 몸털기
    e.hug = d < 3 ? (e.hug || 0) + dt : Math.max(0, (e.hug || 0) - dt * 2);
    const S = e.atks.find(A => A.k === 'shove');
    if (S && e.hug > T.hug && e.cd < 1.2) { e.hug = 0; e.next = null; startWind(e, S); return; }
  }
  if (!e.next) { e.next = pickAtk(e, d); e.held = 0; }
  const A = e.next, ready = e.cd <= 0; e.held += dt;
  if (T.ranged) {
    if (d < 4.5) emove(e, a + Math.PI, sp * .8, dt); else if (d > 8) emove(e, a, sp, dt); else emove(e, a + Math.PI / 2 * e.orbit, sp * .4, dt);
    if (ready) { e.next = null; startWind(e, A); }
    return;
  }
  if (A.rmin && d < A.rmin && !rush) { e.next = null; return; }
  if (A.rmax && d > A.rmax) { emove(e, a, sp, dt); if (e.held > 2.5) e.next = null; return; }
  if (!ready) { emove(e, a + Math.PI / 2 * e.orbit, sp * .3, dt); return; }
  e.next = null; startWind(e, A);
}

function updateEnemy(e, dt) {
  const p = G.p, T = e.T;
  e.t += dt; e.flash = Math.max(0, e.flash - dt);
  e.x += e.kx * dt; e.y += e.ky * dt; const dec = Math.pow(.0008, dt); e.kx *= dec; e.ky *= dec;
  if (e.cd > 0) e.cd -= dt;
  if (e.hop) { const H = e.hop; H.t += dt; const k = Math.min(1, H.t / H.dur); e.x = lerp(H.x0, H.x1, k); e.y = lerp(H.y0, H.y1, k); e.z = Math.sin(Math.PI * k) * .9; if (k >= 1) { e.hop = null; e.z = 0; burst(e.x, e.y, 10, '#8d8392', 3, 3); } }
  if (e.mark > 0) e.mark -= dt;
  if (e.shell > 0) e.shell -= dt;
  if (e.linkBy) { const q = e.linkBy; if (q.st === 'dead' || q.remove || q.st === 'broken' || q.st === 'stagger' || q.link !== e || e.st === 'dead' || dist(q, e) > q.T.link.range + 2) unlink(q, q.st === 'dead' ? '사슬 끊김' : null); }
  if (T.priest && e.link && p_dodgeCut(e)) { unlink(e, '사슬 끊김'); e.st = 'stagger'; e.stun = 1.2; e.t = 0; releaseTok(e); gainMom(8); sfx('parry', e, .8); }
  if (T.curl && (e.st === 'move' || e.st === 'recover' || e.st === 'wind' || e.st === 'stagger') && G.t >= (e.curlCd || 0) && e.hitLog) {
    e.hitLog = e.hitLog.filter(t => G.t - t < T.curl.win);
    if (e.hitLog.length >= T.curl.hits) {
      releaseTok(e); e.st = 'curl'; e.t = 0; e.atk = null; e.z = 0; e.hitLog = []; e.curlCd = G.t + T.curl.dur + T.curl.cd;
      addText(e.x, e.y, '웅크림', '#d8d2c8', true); burst(e.x, e.y, 14, '#8d877f', 3, 3); sfx('shell', e, 1.4);
      addFx({ k: 'ring', x: e.x, y: e.y, r0: 1.4, r1: .6, dur: .3, col: '#bdb6ac' });
    }
  }
  if (e.ward > 0 && (e.ward -= dt) <= 0) { e.spdMul = e.wardSpd || e.spdMul; addText(e.x, e.y, '맹세가 흔들림', '#c8c4be'); }
  if (e.p2 && T.p2.trail && (e.st === 'move' || e.st === 'wind')) {   // 다시 타오름: 지나간 자리에 불 자국
    const L = e.trail || (e.trail = { x: e.x, y: e.y });
    if (Math.hypot(e.x - L.x, e.y - L.y) > 1.2) { addBurn(e.x, e.y, .85, 3.5, e, .6); L.x = e.x; L.y = e.y; }
  }
  if (e.st !== 'broken' && e.st !== 'dead' && G.t - e.lastHit > 3) e.brk = Math.min(e.maxBrk, e.brk + e.maxBrk * .1 * dt);
  const d = dist(e, p), a = angTo(e, p);
  if (T.still && e.st !== 'dead' && e.st !== 'spawn') { e.st = 'move'; e.x = e.hx; e.y = e.hy; e.kx = e.ky = 0; e.mark = 0; return; }
  switch (e.st) {
    case 'dead': if (e.t > .7) e.remove = true; return;
    case 'spawn': turn(e, a, 6, dt); if (e.t > .7) { e.st = 'move'; e.t = 0; } return;
    case 'stagger': if (e.t >= e.stun) { e.st = 'move'; e.t = 0; } return;
    case 'broken': if (e.t >= e.bdur && !e.execLock) { e.st = 'move'; e.t = 0; e.brk = e.maxBrk; } return;
    case 'recover': if (e.t >= e.rec) { e.st = 'move'; e.t = 0; } return;
    case 'curl': if (e.t >= T.curl.dur) { startWind(e, T.curl.unroll); addText(e.x, e.y, '펼침', '#ff9a6a'); } return;
    case 'downed': if (e.t >= e.down) reviveTwin(e); return;
    case 'under': {     // 바르쿠스 잠행: 그림자로 쫓아오다 멈추고, 빨간 원이 차면 솟구침
      const A = e.uA;
      if (!e.surf) {
        if (e.t < A.track && d > .25) {
          emove(e, a, A.chase * (e.spdMul || 1), dt); keepIn(e); e.face = a;
          if ((e.digT = (e.digT || 0) - dt) <= 0) { e.digT = .45; sfx('dig', e, .7); }
          if (Math.random() < dt * 30) G.parts.push({ x: e.x + rand(-.7, .7), y: e.y + rand(-.7, .7), z: 0, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(2, 4), life: 0, max: rand(.3, .6), col: Math.random() < .3 ? '#ff7a3a' : '#5a4c44', size: rand(2, 4) });
        } else { e.surf = 1; e.t = 0; addHazard(e.x, e.y, A.r, A.pause, A.dmg * (e.dmgMul || 1), 'lava', e); sfx('hzw_lava', e, 1.4); shake(2); }
      } else if (e.t >= A.pause) {
        e.under = false; e.surf = 0; e.st = 'recover'; e.t = 0; e.rec = .85; e.recK = 'burrow'; e.face = angTo(e, p);
        e.cd = (A.cd || 2) * rand(.8, 1.2); e.z = 0;
        shake(8); burst(e.x, e.y, 40, '#5a4c44', 6, 7); burst(e.x, e.y, 24, '#ff7a3a', 5, 8); decal(e.x, e.y, 'crack', A.r * .9); sfx('slam', e, 1.6);
        if (A.ring) for (let i = 0; i < A.ring; i++) { const b = i / A.ring * TAU + rand(-.15, .15); addHazard(e.x + Math.cos(b) * 3.9, e.y + Math.sin(b) * 3.9, 1.05, .5, A.dmg * .75 * (e.dmgMul || 1), 'lava', e); }
      }
      return;
    }
    case 'roar': {
      if (!e.roared && e.t >= .35) {
        e.roared = true; shake(9); sfx('roar', e);
        addFx({ k: 'ring', x: e.x, y: e.y, r0: .5, r1: 5, dur: .45, col: '#ff5a3a' }); addLightFx(e.x, e.y, 7, '255,90,50', 1, .6);
        if (d < 4.5) { p.kx = Math.cos(a) * 10; p.ky = Math.sin(a) * 10; }   // 플레이어를 밀어냄
      }
      if (e.t >= 1.3) { e.st = 'move'; e.t = 0; e.cd = .3; }
      return;
    }
    case 'wind': {
      const A = e.atk, track = A.k === 'snipe' ? .82 : A.proj || A.k === 'volley' || A.k === 'net' ? .7 : .5;
      if (A.k === 'leap') {
        const f = e.t / A.wind;
        if (f < .5) { e.tx = clamp(p.x, -ARENA + .5, ARENA - .5); e.ty = clamp(p.y, -ARENA + .5, ARENA - .5); turn(e, angTo(e, { x: e.tx, y: e.ty }), 8, dt); }
        if (f >= .55) { const k = Math.min(1, dt * 14); e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.z = Math.sin(Math.PI * clamp((f - .55) / .45, 0, 1)); }
      } else if (A.k === 'tail') turn(e, a + Math.PI, 5, dt);
      else if (e.t < A.wind * track && A.k !== 'ring' && A.k !== 'toll' && A.k !== 'burrow') turn(e, a, A.proj || A.k === 'volley' || A.k === 'snipe' || A.k === 'net' ? 5 : 3.5, dt);
      if (e.t >= A.wind) {
        e.z = 0; strike(e, A); if (T.role === 'tut') tutStruck(e, A);
        if (e.st !== 'wind') return;                    // 반격·자폭 등으로 상태가 바뀐 경우
        if (--e.combo > 0) {                            // 연속 공격: 준비 시간을 줄여 다시
          if (e.combo === 1 && A.fin) { e.atk = A.fin; e.t = 0; } else e.t = A.wind * .3;
        } else if (A.then) {                             // 밀치기 뒤 추격: 멀리 있으면 내려찍기, 돌진 사거리 안이면 둘 중 하나
          const L = A.then.find(x => x.k === 'line'), J = A.then.find(x => x.k === 'leap');
          startWind(e, L && J ? (dist(e, p) > L.r - 1 || Math.random() < .5 ? J : L) : A.then[Math.floor(Math.random() * A.then.length)]);
        } else {
          const base = e.atks.includes(A) ? A : e.atks.find(x => x.fin === A) || A;
          e.st = 'recover'; e.t = 0; e.rec = A.k === 'blink' ? .15 : A.rest || e.rec0 || T.rec || (T.boss ? .45 : .55); e.recK = A.k; e.atk = null; releaseTok(e);
          if (A.k === 'breath') e.rec = Math.max(e.rec, .7);
          e.cd = (base.cd || 1) * rand(.8, 1.2) * (e.cdMul || 1);
          if (A.k === 'summon') e.sumCd = 12;
        }
      }
      return;
    }
  }
  // move
  if (p.st === 'dead') { emove(e, a + Math.PI, .5, dt); return; }
  turn(e, a, 6, dt);
  if (T.role === 'b') { bossThink(e, d, a, dt); return; }
  if (T.role === 'tut') { tutThink(e, d, a, dt); return; }
  if (T.role === 'm') {
    let A = T.atk[0];
    if (T.atk.length > 1) A = d < 2.6 && (e.pick ?? (e.pick = Math.random())) < .45 ? T.atk[0] : T.atk[1];
    if (!e.tok && !T.notok && e.cd <= 0 && G.tokens.m < 2) { e.tok = 'm'; G.tokens.m++; e.held = 0; }
    if (e.tok || (T.notok && e.cd <= 0)) {
      e.held += dt;
      if (d > A.r * .8) emove(e, a, T.spd * (e.spdMul || 1), dt);
      else { e.pick = undefined; startWind(e, A); }
      if (e.held > 5) { releaseTok(e); e.cd = 1; }      // 너무 오래 쥐면 토큰 반납
    } else {
      // 토큰이 없으면 거리를 두고 맴돌며 위협
      const rad = d > 3.8 ? 1 : d < 2.8 ? -1 : 0, tan = a + Math.PI / 2 * e.orbit;
      e.x += (Math.cos(a) * rad + Math.cos(tan) * .6) * T.spd * (e.spdMul || 1) * .55 * dt; e.y += (Math.sin(a) * rad + Math.sin(tan) * .6) * T.spd * (e.spdMul || 1) * .55 * dt; e.walk += T.spd * (e.spdMul || 1) * .5 * dt;
    }
  } else {
    const vis = onScreen(e.x, e.y, -24);
    if (T.priest) { priestThink(e, d, a, dt, vis); return; }
    if (d < 4.5) emove(e, a + Math.PI, T.spd * (e.spdMul || 1), dt);
    else if (d > 7.5 || !vis) emove(e, a, T.spd * (e.spdMul || 1), dt);
    else { const tan = a + Math.PI / 2 * e.orbit; emove(e, tan, T.spd * (e.spdMul || 1) * .3, dt); }
    // 화면 밖에서는 원거리 공격 금지
    if (e.cd <= 0 && !e.tok && G.tokens.r < 1 && vis && d < 9.5) { e.tok = 'r'; G.tokens.r++; startWind(e, T.atk[0]); }
  }
}
// 재의 사제: 거리를 두며 아군 하나에 사슬을 검. 사슬이 걸려 있으면 공격하지 않고, 아군이 없을 때만 표식
const linkable = (q, e) => q !== e && !q.T.still && !q.T.priest && !q.T.boss && !q.linkBy && q.st !== 'dead' && q.st !== 'spawn' && q.st !== 'downed' && dist(q, e) < e.T.link.range;
function priestThink(e, d, a, dt, vis) {
  const T = e.T; if (e.link && (e.link.st === 'dead' || e.link.remove || e.link.linkBy !== e)) unlink(e);
  const anchor = e.link;
  let ally = anchor;   // 사슬을 걸 아군 곁에 머묾 (가장 가까운 아군)
  if (!ally) { let bd = 1e9; for (const q of G.en) if (q !== e && !q.T.still && !q.T.priest && !q.T.boss && q.st !== 'dead' && q.st !== 'spawn') { const dd = dist(q, e); if (dd < bd) { bd = dd; ally = q; } } }
  if (d < 4) emove(e, a + Math.PI, T.spd * (e.spdMul || 1), dt);
  else if (ally && dist(e, ally) > T.link.range - 2) emove(e, angTo(e, ally), T.spd * (e.spdMul || 1), dt);
  else if (d > 7.5 || !vis) emove(e, a, T.spd * (e.spdMul || 1), dt);
  else emove(e, a + Math.PI / 2 * e.orbit, T.spd * (e.spdMul || 1) * .3, dt);
  if (anchor) return;
  if ((e.lcd = (e.lcd ?? .6) - dt) <= 0 && vis && G.en.some(q => linkable(q, e))) { e.lcd = T.link.cd; startWind(e, T.link); return; }
  if (!G.en.some(q => q !== e && !q.T.still && !q.T.priest && q.st !== 'dead') && e.cd <= 0 && !e.tok && G.tokens.r < 1 && vis && d < 9.5) { e.tok = 'r'; G.tokens.r++; startWind(e, T.atk[0]); }
}
function unlink(e, msg) {
  const q = e.link; e.link = null; e.lcd = Math.max(e.lcd || 0, e.T.link.cd);
  if (q && q.linkBy === e) q.linkBy = null;
  if (msg && q) { addText((e.x + q.x) / 2, (e.y + q.y) / 2, msg, '#ffe7a0'); burst(q.x, q.y, 12, '#ffe7a0', 3, 3); sfx('break', q, .7); }
}
// 구르는 중에 사제와 아군 사이 사슬을 지나가면 끊김
function p_dodgeCut(e) {
  const p = G.p, q = e.link; if (p.st !== 'dodge' || !q) return false;
  const vx = q.x - e.x, vy = q.y - e.y, L2 = vx * vx + vy * vy || 1, t = clamp(((p.x - e.x) * vx + (p.y - e.y) * vy) / L2, 0, 1);
  return Math.hypot(e.x + vx * t - p.x, e.y + vy * t - p.y) < .6;
}
const assistLen = e => clamp(dist(e, G.p) + 1.2, 2.5, 9);
function startPull(e) {
  const p = G.p, tx = e.x + Math.cos(e.face) * (e.T.r + .9), ty = e.y + Math.sin(e.face) * (e.T.r + .9);
  p.pull = { src: e, t: 0, dur: .42, x0: p.x, y0: p.y, tx, ty }; addText(p.x, p.y, '끌려감', '#ff9a6a');
  const q = twinOf(e);
  if (q && q.T.assist && !e.solo && (q.st === 'move' || q.st === 'recover')) {   // 합격기: 세라가 끌려오는 자리로 바로 찌름
    releaseTok(q); q.next = null; q.face = angTo(q, { x: tx, y: ty }); startWind(q, q.T.assist); addText(q.x, q.y, '합격', '#ffd23f');
  }
}
function segDist(p, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy, k = L ? clamp(((p.x - x0) * dx + (p.y - y0) * dy) / L, 0, 1) : 0;
  return Math.hypot(p.x - (x0 + dx * k), p.y - (y0 + dy * k));
}
function shoot(e, ang, spd, dmg, par, kind) {
  const c = Math.cos(ang), s = Math.sin(ang);
  G.proj.push({ ox: e.x, oy: e.y, x: e.x + c * .6, y: e.y + s * .6, vx: c * spd, vy: s * spd, life: kind === 'arrow' ? 1.1 : 2.6, dmg, src: e, friendly: false, checked: false, par, kind });
}
// 맹세의 검: 보스 곁에 칼을 띄움. hold가 끝나는 칼부터 차례로 날아감
function callBlades(e, A) {
  for (let i = 0; i < A.n; i++) {
    shoot(e, e.face, A.speed, A.dmg * (e.dmgMul || 1), A.par, 'blade');
    Object.assign(G.proj[G.proj.length - 1], { ox: undefined, oy: undefined, hold: A.wind + i * A.gap, side: i - (A.n - 1) / 2, born: G.t + i * .12, z: 1, spd: A.speed, back: A.back, life: 1.7 });
  }
  G.proj.forEach(b => { if (b.hold > 0 && b.src === e) holdBlade(b, 0); });
}
// 떠 있는 동안: 보스를 따라다니며 플레이어를 겨눔. 보스가 무너지거나 끊기면 칼도 사라짐
function holdBlade(b, dt) {
  const e = b.src, p = G.p, f = angTo(e, p), up = Math.min(1, b.hold / .16);
  if (e.st === 'dead' || e.st === 'broken' || e.st === 'stagger' || e.st === 'roar') { b.life = 0; burst(b.x, b.y, 10, '#ffb35a', 3, 4); return; }
  b.x = e.x - Math.cos(f) * .3 - Math.sin(f) * b.side * 1.7; b.y = e.y - Math.sin(f) * .3 + Math.cos(f) * b.side * 1.7; b.z = up * (1 + (Math.abs(b.side) < .1 ? 1.5 : 0));
  const a = angTo(b, p); b.vx = Math.cos(a) * b.spd; b.vy = Math.sin(a) * b.spd;
  if ((b.hold -= dt) <= 0) { b.hold = 0; b.z = 0; sfx('eswing', b, 1.5); sfx('arrow', b, 1.2); burst(b.x, b.y, 8, '#ffd23f', 4, 3); addLightFx(b.x, b.y, 2.4, '255,200,100', .9, .2); }
}
// 날아가는 칼의 방향을 목표 쪽으로 rate(rad/s)까지 돌림
function steer(b, t, rate, dt) {
  const a = Math.atan2(b.vy, b.vx), n = a + clamp(angDiff(a, angTo(b, t)), -rate * dt, rate * dt), v = Math.hypot(b.vx, b.vy); b.vx = Math.cos(n) * v; b.vy = Math.sin(n) * v;
}
function fireRing(e, n, spd, dmg, par) { const o = rand(0, TAU); for (let i = 0; i < n; i++) shoot(e, o + i / n * TAU, spd, dmg, par, 'fire'); sfx('fire', e); }
function strike(e, A) {
  const p = G.p, dmg = A.dmg * (e.dmgMul || 1);
  if (A.k === 'assist') A = Object.assign({}, A, { k: 'line', r: assistLen(e) });   // 합격 찌르기: 끌려온 자리까지 돌진
  switch (A.k) {
    case 'volley': {
      const sp = (A.spread || 0) * Math.PI / 180;
      const grp = A.arrow ? { hit: false } : null;   // 궁수장 부채꼴: 한 번 맞으면 같은 묶음의 나머지는 지나감
      for (let i = 0; i < A.n; i++) { shoot(e, e.face + (A.n > 1 ? (i / (A.n - 1) - .5) * sp : 0), A.speed, dmg, A.par, A.arrow ? 'arrow' : 'fire'); if (A.arrow) { const b = G.proj[G.proj.length - 1]; b.big = 1; b.life = 1.3; b.grp = grp; } }
      sfx(A.arrow ? 'arrow' : 'fire', e, A.arrow ? 1.3 : 1); return;
    }
    case 'link': {     // 재의 사제: 가장 가까운(정예 우선) 아군에게 보호 사슬
      const L = G.en.filter(q => linkable(q, e)).sort((x, y) => (y.T.elite ? 1 : 0) - (x.T.elite ? 1 : 0) || dist(x, G.p) - dist(y, G.p));
      const q = L[0]; if (!q) return;
      e.link = q; q.linkBy = e; addText(q.x, q.y - .6, '보호 사슬', '#ffe7a0'); addFx({ k: 'ring', x: q.x, y: q.y, r0: .4, r1: 1.4, dur: .35, col: '#ffe7a0' }); sfx('cast', e); return;
    }
    case 'snipe': {    // 궁수장 저격: 아주 빠른 한 발 (노랑: 패링하면 되받아 쏨)
      shoot(e, e.face, A.speed, dmg, 1, 'arrow'); const b = G.proj[G.proj.length - 1]; b.big = 2; b.life = A.r / A.speed;
      addLightFx(e.x + Math.cos(e.face) * .8, e.y + Math.sin(e.face) * .8, 2.5, '255,200,120', .9, .2); sfx('arrow', e, 1.8); shake(2); return;
    }
    case 'net': {      // 궁수장 그물: 느린 빨간 투사체, 맞으면 잠깐 묶임
      shoot(e, e.face, A.speed, dmg, 0, 'net'); const b = G.proj[G.proj.length - 1]; b.trap = A.trap; b.life = 1.4; sfx('chain', e, .8); return;
    }
    case 'rain': {     // 궁수장 화살비: 내 발밑과 둘레에 차례로 떨어지는 원 (2페이즈는 불 장판이 남음)
      for (let i = 0; i < A.n; i++) {
        const a = i ? (i / (A.n - 1)) * TAU + rand(-.3, .3) : 0, r = i ? rand(1.8, 3.4) : rand(0, .6);
        addHazard(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, A.r, A.delay + i * .09, dmg, 'rain', e).burn = A.burn || 0;
      }
      sfx('arrow', e, .7); sfx('cast', e, 1.2); return;
    }
    case 'hop': {      // 궁수장 물러서기: 내 반대쪽으로 크게 뛰고, 떠난 자리에 덫(곧 터짐)
      const away = angTo(p, e); let tx, ty, tries = 0;
      do { const a = away + rand(-.6, .6) + (tries > 10 ? rand(-1.5, 1.5) : 0), r = rand(5, 6.5); tx = e.x + Math.cos(a) * r; ty = e.y + Math.sin(a) * r; } while ((Math.abs(tx) > ARENA - 1.2 || Math.abs(ty) > ARENA - 1.2) && ++tries < 30);
      if (A.bomb) lob(e, e.x, e.y, 1.6, .05, .85, dmg, { burn: A.burn }); else addHazard(e.x, e.y, 1.6, .75, dmg, 'rain', e).burn = A.burn || 0;
      e.hop = { x0: e.x, y0: e.y, x1: clamp(tx, -ARENA + 1, ARENA - 1), y1: clamp(ty, -ARENA + 1, ARENA - 1), t: 0, dur: .45 };
      burst(e.x, e.y, 16, '#8d8392', 3, 4); sfx('leap', e, 1.2); return;
    }
    case 'toss': {     // 폭약쟁이: 내 자리와 둘레에 시한폭탄
      for (let i = 0; i < A.n; i++) { const a = rand(0, TAU), r = i ? rand(1.7, 3.3) : rand(0, .4); lob(e, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, A.r, A.fly + i * .05, A.fuse, dmg, { burn: A.burn }); }
      sfx('leap', e, .8); return;
    }
    case 'string': {   // 폭약쟁이: 나를 지나 일렬로 깔리고, 가까운 쪽부터 차례로 터짐
      const n = A.fan || 1, sp = (A.spread || 0) * Math.PI / 180;
      for (let k = 0; k < n; k++) {
        const a = angTo(e, p) + (n > 1 ? (k / (n - 1) - .5) * sp : 0);
        for (let i = 0; i < A.n; i++) { const d = 1.6 + i * A.gap; lob(e, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, A.r, A.fly + i * .03, A.fuse + i * A.step, dmg); }
      }
      sfx('leap', e, 1); return;
    }
    case 'keg': {      // 폭약쟁이: 큰 술통 폭탄 (때리면 굴러감)
      lob(e, p.x + rand(-.4, .4), p.y + rand(-.4, .4), A.r, A.fly, A.fuse, dmg, { big: 1, cluster: A.cluster }); sfx('leap', e, 1.4); return;
    }
    case 'barrage': {  // 폭약쟁이 2페이즈: 가방째 털어 사방에 폭탄 비
      for (let i = 0; i < A.n; i++) { const a = i / A.n * TAU * 2.3 + rand(-.3, .3), r = i < 2 ? rand(0, 1) : 1.8 + i / A.n * 4.5; lob(e, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, A.r, A.fly + i * A.step, A.fuse, dmg); }
      sfx('leap', e, 1.2); shake(2); return;
    }
    case 'ring': fireRing(e, A.n, A.speed, dmg, A.par); addLightFx(e.x, e.y, 4, '255,120,60', .8, .4); return;
    case 'mark': {
      for (let i = 0; i < A.n; i++) {
        const a = rand(0, TAU), r = i === 0 ? 0 : rand(1.6, 4);
        addHazard(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, A.r, A.delay + i * .06, dmg, 'curse');
      }
      sfx('curse', e); return;
    }
    case 'blink': {
      burst(e.x, e.y, 20, '#c77dff', 3, 4); addLightFx(e.x, e.y, 3, '176,92,255', .8, .4);
      let x, y, tries = 0;
      do { const a = rand(0, TAU), r = rand(6, 8); x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r; } while ((Math.abs(x) > ARENA - 1 || Math.abs(y) > ARENA - 1) && ++tries < 30);
      e.x = clamp(x, -ARENA + 1, ARENA - 1); e.y = clamp(y, -ARENA + 1, ARENA - 1); e.face = angTo(e, p);
      burst(e.x, e.y, 20, '#c77dff', 3, 4); sfx('blink', e); return;
    }
    case 'toll': {      // 오르덴: 종을 쳐 고리 여러 개를 차례로 퍼뜨림. 깨진 종(gap)은 고리마다 틈이 생기고 틈이 돌아감
      shake(5); sfx('bell', e); addLightFx(e.x, e.y, 6, '255,200,120', 1, .5);
      addFx({ k: 'ring', x: e.x, y: e.y, r0: .4, r1: 2.2, dur: .35, col: '#ffd9a0' });
      const grp = { hit: false };   // 한 번 울린 종의 고리는 한 번만 맞음 (맞은 뒤 남은 고리는 통과)
      for (let i = 0; i < A.n; i++) G.hz.push({ kind: 'wave', grp, late: i > 0, x: e.x, y: e.y, r: .6, t: -i * (A.gapT || .55), spd: A.speed, max: 15, dmg, src: e, gap: A.gap * Math.PI / 180, gapA: e.gapA + i * 1.9, wind: 0 });
      if (A.echoAt) for (let i = 0; i < A.echoAt; i++) { const a = rand(0, TAU), r = i ? rand(1.5, 3.5) : 0; addHazard(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 1.5, 1.7 + i * .35, dmg, 'echo', e); }
      return;
    }
    case 'fissure': {   // 고르반: 도끼로 땅을 찍어 앞으로 갈라져 나가는 균열 (fan: 부채꼴 갈래 수)
      shake(6); burst(e.x, e.y, 24, '#ff7a3a', 5, 6); decal(e.x, e.y, 'crack', 1.6); sfx('slam', e, 1.4);
      for (let k = 0; k < A.fan; k++) {
        const a = e.face + (A.fan > 1 ? (k / (A.fan - 1) - .5) * .9 : 0);
        for (let i = 0; i < A.n; i++) { const d = 1.3 + i * 1.15; addHazard(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, .95, .22 + i * .1, dmg, 'lava', e); }
      }
      return;
    }
    case 'cage': {      // 이셀: 플레이어를 둘러싼 저주의 고리, 한쪽만 트여 있고 가운데도 터짐 → 틈으로 빠져나가야 함
      const cx = p.x, cy = p.y, ga = Math.hypot(cx, cy) > 2 ? Math.atan2(-cy, -cx) + rand(-.7, .7) : rand(0, TAU);   // 틈은 대체로 투기장 가운데 쪽
      const g0 = Math.round(((ga % TAU) + TAU) % TAU / TAU * A.n - (A.gap - 1) / 2 + A.n) % A.n;
      for (let i = 0; i < A.n; i++) {
        if ((i - g0 + A.n) % A.n < A.gap) continue;
        const a = i / A.n * TAU; addHazard(cx + Math.cos(a) * A.r, cy + Math.sin(a) * A.r, .8, A.delay, dmg, 'curse', e);
      }
      addHazard(cx, cy, 1.3, A.delay + .12, dmg, 'curse', e);
      addFx({ k: 'ring', x: cx, y: cy, r0: A.r + 1.2, r1: A.r, dur: .35, col: '#c77dff' }); sfx('curse', e);
      if (A.after) fireRing(e, 10, 6, dmg * .7, 1);
      return;
    }
    case 'cross': {     // 맹세를 깬 자: 대검을 박아 십자로 뻗는 불길, 이어서 X자 → 막 터진 줄로 옮겨 서야 함
      shake(5); burst(e.x, e.y, 26, '#ffb35a', 5, 6); decal(e.x, e.y, 'scorch', 1.4); sfx('slam', e, 1.4);
      for (let w = 0; w < A.waves; w++) for (let k = 0; k < 4; k++) {
        const a = e.face + k * Math.PI / 2 + (w % 2) * Math.PI / 4;
        for (let j = 0; j < 6; j++) { const d = 1.1 + j * 1.0 * A.r / 6.2; addHazard(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, .5, .45 + j * .05 + w * .62, dmg, 'lava', e).show = w * .62; }   // 다음 갈래는 앞 갈래가 터질 때 드러남
      }
      return;
    }
    case 'tail': {      // 바르쿠스: 등을 돌린 채 꼬리로 뒤쪽을 넓게 쓸어냄
      const back = { x: e.x, y: e.y, face: e.face + Math.PI };
      addFx({ k: 'slash', x: e.x, y: e.y, a: back.face, r: A.r, arc: A.arc, dur: .26, col: '#ffe7a0', heavy: 1 });
      burst(e.x + Math.cos(back.face) * 2, e.y + Math.sin(back.face) * 2, 14, '#5a4c44', 4, 3); sfx('eswing', e, 1.6); shake(3);
      if (inArea(back, { k: 'cone', r: A.r, arc: A.arc }, p)) resolvePlayerHit(e, dmg, A.par, null);
      return;
    }
    case 'breath': {    // 바르쿠스: 화로 문을 열어 앞으로 길게 불길 (2페이즈는 불길 자리에 불이 남음)
      const c = Math.cos(e.face), sn = Math.sin(e.face);
      addFx({ k: 'flame', x: e.x, y: e.y, a: e.face, r: A.r, arc: A.arc, dur: .65 });
      addLightFx(e.x + c * A.r * .5, e.y + sn * A.r * .5, A.r * .6 + 1.5, '255,130,40', 1, .6); sfx('breath', e); shake(4);
      if (inArea(e, { k: 'cone', r: A.r, arc: A.arc }, p)) resolvePlayerHit(e, dmg, 0, null);
      if (A.burn) for (let i = 0; i < 3; i++) { const dd = 2.2 + i * 1.9; addBurn(e.x + c * dd, e.y + sn * dd, .9 + i * .1, 4.5, e); }
      return;
    }
    case 'burrow': {    // 바르쿠스: 땅속으로 파고듦 → 'under' 상태에서 쫓아옴
      releaseTok(e); e.st = 'under'; e.t = 0; e.under = true; e.surf = 0; e.uA = A; e.atk = null; e.z = 0;
      burst(e.x, e.y, 36, '#5a4c44', 5, 6); burst(e.x, e.y, 12, '#ff7a3a', 3, 5); decal(e.x, e.y, 'crack', 1.4); sfx('dig', e, 1.5); shake(4);
      return;
    }
    case 'vent': {      // 바르쿠스: 땅을 내리쳐 곳곳에 불기둥, 터진 자리는 한동안 불타는 바닥
      shake(5); burst(e.x, e.y, 20, '#ff7a3a', 4, 6); sfx('slam', e, 1.3); sfx('hzw_lava', e, 1.4);
      for (let i = 0; i < A.n; i++) {
        let x, y, tries = 0;
        if (i === 0) { const b = rand(0, TAU), r = rand(0, 1); x = p.x + Math.cos(b) * r; y = p.y + Math.sin(b) * r; }
        else do { x = rand(-ARENA + 1.5, ARENA - 1.5); y = rand(-ARENA + 1.5, ARENA - 1.5); } while (++tries < 20 && (Math.hypot(x - p.x, y - p.y) < 2.5 || G.hz.some(h => h.kind === 'burn' && Math.hypot(h.x - x, h.y - y) < 2)));
        addHazard(x, y, A.r, A.delay + i * .08, dmg, 'lava', e).burn = A.burn;
      }
      return;
    }
    case 'shove': {     // 맹세를 깬 자·바르쿠스: 내리쳐 충격파 → 맞으면 멀리 튕겨 나감 (추격은 바람 끝에서 이어짐)
      shake(7); burst(e.x, e.y, 30, '#ffb35a', 6, 7); burst(e.x, e.y, 16, '#a89a8c', 4, 4); decal(e.x, e.y, 'crack', 1.6);
      addFx({ k: 'ring', x: e.x, y: e.y, r0: .6, r1: A.r + .6, dur: .3, col: '#ff8a5a' }); addFx({ k: 'ring', x: e.x, y: e.y, r0: .3, r1: A.r * .7, dur: .4, col: '#ffe7a0' });
      addLightFx(e.x, e.y, 5, '255,140,70', 1, .4); sfx('slam', e, 1.6); sfx('boom', e, .7);
      if (inArea(e, A, p) && resolvePlayerHit(e, dmg, 0, null) === 'hit') {
        const a = dist(e, p) > .1 ? angTo(e, p) : e.face; p.kx = Math.cos(a) * A.push; p.ky = Math.sin(a) * A.push; hitstop(.06);
        addText(p.x, p.y, '밀려남', '#ff9a6a');
      }
      if (A.burn) for (let i = 0; i < 5; i++) { const b = i / 5 * TAU + rand(-.3, .3); addBurn(e.x + Math.cos(b) * 2.1, e.y + Math.sin(b) * 2.1, .85, 4, e); }   // 바르쿠스 2페이즈: 둘레에 불이 남음
      return;
    }
    case 'ward': {      // 맹세를 깬 자 2페이즈: 불멸의 맹세 — 잠시 무적, 그동안 빨라짐
      e.ward = A.dur; e.wardSpd = e.spdMul; e.spdMul = e.spdMul * 1.2; e.cd = 0;
      addText(e.x, e.y, '불멸의 맹세', '#ffe7a0', true); addFx({ k: 'ring', x: e.x, y: e.y, r0: .6, r1: 3.4, dur: .4, col: '#ffe7a0' }); addLightFx(e.x, e.y, 5, '255,220,140', 1, .5);
      sfx('bell', e); shake(4); return;
    }
    case 'shell': {     // 바르쿠스: 껍질이 식어 굳음 → 한동안 피해 감소 (붕괴는 그대로)
      e.shell = A.dur; addText(e.x, e.y, '식은 껍질', '#d8d2c8', true); burst(e.x, e.y, 26, '#8d877f', 3, 4);
      addFx({ k: 'ring', x: e.x, y: e.y, r0: 2.4, r1: 1, dur: .4, col: '#bdb6ac' }); sfx('shell', e); shake(3);
      return;
    }
    case 'chain': {     // 카일: 사슬을 던져 맞으면 앞으로 끌어옴 (끌려가는 중 회피하면 사슬이 끊기고 카일이 휘청)
      const c = Math.cos(e.face), sn = Math.sin(e.face);
      addFx({ k: 'chain', x0: e.x, y0: e.y, x1: e.x + c * A.r, y1: e.y + sn * A.r, dur: .35 }); sfx('chain', e);
      if (inArea(e, { k: 'line', r: A.r }, p) && resolvePlayerHit(e, dmg, 0, null) === 'hit') startPull(e);
      return;
    }
    case 'spears': {    // 세라: 하늘에서 창날이 쏟아져 바닥에 꽂힘
      for (let i = 0; i < A.n; i++) { const a = rand(0, TAU), r = i === 0 ? 0 : rand(1.4, 4.2); addHazard(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, A.r, A.delay + i * .07, dmg, 'lance', e); }
      addFx({ k: 'ring', x: e.x, y: e.y, r0: .4, r1: 2, dur: .3, col: '#ffe7a0' }); sfx('cast', e); return;
    }
    case 'summon': {
      for (const t of A.sum) spawnEnemy(t, e);
      addFx({ k: 'ring', x: e.x, y: e.y, r0: .5, r1: 3, dur: .4, col: '#c77dff' }); sfx('blink', e); return;
    }
  }
  if (A.proj) { shoot(e, e.face, 12, dmg, 1, 'arrow'); sfx('arrow', e); return; }
  if (A.k === 'line') {
    // 돌진: 판정은 출발 위치 기준, 그다음 끝까지 이동
    const hit = inArea(e, A, p), x0 = e.x, y0 = e.y, L = Math.max(0, A.r - .6);
    e.x += Math.cos(e.face) * L; e.y += Math.sin(e.face) * L; keepIn(e);
    addFx({ k: 'dashline', x0, y0, x1: e.x, y1: e.y, dur: .25, col: A.par ? '#ffe7a0' : '#ff5a5a' });
    burst(e.x, e.y, 8, '#a89a8c', 3, 3); sfx('eswing', e);
    if (hit && resolvePlayerHit(e, dmg, A.par, null) === 'hit' && A.bash) { p.kx = Math.cos(e.face) * 13; p.ky = Math.sin(e.face) * 13; }   // 방패 밀치기: 크게 밀려남
    return;
  }
  if (A.lunge) { e.x += Math.cos(e.face) * A.lunge; e.y += Math.sin(e.face) * A.lunge; }
  const round = A.k === 'circle' || A.k === 'leap';
  addFx({ k: 'slash', x: e.x, y: e.y, a: e.face, r: A.r, arc: round ? 360 : A.arc, dur: .2, col: A.par ? '#ffe7a0' : '#ff5a5a', heavy: round });
  if (round) { shake(A.boom ? 4 : 5); burst(e.x, e.y, 20, A.boom ? '#ff7a3a' : '#a89a8c', 5, 4); decal(e.x, e.y, 'crack', A.r * .8); decal(e.x, e.y, 'scorch', A.r * .6); }
  if (A.boom) { addLightFx(e.x, e.y, 4, '255,120,40', 1, .45); sfx('boom', e); }
  else if (round) sfx('slam', e, A.k === 'leap' || e.T.boss ? 1.4 : 1);
  else sfx('eswing', e);
  if (inArea(e, A, p) && resolvePlayerHit(e, dmg, A.par, null) === 'hit' && A.trap) trapPlayer(e, A.trap, dmg);
  if (A.echo) { const h = addHazard(e.x, e.y, A.r, A.echo, dmg * .85, 'echo', e); h.face = e.face; h.arc = round ? 360 : A.arc; }
  if (A.after && e.st !== 'dead') { if (A.trap) { G.hz.push({ kind: 'wave', x: e.x, y: e.y, r: .6, t: 0, spd: 6.5, max: 12, dmg: 18 * (e.dmgMul || 1), src: e, gap: 0, gapA: 0, wind: 0 }); sfx('bell', e); } else fireRing(e, 10, 6.5, 18 * (e.dmgMul || 1), 1); }
  if (A.boom && e.st !== 'dead') killEnemy(e, true);
}

function updateProj(dt) {
  const p = G.p;
  for (const b of G.proj) {
    if (b.hold > 0) { holdBlade(b, dt); continue; }
    if (b.kind === 'blade') {
      if (b.home) { if (b.home.st === 'dead') b.home = null; else steer(b, b.home, 40, dt); }   // 되받아친 칼은 보스를 끝까지 쫓아감
      else if (!b.friendly && !b.checked && (p.x - b.x) * b.vx + (p.y - b.y) * b.vy > 0) steer(b, p, 1, dt);
    }
    const ox = b.ox ?? b.x, oy = b.oy ?? b.y; b.ox = b.oy = undefined;   // 이번 프레임 출발점 (갓 쏜 탄은 쏜 적의 몸 중심)
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Math.abs(b.x) > ARENA + 2 || Math.abs(b.y) > ARENA + 2) b.life = 0;
    if (b.friendly) {
      for (const e of G.en) {
        if (e.st === 'dead' || e.st === 'spawn' || untouch(e) || (b.hit && b.hit.has(e)) || dist(b, e) >= .5 + e.T.r) continue;
        dealDamage(e, b.dmg, b.brk ?? 20, { kb: b.pierce ? 1.5 : 3, mom: 0, nocrit: 1, heavy: b.kind === 'blade' });
        if (b.kind === 'blade') { b.home = null; shake(4); addFx({ k: 'ring', x: e.x, y: e.y, r0: .3, r1: 1.8, dur: .25, col: '#ffd23f' }); burst(e.x, e.y, 18, '#ffd23f', 5, 5); }
        if (b.pierce) b.hit.add(e); else { b.life = 0; break; }
      }
    } else if (!b.checked && !(b.grp && b.grp.hit) && segDist(p, ox, oy, b.x, b.y) < (b.kind === 'fire' ? .6 : b.kind === 'net' ? .75 : .55)) {   // 지나온 선분으로 판정: 빠른 탄이 한 프레임에 몸을 건너뛰지 않게
      b.checked = true;
      const r = resolvePlayerHit(b, b.dmg, b.par, b);
      if (r === 'hit' && b.trap) trapPlayer(b.src, b.trap, b.dmg * 2, 'net');
      if (r === 'hit' || r === 'counter') b.life = 0;
      if (r === 'hit' && b.grp) b.grp.hit = true;
    }
  }
  G.proj = G.proj.filter(b => b.life > 0);
}
function updateZones(dt) {
  for (const z of G.zones) {
    if (z.kind === 'vortex') { vortexTick(z, dt); continue; }
    z.t += dt; z.tick -= dt;
    if (z.tick <= 0) { z.tick = .5; for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(z, e) < z.r) dealDamage(e, z.dmg || 6, 3, { dot: 1, nocrit: 1 }); }
    if (Math.random() < (z.kind === 'trail' ? .25 : .5)) { const a = rand(0, TAU), r = rand(0, z.r); G.parts.push({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r, z: 0, vx: 0, vy: 0, vz: rand(1, 2.5), life: 0, max: .9, col: z.kind === 'trail' || Math.random() < .5 ? '#ff7a3a' : '#c77dff', size: 2.5 }); }
  }
  G.zones = G.zones.filter(z => z.t < z.dur);
}
// 바닥 위험 지대: 표식이 차오르면 터짐 (언제나 빨강 = 패링 불가)
// src: 보스가 깐 표식이면 그 보스 편(적)은 다치지 않고, 표식마다 예고음을 내지 않음
function addHazard(x, y, r, delay, dmg, kind, src) { if (kind !== 'curse' && !src) sfx('hzw_' + kind, { x, y }); const h = { x: clamp(x, -ARENA + .3, ARENA - .3), y: clamp(y, -ARENA + .3, ARENA - .3), r, t: 0, wind: delay, dmg, kind, done: false, src, show: 0 }; G.hz.push(h); return h; }
// 시한폭탄: 던진 자리(x0,y0)에서 포물선으로 날아가 떨어진 뒤 심지가 타면 터짐. big = 큰 술통 (때리면 굴러감)
function lob(e, x, y, r, fly, fuse, dmg, o = {}) {
  const h = addHazard(x, y, r, fly + fuse, dmg, 'bomb', e);
  Object.assign(h, { x0: e.x, y0: e.y, fly, big: o.big || 0, burn: o.burn || 0, cluster: o.cluster || 0, seed: rand(0, 9) });
  return h;
}
// 큰 폭탄 걷어차기: 내 공격 범위 안에 떨어진 큰 폭탄은 바라보는 쪽(가까운 적 쪽으로 살짝 보정)으로 굴러감
function kickBombs(H) {
  const p = G.p;
  for (const h of G.hz) {
    if (h.kind !== 'bomb' || !h.big || h.done || h.kicked || h.t < h.fly) continue;
    const d = dist(p, h);
    if (d > H.r + .9 || (H.arc < 360 && d > .9 && Math.abs(angDiff(p.face, angTo(p, h))) > H.arc / 2 * Math.PI / 180 + .35)) continue;
    let a = p.face; const T = G.en.filter(e => e.st !== 'dead' && e.st !== 'spawn' && !untouch(e)).sort((x, y) => dist(h, x) - dist(h, y)).find(e => Math.abs(angDiff(p.face, angTo(h, e))) < .7);
    if (T) a = angTo(h, T);
    h.kicked = true; h.vx = Math.cos(a) * 12; h.vy = Math.sin(a) * 12; h.wind = h.t + .9;
    addText(h.x, h.y, '되받아침!', '#ffd23f'); sfx('block', h, 1.2); hitstop(.05); burst(h.x, h.y, 12, '#ffd23f', 3, 4);
  }
}
function bombBlast(h) {
  const p = G.p, big = h.big;
  burst(h.x, h.y, big ? 46 : 22, '#ffb35a', big ? 8 : 5, big ? 9 : 6); burst(h.x, h.y, big ? 20 : 8, '#5a5048', 4, 4);
  decal(h.x, h.y, 'scorch', h.r * .75);
  addFx({ k: 'ring', x: h.x, y: h.y, r0: .3, r1: h.r + .3, dur: .25, col: h.kicked ? '#ffd23f' : '#ff8a5a' });
  addLightFx(h.x, h.y, h.r + 2, '255,140,60', 1, big ? .45 : .3); sfx('boom', h, big ? 1.4 : .75); shake(big ? 8 : 3);
  if (h.kicked) {   // 되받아친 폭탄: 적만 다침
    const sw = ++G.swId;
    for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && !untouch(e) && dist(h, e) < h.r + e.T.r) dealDamage(e, e.T.boss ? 120 : 80, e.T.boss ? 160 : 60, { kb: 4, heavy: 1, mom: 10, sw, hs: .1, nocrit: 1 });
    return;
  }
  if (h.burn) addBurn(h.x, h.y, h.r * .8, h.burn, h.src);
  if (inHz(h, p)) resolvePlayerHit(h, h.dmg, 0, null);
  if (h.cluster) for (let i = 0; i < h.cluster; i++) { const a = i / h.cluster * TAU + rand(-.3, .3), r = rand(2.6, 3.8); lob({ x: h.x, y: h.y }, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, 1.2, .45, .6, h.dmg * .55).src = h.src; }
}
function kickedTick(h, dt) {
  h.x += h.vx * dt; h.y += h.vy * dt; const k = Math.pow(.25, dt); h.vx *= k; h.vy *= k;
  if (Math.abs(h.x) > ARENA - .4) { h.x = clamp(h.x, -ARENA + .4, ARENA - .4); h.vx *= -.6; }
  if (Math.abs(h.y) > ARENA - .4) { h.y = clamp(h.y, -ARENA + .4, ARENA - .4); h.vy *= -.6; }
  if (G.en.some(e => e.st !== 'dead' && e.st !== 'spawn' && !untouch(e) && dist(h, e) < e.T.r + .7)) h.wind = h.t;   // 적에 닿으면 바로 터짐
  if (Math.random() < .6) G.parts.push({ x: h.x, y: h.y, z: .5, vx: 0, vy: 0, vz: rand(.5, 1.5), life: 0, max: .4, col: '#ffd23f', size: 2.5 });
}
const HZ_COL = { bomb: '#ffb35a', rain: '#ffb35a', lance: '#ffe7a0', curse: '#c77dff', lava: '#ff7a3a', shard: '#bfe0ff', echo: '#ffd9a0', wave: '#ffd9a0' };
function inHz(h, p) {
  const d = dist(h, p);
  if (!h.arc || h.arc >= 360) return d < h.r + .3;
  return d < h.r + .35 && (d < .9 || Math.abs(angDiff(h.face, angTo(h, p))) <= h.arc / 2 * Math.PI / 180 + .15);
}
// 퍼지는 고리: 고리 띠에 닿는 순간 한 번 판정 (틈이 있으면 그쪽은 안전)
function waveTick(h, dt) {
  h.t += dt; if (h.t < 0) return;
  if (!h.go) { h.go = true; if (h.late) sfx('echo', h); }
  h.r += h.spd * dt;
  const p = G.p, d = dist(h, p);
  if (h.hit || (h.grp && h.grp.hit) || p.st === 'dead' || Math.abs(d - h.r) > .45) return;
  if (h.gap && Math.abs(angDiff(h.gapA, angTo(h, p))) < h.gap / 2) return;
  h.hit = true; if (resolvePlayerHit(h, h.dmg, 0, null) === 'hit' && h.grp) h.grp.hit = true;
}
// 종에 갇힘: 잠깐 움직이지 못하고 울림 피해를 받음
function trapPlayer(e, dur, dmg, kind) {
  const p = G.p; if (p.st === 'dead') return;
  p.trap = { t: dur, x: p.x, y: p.y, tick: .35, dmg: Math.round(dmg * .2), kind };
  addText(p.x, p.y, kind === 'net' ? '그물' : '갇힘', '#ffd9a0', true); sfx(kind === 'net' ? 'chain' : 'bell', p);
}
// 오래 남는 불 장판 (바르쿠스): 서 있으면 0.5초마다 작은 화상, 구르는 중에는 안전
function addBurn(x, y, r, life, src, k = 1) {
  const L = G.hz.filter(h => h.kind === 'burn'); if (L.length >= 16) G.hz.splice(G.hz.indexOf(L[0]), 1);
  G.hz.push({ kind: 'burn', x: clamp(x, -ARENA + .3, ARENA - .3), y: clamp(y, -ARENA + .3, ARENA - .3), r, t: 0, life, dmg: Math.round(7 * k * ((src && src.dmgMul) || 1)), src, seed: rand(0, 9) });
}
function burnPlayer(dmg, src) {
  const p = G.p; p.burnCd = .5;
  if (p.hp - dmg <= 0 || (G.dev && G.dev.god) || G.tut) { hurtPlayer(dmg, src); return; }
  p.hp -= dmg; G.stats.dmgTaken += dmg; addNum(p.x, p.y, dmg, 'hurt'); p.flash = .15; G.hurtFlash = Math.max(G.hurtFlash || 0, .15); hbuzz(15); sfx('fire', p, .7);
}
function updateHazards(dt) {
  const p = G.p;
  p.burnCd = Math.max(0, (p.burnCd || 0) - dt);
  for (const h of G.hz) {
    if (h.kind === 'wave') { waveTick(h, dt); continue; }
    if (h.kind === 'burn') {
      h.t += dt;
      if (p.burnCd <= 0 && p.st !== 'dead' && p.iframe <= 0 && !(p.st === 'skill' && p.skill.k === 'stance') && h.t < h.life - .3 && dist(h, p) < h.r + .2) burnPlayer(h.dmg, h);
      continue;
    }
    h.t += dt;
    if (h.kicked && !h.done) kickedTick(h, dt);
    if (h.kind === 'bomb' && !h.landed && h.t >= h.fly) { h.landed = true; burst(h.x, h.y, 6, '#8d8392', 2, 2); if (h.big) { sfx('slam', h, .6); sfx('fuse', h); shake(2); } }
    if (h.done || h.t < h.wind) continue;
    h.done = true;
    if (h.kind === 'bomb') { bombBlast(h); continue; }
    burst(h.x, h.y, 14, HZ_COL[h.kind], 4, h.kind === 'lava' ? 8 : 5); if (h.kind !== 'echo') decal(h.x, h.y, 'scorch', h.r * .7);
    addLightFx(h.x, h.y, h.r + 1.5, h.kind === 'shard' ? '190,220,255' : h.kind === 'curse' ? '200,120,255' : h.kind === 'echo' ? '255,220,160' : '255,120,40', .9, .35); sfx(h.kind === 'echo' ? 'echo' : 'hz_' + h.kind, h); shake(2);
    if (h.kind === 'echo') addFx({ k: 'slash', x: h.x, y: h.y, a: h.face || 0, r: h.r, arc: h.arc || 360, dur: .22, col: '#ffd9a0', heavy: 1 });
    if (h.burn) addBurn(h.x, h.y, h.r * .95, h.burn, h.src);
    if (inHz(h, p)) resolvePlayerHit(h, h.dmg, 0, null);
    if (h.kind !== 'curse' && !h.src) for (const e of G.en) if (e.st !== 'dead' && e.st !== 'spawn' && dist(h, e) < h.r) dealDamage(e, 18, 8, { env: 1, dot: 1, nocrit: 1 });
  }
  G.hz = G.hz.filter(h => h.kind === 'wave' ? h.r < h.max : h.kind === 'burn' ? h.t < h.life : h.t < h.wind + .35);
}
// 막마다 다른 환경 위험
function updateEnv(dt) {
  const env = ACTS[G.act].env, p = G.p;
  if (!env || G.tut || p.st === 'dead' || !G.en.some(e => e.st !== 'dead' && e.st !== 'spawn')) return;
  if ((G.envT -= dt) > 0) return;
  const dm = ACTS[G.act].dmg;
  if (env === 'lava') {
    G.envT = rand(5.5, 8);
    for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = i === 0 ? rand(0, 1.2) : rand(2.2, 4.5); addHazard(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 1.3, 1.4 + i * .15, 16 * dm, 'lava'); }
  } else {
    G.envT = rand(7, 10); addHazard(p.x, p.y, 1.7, 1.5, 18 * dm, 'shard');
  }
}
// 서로 겹치지 않게 밀어냄
function separate() {
  const L = G.en.filter(e => e.st !== 'dead' && !untouch(e)), p = G.p;
  for (let i = 0; i < L.length; i++) {
    const a = L[i];
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, m = a.T.r + b.T.r;
      if (d < m) { const k = (m - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
    if (p.st !== 'dodge' && p.st !== 'exec' && !(p.st === 'skill' && /^(dash|leap|pierce|flurry)$/.test(p.skill.k)) && !a.z) {
      const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || .01, m = a.T.r + .35;
      if (d < m) { const k = (m - d) / d; a.x += dx * k * .8; a.y += dy * k * .8; p.x -= dx * k * .2; p.y -= dy * k * .2; }
    }
    keepIn(a); if (a.T.still) { a.x = a.hx; a.y = a.hy; }
  }
}

// ---------- 웨이브 ----------
const curWave = () => G.W;
// W: { g: 증원 묶음들, boss?, elite?, hpK?, sub? } — run.js가 지도 칸에 맞춰 만듦
function startWave(W) {
  const p = G.p;
  G.W = W; G.groups = W.g.map(g => g.slice()); G.pending = G.groups.shift(); G.spawnT = 1.4; G.cleared = false; G.envT = 5; G.reT = 14;
  G.en = []; G.proj = []; G.zones = []; G.hz = []; G.tokens = { m: 0, r: 0 }; G.endT = 0; G.chiefOn = false; G.altT = 3; G.guardT = 0;
  p.x = p.y = 0; p.kx = p.ky = 0; p.st = 'idle'; p.trap = null; p.pull = null; p.awaken = 0; p.execT = 0; p.cd = [0, 0, 0]; p.rewin = 0; p.dodges = maxDodges(); p.crit = false; p.critN = 0; p.echo = null; p.iframe = 0;
  if (W.boss) { showBanner(W.title || ETYPES[W.boss].name, W.sub); G.bossDmg0 = G.stats.dmgTaken; } else showBanner(W.title || (W.elite ? '정예' : '전투'), W.sub || encounterSub(W), W.title ? 3.2 : 1.8);
  if (W.obj === 'altar') { const a0 = rand(0, TAU); for (let i = 0; i < 3; i++) spawnEnemy('altar', null, { x: Math.cos(a0 + i * TAU / 3) * 6.5, y: Math.sin(a0 + i * TAU / 3) * 6.5 }); }
  if (W.form === 'ambush') { G.ring = { i: 0, n: G.pending.length, a: rand(0, TAU) }; G.spawnT = .9; } else G.ring = null;
  if (pk('start')) p.mom = Math.max(p.mom, MOM_BAR);
  sfx('wave');
}
// 다음 적 하나. 매복은 플레이어를 둘러싼 자리에 거의 동시에
function spawnNext() {
  const t = G.pending.shift(), Q = G.ring;
  if (Q) { const a = Q.a + Q.i++ / Q.n * TAU, p = G.p; spawnEnemy(t, null, { x: p.x + Math.cos(a) * 4.8, y: p.y + Math.sin(a) * 4.8 }); G.spawnT = .05; if (!G.pending.length) G.ring = null; }
  else { spawnEnemy(t); G.spawnT = G.W.form === 'flood' ? .12 : .3; }
}
// 특수 전투에서 적이 쓰러질 때: 불안정한 불씨 폭발, 제단·대장 처치로 끝내기
function specialKill(e) {
  const W = G.W; if (!W) return;
  if (W.mod === 'volatile') addHazard(e.x, e.y, 1.6, .9, 16 * ACTS[G.act].dmg, 'lava');
  const left = G.en.filter(o => o.T.still && o.st !== 'dead').length;
  if (e.T.still) { sfx('break', e, 1.4); shake(6); addText(e.x, e.y, left ? `제단 파괴 · ${left}개 남음` : '마지막 제단 파괴', '#d9a8ff', true); }
  if (e.T.still && left === 1) G.guardT = .7;   // 제단이 하나 남으면 그 옆에 수호자(중형 적)
  if ((e.T.still && !left) || e.chief) {
    for (const o of G.en) if (o !== e && o.st !== 'dead') killEnemy(o, true);
    G.groups = []; G.pending = []; G.hz = []; G.proj = G.proj.filter(b => b.friendly); G.slowT = .7; shake(8); sfx('exec');
    if (e.chief) addText(e.x, e.y, '대장 격파', '#ffd23f', true);
  }
}
// 화면 위에 띄우는 남은 목표 (일반 전투는 빈 문자열)
function waveGoal() {
  const W = G.W || {}; if (G.cleared) return '';
  if (W.obj === 'altar') { const n = G.en.filter(e => e.T.still && e.st !== 'dead').length; return n ? `남은 제단 ${n}` : ''; }
  return W.obj === 'hunt' && G.en.some(e => e.chief && e.st !== 'dead') ? '대장을 쓰러뜨리세요' : '';
}
function waveLeft() { return G.en.filter(e => e.st !== 'dead').length + G.pending.length + G.groups.reduce((s, g) => s + g.length, 0); }
function updateWaves(dt) {
  if (G.pending.length) { G.spawnT -= dt; if (G.spawnT <= 0) spawnNext(); return; }
  if (G.endT > 0 || G.p.st === 'dead') return;
  if (G.W.obj === 'altar') {   // 제단이 남아 있으면 계속 적을 불러냄 (한꺼번에 6마리까지)
    const L = G.en.filter(e => e.T.still && e.st !== 'dead' && e.st !== 'spawn');
    if (L.length && G.guardT > 0 && (G.guardT -= dt) <= 0) {
      const A = L[0], d = Math.hypot(A.x, A.y) || 1, x = A.x - A.x / d * 1.8, y = A.y - A.y / d * 1.8;   // 제단 앞(경기장 안쪽)
      spawnEnemy(G.act >= 2 ? 'knight' : 'brute', null, { x, y }); addText(x, y, '제단 수호자', '#d9a8ff', true); addFx({ k: 'ring', x, y, r0: .5, r1: 2.4, dur: .5, col: '#be6eff' }); shake(5);
    }
    if (L.length && (G.altT -= dt) <= 0 && G.en.filter(e => !e.T.still && e.st !== 'dead').length < 6) {
      const A = L[Math.floor(Math.random() * L.length)], P = G.W.pool; G.altT = 2.6 + (3 - L.length) * 1.4;
      spawnEnemy(P[Math.floor(Math.random() * P.length)], A); addFx({ k: 'ring', x: A.x, y: A.y, r0: .4, r1: 1.8, dur: .4, col: '#be6eff' });
    }
    if (L.length) return;
  }
  const n = G.en.filter(e => e.st !== 'dead').length, boss = G.en.some(e => e.T.boss && e.st !== 'dead');
  if (boss) G.reT -= dt;   // 보스전 증원은 시간 간격으로
  if (G.groups.length && (boss ? G.reT <= 0 && n <= 2 : n <= 2)) { G.reT = 16; G.pending = G.groups.shift(); G.spawnT = .8; addText(G.p.x, G.p.y, '증원', '#ff9a6a'); sfx('reinf'); return; }
  if (n || G.groups.length) return;
  if (!G.cleared) {
    G.cleared = true; G.nextT = 1.6; G.hz = [];
    const p = G.p, h = curWave().boss ? 1 : .12 + .1 * pk('heal'); p.hp = Math.min(p.maxHp, p.hp + p.maxHp * h);
    showBanner(curWave().boss ? '보스 격파' : '승리', curWave().boss ? '체력 모두 회복' : `체력 ${Math.round(h * 100)}% 회복`);
    if (!curWave().boss) sfx('clear');
  } else if ((G.nextT -= dt) <= 0) { G.nextT = 99; waveDone(); }
}
function applyPerk(id) {
  const p = G.p; p.perks[id] = (p.perks[id] || 0) + 1;
  if (id === 'hp') { p.maxHp += 40; p.hp = p.maxHp; }
  if (id === 'pot') p.potions += 2;
  if (id === 'dodge') p.dodges = maxDodges();
  if (id === 'last') p.lastOath = true;
  if (id === 'glass') { p.maxHp = Math.round(p.maxHp * .6); p.hp = Math.min(p.hp, p.maxHp); }
}

function step(dt) {
  G.t += dt; G.buzzed = false; G.stats.time += dt;
  if (G.stats.comboT > 0) { G.stats.comboT -= dt; if (G.stats.comboT <= 0) G.stats.combo = 0; }
  updatePlayer(dt);
  for (const e of G.en) updateEnemy(e, dt);
  G.en = G.en.filter(e => !e.remove);
  if (G.tut) tutTick(dt);
  updateProj(dt); updateZones(dt); updateHazards(dt); updateEnv(dt); separate(); updateWaves(dt);
  for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < f.dur);
  for (const n of G.nums) n.t += dt; G.nums = G.nums.filter(n => n.t < .9);
  for (const q of G.parts) { q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); q.vz -= 9 * dt; q.vx *= .96; q.vy *= .96; }
  G.parts = G.parts.filter(q => q.life < q.max);
}
