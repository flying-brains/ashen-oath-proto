# 2·3막 일반 적 두 종
#  재의 사제(priest): 빛바랜 흰 사제복, 높은 두건과 얼굴 가리개, 꼭대기에 불씨 향로가 매달린 긴 지팡이 (아군에게 보호 사슬)
#  잿껍질 갑충(beetle): 식은 재 껍질을 진 여섯 다리 벌레, 앞으로 벌어지는 큰 집게턱, 껍질 틈의 불빛. 껍질에 웅크리는 'curl' 동작이 따로 있음
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → 이 파일 순서로 exec 후 E_build('priest'); E_render('priest') …
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z)
import bpy, math
from mathutils import Vector

PAL.update(
    probe=('#d9d2c4', .1), probe_d=('#a39a8c', 0), pgold=('#d4a548', .5), pveil=('#2a2228', 0), pwood=('#4a3428', .1),
    bshell=('#3d3438', .2), bshell_l=('#5e5250', .25), bshell_d=('#241e21', 0), bleg=('#3e3436', .15), bmand=('#7a6a5e', .3))
TYPES['priest'] = dict(H=1.2, R=72, style='staff')
TYPES['beetle'] = dict(H=.9, R=72, style='beetle')
BT_ANIMS = [('idle', 2), ('move', 4), ('wind', 2), ('rec', 1), ('broken', 1), ('curl', 1)]

def M_priest():
    P = dict(th=.17, sh=.16, waist=.14, neck=.22, shY=.13, shW=.13, ua=.15, fa=.14, hipW=.07); rig_humanoid(P)
    limbs('probe', 'probe_d', P, 'probe_d', 'probe_d')
    # 긴 사제복: 발목까지, 금테 두 줄과 앞자락
    lathe('robeP', J['hips'], 'probe', [(.13, .1), (.15, .0), (.2, -.2), (.25, -.36)], seg=24)
    for y, r in ((-.33, .248), (-.27, .225)): lathe('trimP%d' % (y < -.3), J['hips'], 'pgold', [(r, y - .012), (r + .006, y), (r, y + .012)], seg=24, outline=False)
    box('stoleP', J['hips'], 'pgold', .02, .42, .07, loc=(.2, -.12, 0), rot=(0, 0, -.12), outline=False)
    box('torsoP', J['chest'], 'probe', .2, .25, .26, loc=(0, .07, 0), bevel=.05)
    box('stoleP2', J['chest'], 'pgold', .02, .24, .07, loc=(.105, .08, 0), outline=False)
    sph('mantleP', J['chest'], 'probe_d', .17, seg=18, loc=(0, .17, 0), scale=(.9, .55, 1.15))
    # 높은 두건 + 얼굴 가리개(어둠 속 불씨 눈) + 이마의 금 표식
    sph('hoodP', J['head'], 'probe', .15, seg=20, loc=(-.02, .13, 0), keep=lambda v: v.x < .06 or v.y > .08)
    cyl('mitreP', J['head'], 'probe', .04, .12, .26, loc=(-.03, .36, 0), rot=(0, 0, .12))
    box('mitreBand', J['head'], 'pgold', .03, .2, .02, loc=(.06, .36, 0), rot=(0, 0, .12), outline=False)
    sph('veilP', J['head'], 'pveil', .11, seg=16, loc=(.04, .12, 0), scale=(.85, 1, .9))
    for z in (-.035, .035): sph('eyP%d' % (z > 0), J['head'], 'eye_or', .016, seg=8, loc=(.13, .14, z), outline=False)
    prism('sigilP', J['head'], 'pgold', [(0, .03), (.025, 0), (0, -.03), (-.025, 0)], .01, loc=(.13, .23, 0), rot=(0, math.pi / 2, 0), outline=False)
    # 지팡이: 꼭대기 갈고리에 사슬로 매단 불씨 향로 (향로가 정면 쪽)
    st = emp('staff', J['wpn']); BASE_ROT['staff'] = (0, 0, 0)
    cyl('poleP', st, 'pwood', .017, .017, 1.0, loc=(.2, 0, 0), rot=(0, 0, math.pi / 2))
    tube('hookP', st, 'pgold', [(.68, 0, 0), (.76, .04, 0), (.8, 0, 0), (.78, -.04, 0)], [.016, .014, .012, .01], seg=8)
    for k in range(3): sph('chainP%d' % k, st, 'pgold', .011, seg=6, loc=(.78, -.06 - k * .03, 0), outline=False)
    lathe('censerP', st, 'pgold', [(.0, -.21), (.045, -.19), (.055, -.16), (.045, -.13), (.02, -.12)], seg=14, loc=(.78, 0, 0))
    sph('censerFire', st, 'flame', .035, seg=10, loc=(.78, -.16, 0), outline=False)
    emp('fx0', st, (.78, -.16, 0))

