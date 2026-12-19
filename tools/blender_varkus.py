# 꺼진 화로의 짐승 바르쿠스: 식은 용암 껍질의 네발짐승. 등에 굴뚝 돌기, 갈라진 틈의 불빛, 입 대신 쇠살 화로 문
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → 이 파일 순서로 exec 후 E_build('varkus'); E_render('varkus')
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z). 관절 Z 회전 +: 앞쪽이 들림(다리는 앞으로), Y 회전: 옆으로 휨(꼬리 휩쓸기)
# 동작: idle 2, move 4, wind 2(뒷발로 일어섬), rec 1(내리찍음), broken 1, tail 2(꼬리 준비·휩쓴 뒤), breath 2(숨 들이켬·불 뿜음), dig 1(파고듦)
import bpy, math
from mathutils import Vector

PAL.update(
    vrock=('#3b3134', 0), vrock_l=('#574a4a', 0), vrock_d=('#221c1e', 0), vplate=('#4a3e40', .15), viron=('#3c3a40', .35),
    vclaw=('#6a5c56', 0), vsoot=('#121012', 0), vbelly=('#4a3a34', 0))

TYPES['varkus'] = dict(H=1.6, R=48, style='beast')
VK_ANIMS = [('idle', 2), ('move', 4), ('wind', 2), ('rec', 1), ('broken', 1), ('tail', 2), ('breath', 2), ('dig', 1)]

def _ell(c, rad, x, y, side, out=.012):
    """타원체(중심 c, 반지름 rad) 겉면 위의 점 (x, y에서 옆쪽 z)"""
    u = 1 - ((x - c[0]) / rad[0]) ** 2 - ((y - c[1]) / rad[1]) ** 2
    return (x, y, side * (rad[2] * math.sqrt(max(0, u)) + out))

