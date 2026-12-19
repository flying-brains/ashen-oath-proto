# 맹세의 두 증인 카일 & 세라: 같은 문장을 단 남매 기사
#   카일: 낮고 넓은 흑철 갑옷, 왼팔에 거대한 탑 방패, 오른손에 철퇴
#   세라: 날씬한 은백 갑옷과 흰 망토, 긴 창 (창날은 늘 정면을 향함)
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → 이 파일 순서로 exec 후 E_build('kail'); E_render('kail')
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z). 무기 wpn의 +X가 자루 방향(철퇴 머리·창날 쪽). 팔 전체 각도 θ = shR.z + elR.z + wpn.z (0 = 정면 수평, 90 = 위)
import bpy, math
from mathutils import Vector

PAL.update(
    kplate=('#3e3e48', .15), kplate_d=('#26262e', .1), kplate_l=('#5a5b68', .25), kgold=('#c89a3a', .5), kgold_d=('#8a6420', .3),
    kcloth=('#6a1a1e', 0), kcloth_d=('#3e0e12', 0), kwood=('#4a3424', 0), kiron=('#6e7280', .45),
    splate=('#c8ccd6', .5), splate_d=('#8e94a2', .35), splate_l=('#eef0f6', .55), scape=('#ece6da', 0), scape_d=('#bdb4a4', 0),
    shair=('#d8c8a8', 0), sskin=('#e8c8a8', 0), sblue=('#2e4a7a', 0))

TYPES['kail'] = dict(H=1.6, R=56, style='mace')
TYPES['sera'] = dict(H=1.75, R=56, style='lance')

def oath_crest(name, par, loc, rot, s=1.0, mat='kgold'):
    """두 사람이 함께 단 문장: 위로 솟는 불꽃 + 가로지른 두 줄 (맹세의 두 증인)"""
    e = emp(name, par, loc); e.rotation_euler = rot; BASE_ROT[name] = rot
    prism(name + 'F', e, mat, [(0, .09 * s), (.035 * s, .02 * s), (.02 * s, -.05 * s), (0, -.07 * s), (-.02 * s, -.05 * s), (-.035 * s, .02 * s)], .012, outline=False)
    for k in (-1, 1): box(name + 'B%d' % (k > 0), e, mat, .11 * s, .012 * s, .012, loc=(0, k * .022 * s - .01 * s, 0), outline=False)
    return e

def armor_limbs(P, m, md, ml, thick=1.0):
    t = thick
    for s, g in (('R', 1), ('L', -1)):
        lg, kn, ft = J['leg' + s], J['knee' + s], J['foot' + s]
        tube('thT' + s, lg, md, [(0, 0, 0), (0, -P['th'], 0)], [.07 * t, .06 * t], seg=14)
        sph('kneeT' + s, kn, ml, .05 * t, seg=12, loc=(.03, 0, 0), scale=(.8, 1, 1))
        lathe('greaveT' + s, kn, m, [(.055 * t, -.02), (.062 * t, -.05), (.06 * t, -.1), (.055 * t, -P['sh'] + .01)], seg=16)
        sph('sabT' + s, ft, m, .058 * t, seg=14, loc=(.04, -.015, 0), scale=(1.7, .7, 1.1))
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        tube('uaT' + s, sh, md, [(0, 0, 0), (0, -P['ua'], 0)], [.055 * t, .05 * t], seg=12)
        sph('elbT' + s, el, ml, .05 * t, seg=12, loc=(-.01, 0, 0))
        lathe('vambT' + s, el, m, [(.048 * t, -.02), (.055 * t, -.05), (.058 * t, -P['fa'] + .02)], seg=14)
        sph('gauntT' + s, hd, md, .05 * t, seg=12, loc=(0, -.015, 0), scale=(1, 1.1, 1))