MODELS['priest'] = M_priest

def M_beetle():
    root = J['root']
    body = emp('body', root, (0, .34, 0)); head = emp('head', body, (.3, -.02, 0))
    mR = emp('mandR', head, (.13, -.03, .07)); mL = emp('mandL', head, (.13, -.03, -.07))
    for n, x in (('F', .17), ('M', -.02), ('B', -.2)):
        for s, g in (('R', 1), ('L', -1)):
            lg = emp('leg' + n + s, body, (x, -.06, g * .2)); kn = emp('knee' + n + s, lg, (0, .1, g * .2)); emp('foot' + n + s, kn, (0, -.36, g * .1))
    # 배와 껍질: 둥근 돔에 겹친 판, 판 사이 불빛 틈, 등줄기 돌기
    sph('bellyB', body, 'bleg', 1, seg=22, loc=(-.04, -.05, 0), scale=(.36, .13, .25))
    sph('shellB', body, 'bshell', 1, seg=28, loc=(-.04, .02, 0), scale=(.42, .26, .32), keep=lambda v: v.y > -.25)
    for i, (x, s) in enumerate(((-.3, .8), (-.14, 1), (.04, 1), (.18, .85))):
        sph('plateB%d' % i, body, 'bshell_l', 1, seg=16, loc=(x, .2 - abs(x) * .25, 0), scale=(.1 * s, .07 * s, .27 * s), keep=lambda v: v.y > -.2)
        if i: box('seamB%d' % i, body, 'crack', .02, .03, .5 * s, loc=(x + .085, .21 - abs(x) * .3, 0), rot=(0, 0, .2), outline=False)
    box('spineB', body, 'crack', .55, .02, .022, loc=(-.06, .275, 0), outline=False)
    for i, x in enumerate((-.24, -.08, .08)): spike('ridgeB%d' % i, body, 'bshell_d', (x, .26 - abs(x) * .3, 0), (-.3, 1, 0), .04, .09, seg=6)
    for s in (1, -1):
        for j, x in enumerate((-.25, -.05, .15)): box('rimB%d%d' % (s > 0, j), body, 'bshell_d', .16, .04, .04, loc=(x, -.08, s * .3), rot=(0, s * .1, 0), bevel=.012)
    # 머리: 낮고 넓은 투구 머리, 불씨 눈 넷, 앞으로 벌어지는 집게턱 (턱끝이 정면)
    sph('headB', head, 'bshell', 1, seg=18, loc=(.04, .0, 0), scale=(.13, .1, .15))
    sph('helmB', head, 'bshell_l', 1, seg=16, loc=(.03, .05, 0), scale=(.12, .06, .15), keep=lambda v: v.y > -.2)
    for k, (y, z) in enumerate(((.03, .06), (.03, -.06), (-.01, .09), (-.01, -.09))): sph('eyB%d' % k, head, 'eye_or', .018 if k < 2 else .013, seg=8, loc=(.15, y, z), outline=False)
    for m, g in ((mR, 1), (mL, -1)):
        tube('mand' + ('R' if g > 0 else 'L'), m, 'bmand', [(0, 0, 0), (.1, -.01, g * .05), (.2, -.01, g * .03), (.25, -.015, -g * .03)], [.03, .026, .018, .006], seg=10)
        spike('mandT' + ('R' if g > 0 else 'L'), m, 'bmand', (.12, -.01, g * .04), (0, 0, -g), .012, .04, seg=6)
    # 다리: 굵은 넓적다리가 옆 위로, 정강이는 바닥으로
    for n in ('F', 'M', 'B'):
        for s, g in (('R', 1), ('L', -1)):
            tube('thB' + n + s, J['leg' + n + s], 'bleg', [(0, 0, 0), (0, .1, g * .2)], [.05, .04], seg=10)
            tube('shB' + n + s, J['knee' + n + s], 'bleg', [(0, 0, 0), (0, -.2, g * .07), (0, -.36, g * .1)], [.038, .028, .01], seg=10)
            sph('kneeB' + n + s, J['knee' + n + s], 'bshell_d', .034, seg=10)
    emp('fx0', head, (.2, 0, 0))