def M_varkus():
    root = J['root']
    body = emp('body', root, (0, .5, 0)); chest = emp('chest', body, (.3, .04, 0))
    neck = emp('neck', chest, (.32, .04, 0)); head = emp('head', neck, (.2, .0, 0))
    t0 = emp('tail0', body, (-.5, .02, 0)); t1 = emp('tail1', t0, (-.27, -.03, 0)); t2 = emp('tail2', t1, (-.25, -.03, 0))
    for n, par, x, y, z in (('FR', chest, .06, -.12, .25), ('FL', chest, .06, -.12, -.25), ('BR', body, -.32, -.08, .26), ('BL', body, -.32, -.08, -.26)):
        lg = emp('leg' + n, par, (x, y, z)); kn = emp('knee' + n, lg, (0, -.22, 0)); emp('foot' + n, kn, (0, -.2, 0))

    # 몸통: 뒤가 큰 둥근 몸 + 앞가슴, 배는 조금 밝은 잿빛
    tc, tr = (-.1, .05), (.5, .32, .34)
    sph('torsoV', body, 'vrock', 1, seg=28, loc=(tc[0], tc[1], 0), scale=tr)
    sph('bellyV', body, 'vbelly', 1, seg=20, loc=(-.08, -.08, 0), scale=(.42, .2, .27), outline=False)
    sph('chestV', chest, 'vrock', 1, seg=26, loc=(.04, .06, 0), scale=(.34, .33, .33))
    sph('shoulderV', chest, 'vrock_l', 1, seg=20, loc=(.0, .18, 0), scale=(.3, .18, .36))
    # 등껍질: 겹친 굳은 용암 판 + 판 사이 불빛 틈
    for i, (x, y, s) in enumerate(((-.5, .26, .8), (-.32, .33, 1), (-.12, .36, 1.05), (.08, .35, 1), (.26, .32, .9))):
        sph('plateV%d' % i, body, 'vplate', 1, seg=18, loc=(x, y, 0), scale=(.17 * s, .1 * s, .3 * s), keep=lambda v: v.y > -.2)
        if i: box('seamV%d' % i, body, 'crack', .035, .05, .46 * s, loc=(x + .1, y + .02 * s, 0), rot=(0, 0, .5), outline=False)
    for i, (x, y, s) in enumerate(((.0, .3, 1), (.17, .25, .85))):
        sph('cplateV%d' % i, chest, 'vplate', 1, seg=16, loc=(x, y, 0), scale=(.15 * s, .09 * s, .28 * s), keep=lambda v: v.y > -.2)
    # 옆구리의 갈라진 틈 (지그재그 불빛)
    for side in (1, -1):
        for j, pts in enumerate(([(-.45, .1), (-.35, .0), (-.25, .08), (-.12, -.02)], [(-.05, .14), (.05, .04), (.15, .1)], [(-.3, -.12), (-.18, -.17), (-.05, -.12)])):
            for k in range(len(pts) - 1):
                (x0, y0), (x1, y1) = pts[k], pts[k + 1]; xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
                L = math.hypot(x1 - x0, y1 - y0) + .02
                box('flankV%d%d%d' % (side > 0, j, k), body, 'crack', L, .022, .02, loc=_ell((tc[0], tc[1]), tr, xm, ym, side, .006), rot=(0, 0, math.atan2(y1 - y0, x1 - x0)), outline=False)
    # 굴뚝 돌기: 등을 따라 줄지어, 뒤로 기울어짐. 안에서 불씨가 숨 쉼
    for i, (par, x, y, h, r) in enumerate(((body, -.38, .38, .2, .06), (body, -.16, .42, .27, .075), (body, .06, .41, .3, .08), (chest, .1, .34, .24, .07))):
        rt = .35 + i * .05
        cyl('chimV%d' % i, par, 'vrock_d', r * .85, r * 1.25, h, seg=12, loc=(x + math.sin(rt) * h / 2 * -1, y + math.cos(rt) * h / 2, 0), rot=(0, 0, rt))
        top = Vector((x - math.sin(rt) * h, y + math.cos(rt) * h, 0))
        lathe('chimRimV%d' % i, par, 'vrock_l', [(r * .85, -.015), (r * 1.0, -.01), (r * 1.0, .012), (r * .7, .015)], seg=12, loc=top, rot=(0, 0, rt))
        sph('chimFireV%d' % i, par, 'flame', r * .8, seg=10, loc=top + Vector((-math.sin(rt), math.cos(rt), 0)) * .004, scale=(1, .4, 1), rot=(0, 0, rt), outline=False)

    # 목: 굵고 짧음, 비늘판
    tube('neckV', neck, 'vrock', [(-.12, -.02, 0), (.05, .0, 0), (.2, .0, 0)], [.2, .18, .15], seg=16)
    for i in range(2): sph('nplateV%d' % i, neck, 'vplate', 1, seg=12, loc=(-.04 + i * .13, .14 - i * .02, 0), scale=(.11, .06, .17), keep=lambda v: v.y > -.2)
    # 머리는 한 번에 키움 (관절 목록에 넣지 않은 빈 물체로 배율만)
    hs = bpy.data.objects.new('E_headS', None); COL.objects.link(hs); hs.parent = head; hs.scale = (1.4, 1.4, 1.4); head = hs
    # 머리: 각진 돌 머리, 무거운 눈두덩, 뒤로 휜 뿔, 불씨 눈
    box('skullV', head, 'vrock', .34, .26, .3, loc=(.08, .04, 0), bevel=.06)
    sph('craniumV', head, 'vrock_l', 1, seg=18, loc=(-.04, .1, 0), scale=(.17, .15, .17))
    box('browV', head, 'vrock_d', .12, .07, .34, loc=(.2, .15, 0), rot=(0, 0, -.25), bevel=.025)
    box('crownV', head, 'vplate', .22, .06, .24, loc=(.0, .18, 0), rot=(0, 0, .15), bevel=.02)
    for z in (-.1, .1):
        sph('eyeV%d' % (z > 0), head, 'eye_or', .022, seg=8, loc=(.255, .1, z), scale=(.6, .7, 1), outline=False)
        tube('hrnV%d' % (z > 0), head, 'vclaw', [(-.02, .17, z * 1.2), (-.12, .24, z * 1.9), (-.26, .24, z * 2.3), (-.34, .16, z * 2.4)], [.05, .04, .028, .008], seg=10)
        box('cheekV%d' % (z > 0), head, 'vrock_l', .16, .12, .04, loc=(.14, -.02, z * 1.55), bevel=.015)
    # 화로 문(입): 아래 경첩, 쇠살 사이로 불빛. 열리면 안쪽 화로가 드러남
    sph('furnaceV', head, 'flame', 1, seg=14, loc=(.2, .02, 0), scale=(.05, .09, .12), outline=False)
    box('furnaceIn', head, 'vsoot', .03, .16, .25, loc=(.17, .03, 0), outline=False)
    box('grateGlowV', head, 'flame', .012, .15, .23, loc=(.245, .0, 0), outline=False)
    box('chinV', head, 'vrock_d', .16, .06, .26, loc=(.17, -.11, 0), bevel=.02)
    door = emp('door', head, (.25, -.08, 0))
    box('doorFrameV0', door, 'viron', .04, .16, .03, loc=(.02, .08, -.12), bevel=.008)
    box('doorFrameV1', door, 'viron', .04, .16, .03, loc=(.02, .08, .12), bevel=.008)
    box('doorBotV', door, 'viron', .045, .03, .27, loc=(.02, .01, 0), bevel=.008)
    for k in range(3): box('doorBarV%d' % k, door, 'viron', .035, .022, .24, loc=(.02, .05 + k * .04, 0), bevel=.006)
    box('doorTopV', door, 'viron', .045, .025, .27, loc=(.02, .165, 0), bevel=.008)
    for z in (-.08, .08): sph('rivetV%d' % (z > 0), door, 'vclaw', .012, seg=6, loc=(.045, .165, z), outline=False)

    # 꼬리: 판으로 덮인 세 마디 + 끝의 돌덩이 곤봉
    for i, (tj, r0, r1, L) in enumerate(((t0, .17, .13, .3), (t1, .13, .1, .28), (t2, .1, .07, .2))):
        tube('tlV%d' % i, tj, 'vrock', [(.04, 0, 0), (-L, -.01, 0)], [r0, r1], seg=14)
        sph('tlPlateV%d' % i, tj, 'vplate', 1, seg=12, loc=(-L * .45, r0 * .7, 0), scale=(L * .5, .06, r0 * .95), keep=lambda v: v.y > -.2)
        box('tlSeamV%d' % i, tj, 'crack', .02, .02, r0 * 1.4, loc=(-L * .05, r0 * .78, 0), outline=False)
    sph('clubV', t2, 'vrock_d', 1, seg=16, loc=(-.27, -.01, 0), scale=(.15, .12, .14))
    for k, (dy, dz) in enumerate(((1, 0), (.5, .87), (.5, -.87), (-.3, .95), (-.3, -.95))):
        spike('clubSpV%d' % k, t2, 'vclaw', (-.27, -.01 + dy * .1, dz * .12), (-.25, dy, dz), .04, .09, seg=6)
    box('clubCrkV', t2, 'crack', .14, .015, .02, loc=(-.27, .1, 0), rot=(0, 0, .2), outline=False)

    # 다리: 굵은 기둥 다리 + 팔꿈치 판 + 발톱 셋
    for n in ('FR', 'FL', 'BR', 'BL'):
        g = 1 if n[1] == 'R' else -1; back = n[0] == 'B'
        tube('thV' + n, J['leg' + n], 'vrock', [(0, .06, 0), (0, -.22, 0)], [.14 if back else .12, .095], seg=14)
        tube('shV' + n, J['knee' + n], 'vrock', [(0, 0, 0), (0, -.2, 0)], [.09, .08], seg=12)
        sph('elbV' + n, J['knee' + n], 'vplate', 1, seg=12, loc=(-.03 if back else .03, 0, g * .02), scale=(.1, .08, .1))
        box('legCrkV' + n, J['leg' + n], 'crack', .02, .12, .02, loc=(.0, -.1, g * .115), rot=(.0, 0, .2), outline=False)
        sph('pawV' + n, J['foot' + n], 'vrock_d', 1, seg=12, loc=(.03, .0, 0), scale=(.12, .06, .11))
        for k in (-1, 0, 1): spike('clawV%s%d' % (n, k + 1), J['foot' + n], 'vclaw', (.11, -.01, k * .06), (1, -.25, k * .3), .025, .07, seg=6)

