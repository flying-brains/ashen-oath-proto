# 잿빛 종지기 오르덴: 등에 깨진 청동 종을 메고 쇠망치를 든 굽은 거구 수도사
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → 이 파일 순서로 exec 후 E_build('orden'); E_render('orden')
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z). 망치 자루는 wpn의 +X, 때리는 면은 휘두르는 쪽(-Y)을 향함
import bpy, math
from mathutils import Vector, Euler

PAL.update(
    orobe=('#4a4048', 0), orobe_d=('#2e282e', 0), orobe_l=('#625660', 0), orope=('#8a7350', 0), omask=('#d6c8ae', 0), ostitch=('#3a2420', 0),
    oskin=('#8a8078', 0), oskin_d=('#5e5650', 0), obronze=('#8a6434', 0), obronze_d=('#5a3e20', 0), obronze_l=('#b08a4c', 0),
    oiron=('#4a4c54', 0), oiron_l=('#6a6e78', 0), owood=('#5a3e28', 0), ovoid=('#0c0a0c', 0))

TYPES['orden'] = dict(H=2.05, R=56, style='bell')

def M_orden():
    P = dict(th=.16, sh=.15, waist=.15, neck=.2, shY=.15, shW=.2, ua=.17, fa=.16, hipW=.09); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']

    # 다리·발: 긴 법복 아래로 감싼 발
    for s in 'RL':
        tube('thOr' + s, J['leg' + s], 'orobe_d', [(0, 0, 0), (0, -P['th'], 0)], [.07, .065], seg=12)
        tube('shOr' + s, J['knee' + s], 'oskin_d', [(0, 0, 0), (0, -P['sh'], 0)], [.055, .05], seg=12)
        for k in range(3): lathe('wrap%s%d' % (s, k), J['knee' + s], 'orope', [(.056, -.04 - k * .035), (.06, -.05 - k * .035), (.056, -.06 - k * .035)], seg=12, outline=False)
        sph('ftOr' + s, J['foot' + s], 'oskin_d', .06, seg=12, loc=(.04, -.015, 0), scale=(1.6, .7, 1.1))

    # 법복: 골반에서 바닥까지 퍼지는 자락 + 찢어진 밑단
    lathe('robeOr', hips, 'orobe', [(.17, .1), (.2, -.02), (.25, -.15), (.3, -.27), (.33, -.32)], seg=28, a0=.55, a1=TAU - .55)
    lathe('robeIn', hips, 'orobe_d', [(.15, .06), (.18, -.1), (.22, -.24), (.24, -.3)], seg=24)
    for j in range(20):
        a = j / 20 * TAU
        if math.cos(a) > .85: continue
        spike('hemOr%d' % j, hips, 'orobe' if j % 2 else 'orobe_d', (.31 * math.cos(a), -.3, .31 * math.sin(a)), (math.cos(a) * .3, -1, math.sin(a) * .3), .045, .05 + .04 * ((j * 7) % 3) / 2, seg=5)
    # 밧줄 허리띠 + 늘어진 매듭 + 작은 종 두 개
    lathe('ropeOr', hips, 'orope', [(.19, .08), (.205, .095), (.205, .125), (.19, .14)], seg=24, scale=(1, 1, 1.08))
    tube('ropeTail', hips, 'orope', [(.2, .1, .08), (.23, -.02, .1), (.24, -.16, .09)], [.018, .016, .014], seg=8)
    for k, (y, z) in enumerate(((-.17, .09), (-.08, .12))):
        lathe('smallBell%d' % k, hips, 'obronze_l', [(.0, .03), (.018, .025), (.024, .0), (.032, -.025), (.0, -.02)], seg=12, loc=(.24, y, z))

    # 몸통: 굽은 등과 두툼한 어깨 (등에 혹처럼 솟은 덩어리)
    sph('bellyOr', hips, 'orobe', .2, seg=22, loc=(0, .12, 0), scale=(.9, .8, 1.1))
    sph('torsoOr', chest, 'orobe', .25, seg=26, loc=(-.02, .1, 0), scale=(.85, .8, 1.1))
    sph('humpOr', chest, 'orobe_l', .2, seg=22, loc=(-.1, .17, 0), scale=(.9, .8, 1.15))
    sheet('scapular', chest, 'orobe_l', [(.24, .2, .02), (.1, .22, .03), (-.08, .22, .04), (-.24, .2, .05)], loc=(.2, 0, 0), rot=(0, 0, -.12))
    for k in range(3): box('scapStitch%d' % k, chest, 'ostitch', .006, .03, .12, loc=(.235 - k * .004, .14 - k * .1, 0), outline=False)
    # 목 둘레를 감은 사슬
    for j in range(14):
        a = j / 14 * TAU
        sph('neckCh%d' % j, chest, 'oiron_l', .02, seg=8, loc=(.12 * math.cos(a) + .02, .24 - .03 * max(0, math.cos(a)), .14 * math.sin(a)), scale=(1.3, .6, 1) if j % 2 else (1, .6, 1.3), outline=False)

    # 종: 등에 메단 사람 키만 한 청동 종 (금 사이로 불빛) + 나무 멍에와 사슬
    bp = emp('bellP', chest, (-.33, .02, 0)); BASE_ROT['bellP'] = (0, 0, .18); bp.rotation_euler = (0, 0, .18)
    prof = [(.0, .3), (.07, .3), (.12, .28), (.15, .22), (.17, .1), (.19, -.02), (.23, -.12), (.29, -.2), (.31, -.23), (.29, -.24)]
    lathe('bellBody', bp, 'obronze', prof, seg=30)
    lathe('bellIn', bp, 'ovoid', [(.27, -.232), (.15, -.15), (.0, -.12)], seg=24, outline=False)
    for y, r in ((.18, .158), (-.05, .2), (-.17, .272)):
        lathe('bellBand%d' % int(y * 100), bp, 'obronze_l', [(r, y - .012), (r + .012, y - .006), (r + .012, y + .006), (r, y + .012)], seg=30, outline=False)
    tube('bellLoop', bp, 'obronze_d', [(0, .3, -.06), (0, .37, -.05), (0, .4, 0), (0, .37, .05), (0, .3, .06)], [.025] * 5, seg=8)
    for i, (pts) in enumerate(([(.17, .08, -.05), (.18, -.02, .0), (.2, -.1, -.04), (.25, -.2, .02)], [(.13, .2, .07), (.15, .1, .1), (.165, .02, .08)])):
        for k in range(len(pts) - 1):
            a, b = Vector(pts[k]), Vector(pts[k + 1])
            # 금은 종의 뒤(-X)쪽이 아니라 바깥면 전체에 보이도록 두 군데
            for side in (1, -1):
                m = (a + b) / 2; m.x *= side
                d = b - a; L = d.length + .02
                ob = box('bellCrack%d%d%d' % (i, k, side > 0), bp, 'crack', .012, L, .02, loc=(m.x * 1.02 + .004 * side, m.y, m.z), rot=(math.atan2(d.z, d.y), 0, 0), outline=False)
    # 멍에(어깨 위 나무 들보)와 종까지 내려가는 사슬
    box('yoke', chest, 'owood', .09, .07, .6, loc=(-.12, .3, 0), bevel=.015)
    for z in (-.27, .27): sph('yokeCap%d' % (z > 0), chest, 'oiron', .04, seg=10, loc=(-.12, .3, z), scale=(1.3, 1.1, .6))
    for s in (1, -1):
        for k in range(5):
            t = k / 4
            p0 = Vector((-.15, .28, .2 * s)); p1 = Vector((-.33, .4, .03 * s))
            q = p0.lerp(p1, t); q.y += .04 * math.sin(t * math.pi)
            sph('yokeCh%d%d' % (s > 0, k), chest, 'oiron_l', .022, seg=8, loc=q, scale=(1, 1.4, .6) if k % 2 else (.6, 1.4, 1), outline=False)

    # 팔: 굵은 소매 + 붕대 감은 잿빛 팔뚝 + 큰 손
    for s, g in (('R', 1), ('L', -1)):
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        sph('shOr' + s, sh, 'orobe_l', .1, seg=16, scale=(1, .9, 1))
        tube('uaOr' + s, sh, 'orobe', [(0, 0, 0), (0, -P['ua'], 0)], [.085, .075], seg=14)
        lathe('sleeveOr' + s, el, 'orobe', [(.075, .03), (.085, -.02), (.1, -.07)], seg=16)
        for k in range(3):
            spike('slvTatOr%s%d' % (s, k), el, 'orobe_d', (.09 * math.cos(k * 2.1), -.07, .09 * math.sin(k * 2.1)), (math.cos(k * 2.1) * .3, -1, math.sin(k * 2.1) * .3), .03, .05, seg=5)
        tube('faOr' + s, el, 'oskin', [(0, -.04, 0), (0, -P['fa'], 0)], [.055, .048], seg=12)
        for k in range(3): lathe('bandage%s%d' % (s, k), el, 'omask', [(.054, -.07 - k * .028), (.058, -.08 - k * .028), (.054, -.09 - k * .028)], seg=12, outline=False)
        sph('palmOr' + s, hd, 'oskin', .06, seg=14, loc=(0, -.02, 0), scale=(1, 1.1, 1.05))
        for f in range(4):
            z = (f - 1.5) * .026 * g
            tube('fngOr%s%d' % (s, f), hd, 'oskin_d', [(.03, -.05, z), (.06, -.07, z), (.07, -.035, z)], [.016, .014, .012], seg=6, outline=False)
        sph('thmOr' + s, hd, 'oskin_d', .022, seg=8, loc=(.05, -.01, .045 * -g))
    # 왼손: 묵주처럼 늘어진 작은 사슬과 패
    for k in range(5): sph('beadOr%d' % k, J['handL'], 'obronze_l', .016, seg=8, loc=(.02, -.08 - k * .035, .01 * math.sin(k)), outline=False)
    box('beadTab', J['handL'], 'omask', .015, .07, .05, loc=(.02, -.29, 0), bevel=.006)

    # 머리: 깊은 두건 + 입을 꿰맨 가면 + 불씨 눈
    sph('hoodOr', head, 'orobe', .19, seg=24, loc=(-.02, .12, 0), keep=lambda v: v.x < .08 or v.y > .12, scale=(1.05, 1.1, 1))
    cyl('hoodTip', head, 'orobe', .0, .1, .2, seg=12, loc=(-.12, .3, 0), rot=(0, 0, .9))
    lathe('hoodRim', head, 'orobe_l', [(.16, .0), (.175, .0), (.175, .03), (.16, .03)], seg=22, loc=(.09, .12, 0), rot=(0, 0, -math.pi / 2), scale=(1, 1, 1.1), a0=0, a1=TAU)
    sph('hoodVoid', head, 'ovoid', .15, seg=20, loc=(.03, .12, 0), scale=(.9, 1, .95), outline=False)
    mk = emp('maskP', head, (.155, .1, 0))
    sph('maskOr', mk, 'omask', .1, seg=20, keep=lambda v: v.x > -.01, scale=(.45, 1.15, .95))
    for z in (-.04, .04):
        sph('maskEye%d' % (z > 0), mk, 'ovoid', .022, seg=10, loc=(.04, .04, z), scale=(.5, .7, 1), outline=False)
        sph('eyeOr%d' % (z > 0), mk, 'eye_or', .013, seg=8, loc=(.05, .04, z), outline=False)
    box('mouthLine', mk, 'ostitch', .008, .008, .08, loc=(.044, -.05, 0), outline=False)
    for k in range(5): box('mouthSt%d' % k, mk, 'ostitch', .008, .04, .006, loc=(.043, -.05, (k - 2) * .016), outline=False)
    box('maskCrack', mk, 'crack', .006, .06, .008, loc=(.046, .08, .03), rot=(.4, 0, 0), outline=False)

    # 쇠망치: 긴 자루 + 무거운 머리 (-Y 쪽이 평평한 때리는 면, +Y 쪽은 짧은 가시)
    hm = emp('hammer', J['wpn']); BASE_ROT['hammer'] = (0, 0, 0)
    cyl('hamHaft', hm, 'owood', .024, .028, .82, seg=10, loc=(.24, 0, 0), rot=(0, 0, math.pi / 2))
    for k in range(3): cyl('hamBand%d' % k, hm, 'oiron', .032, .032, .02, seg=10, loc=(.02 + k * .26, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('hamPommel', hm, 'oiron', .04, seg=10, loc=(-.17, 0, 0))
    box('hamHead', hm, 'oiron', .16, .26, .16, loc=(.65, 0, 0), bevel=.025)
    box('hamFace', hm, 'oiron_l', .19, .03, .19, loc=(.65, -.14, 0), bevel=.01)
    box('hamFaceB', hm, 'oiron_l', .14, .03, .14, loc=(.65, .14, 0), bevel=.008)
    spike('hamSpike', hm, 'oiron_l', (.65, .15, 0), (0, 1, 0), .05, .1, seg=8)
    for z in (-.08, .08): box('hamStrap%d' % (z > 0), hm, 'obronze', .17, .27, .015, loc=(.65, 0, z), outline=False)
    box('hamRune', hm, 'crack', .1, .012, .01, loc=(.65, -.157, 0), outline=False)

MODELS['orden'] = M_orden

# 자세 (도, XYZ). 늘 등을 굽힌 채. idle·move: 망치를 오른손에 늘어뜨림. wind: 망치를 머리 위로, rec: 앞 바닥을 내리찍음
ORDEN_POSE = {
    ('wind', 0): dict(shR=(-25, 0, 140), elR=(0, 0, 35), wpn=(0, 0, -95), shL=(25, 0, 60), elL=(0, 0, 50), chest=(0, -15, -10)),
    ('wind', 1): dict(shR=(-20, 0, 175), elR=(0, 0, 25), wpn=(0, 0, -90), shL=(30, 0, 80), elL=(0, 0, 40), chest=(0, -20, 0)),
    ('rec', 0): dict(shR=(-10, 0, 75), elR=(0, 0, 5), wpn=(0, 0, -118), shL=(20, 0, 30), elL=(0, 0, 30), chest=(0, 20, -35)),
    ('broken', 0): dict(shR=(0, 0, 20), elR=(0, 0, 20), wpn=(0, 0, -95), shL=(0, 0, 10), elL=(0, 0, 10)),
}
_pose_style_or = pose_style
def pose_style(style, anim, i):
    q = _pose_style_or(style, anim, i)
    if style != 'bell': return q
    q.setdefault('chest', (0, 0, -22))
    if anim in ('idle', 'move'):
        sw = math.sin(i / 4 * TAU) * 10 if anim == 'move' else 0
        q.update(shR=(-15, 0, 12 + sw), elR=(0, 0, 25), wpn=(0, 0, -75), shL=(18, 0, 15 - sw), elL=(0, 0, 35), chest=(0, 0, -22), head=(0, 0, 12))
    elif (anim, i) in ORDEN_POSE:
        q.update(ORDEN_POSE[(anim, i)]); q.setdefault('head', (0, 0, 10))
    return q

# 큰 종과 긴 망치가 틀을 벗어나지 않게 렌더 틀을 넓힘
_E_build_or = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build_or(typ)
    if typ != 'orden': return msg
    H = TYPES[typ]['H']; VIEWE = dict(l=-(H * 1.15 + .4), r=H * 1.15 + .4, t=H * 1.75 + .4, b=-(H * .8 + .45))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)