MODELS['beetle'] = M_beetle

def pose_beetle(anim, i):
    q = {}
    legs = {}
    def L(n, swing=0, lift=0, knee=0):   # swing: 앞뒤(+앞), lift: 위로 들기, knee: 정강이 안쪽으로
        for s, g in (('R', 1), ('L', -1)):
            legs['leg' + n + s] = (g * -lift, g * swing, 0); legs['knee' + n + s] = (g * knee, 0, 0)
    if anim == 'idle':
        for n, sw in (('F', 25), ('M', 0), ('B', -25)): L(n, sw, -2 * i)
        q.update(head=(0, 0, -4 + 4 * i), mandR=(0, -8 * i, 0), mandL=(0, 8 * i, 0)); q['bodyY'] = -.01 * i
    elif anim == 'move':   # 세 다리씩 번갈아
        p = i / 4 * TAU; s = math.sin(p)
        for n, sw, ph in (('F', 25, 1), ('M', 0, -1), ('B', -25, 1)):
            for side, g in (('R', 1), ('L', -1)):
                k = s * ph * g
                legs['leg' + n + side] = (g * -18 * max(0, k), g * (sw + 22 * k), 0); legs['knee' + n + side] = (0, 0, 0)
        q.update(body=(4 * s, 0, 0), head=(0, 5 * s, 0)); q['bodyY'] = .015 * abs(s)
    elif anim == 'wind':   # 앞을 치켜들고 집게턱을 크게 벌림
        w = (i + 1) / 2
        L('F', 40, 25 * w); L('M', 5, 0); L('B', -30, -10 * w)
        q.update(body=(0, 0, 14 * w), head=(0, 0, 12 * w), mandR=(0, -45 * w, 0), mandL=(0, 45 * w, 0)); q['bodyY'] = .05 * w
    elif anim == 'rec':    # 앞으로 덤벼들며 턱을 닫음
        L('F', 50, -5); L('M', 15, 0); L('B', -45, 0)
        q.update(body=(0, 0, -10), head=(0, 0, -12), mandR=(0, 12, 0), mandL=(0, -12, 0)); q['bodyY'] = -.04
    elif anim == 'broken':  # 뒤집혀 다리를 허우적거림
        for n, sw in (('F', 30), ('M', 0), ('B', -30)): L(n, sw, 40, 30)
        q.update(body=(175, 0, 0), head=(0, 0, 15), mandR=(0, -30, 0), mandL=(0, 30, 0)); q['bodyY'] = -.04
    elif anim == 'curl':    # 다리와 머리를 껍질 밑으로 숨기고 바닥에 붙음
        for n, sw in (('F', 30), ('M', 0), ('B', -30)): L(n, sw, -10, 0)
        q.update(head=(0, 0, -30), mandR=(0, 10, 0), mandL=(0, -10, 0)); q['bodyY'] = -.2
        q['scale'] = dict(**{'leg' + n + s: .45 for n in 'FMB' for s in 'RL'}, head=.75)
    q.update(legs)
    return q

_pose_style_nm = pose_style
def pose_style(style, anim, i):
    if style == 'beetle': return pose_beetle(anim, i)
    return _pose_style_nm(style, anim, i)

# 갑충: 몸이 넓어 틀을 옆으로 넓힘. 동작 목록에 웅크림 추가
_E_build_nm = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build_nm(typ)
    if typ != 'beetle': return msg
    H = TYPES[typ]['H']; VIEWE = dict(l=-(H * 1.05 + .2), r=H * 1.05 + .2, t=H * 1.1 + .2, b=-(H * .8 + .2))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)

_E_render_nm = E_render
def E_render(typ, start=0, end=999, folder=None):
    global ANIMS
    old = ANIMS
    if typ == 'beetle': ANIMS = BT_ANIMS
    try: return _E_render_nm(typ, start, end, folder)
    finally: ANIMS = old