MODELS['varkus'] = M_varkus

def _legs(fr, fl, br, bl, kf=(0, 0), kb=(0, 0)):
    """다리 Z 회전(+는 앞으로)과 무릎 굽힘. 앞다리 무릎은 뒤로(-), 뒷다리는 앞으로(+) 굽힘"""
    return dict(legFR=(0, 0, fr), legFL=(0, 0, fl), legBR=(0, 0, br), legBL=(0, 0, bl),
                kneeFR=(0, 0, -kf[0]), kneeFL=(0, 0, -kf[1]), kneeBR=(0, 0, kb[0]), kneeBL=(0, 0, kb[1]))

def pose_beast(anim, i):
    q = {}
    tail = lambda y0, y1, y2, z=0: dict(tail0=(0, y0, z), tail1=(0, y1, z * .6), tail2=(0, y2, z * .4))
    if anim == 'idle':
        b = i * 2
        q.update(body=(0, 0, 0), chest=(0, 0, -2 + b), neck=(0, 0, 8 - b), head=(0, 0, -6), **tail(-6, -8, -10, -8 - b), **_legs(4, 4, -4, -4, (8, 8), (8, 8)))
        q['bodyY'] = -.01 * i
    elif anim == 'move':
        p = i / 4 * TAU; s, c = math.sin(p), math.cos(p)
        q.update(body=(0, 4 * s, 2 * c), chest=(0, -4 * s, 0), neck=(0, 0, 6), head=(0, 3 * s, -4), **tail(-12 * s, -16 * s, -20 * s, -10))
        q.update(_legs(28 * s, -28 * s, -26 * s, 26 * s, (30 * max(0, -s), 30 * max(0, s)), (25 * max(0, s), 25 * max(0, -s))))
        q['bodyY'] = .02 * abs(c) - .01
    elif anim == 'wind':   # 뒷발로 몸을 일으켜 앞발을 치켜듦
        w = (i + 1) / 2
        q.update(body=(0, 0, 14 * w), chest=(0, 0, 14 * w), neck=(0, 0, 10 * w), head=(0, 0, -10 * w), door=(0, 0, -10 * w), **tail(0, 0, 0, -18 * w))
        q.update(_legs(40 + 25 * w, 30 + 25 * w, -14 * w, -14 * w, (60 * w, 70 * w), (30 * w, 30 * w)))
        q['bodyY'] = .1 * w
    elif anim == 'rec':    # 앞발로 바닥을 내리찍음
        q.update(body=(0, 0, -8), chest=(0, 0, -10), neck=(0, 0, -12), head=(0, 0, 4), door=(0, 0, -20), **tail(0, 0, 0, 14))
        q.update(_legs(40, 32, 10, 10, (12, 18), (30, 30))); q['bodyY'] = -.07
    elif anim == 'broken':  # 주저앉음: 다리가 벌어지고 머리를 떨굼, 틈의 불빛도 잦아든 모습
        q.update(body=(0, 0, -4), chest=(0, 0, -8), neck=(0, 0, -25), head=(0, 0, -10), door=(0, 0, -25), **tail(10, 15, 10, 6))
        q.update(legFR=(-30, 0, 55), legFL=(30, 0, 50), legBR=(-35, 0, -55), legBL=(35, 0, -50), kneeFR=(0, 0, -40), kneeFL=(0, 0, -40), kneeBR=(0, 0, 40), kneeBL=(0, 0, 40))
        q['bodyY'] = -.26
    elif anim == 'tail':   # 0: 몸을 비틀어 꼬리를 한쪽으로 감아올림, 1: 반대쪽으로 휩쓴 뒤
        if i == 0: q.update(body=(0, 18, 0), chest=(0, 14, 0), neck=(0, 22, 4), head=(0, 10, 0), **tail(-30, -35, -40, 12)); q.update(_legs(10, -5, 5, -10, (20, 10), (20, 20)))
        else: q.update(body=(0, -16, -2), chest=(0, -12, 0), neck=(0, -14, 0), head=(0, -6, 0), **tail(55, 40, 30, -4)); q.update(_legs(-5, 15, -15, 8, (10, 20), (25, 15)))
        q['bodyY'] = -.03
    elif anim == 'breath':  # 0: 고개를 젖혀 숨을 들이켬(문 닫힘), 1: 머리를 앞으로 내밀며 화로 문을 활짝 엶
        if i == 0: q.update(body=(0, 0, 6), chest=(0, 0, 10), neck=(0, 0, 28), head=(0, 0, -6), door=(0, 0, 0), **tail(0, 0, 0, -12)); q.update(_legs(10, 10, -8, -8, (10, 10), (20, 20))); q['bodyY'] = .02
        else: q.update(body=(0, 0, -4), chest=(0, 0, -8), neck=(0, 0, -6), head=(0, 0, -2), door=(0, 0, -78), **tail(0, 0, 0, 10)); q.update(_legs(28, 18, -14, -14, (20, 10), (25, 25))); q['bodyY'] = -.05
    elif anim == 'dig':    # 앞머리를 땅에 박고 앞발로 파헤침, 엉덩이와 꼬리는 들림
        q.update(body=(0, 0, -20), chest=(0, 0, -16), neck=(0, 0, -26), head=(0, 0, -12), door=(0, 0, -10), **tail(0, 0, 0, 28))
        q.update(_legs(-35, 25, 30, 30, (20, 60), (10, 10))); q['bodyY'] = -.1
    return q

_pose_style_vk = pose_style
def pose_style(style, anim, i):
    if style == 'beast': return pose_beast(anim, i)
    return _pose_style_vk(style, anim, i)

# 몸이 길고 굴뚝·꼬리가 있어 렌더 틀을 넓힘. 동작 목록도 바르쿠스 전용
_E_build_vk = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build_vk(typ)
    if typ != 'varkus': return msg
    H = TYPES[typ]['H']; VIEWE = dict(l=-(H * 1.3 + .3), r=H * 1.3 + .3, t=H * 1.45 + .3, b=-(H * .95 + .3))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)

_E_render_vk = E_render
def E_render(typ, start=0, end=999, folder=None):
    global ANIMS
    old = ANIMS
    if typ == 'varkus': ANIMS = VK_ANIMS
    try: return _E_render_vk(typ, start, end, folder)
    finally: ANIMS = old