# ---------- 카일 ----------
def M_kail():
    P = dict(th=.14, sh=.13, waist=.14, neck=.2, shY=.15, shW=.22, ua=.15, fa=.14, hipW=.11); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']
    armor_limbs(P, 'kplate', 'kplate_d', 'kplate_l', 1.45)
    # 허리: 판금 치마 + 붉은 허리천
    lathe('fauldK', hips, 'kplate_d', [(.19, .1), (.21, .05), (.23, -.04), (.22, -.07)], seg=24, scale=(.92, 1, 1.1))
    for j in range(8):
        a = (j + .5) / 8 * TAU
        box('tassK%d' % j, hips, 'kplate', .12, .13, .025, loc=(.235 * math.cos(a), -.07, .25 * math.sin(a)), rot=(math.sin(a) * .3, -a + math.pi / 2, -math.cos(a) * .3), bevel=.008)
    sheet('loinK', hips, 'kcloth', [(.02, .17, 0), (-.12, .18, .02), (-.24, .16, .03)], loc=(.22, 0, 0), rot=(0, 0, -.1))
    lathe('beltK', hips, 'kgold_d', [(.21, .07), (.22, .08), (.22, .11), (.21, .12)], seg=24, scale=(.93, 1, 1.1))
    # 몸통: 통처럼 두꺼운 흉갑, 가운데 금 문장
    sph('bellyK', hips, 'kplate_d', .2, seg=20, loc=(0, .16, 0), scale=(.9, .8, 1.1))
    sph('torsoK', chest, 'kplate', .27, seg=26, loc=(.0, .11, 0), scale=(.82, .8, 1.1))
    lathe('plackK', chest, 'kplate_l', [(.19, -.06), (.215, -.02), (.22, .03), (.2, .06)], seg=24, a0=-1.1, a1=1.1, scale=(1.02, 1, 1.15))
    oath_crest('crestK', chest, (.225, .15, 0), (0, math.pi / 2, 0), 1.1)
    lathe('gorgetK', chest, 'kplate_l', [(.1, .3), (.16, .28), (.19, .22), (.18, .18)], seg=22)
    # 어깨: 둥글고 큰 견갑 (금 테)
    for s, g in (('R', 1), ('L', -1)):
        pe = emp('pauK' + s, J['sh' + s], (0, .03, .03 * g)); pe.rotation_euler = (-.4 * g, 0, 0); BASE_ROT['pauK' + s] = (-.4 * g, 0, 0)
        lathe('pauKA' + s, pe, 'kplate', [(.0, .12), (.09, .115), (.16, .08), (.2, .01), (.2, -.05)], seg=22)
        lathe('pauKB' + s, pe, 'kplate_d', [(.19, -.03), (.215, -.08), (.215, -.12)], seg=22, a0=-2.2, a1=2.2)
        lathe('pauKRim' + s, pe, 'kgold', [(.195, -.045), (.205, -.04), (.205, -.03)], seg=22, outline=False)
    # 머리: 통투구 + 가로 틈 + 금 볏
    sph('helmK', head, 'kplate', .17, seg=22, loc=(.0, .14, 0), scale=(1, 1.05, .95))
    cyl('helmKFace', head, 'kplate_d', .15, .16, .2, seg=20, loc=(.0, .09, 0))
    box('visorK', head, 'slit', .05, .025, .2, loc=(.15, .14, 0), outline=False)
    box('visorK2', head, 'slit', .05, .09, .025, loc=(.15, .09, 0), outline=False)
    for z in (-.045, .045): sph('eyK%d' % (z > 0), head, 'eye_gold', .013, seg=8, loc=(.165, .14, z), outline=False)
    box('ridgeK', head, 'kgold', .22, .035, .025, loc=(.0, .3, 0), bevel=.008)
    for k in range(4): box('breathK%d' % k, head, 'slit', .03, .012, .03, loc=(.16, .04 - k * .018, .05), outline=False)
    # 철퇴: 오른손. +X 끝에 가시 달린 쇠머리
    mc = emp('mace', J['wpn']); BASE_ROT['mace'] = (0, 0, 0)
    cyl('haftMace', mc, 'kwood', .02, .022, .55, seg=10, loc=(.18, 0, 0), rot=(0, 0, math.pi / 2))
    for k in range(2): cyl('maceBand%d' % k, mc, 'kiron', .028, .028, .025, seg=10, loc=(.02 + k * .3, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('macePom', mc, 'kiron', .035, seg=10, loc=(-.1, 0, 0))
    sph('headMaceBall', mc, 'kiron', .1, seg=16, loc=(.5, 0, 0))
    for k in range(10):
        a = k / 10 * TAU; d = Vector((math.cos(a) * .3, math.sin(a), math.cos(a * 1.5))).normalized() if k < 8 else Vector((1, 0, 0)) if k == 8 else Vector((0, 0, 1))
        spike('headMaceSp%d' % k, mc, 'kplate_l', Vector((.5, 0, 0)) + d * .08, d, .03, .08, seg=6)
    sph('headMaceGlow', mc, 'crack', .015, seg=6, loc=(.6, 0, 0), outline=False)
    # 탑 방패: 몸 앞에 세운 채 듦. 앞면에 문장
    sh = emp('shieldK', chest, (.34, -.02, -.17)); sh.rotation_euler = (0, -.3, 0); BASE_ROT['shieldK'] = (0, -.3, 0)   # 몸 왼쪽 앞에 세워 듦 (왼팔이 뒤에서 받침)
    prism('towerK', sh, 'kplate_d', [(-.2, -.36), (.2, -.36), (.2, .3), (.12, .36), (-.12, .36), (-.2, .3)], .045, rot=(0, math.pi / 2, 0))
    prism('towerRim', sh, 'kgold_d', [(-.22, -.38), (.22, -.38), (.22, .31), (.13, .38), (-.13, .38), (-.22, .31)], .03, loc=(.0, 0, 0), rot=(0, math.pi / 2, 0))
    oath_crest('crestKS', sh, (.026, .02, 0), (0, math.pi / 2, 0), 2.2)
    for y in (-.28, .28):
        for z in (-.15, .15): sph('towerRiv%d%d' % (y > 0, z > 0), sh, 'kgold', .014, seg=6, loc=(.026, y, z), outline=False)

# ---------- 세라 ----------
def M_sera():
    P = dict(th=.18, sh=.17, waist=.15, neck=.2, shY=.13, shW=.14, ua=.15, fa=.14, hipW=.075); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']
    armor_limbs(P, 'splate', 'splate_d', 'splate_l', 1.0)
    # 허리: 짧은 판 치마 + 긴 앞천(남색에 금 문장)
    lathe('fauldS', hips, 'splate_d', [(.13, .1), (.15, .05), (.17, -.04), (.16, -.06)], seg=24, scale=(.9, 1, 1.1))
    for j in range(6):
        a = (j + .5) / 6 * TAU
        if abs(math.cos(a)) > .85: continue
        box('tassS%d' % j, hips, 'splate', .1, .12, .018, loc=(.17 * math.cos(a), -.07, .19 * math.sin(a)), rot=(math.sin(a) * .3, -a + math.pi / 2, -math.cos(a) * .3), bevel=.006)
    sheet('tabS', hips, 'sblue', [(.04, .13, 0), (-.12, .14, .02), (-.28, .13, .04), (-.36, .1, .05)], loc=(.16, 0, 0), rot=(0, 0, -.06))
    oath_crest('crestST', hips, (.175, -.1, 0), (0, math.pi / 2, 0), .8)
    # 몸통: 잘록한 흉갑 + 금 문장
    sph('bellyS', hips, 'splate_d', .14, seg=18, loc=(0, .15, 0), scale=(.85, .85, 1.05))
    sph('torsoS', chest, 'splate', .2, seg=24, loc=(.0, .11, 0), scale=(.8, .85, 1.08))
    oath_crest('crestS', chest, (.165, .14, 0), (0, math.pi / 2, 0), .9)
    lathe('gorgetS', chest, 'splate_l', [(.08, .28), (.12, .26), (.14, .21), (.13, .18)], seg=20)
    for s, g in (('R', 1), ('L', -1)):
        pe = emp('pauS' + s, J['sh' + s], (0, .03, .02 * g)); pe.rotation_euler = (-.5 * g, 0, 0); BASE_ROT['pauS' + s] = (-.5 * g, 0, 0)
        lathe('pauSA' + s, pe, 'splate', [(.0, .09), (.07, .085), (.12, .055), (.14, .0), (.14, -.03)], seg=20)
        lathe('pauSRim' + s, pe, 'kgold', [(.135, -.02), (.145, -.015), (.145, -.005)], seg=20, outline=False)
    # 흰 망토: 어깨에서 발목까지
    sheet('capeS', chest, 'scape', [(.27, .3, -.02), (.1, .36, -.05), (-.15, .42, -.08), (-.42, .48, -.1), (-.62, .5, -.1)], loc=(-.16, 0, 0), rot=(0, 0, .1))
    sheet('capeSIn', chest, 'scape_d', [(.25, .28, -.02), (.1, .33, -.05), (-.15, .39, -.08), (-.4, .44, -.1), (-.58, .46, -.1)], loc=(-.15, 0, 0), rot=(0, 0, .1))
    # 머리: 얼굴이 드러난 날개 투구 + 길게 묶은 머리
    sph('faceS', head, 'sskin', .12, seg=18, loc=(.03, .13, 0), scale=(.95, 1.05, .9))
    sph('helmS', head, 'splate', .145, seg=22, loc=(-.005, .16, 0), keep=lambda v: v.x < .06 or v.y > .07)
    box('noseS', head, 'splate_l', .03, .1, .025, loc=(.135, .13, 0), bevel=.008)
    for z in (-.04, .04): sph('eyS%d' % (z > 0), head, 'eye_ice', .012, seg=8, loc=(.135, .145, z), outline=False)
    for z in (-1, 1):
        prism('wingS%d' % (z > 0), head, 'splate_l', [(0, 0), (-.05, .14), (-.13, .2), (-.1, .08), (-.06, .0)], .015, loc=(-.02, .2, .13 * z), rot=(0, 0, 0))
    tube('tailS', head, 'shair', [(-.12, .2, 0), (-.2, .14, 0), (-.24, .02, 0), (-.25, -.12, 0)], [.04, .035, .028, .012], seg=10)
    lathe('tailTie', head, 'kgold', [(.042, .0), (.045, .01), (.042, .02)], seg=12, loc=(-.13, .195, 0), rot=(0, 0, 1.0), outline=False)
    # 창: 긴 자루, +X 끝에 잎 모양 창날 (날 면은 가로로 → 정면에서 날이 보임)
    sp = emp('lance', J['wpn']); BASE_ROT['lance'] = (0, 0, 0)
    cyl('poleLance', sp, 'kwood', .018, .018, 1.25, seg=10, loc=(.25, 0, 0), rot=(0, 0, math.pi / 2))
    for k in range(3): cyl('poleWrap%d' % k, sp, 'kgold', .022, .022, .03, seg=10, loc=(-.2 + k * .2, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('poleButt', sp, 'kgold', .028, seg=10, loc=(-.38, 0, 0))
    lathe('tipSock', sp, 'kgold', [(.024, -.04), (.03, .0), (.026, .04)], seg=12, loc=(.88, 0, 0), rot=(0, 0, -math.pi / 2), outline=False)
    prism('tipLance', sp, 'splate_l', [(.9, 0), (.96, -.05), (1.2, 0), (.96, .05)], .02, rot=(math.pi / 2, 0, 0))
    prism('tipLanceE', sp, 'eye_ice', [(.94, 0), (.98, -.025), (1.17, 0), (.98, .025)], .024, rot=(math.pi / 2, 0, 0), outline=False)
    prism('polePen', sp, 'sblue', [(.62, 0), (.84, 0), (.8, -.1), (.73, -.06), (.66, -.13)], .008, outline=False)

MODELS['kail'] = M_kail
MODELS['sera'] = M_sera

# ---------- 자세 ----------
def _base(anim, i):
    q = {}
    if anim == 'idle': q['hipsY'] = -.03 * i
    if anim == 'move': p = i / 4 * TAU; q.update(walk_legs(p)); q['hipsY'] = -.07 * abs(math.cos(p)); q['chest'] = (0, 0, -6)
    if anim == 'broken': q.update(KNEEL); q['hipsY'] = -.48
    return q

def pose_twin(style, anim, i):
    q = _base(anim, i)
    sw = math.sin(i / 4 * TAU) * 10 if anim == 'move' else 0
    w = (i + 1) / 2 if anim == 'wind' else 0
    if style == 'mace':
        # 방패는 늘 몸 앞(왼팔을 앞으로 굽힘). 철퇴는 머리 위로 들었다(θ≈160) 앞 아래로 내리침(θ≈-15)
        q.update(shL=(30, 0, 45), elL=(0, 0, 50))
        if anim == 'wind': q.update(shR=(-20 * w, 0, 30 + 125 * w), elR=(0, 0, 45 - 25 * w), wpn=(0, 0, -10 * w), chest=(0, -25 * w, 6 * w))
        elif anim == 'rec': q.update(shR=(10, 0, 60), elR=(0, 0, 5), wpn=(0, 0, -80), chest=(0, 25, -14), shL=(30, 0, 55), elL=(0, 0, 40))
        elif anim == 'broken': q.update(shR=(0, 0, 25), elR=(0, 0, 20), wpn=(0, 0, -40), shL=(15, 0, 20), elL=(0, 0, 20))
        else: q.update(shR=(-12, 0, 25 + sw), elR=(0, 0, 50), wpn=(0, 0, 10))   # 철퇴를 앞쪽 위로 비스듬히 (θ≈85)
    elif style == 'lance':
        # 창날은 늘 앞쪽. 서 있을 때 앞 위로 비스듬히(θ≈30), 준비: 뒤로 당겨 수평(θ≈-5), 찌른 뒤: 팔을 뻗어 수평
        if anim == 'wind': q.update(shR=(-25, 0, 10 + 10 * w), elR=(0, 0, 95 + 10 * w), wpn=(0, 0, -105 - 15 * w), shL=(30, 0, 60), elL=(0, 0, 40), chest=(0, -30 * w, 4)); q['hipsY'] = -.06 * w
        elif anim == 'rec': q.update(shR=(-5, 0, 85), elR=(0, 0, 5), wpn=(0, 0, -92), shL=(25, 0, 70), elL=(0, 0, 10), chest=(0, 30, -14)); q['hipsY'] = -.08
        elif anim == 'broken': q.update(shR=(0, 0, 20), elR=(0, 0, 25), wpn=(0, 0, -40), shL=(0, 0, 15), elL=(0, 0, 15))
        else: q.update(shR=(-15, 0, 35 + sw), elR=(0, 0, 45), wpn=(0, 0, -50), shL=(20, 0, 30 - sw), elL=(0, 0, 45))
    return q

_pose_style_tw = pose_style
def pose_style(style, anim, i):
    if style in ('mace', 'lance'): return pose_twin(style, anim, i)
    return _pose_style_tw(style, anim, i)

# 긴 창·큰 방패가 틀을 벗어나지 않게 렌더 틀을 넓힘
_E_build_tw = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build_tw(typ)
    if typ not in ('kail', 'sera'): return msg
    H = TYPES[typ]['H']; k = 1.25 if typ == 'sera' else 1.05
    VIEWE = dict(l=-(H * k + .35), r=H * k + .35, t=H * 1.45 + .3, b=-(H * .75 + .4))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)
