# 광전사 정밀 모형: blender_enemies.py의 M_brute를 대체 (관절 이름·도끼 쥐는 방식은 같음 → 같은 자세·렌더 과정 사용)
# Blender에서: exec(open(r'<blender_enemies.py>').read()); exec(open(r'<이 파일>').read()); E_build('brute')
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z). 크기는 E_build가 머리 꼭대기를 H에 맞춰 전체 배율로 조정
import bpy, bmesh, math
from mathutils import Vector, Euler

TAU = math.pi * 2
PAL.update(
    bskin=('#b06a4c', 0), bskin_d=('#7c4434', 0), bfur=('#4e3b2c', 0), bfur_l=('#6f5640', 0), bcloth=('#6a1c1c', 0), bcloth_d=('#3e1012', 0),
    bleather=('#5a3c2a', 0), bleather_d=('#38251a', 0), biron=('#6c7482', .4), biron_d=('#454b57', .3), bsteel=('#d4d8e0', .65),
    bbone=('#e6dbc2', 0), bbeard=('#2a1a14', 0), bwood=('#6e4a2c', 0))

# ---------- 도형 도우미 ----------
def tube(name, parent, mat, pts, radii, seg=12, **k):
    """점 목록을 따라가는 굵기가 변하는 관 (뿔·땋은 수염·팔다리)"""
    bm = bmesh.new(); P = [Vector(p) for p in pts]; rings = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        a = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))
        u = t.cross(a).normalized(); v = t.cross(u); r = max(radii[i], 1e-4)
        rings.append([bm.verts.new(p + (u * math.cos(j / seg * TAU) + v * math.sin(j / seg * TAU)) * r) for j in range(seg)])
    for A, B in zip(rings, rings[1:]):
        for j in range(seg): bm.faces.new((A[j], A[(j + 1) % seg], B[(j + 1) % seg], B[j]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(name, bm, parent, mat, **k)

def lathe(name, parent, mat, prof, seg=24, a0=0, a1=TAU, **k):
    """(반지름, 높이) 단면을 Y축으로 돌린 회전체. a0~a1로 일부만 (어깨갑 등)"""
    bm = bmesh.new(); full = a1 - a0 >= TAU - 1e-6; n = seg if full else seg + 1; rings = []
    for r, y in prof:
        rings.append([bm.verts.new((r * math.cos(a0 + (a1 - a0) * j / seg), y, r * math.sin(a0 + (a1 - a0) * j / seg))) for j in range(n)])
    for A, B in zip(rings, rings[1:]):
        for j in range(seg): bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
    if full:
        if prof[0][0] > 1e-4: bm.faces.new(rings[0][::-1])
        if prof[-1][0] > 1e-4: bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not full:   # 얇은 판 → 두께
        ob = _obj(name, bm, parent, mat, outline=False, **k)
        t = ob.modifiers.new('thick', 'SOLIDIFY'); t.thickness = .018; t.offset = -1
        ob.data.materials.append(outline_mat())
        s = ob.modifiers.new('outline', 'SOLIDIFY'); s.thickness = OUTLINE; s.offset = 1; s.use_flip_normals = True; s.use_rim = False; s.material_offset = 1
        return ob
    return _obj(name, bm, parent, mat, **k)

def point_rot(d, up='Y'):
    """부품의 +Y축이 방향 d를 향하게 하는 회전 (원뿔 가시·털 뭉치)"""
    return Vector(d).normalized().to_track_quat(up, 'Z').to_euler()

def spike(name, parent, mat, loc, d, r, h, seg=10, **k):
    v = Vector(d).normalized()
    return cyl(name, parent, mat, 0, r, h, seg=seg, loc=Vector(loc) + v * h / 2, rot=point_rot(v), **k)

def rivet(name, parent, loc, r=.012):
    return sph(name, parent, 'bsteel', r, seg=8, loc=loc, outline=False)

# ---------- 모형 ----------
AXE_ROT = (3.022, -.206, -.081); AXE_GRIP = .32; AXE_EXT = .22   # 오른손 기준 자루 방향 (어깨 위로 넘김), 쥐는 위치  # AXE_EXT: 자루를 늘려 날을 몸에서 띄움

def M_brute():
    P = dict(th=.17, sh=.15, waist=.15, neck=.31, shY=.19, shW=.27, ua=.19, fa=.17, hipW=.12); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']

    # 골반·허리띠·허리천
    lathe('pelvis', hips, 'bfur', [(.0, -.09), (.16, -.08), (.2, -.02), (.21, .06), (.19, .11)], seg=20, scale=(.9, 1, 1.1))
    BR_, BY = .25, .06   # 허리띠: 불룩한 배 아래를 감쌈
    lathe('belt', hips, 'bleather', [(BR_ - .02, BY - .04), (BR_, BY - .025), (BR_, BY + .04), (BR_ - .02, BY + .055)], seg=28, scale=(1, 1, 1.1))
    for j in range(8):
        a = (j + .5) / 8 * TAU
        if abs(math.cos(a)) > .92: continue   # 앞뒤 가운데는 버클·천
        box('beltPl%d' % j, hips, 'biron_d', .05, .055, .06, loc=(BR_ * math.cos(a), BY + .008, BR_ * 1.1 * math.sin(a)), rot=(0, -a, 0))
    # 해골 버클
    sph('skull', hips, 'bbone', .066, seg=16, loc=(BR_ + .02, BY + .02, 0), scale=(.7, 1, 1))
    box('skullJaw', hips, 'bbone', .035, .035, .07, loc=(BR_ + .03, BY - .03, 0))
    for z in (-.025, .025): sph('skullEye%d' % (z > 0), hips, 'char_d', .017, seg=8, loc=(BR_ + .062, BY + .03, z), outline=False)
    sph('skullNose', hips, 'char_d', .009, seg=6, loc=(BR_ + .066, BY + .0, 0), outline=False)
    sheet('clothF', hips, 'bcloth', [(.06, .2, 0), (-.06, .2, .015), (-.18, .18, .03), (-.27, .15, .05)], loc=(.2, 0, 0), rot=(0, 0, -.12))
    sheet('clothB', hips, 'bcloth_d', [(.06, .24, 0), (-.08, .24, -.015), (-.22, .22, -.03), (-.3, .2, -.05)], loc=(-.19, 0, 0), rot=(0, 0, .14))

    # 몸통: 불룩한 배 + 넓은 가슴 + 가슴 근육
    sph('belly', chest, 'bskin', .23, seg=24, loc=(.05, .04, 0), scale=(.98, .74, 1.04))
    sph('torso', chest, 'bskin', .27, seg=26, loc=(-.01, .17, 0), scale=(.86, .78, 1.13))
    for s in (1, -1):
        sph('pec%d' % (s > 0), chest, 'bskin', .12, seg=18, loc=(.16, .21, .1 * s), scale=(.55, .7, 1))
        sph('abs%d' % (s > 0), chest, 'bskin_d', .05, seg=10, loc=(.25, .04, .05 * s), scale=(.3, .5, .7), outline=False)
    # 가슴 가로지르는 끈 + 징
    box('strap', chest, 'bleather', .05, .6, .09, loc=(.252, .15, 0), rot=(-.72, 0, 0), bevel=.012)
    box('strapB', chest, 'bleather_d', .05, .6, .09, loc=(-.235, .15, 0), rot=(.72, 0, 0), bevel=.012)
    for j in range(4): rivet('stud%d' % j, chest, (.28, .03 + j * .08, -.1 + j * .07), .013)
    sph('strapRing', chest, 'biron', .04, seg=12, loc=(.282, .17, -.015), scale=(.4, 1, 1))
    # 흉터
    box('scar', chest, 'bskin_d', .01, .14, .015, loc=(.245, .2, -.05), rot=(.5, 0, 0), outline=False)

    # 털 망토: 목 둘레에서 바깥·아래로 뻗은 털 뭉치 두 줄
    for row, (y, rad, n, ln, mat) in enumerate(((.32, .24, 16, .17, 'bfur'), (.27, .29, 18, .19, 'bfur_l'))):
        for j in range(n):
            a = math.radians(38 + (360 - 76) * j / (n - 1)) + row * .08
            d = (math.cos(a), -.55, math.sin(a))
            spike('fur%d_%d' % (row, j), chest, mat, (rad * math.cos(a) * .85, y, rad * math.sin(a) * 1.05), d, .075, ln, seg=8)
    lathe('collar', chest, 'bfur', [(.12, .3), (.2, .3), (.21, .36), (.14, .4)], seg=20, scale=(.9, 1, 1.05))

    # 머리: 목 + 투구 + 얼굴 가리개 + 뿔 + 땋은 수염
    cyl('neckB', head, 'bskin_d', .1, .12, .1, loc=(0, -.02, 0))
    lathe('helm', head, 'biron_d', [(.0, .31), (.07, .3), (.13, .27), (.165, .21), (.18, .13), (.175, .06), (.16, .03)], seg=28)
    lathe('helmRim', head, 'biron', [(.16, .025), (.19, .04), (.19, .075), (.175, .085)], seg=28)
    box('helmCrest', head, 'biron', .2, .05, .035, loc=(-.02, .29, 0), rot=(0, 0, -.25), bevel=.01)
    box('visor', head, 'biron', .06, .15, .22, loc=(.15, .14, 0), bevel=.015)
    box('visorSlit', head, 'char_d', .02, .026, .17, loc=(.182, .165, 0), outline=False)
    box('nasal', head, 'biron_d', .03, .12, .035, loc=(.185, .12, 0), bevel=.008)
    for z in (-.045, .045): sph('ey%d' % (z > 0), head, 'eye_or', .02, seg=10, loc=(.19, .165, z), scale=(.5, .8, 1.2), outline=False)
    for j in range(7):
        a = (j / 6 - .5) * 2.2
        rivet('hRiv%d' % j, head, (.185 * math.cos(a), .06, .185 * math.sin(a)), .01)
    for s in (1, -1):   # 뿔: 옆으로 나와 위·앞으로 휨
        pts = [(0, .2, .15 * s), (.0, .25, .25 * s), (.03, .33, .32 * s), (.08, .43, .34 * s), (.14, .51, .3 * s), (.18, .55, .24 * s)]
        tube('horn%d' % (s > 0), head, 'bbone', pts, [.055, .05, .042, .032, .02, .004], seg=12)
        for k, (pt, rr) in enumerate(((pts[1], .053), (pts[2], .045))):
            tube('hornBand%d%d' % (s > 0, k), head, 'biron', [Vector(pt) - Vector((0, .012, .004 * s)), Vector(pt) + Vector((0, .012, .004 * s))], [rr, rr], seg=12, outline=False)
    for k, z in enumerate((-.08, 0, .08)):   # 땋은 수염 세 가닥
        ln = .2 if z == 0 else .15
        pts = [(.17, .06, z), (.2, .0, z * 1.1), (.21, -.06, z * 1.15), (.2, .06 - ln, z * 1.2)]
        tube('beard%d' % k, head, 'bbeard', pts, [.045, .04, .032, .018], seg=10)
        cyl('beardBand%d' % k, head, 'biron', .028, .028, .025, loc=(.205, -.02, z * 1.12), outline=False)
    sph('beardBase', head, 'bbeard', .1, seg=16, loc=(.14, .06, 0), scale=(.6, .55, 1.3))

    # 어깨: 오른쪽 가시 철갑, 왼쪽 가죽·뼈
    for s, g in (('R', 1), ('L', -1)):
        sh = J['sh' + s]
        sph('delt' + s, sh, 'bskin', .12, seg=18, loc=(0, -.03, 0))
    pr = emp('pauR', J['shR'], (0, .04, .03)); pr.rotation_euler = (-.42, 0, 0)
    lathe('pauRa', pr, 'biron', [(.0, .1), (.07, .095), (.13, .07), (.17, .02), (.18, -.04)], seg=22)
    lathe('pauRb', pr, 'biron_d', [(.17, -.02), (.2, -.06), (.205, -.1)], seg=22, a0=-1.9, a1=1.9)
    for j, (dx, dz) in enumerate(((-.05, -.02), (.04, .02), (-.01, .08))):
        spike('pauSp%d' % j, pr, 'bsteel', (dx, .07, dz), (dx * 2, 1, dz * 2 + .25), .028, .14)
    for j in range(5): rivet('pauRv%d' % j, pr, (.165 * math.cos(j * 1.2), .015, .165 * math.sin(j * 1.2)))
    pl = emp('pauL', J['shL'], (0, .03, -.02)); pl.rotation_euler = (.42, 0, 0)
    lathe('pauLa', pl, 'bleather', [(.0, .085), (.08, .08), (.14, .05), (.165, .0), (.17, -.05)], seg=20)
    box('pauLbone', pl, 'bbone', .16, .03, .05, loc=(.02, .085, -.02), rot=(0, .4, 0))
    for j in range(3): box('pauLstrap%d' % j, pl, 'bleather_d', .02, .03, .34, loc=(-.06 + j * .06, .0, 0), rot=(0, .3, 0), outline=False)

    # 팔: 굵은 위팔 + 이두 + 손목 보호대 + 주먹
    for s, g in (('R', 1), ('L', -1)):
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        tube('uarm' + s, sh, 'bskin', [(0, 0, 0), (0, -P['ua'] * .5, 0), (0, -P['ua'], 0)], [.09, .088, .072], seg=14)
        sph('bicep' + s, sh, 'bskin', .075, seg=14, loc=(.035, -.09, 0), scale=(.9, 1.2, .9))
        tube('farm' + s, el, 'bskin', [(0, 0, 0), (0, -P['fa'] * .55, 0), (0, -P['fa'], 0)], [.074, .078, .062], seg=14)
        lathe('bracer' + s, el, 'bleather', [(.075, -.05), (.088, -.06), (.088, -.15), (.07, -.165)], seg=16)
        for y in (-.065, -.14): lathe('brBand%s%d' % (s, y < -.1), el, 'biron', [(.088, y - .008), (.094, y), (.088, y + .008)], seg=16, outline=False)
        for j in range(3): spike('brSp%s%d' % (s, j), el, 'bsteel', (-.08, -.08 - j * .03, 0), (-1, 0, 0), .014, .045, seg=8)
        sph('fist' + s, hd, 'bskin', .066, seg=16, loc=(0, -.01, 0), scale=(1, 1.05, 1.12))
        for f in range(4):   # 말아 쥔 손가락 네 개 + 엄지
            z = (f - 1.5) * .029
            sph('fing%s%d' % (s, f), hd, 'bskin', .027, seg=10, loc=(.05, -.045, z), scale=(1.1, 1, .95))
        sph('thumb' + s, hd, 'bskin', .025, seg=10, loc=(.055, .0, .045 * -g), scale=(1.2, .9, .9))
        lathe('handWrap' + s, hd, 'bleather_d', [(.068, .0), (.074, .012), (.074, .035), (.066, .045)], seg=16, outline=False)

    # 다리: 털 바지 + 무릎 보호대 + 털 감은 장화
    for s, g in (('R', 1), ('L', -1)):
        lg, kn, ft = J['leg' + s], J['knee' + s], J['foot' + s]
        tube('thigh' + s, lg, 'bfur', [(0, 0, 0), (0, -P['th'] * .5, 0), (0, -P['th'], 0)], [.11, .1, .085], seg=14)
        sph('kneeG' + s, kn, 'biron', .06, seg=14, loc=(.05, 0, 0), scale=(.7, 1, 1))
        spike('kneeSp' + s, kn, 'bsteel', (.085, 0, 0), (1, .2, 0), .02, .06, seg=8)
        lathe('boot' + s, kn, 'bfur_l', [(.075, -.02), (.095, -.04), (.098, -.1), (.09, -P['sh'])], seg=16)
        for y in (-.06, -.11): lathe('bootStrap%s%d' % (s, y < -.08), kn, 'bleather_d', [(.097, y - .01), (.102, y), (.097, y + .01)], seg=16, outline=False)
        sph('shoe' + s, ft, 'bleather', .07, seg=16, loc=(.045, -.015, 0), scale=(1.7, .75, 1.15))
        sph('toeCap' + s, ft, 'biron_d', .045, seg=12, loc=(.13, -.012, 0), scale=(.9, .7, 1.1))

    # 양날 대도끼
    ax = emp('axe', J['wpn']); BASE_ROT['axe'] = AXE_ROT; ax.rotation_euler = AXE_ROT   # 어깨에 걸친 각도
    ax = emp('axeGrip', ax, (-AXE_GRIP, 0, 0))                                                 # 자루 가운데쯤을 쥠
    ax = emp('axeSpin', ax); BASE_ROT['axeSpin'] = (math.pi / 2, 0, 0); ax.rotation_euler = BASE_ROT['axeSpin']   # 자루 축으로 90° → 날이 정면에서 얇게
    tube('axeHaft', ax, 'bwood', [(.04, 0, 0), (.45, 0, 0), (.9 + AXE_EXT, 0, 0)], [.026, .028, .03], seg=12)
    for j, x in enumerate((.2, .27, .34, .5)): cyl('axeWrap%d' % j, ax, 'bleather_d', .033, .033, .045, loc=(x, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('axePommel', ax, 'biron', .045, seg=12, loc=(.03, 0, 0))
    spike('axeButt', ax, 'bsteel', (.0, 0, 0), (-1, 0, 0), .025, .08)
    hd = emp('axeHead', ax, (AXE_EXT, 0, 0))   # 날 부분 전체
    box('axeCore', hd, 'biron_d', .16, .09, .08, loc=(.78, 0, 0), bevel=.015)
    spike('axeTop', hd, 'bsteel', (.86, 0, 0), (1, 0, 0), .035, .16)
    for s in (1, -1):
        R0, cx = .33, .78
        arc = [(cx + R0 * math.sin(t), R0 * math.cos(t) * .95) for t in [(-1.05 + 2.1 * i / 10) for i in range(11)]]
        body = [(.7, .04)] + [(x, y) for x, y in arc] + [(.86, .04), (.78, .16)]
        body = [(.7, .04), (cx - .27, .19)] + arc[1:-1] + [(cx + .27, .19), (.86, .04)]
        prism('axeBlade%d' % (s > 0), hd, 'biron', [(x, y * s) for x, y in body] if s > 0 else [(x, -y) for x, y in body][::-1], .032, rot=(math.pi / 2, 0, 0))
        inner = [(cx + (R0 - .045) * math.sin(t), (R0 - .045) * math.cos(t) * .95) for t in [(-.95 + 1.9 * i / 10) for i in range(11)]]
        edge = arc[1:-1] + inner[::-1]
        prism('axeEdge%d' % (s > 0), hd, 'bsteel', [(x, y * s) for x, y in edge] if s > 0 else [(x, -y) for x, y in edge][::-1], .036, rot=(math.pi / 2, 0, 0), outline=False)
        for k in range(3):   # 날에 새긴 빛나는 문양
            t = (k - 1) * .45
            sph('axeRune%d%d' % (s > 0, k), hd, 'crack', .014, seg=8, loc=(cx + .17 * math.sin(t), 0, .17 * math.cos(t) * s), scale=(1, 1.6, 1), outline=False)

MODELS['brute'] = M_brute

# 자세: 서 있기·걷기는 도끼를 어깨에 걸침. 공격은 두 손으로 머리 위로 들었다가(wind) 앞 바닥을 내리찍음(rec).
# 팔 각도는 손이 자루를 쥐도록 Blender에서 풀어 낸 값 (도 단위, XYZ)
BRUTE_POSE = {
    ('wind', 0): dict(shR=(29.4, 0, 150.6), elR=(0, 0, 4.1), shL=(-54.7, 0, 128.8), elL=(0, 0, 0), wpn=(-14.0, -8.6, -45.8), chest=(0, 0, 6)),
    ('wind', 1): dict(shR=(29.1, 0, 165.3), elR=(0, 0, .9), shL=(-35.9, 0, 147.8), elL=(0, 0, .3), wpn=(-19.3, 24.5, 21.7), chest=(0, 0, 12)),
    ('rec', 0): dict(shR=(29.4, 0, 72.2), elR=(0, 0, 1.2), shL=(-56.6, 0, 69.7), elL=(0, 0, .9), wpn=(2.7, -17.8, -80.8), chest=(0, 0, -22)),
    ('broken', 0): dict(shR=(3.4, 0, 20.9), elR=(0, 0, 79.7), shL=(0, 0, 20), elL=(0, 0, 10), wpn=(3.0, -5.3, -97.0)),
}
_pose_style0 = pose_style
def pose_style(style, anim, i):
    q = _pose_style0(style, anim, i)
    if style == 'axe' and anim in ('idle', 'move'):
        sw = math.sin(i / 4 * TAU) * 4 if anim == 'move' else 0
        q.update(shR=(-15, 0, 50 + sw), elR=(0, 0, 120), wpn=(0, 0, 0))
    elif style == 'axe' and (anim, i) in BRUTE_POSE:
        q.update(BRUTE_POSE[(anim, i)])
    return q

# 도끼를 머리 위로 들거나 앞 바닥에 찍으면 기본 틀을 벗어남 → 광전사만 렌더 틀을 넓힘 (빈 곳은 bake가 잘라 냄)
_E_build0 = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build0(typ)
    if typ != 'brute': return msg
    H = TYPES[typ]['H']; VIEWE = dict(l=-(H * 1.3 + .4), r=H * 1.3 + .4, t=H * 1.95 + .4, b=-(H * .95 + .5))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)
