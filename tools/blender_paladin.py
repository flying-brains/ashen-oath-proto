# 성기사(paladin) 정밀 모형: 사용자 컨셉 시트 기준 — 은 판금 갑옷, 금 사자 어깨갑, 날개 투구, 파란 겉옷, 붉은 망토, 금 각인 대검
# Blender에서(같은 이름공간): exec(blender_enemies.py); exec(blender_brute.py); exec(이 파일); PL_build(); PL_shots()
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z), 단위 m(키 약 1.9). 관절 이름은 rig_humanoid와 같아서 나중에 같은 자세 체계로 움직일 수 있음
import bpy, bmesh, math, os
from mathutils import Vector, Euler, Matrix

PAL.update(
    psil=('#d6dbe4', .5), psil_d=('#a0a8b8', .35), pgold=('#ecb84e', .5), pgold_d=('#a8782c', .3),
    pmail=('#4e505b', .3), pblue=('#3050aa', 0), pblue_d=('#1f3478', 0), pred=('#cc3229', 0), pred_d=('#7c1b1d', 0),
    pleath=('#764629', 0), pleath_d=('#4a2b19', 0), pgrip=('#72302a', 0), pgrip_d=('#3e1612', 0), pslit=('#121016', 0),
    pblade=('#e9edf3', .65), pgem=('#5fd2ff', 0), pgold_m=('#ecb84e', .18))
PLP = dict(hipY=.98, waist=.24, neck=.36, shY=.26, shW=.2, ua=.28, fa=.25, hipW=.1, th=.44, sh=.42)   # 발목 높이 .12
PL_OUT = .0065   # 이 모형의 외곽선 두께 (키가 다른 적의 약 2배라 얇게)

# ======================= 도형 도우미 =======================
def crs(pts, n=6):
    """Catmull-Rom으로 점 사이를 n등분해 매끈하게 (2·3차원 모두)"""
    P = [Vector(p) for p in pts]
    if len(P) == 2: return [P[0].lerp(P[1], k / n) for k in range(n + 1)]
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(n):
            t = k / n; t2 = t * t; t3 = t2 * t
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-1]); return out

def _mesh(name, bm, parent, mat, th=0, mat2=None, outline=True, **k):
    """th>0: 얇은 면에 두께(양쪽으로). mat2: 두께로 생긴 반대쪽 면 재질"""
    if not th: return _obj(name, bm, parent, mat, outline=outline, **k)
    ob = _obj(name, bm, parent, mat, outline=False, **k); me = ob.data
    if mat2: me.materials.append(toon(mat2, *PAL[mat2]))
    t = ob.modifiers.new('thick', 'SOLIDIFY'); t.thickness = th; t.offset = 0
    if mat2: t.material_offset = 1
    if outline:
        me.materials.append(outline_mat())
        s = ob.modifiers.new('outline', 'SOLIDIFY'); s.thickness = OUTLINE; s.offset = 1; s.use_flip_normals = True; s.use_rim = False
        s.material_offset = len(me.materials) - 1
    return ob

def grid(name, parent, mat, f, nu, nv, cu=False, flip=False, recalc=None, **k):
    """f(u, v) → 점, u·v ∈ [0,1]. cu: u 방향으로 이어 붙임(원통)"""
    bm = bmesh.new(); NU = nu if cu else nu + 1
    V = [[bm.verts.new(Vector(f(i / nu, j / nv))) for j in range(nv + 1)] for i in range(NU)]
    for i in range(nu):
        a, b = V[i], V[(i + 1) % NU]
        for j in range(nv):
            q = (a[j], b[j], b[j + 1], a[j + 1])
            try: bm.faces.new(q[::-1] if flip else q)
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if recalc if recalc is not None else not k.get('th'): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _mesh(name, bm, parent, mat, **k)

def spt(P, a, b, off=0, sgn=1):
    """면 함수 P(a, b) 위의 점을 법선 방향으로 off 만큼 띄움"""
    p = Vector(P(a, b))
    if not off: return p
    e = 1e-3; n = (Vector(P(a + e, b)) - Vector(P(a - e, b))).cross(Vector(P(a, b + e)) - Vector(P(a, b - e)))
    return p + n.normalized() * off * sgn if n.length > 1e-12 else p

def strip(name, parent, mat, P, pts, widths, off=.003, th=.004, n=6, sgn=1, cols=2, outline=False):
    """면 위를 따라가는 띠(문양·테두리): pts는 면 좌표 (a, b), widths는 반폭.
    바탕 면의 외곽선 껍질(두께 PL_OUT) 안에 있으면 가려지므로 그보다 높이 띄움"""
    off = math.copysign(max(abs(off), PL_OUT + .0012 + th * .5), off) if off else off
    Q = crs([(a, b, w) for (a, b), w in zip(pts, widths)], n); bm = bmesh.new(); rows = []
    for i, q in enumerate(Q):
        q0, q1 = Q[max(i - 1, 0)], Q[min(i + 1, len(Q) - 1)]
        ta, tb = q1[0] - q0[0], q1[1] - q0[1]; L = math.hypot(ta, tb) or 1; na, nb = -tb / L, ta / L
        rows.append([bm.verts.new(spt(P, q[0] + na * q[2] * (c / cols * 2 - 1), q[1] + nb * q[2] * (c / cols * 2 - 1), off, sgn)) for c in range(cols + 1)])
    for A, B in zip(rows, rows[1:]):
        for c in range(cols): bm.faces.new((A[c], B[c], B[c + 1], A[c + 1]))
    return _mesh(name, bm, parent, mat, th=th, outline=outline)

def piping(name, parent, mat, P, pts, r=.006, off=0, sgn=1, n=6, taper=None):
    """면 위를 따라가는 둥근 테(금 테두리)"""
    Q = crs(pts, n); ps = [spt(P, q[0], q[1], off + r * .5, sgn) for q in Q]
    rr = [r * (taper(i / (len(ps) - 1)) if taper else 1) for i in range(len(ps))]
    return tube(name, parent, mat, ps, rr, seg=8, outline=False)

def xsec(th, y, af, ab, w, p=2.6, keel=0.0):
    """초타원 단면: 앞 깊이 af, 뒤 깊이 ab, 반폭 w, 앞 가운데 능선 keel"""
    c, s = math.cos(th), math.sin(th); e = 2 / p
    cx = math.copysign(abs(c) ** e, c); sz = math.copysign(abs(s) ** e, s)
    x = cx * (af if c > 0 else ab) + (keel * c ** 24 if c > 0 else 0)
    return Vector((x, y, sz * w))

def front_th(z, w, p=2.6):
    return math.copysign(math.asin(min(abs(z) / max(w, 1e-6), .9999) ** (p / 2)), z)

def tab(T, y):
    """(y, ...) 표를 y로 선형 보간"""
    if y <= T[0][0]: return T[0][1:]
    for A, B in zip(T, T[1:]):
        if y <= B[0]:
            t = (y - A[0]) / (B[0] - A[0]); t = t * t * (3 - 2 * t)
            return tuple(a + (b - a) * t for a, b in zip(A[1:], B[1:]))
    return T[-1][1:]

def basis(xd=None, yd=None, zd=None):
    """주어진 축 방향(둘)으로 회전 행렬 → Euler. 먼저 준 축을 정확히, 나머지는 직교화"""
    ax = [Vector(v).normalized() if v is not None else None for v in (xd, yd, zd)]
    if ax[0] is not None and ax[1] is not None:
        x = ax[0]; y = (ax[1] - x * ax[1].dot(x)).normalized(); z = x.cross(y)
    elif ax[1] is not None and ax[2] is not None:
        y = ax[1]; z = (ax[2] - y * ax[2].dot(y)).normalized(); x = y.cross(z)
    else:
        x = ax[0]; z = (ax[2] - x * ax[2].dot(x)).normalized(); y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_euler('XYZ')

def plate(name, parent, mat, pts_zy, depth, **k):
    """ZY 평면 다각형을 X로 두께 (앞을 보는 판: 버클·장식)"""
    bm = bmesh.new(); vs = [bm.verts.new((-depth / 2, y, z)) for z, y in pts_zy]; f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(depth, 0, 0), verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    k.setdefault('smooth', False); return _obj(name, bm, parent, mat, **k)

def ring(name, parent, mat, f, y0, y1, nu=40, nv=2, th=.01, **k):
    """단면 함수 f(θ, y)로 띠(허리띠·테두리 판)"""
    return grid(name, parent, mat, lambda u, v: f(u * TAU, y0 + (y1 - y0) * v), nu, nv, cu=True, th=th, **k)

# ======================= 몸통 단면 =======================
def T_W(y):   # 가슴 좌표(y) → 반폭
    h = (y + .18) / .46
    return .15 + .062 * math.sin(min(max(h / .62, 0), 1) * math.pi / 2) - .05 * max(0, (h - .8) / .2) ** 2
def T_AF(y):
    h = min(max((y + .18) / .46, 0), 1); return .118 + .058 * math.sin(h * math.pi * .92)
def T_AB(y):
    h = min(max((y + .18) / .46, 0), 1); return .112 + .036 * math.sin(h * math.pi)

def torso(th, y, grow=0.0):
    p = xsec(th, y, T_AF(y) + grow, T_AB(y) + grow, T_W(y) + grow, keel=.014 * min(1, max(0, (y + .18) / .3)))
    if math.cos(th) > 0:   # 가슴 근육 볼록
        h = (y + .18) / .46
        for sg in (1, -1): p.x += .013 * math.cos(th) * math.exp(-((p.z - .085 * sg) / .06) ** 2 - ((h - .6) / .2) ** 2)
    return p

def bp_y(th, v):   # 가슴판: 아래 가장자리는 앞이 뾰족한 V, 위는 목 둘레가 파임
    c = math.cos(th)
    yb = -.05 - .12 * max(0, c) ** 1.6; yt = .285 - .03 * max(0, c) ** 3
    return yb + (yt - yb) * v

def BPF(z, y, grow=.012):   # 가슴판 앞면 좌표 (z, y)
    return torso(front_th(z, T_W(y) + grow), y, grow)

# 엉덩이 단면 (골반 좌표)
def hip(th, y, grow=0.0):
    return xsec(th, y, .122 + grow, .13 + grow, .158 + grow - .01 * y, p=2.4)

# 투구 단면 표: (y, 앞, 뒤, 반폭)  — 머리 관절 좌표
HELM = [(.0, .118, .11, .112), (.03, .133, .124, .12), (.08, .152, .134, .126), (.125, .162, .14, .13), (.16, .158, .142, .131),
        (.2, .148, .139, .127), (.235, .128, .124, .113), (.262, .1, .1, .088), (.28, .065, .066, .058), (.292, .02, .02, .018), (.295, .0, .0, .0)]
def helm(th, y, grow=0.0):
    af, ab, w = tab(HELM, y)
    keel = .006 + .02 * math.exp(-((y - .12) / .05) ** 2)
    return xsec(th, y, af + grow, ab + grow, w + grow, p=2.3, keel=keel)
def HF(z, y, grow=.0):   # 투구 앞면 좌표 (z, y)
    return helm(front_th(z, tab(HELM, y)[2] + grow, 2.3), y, grow)

# 망토: u 오른쪽 앞 → 등 → 왼쪽 앞, v 위 → 아래 (가슴 좌표)
CW, CH = 1.15, 1.18
def cape(u, v):
    ph = math.radians(80 + 200 * u)
    a = .16 + .26 * v ** 1.1; b = .25 + .24 * v ** 1.15
    side = abs(math.sin(ph)) ** 6
    a += .06 * side * math.sin(math.pi * min(v * 1.3, 1))          # 옆은 팔 뒤로 돌아감
    fold = .05 * v ** 1.25 * math.sin(9 * ph + 1.1) + .014 * v * math.sin(21 * ph + .4)
    x = (a + fold) * math.cos(ph) - .05 * side * v; z = (b + fold * .7) * math.sin(ph)
    y = .29 - 1.14 * v - .06 * v ** 3 * math.sin(2.2 * ph + .6)
    return (x, y, z)
def CPF(a, b): return cape(a / CW, b / CH)

# ======================= 관절 =======================
def rig_pl():
    P = PLP
    hips = emp('hips', J['root'], (0, P['hipY'], 0))
    chest = emp('chest', hips, (0, P['waist'], 0))
    emp('head', chest, (0, P['neck'], 0))
    for s, g in (('R', 1), ('L', -1)):
        sh = emp('sh' + s, chest, (0, P['shY'], g * P['shW']))
        el = emp('el' + s, sh, (0, -P['ua'], 0)); emp('hand' + s, el, (0, -P['fa'], 0))
        lg = emp('leg' + s, hips, (0, 0, g * P['hipW'])); kn = emp('knee' + s, lg, (0, -P['th'], 0)); emp('foot' + s, kn, (0, -P['sh'], 0))
    emp('wpn', J['handR'], (0, -.075, -.028)); emp('wpnL', J['handL'], (0, -.075, .028))

# ======================= 부위 =======================
def PL_torso():
    ch, hp = J['chest'], J['hips']
    # 속옷(파란 누빔옷)과 사슬 갑옷 목
    ring('gambeson', ch, 'pblue', lambda t, y: torso(t, y, -.006), -.26, .25, nu=40, nv=10, th=0, recalc=True)
    lathe('mailNeck', ch, 'pmail', [(.085, .25), (.09, .3), (.078, .37), (.07, .4)], seg=20)
    # 가슴판
    grid('breast', ch, 'psil', lambda u, v: torso(u * TAU, bp_y(u * TAU, v), .012), 72, 26, cu=True, th=.012)
    sg = -1   # 가슴판·투구 면 함수의 바깥쪽 법선 부호
    TB = lambda a, b: torso(a, bp_y(a, b), .012)
    piping('bpTrimB', ch, 'pgold', TB, [(t, .0) for t in [-1.75 + .25 * k for k in range(15)]], r=.007, off=.004, sgn=sg)
    piping('bpTrimT', ch, 'pgold', TB, [(t, 1.0) for t in [-1.5 + .25 * k for k in range(13)]], r=.007, off=.002, sgn=sg)
    piping('bpTrimB2', ch, 'pgold_d', TB, [(t, .09) for t in [-1.2 + .2 * k for k in range(13)]], r=.003, off=.004, sgn=sg)
    # 가슴 금 장식(불사조 모양 불꽃): 가운데 물방울 불꽃 + 위·옆으로 퍼지는 불꽃 혀 네 쌍 + 아래로 말리는 짧은 혀
    G = dict(off=.005, th=.004, sgn=sg, outline=True)
    strip('orC', ch, 'pgold', BPF, [(0, -.07), (0, -.02), (0, .05), (0, .12), (0, .19), (0, .24)], [.002, .02, .034, .028, .014, .002], **G)
    TONG = [  # (점들, 반폭들)
        ([(.012, -.01), (.06, .0), (.11, .035), (.15, .085), (.165, .13)], [.022, .026, .022, .013, .002]),
        ([(.012, .04), (.05, .07), (.09, .12), (.12, .18), (.115, .225)], [.02, .024, .02, .011, .002]),
        ([(.01, .09), (.035, .13), (.06, .18), (.07, .235), (.055, .265)], [.017, .02, .016, .009, .002]),
        ([(.006, .14), (.02, .18), (.028, .225), (.02, .26)], [.012, .013, .008, .002]),
        ([(.012, -.025), (.05, -.04), (.08, -.075), (.075, -.105), (.058, -.11)], [.016, .016, .011, .006, .002])]
    for s in (1, -1):
        for k, (pts, ws) in enumerate(TONG):
            strip('orF%d%d' % (k, s > 0), ch, 'pgold', BPF, [(a * s, b) for a, b in pts], ws, **G)
            strip('orL%d%d' % (k, s > 0), ch, 'pgold_d', BPF, [(a * s * .96, b) for a, b in pts[:-1]], [w * .22 for w in ws[:-1]], off=.0075, th=.002, sgn=sg)
    strip('orCL', ch, 'pgold_d', BPF, [(0, -.03), (0, .08), (0, .2)], [.003, .006, .002], off=.0075, th=.002, sgn=sg)
    sph('orGem', ch, 'pgem', .014, seg=12, loc=BPF(0, .06) + Vector((.012, 0, 0)), scale=(.6, 1.3, 1), outline=False)
    # 엉덩이 속(사슬)
    sph('pelvisMail', hp, 'pmail', .17, seg=20, loc=(0, -.02, 0), scale=(.78, .62, .98))

    # 허리띠 두 줄: 가로 띠(큰 금 버클) + 비스듬한 띠(오른쪽 아래, 작은 버클)
    HB = lambda t, y: hip(t, y, .03)
    ring('belt1', hp, 'pleath', HB, .02, .085, nu=48, th=.012)
    for k in range(16):
        t = (k + .5) / 16 * TAU
        if abs(math.cos(t)) > .9: continue
        sph('bStud%d' % k, hp, 'pgold', .009, seg=8, loc=spt(HB, t, .052, .008, -1), outline=False)
    plate('buckle', hp, 'pgold', [(-.055, .1), (.055, .1), (.06, .045), (.03, .0), (0, -.025), (-.03, .0), (-.06, .045)], .022, loc=(hip(0, .05, .03).x + .012, 0, 0))
    plate('buckleIn', hp, 'pgold_d', [(-.032, .085), (.032, .085), (.034, .05), (0, .01), (-.034, .05)], .012, loc=(hip(0, .05, .03).x + .022, 0, 0), outline=False)
    sph('buckleGem', hp, 'pgold', .013, seg=10, loc=(hip(0, .05, .03).x + .03, .055, 0), scale=(.6, 1, 1), outline=False)
    def B2(t, v):   # 비스듬한 띠: 왼쪽 위 → 오른쪽 아래
        y = .02 - .045 * math.sin(t) + .045 * v
        return hip(t, y, .045)
    grid('belt2', hp, 'pleath_d', lambda u, v: B2(u * TAU, v), 48, 2, cu=True, th=.01)
    for k in range(10):
        t = (k + .5) / 10 * TAU
        sph('b2Stud%d' % k, hp, 'pgold', .007, seg=8, loc=spt(B2, t, .5, .007, -1), outline=False)
    t2 = .75; bx = spt(B2, t2, .5, .01, -1)
    box('buckle2', hp, 'pgold', .016, .05, .045, loc=bx, rot=(0, -t2, 0))

    # 허리 아래 앞판(V자, 금 테)
    def FD(u, v):
        t = (u - .5) * 2.2; y = .02 - v * (.07 + .11 * max(0, 1 - abs(u - .5) * 2) ** 1.3)
        return hip(t, y, .04 + .02 * v)
    grid('fauld', hp, 'psil', FD, 24, 8, th=.01)
    piping('fauldTrim', hp, 'pgold', FD, [(k / 12, 1.0) for k in range(13)], r=.007, off=.004, sgn=-1)
    piping('fauldTrim2', hp, 'pgold_d', FD, [(k / 12, .7) for k in range(1, 12)], r=.003, off=.004, sgn=-1)

    # 파란 겉옷: 앞 자락, 뒤 자락(긴 직사각형, 금 테·문양), 옆 치마
    def TF(z, y):   # 앞 자락 면 (z, y)
        return Vector((hip(0, .0, .05).x + .01 + .15 * min(0, y + .05) ** 2 + .02 * (z / .11) ** 2, y, z * (1 + .12 * max(0, -y))))
    def TB(z, y):
        return Vector((hip(math.pi, .0, .05).x - .01 - .08 * max(0, -y) - .02 * (z / .11) ** 2, y, z * (1 + .15 * max(0, -y))))
    for nm, F, sgn, y1 in (('tabF', TF, -1, -.41), ('tabB', TB, 1, -.45)):
        grid(nm, hp, 'pblue', lambda u, v, F=F, y1=y1: F((u - .5) * .22, .03 + (y1 - .03) * v), 10, 18, th=.008, mat2='pblue_d')
        Gd = dict(off=.006, th=.003, sgn=sgn, outline=False)
        for s in (1, -1): strip(nm + 'E%d' % (s > 0), hp, 'pgold', F, [(.098 * s, -.0), (.098 * s, y1 + .015)], [.007, .007], n=12, **Gd)
        strip(nm + 'H', hp, 'pgold', F, [(-.11, y1 + .014), (.11, y1 + .014)], [.007, .007], n=12, **Gd)
        # 아래쪽 문양: 가운데 마름모 + 양쪽 갈고리
        yb = y1 + .06
        strip(nm + 'Dm', hp, 'pgold', F, [(0, yb - .02), (.025, yb + .02), (0, yb + .07), (-.025, yb + .02), (0, yb - .02)], [.006] * 5, n=4, **Gd)
        for s in (1, -1):
            strip(nm + 'Hk%d' % (s > 0), hp, 'pgold', F, [(.012 * s, yb + .1), (.05 * s, yb + .08), (.065 * s, yb + .03), (.05 * s, yb - .01)], [.005, .006, .005, .002], **Gd)
    def SK(u, v):   # 옆 치마: 오른쪽(u 0~1 = 앞 35°~뒤 150°) — 왼쪽은 z 반전
        t = math.radians(52 + 110 * u); y = .03 - .42 * v - .03 * v * math.cos(t)
        g = .05 + .13 * v ** 1.6 + .022 * v * math.sin(u * TAU * 3.5 + .8)
        return hip(t, y, g)
    for s in (1, -1):
        grid('skirt%d' % (s > 0), hp, 'pblue', (lambda u, v: SK(u, v)) if s > 0 else (lambda u, v: (lambda p: Vector((p.x, p.y, -p.z)))(SK(u, v))),
             20, 14, th=.008, mat2='pblue_d')
        SKs = (lambda a, b: SK(a, b)) if s > 0 else (lambda a, b: (lambda p: Vector((p.x, p.y, -p.z)))(SK(a, b)))
        piping('skirtHem%d' % (s > 0), hp, 'pgold', SKs, [(k / 10, .985) for k in range(11)], r=.006, off=.006, sgn=-s)
        strip('skirtOr%d' % (s > 0), hp, 'pgold', lambda a, b, SKs=SKs: SKs(a, b), [(.05, .62), (.1, .7), (.08, .8), (.14, .88), (.2, .82)], [.004, .006, .005, .005, .002],
              off=.007, th=.003, sgn=-s)

    # 허리 옆 판(태싯): 두 겹, 금 테
    for s in (1, -1):
        for k, (y0, y1, g) in enumerate(((.035, -.075, .075), (-.055, -.165, .095))):
            def TS(u, v, y0=y0, y1=y1, g=g, s=s):
                t = math.radians(38 + 72 * u) * s; return hip(t, y0 + (y1 - y0) * v - .02 * math.sin(math.pi * u) * v, g + .03 * v)
            grid('tasset%d%d' % (k, s > 0), hp, 'psil', TS, 14, 5, th=.01)
            piping('tasTrim%d%d' % (k, s > 0), hp, 'pgold', TS, [(j / 10, .97) for j in range(11)], r=.006, off=.004, sgn=-s)
            sph('tasRiv%d%d' % (k, s > 0), hp, 'pgold', .008, seg=8, loc=spt(TS, .5, .15, .006, -s), outline=False)

def PL_gorget():
    ch = J['chest']
    for k, (y0, y1, r0, r1) in enumerate(((.2, .27, .16, .134), (.258, .315, .13, .11), (.302, .365, .108, .092))):
        grid('gorget%d' % k, ch, 'psil', lambda u, v, y0=y0, y1=y1, r0=r0, r1=r1: xsec(u * TAU, y0 + (y1 - y0) * v, r0 + (r1 - r0) * v, (r0 + (r1 - r0) * v) * .95, (r0 + (r1 - r0) * v) * 1.08, p=2.2), 32, 3, cu=True, th=.008)
        piping('gorTrim%d' % k, ch, 'pgold', lambda t, v, y0=y0, r0=r0: xsec(t, y0, r0, r0 * .95, r0 * 1.08, p=2.2), [(-1.6 + .4 * j, 0) for j in range(9)], r=.004, off=.006, sgn=1)

def feather_pts(L, w, bend, m=10):
    """곡선 잎·깃털 윤곽(XY 평면, 길이 +Y, 끝이 −X로 bend 만큼 휨)"""
    cl = [(-bend * (k / m) ** 2 * L, L * k / m) for k in range(m + 1)]
    wp = lambda t: w * (.35 + .65 * math.sin(math.pi * min(t * 1.15, 1) ** .8)) * (1 - t ** 3) * .5
    left, right = [], []
    for k, (x, y) in enumerate(cl):
        t = k / m; k0, k1 = cl[max(k - 1, 0)], cl[min(k + 1, m)]
        tx, ty = k1[0] - k0[0], k1[1] - k0[1]; ln = math.hypot(tx, ty) or 1; nx, ny = ty / ln, -tx / ln
        left.append((x + nx * wp(t) * 1.15, y + ny * wp(t) * 1.15)); right.append((x - nx * wp(t) * .85, y - ny * wp(t) * .85))
    return left + [(cl[-1][0] - bend * .02, cl[-1][1] + w * .1)] + right[::-1]

def wing_feather(name, par, mat, L, w, bend, loc, ang, depth=.007):
    return prism(name, par, mat, feather_pts(L, w, bend), depth, loc=loc, rot=(0, 0, math.radians(ang)))

def lion(name, par, s=1.0):
    """금 사자 머리(사자 좌표: +X 얼굴, +Y 위). 얼굴 세부는 외곽선 없이 덩어리로, 갈기는 겹겹이 뒤로 젖혀진 불꽃 잎"""
    G, D = 'pgold_m', 'pgold_d'; q = lambda *v: tuple(c * s for c in v); NO = dict(outline=False)
    sph(name + 'Sk', par, G, .046 * s, seg=20, loc=q(-.012, .004, 0), scale=(1, .95, .98))
    sph(name + 'Fc', par, G, .038 * s, seg=18, loc=q(.024, -.006, 0), scale=(.85, 1.05, 1.12), **NO)
    sph(name + 'Bri', par, G, .018 * s, seg=14, loc=q(.052, .01, 0), scale=(1.8, .72, .8), rot=(0, 0, -.25), **NO)   # 콧등
    sph(name + 'Ns', par, D, .015 * s, seg=12, loc=q(.078, -.006, 0), scale=(.75, .7, 1.3), **NO)
    sph(name + 'Ch', par, G, .018 * s, seg=12, loc=q(.048, -.05, 0), scale=(1.1, .7, 1), **NO)
    box(name + 'Mo', par, D, .007 * s, .005 * s, .04 * s, loc=q(.068, -.034, 0), bevel=0, **NO)
    box(name + 'Mo2', par, D, .005 * s, .02 * s, .006 * s, loc=q(.074, -.022, 0), bevel=0, **NO)
    for z in (1, -1):
        zz = 'R' if z > 0 else 'L'
        sph(name + 'Pad' + zz, par, G, .024 * s, seg=14, loc=q(.058, -.026, .021 * z), scale=(1.05, .85, 1), **NO)   # 수염 볼
        sph(name + 'Br' + zz, par, G, .019 * s, seg=12, loc=q(.05, .028, .024 * z), scale=(1.25, .5, 1.1), rot=(.35 * z, 0, 0), **NO)
        sph(name + 'Ey' + zz, par, D, .01 * s, seg=10, loc=q(.062, .013, .025 * z), scale=(.55, .65, 1.25), **NO)
        sph(name + 'Ea' + zz, par, G, .017 * s, seg=12, loc=q(-.0, .05, .038 * z), scale=(.6, 1, .8), rot=(-.4 * z, 0, 0))
        tube(name + 'Wh' + zz, par, D, [Vector(q(.07, -.03, .03 * z)), Vector(q(.068, -.034, .045 * z)), Vector(q(.06, -.04, .056 * z))], [.002 * s, .0015 * s, .0005 * s], seg=5, outline=False)
    # 갈기: (개수, 뿌리 반지름, 뿌리 x, 뒤로 젖힘, 길이, 폭, 재질)
    for rg, (n, r0, x0, back, L, w, mat) in enumerate(((12, .045, .02, .45, .05, .042, G), (14, .05, .0, .9, .072, .048, D), (11, .04, -.022, 1.7, .085, .05, G))):
        for j in range(n):
            a = (j + .5 * rg) / n * TAU; cy, cz = math.cos(a), math.sin(a)
            if rg == 0 and cy < -.7: continue
            d = Vector((-back, cy, cz)).normalized(); nrm = Vector((1, 0, 0)); nrm = (nrm - d * nrm.dot(d)).normalized()
            prism(name + 'M%d_%d' % (rg, j), par, mat, [(x * s, y * s) for x, y in feather_pts(L, w, .35 * (1 if j % 2 else -1))], .008 * s,
                  loc=q(x0, r0 * cy, r0 * cz), rot=basis(yd=d, zd=nrm))

def PL_shoulders():
    ch = J['chest']
    PR = [(0, .092), (.055, .087), (.1, .068), (.13, .035), (.143, .0), (.146, -.03)]
    def dome(u, v):
        i = v * (len(PR) - 1); k = min(max(int(i), 0), len(PR) - 2); f = i - k
        r = PR[k][0] + (PR[k + 1][0] - PR[k][0]) * f; y = PR[k][1] + (PR[k + 1][1] - PR[k][1]) * f
        t = u * TAU; return Vector((r * math.cos(t) * 1.16, y, r * math.sin(t)))
    for s in (1, -1):
        n = 'R' if s > 0 else 'L'
        pa = emp('paul' + n, ch, (-.005, .252, .238 * s)); pa.rotation_euler = (math.radians(34) * s, 0, 0); BASE_ROT['paul' + n] = tuple(pa.rotation_euler)
        grid('pDome' + n, pa, 'psil', dome, 44, 14, cu=True, th=.016)
        piping('pDomeTrim' + n, pa, 'pgold', dome, [(j / 22, 1.0) for j in range(23)], r=.009, off=.007, sgn=1)
        piping('pDomeTrim2' + n, pa, 'pgold_d', dome, [(j / 22, .84) for j in range(23)], r=.0035, off=.007, sgn=1)
        # 아래 겹판 3장: 위팔(어깨 관절)에 붙어 팔 바깥 240°를 감쌈, 아래로 갈수록 벌어짐
        sh = J['sh' + n]
        for k in range(3):
            y0 = .0 - .048 * k; rr = .088 + .011 * k
            def lame(u, v, y0=y0, rr=rr, s=s):
                a = (u - .5) * math.radians(240); t = math.radians(90) * s + a
                y = y0 - .058 * v - .012 * math.cos(a) * v; R = rr + .018 * v
                return Vector((R * math.cos(t) * 1.12, y, R * math.sin(t) + .012 * s))
            grid('pLame%d%s' % (k, n), sh, 'psil' if k != 1 else 'psil_d', lame, 34, 3, th=.01)
            piping('pLameT%d%s' % (k, n), sh, 'pgold', lame, [(j / 16, 1.0) for j in range(17)], r=.0055, off=.006, sgn=s)
            for j in (.25, .5, .75):
                sph('pRiv%d%s%d' % (k, n, j * 100), sh, 'pgold', .007, seg=8, loc=spt(lame, j, .3, .007, s), outline=False)
        # 사자 머리: 어깨갑 꼭대기 바깥쪽에 반쯤 묻힘, 바깥·앞을 봄
        li = emp('lion' + n, pa, (.018, .08, .035 * s))
        Mb = basis(xd=(.88, -.14, .45 * s), yd=(0, 1, -.15 * s)).to_matrix()
        li.rotation_euler = (Euler(tuple(pa.rotation_euler), 'XYZ').to_matrix().inverted() @ Mb).to_euler('XYZ')
        BASE_ROT['lion' + n] = tuple(li.rotation_euler); lion('lion' + n, li, 1.5)
        # 망토 고리 메달: 어깨갑 앞쪽 아래, 가슴판 위
        mp = BPF(.165 * s, .19) + Vector((.024, 0, 0))
        md = emp('medal' + n, ch, tuple(mp)); md.rotation_euler = basis(yd=(1, .2, .45 * s), xd=(0, 1, 0)); BASE_ROT['medal' + n] = tuple(md.rotation_euler)
        lathe('medal' + n + 'D', md, 'pgold', [(0, .014), (.026, .014), (.036, .01), (.043, .003), (.045, -.006), (0, -.008)], seg=28)
        for j in range(12):
            a = j / 12 * TAU
            box('medal%sP%d' % (n, j), md, 'pgold_d', .007, .006, .02, loc=(.024 * math.cos(a), .015, .024 * math.sin(a)), rot=(0, -a, 0), outline=False, bevel=0)
        sph('medal' + n + 'B', md, 'pgold', .012, seg=10, loc=(0, .017, 0), scale=(1, .7, 1), outline=False)

def PL_helmet():
    hd = J['head']; sg = -1
    grid('helm', hd, 'psil', lambda u, v: helm(u * TAU, .0 + .295 * v), 56, 30, cu=True, th=.012)
    piping('helmRim', hd, 'pgold', lambda t, v: helm(t, .005), [(-3.1 + .26 * j, 0) for j in range(25)], r=.007, off=.004, sgn=sg)
    piping('helmCrest', hd, 'psil_d', lambda a, b: helm(a, b), [(0, .2), (0, .25), (0, .285), (math.pi, .285), (math.pi, .23), (math.pi, .12)], r=.008, off=.002, sgn=sg)
    G = dict(off=.004, th=.003, sgn=sg)
    # 눈구멍(가로로 넓고 가운데가 살짝 낮음) + 숨구멍(세로 여섯 줄)
    strip('eyeSlit', hd, 'pslit', HF, [(-.118, .156), (-.06, .15), (0, .145), (.06, .15), (.118, .156)], [.012, .015, .016, .015, .012], n=6, outline=False, **G)
    for k in range(6):
        z = (k - 2.5) * .02
        strip('vent%d' % k, hd, 'pslit', HF, [(z, .112), (z, .05)], [.0055, .0055], n=4, outline=False, **G)
    # 금 테: 이마띠, 눈구멍 아래 테, 얼굴판 윤곽(뾰족한 아치)
    G1 = dict(off=.0045, th=.003, sgn=sg, outline=True)
    strip('brow', hd, 'pgold', HF, [(-.125, .178), (-.06, .176), (0, .172), (.06, .176), (.125, .178)], [.009] * 5, **G1)
    strip('slitTrim', hd, 'pgold', HF, [(-.118, .134), (-.06, .129), (0, .124), (.06, .129), (.118, .134)], [.006] * 5, **G1)
    strip('faceTrim', hd, 'pgold', HF, [(-.118, .13), (-.105, .075), (-.07, .035), (0, .012), (.07, .035), (.105, .075), (.118, .13)], [.007] * 7, **G1)
    strip('ventTrim', hd, 'pgold_d', HF, [(-.068, .118), (.068, .118)], [.004, .004], n=8, outline=False, off=.0045, th=.003, sgn=sg)
    # 이마 문장: 가운데 백합 잎 + 양쪽 말린 잎 + 옆으로 뻗는 깃
    G2 = dict(off=.0055, th=.004, sgn=sg, outline=True)
    strip('fleurC', hd, 'pgold', HF, [(0, .182), (0, .21), (0, .245), (0, .272)], [.008, .02, .014, .002], **G2)
    for s in (1, -1):
        strip('fleurS%d' % (s > 0), hd, 'pgold', HF, [(.008 * s, .186), (.035 * s, .196), (.055 * s, .22), (.046 * s, .243), (.028 * s, .236)], [.008, .01, .009, .006, .002], **G2)
        strip('fleurL%d' % (s > 0), hd, 'pgold', HF, [(.012 * s, .184), (.06 * s, .19), (.1 * s, .205), (.12 * s, .225)], [.006, .006, .004, .001], **G2)
    sph('fleurGem', hd, 'pgem', .009, seg=10, loc=HF(0, .2, .012), scale=(.6, 1.2, 1), outline=False)
    # 관자놀이 금 원판 + 날개 (앞에서도 날개 면이 보이게 바깥·뒤로 비틀어 붙임)
    for s in (1, -1):
        n = 'R' if s > 0 else 'L'
        p = helm(math.pi / 2 * s * .96, .17, .006)
        cyl('temple' + n, hd, 'pgold', .034, .034, .014, seg=24, loc=p, rot=(-math.pi / 2 * s, 0, 0))
        sph('templeB' + n, hd, 'pgold', .016, seg=12, loc=p + Vector((0, 0, .012 * s)), scale=(1, 1, .7))
        wg = emp('wing' + n, hd, (p.x - .01, p.y + .005, p.z + .02 * s)); wg.rotation_euler = basis(xd=(.55, 0, -.83 * s), yd=(0, 1, .22 * s))
        BASE_ROT['wing' + n] = tuple(wg.rotation_euler)
        # (각도°: +Y에서 뒤로, 길이, 폭, 휨, 뿌리 x, 뿌리 y, 겹)
        F = [(-10, .25, .05, .25, .012, .01, 0), (2, .27, .052, .3, .004, .006, 0), (14, .25, .05, .3, -.006, .0, 0), (26, .22, .048, .3, -.014, -.006, 0),
             (38, .19, .045, .28, -.02, -.012, 0), (50, .155, .042, .25, -.025, -.018, 0), (62, .12, .038, .2, -.028, -.024, 0),
             (-4, .17, .05, .2, .008, .004, 1), (12, .16, .05, .22, -.004, -.002, 1), (28, .14, .046, .22, -.014, -.008, 1), (44, .115, .042, .2, -.02, -.014, 1), (58, .09, .036, .18, -.024, -.02, 1),
             (2, .095, .05, .15, .002, .0, 2), (22, .085, .046, .15, -.01, -.006, 2), (42, .07, .04, .14, -.018, -.012, 2)]
        for k, (ang, L, w, b, rx, ry, lay) in enumerate(F):
            wing_feather('wing%sF%d' % (n, k), wg, ('pgold', 'pgold_d', 'pgold')[lay], L, w, b, (rx, ry, .009 * lay), ang)
            if lay == 0:   # 깃대
                a = math.radians(ang)
                tube('wing%sQ%d' % (n, k), wg, 'pgold_d', [Vector((rx, ry, -.004)), Vector((rx - math.sin(a) * L * .45 - b * .1 * L, ry + math.cos(a) * L * .45, -.004)),
                     Vector((rx - math.sin(a) * L * .8 - b * .4 * L, ry + math.cos(a) * L * .8, -.004))], [.003, .0025, .001], seg=6, outline=False)
        sph('wingRoot' + n, wg, 'pgold', .028, seg=14, loc=(.0, .02, .028), scale=(1.1, 1.3, .6))

def fist(name, par, side):
    """판금 장갑 주먹: 손 좌표 −Y가 손가락 방향, 쥔 자루 축은 X. side=1 오른손(손바닥 −Z), −1 왼손"""
    s = side; G = 'psil'
    lathe(name + 'Cuff', par, 'psil', [(.047, .03), (.05, .0), (.058, -.03), (.064, -.045)], seg=18)
    piping(name + 'CuffT', par, 'pgold', lambda t, v: Vector((.064 * math.cos(t), -.045, .064 * math.sin(t))), [(j / 12 * TAU, 0) for j in range(13)], r=.005)
    box(name + 'Palm', par, 'pmail', .085, .07, .045, loc=(0, -.075, -.006 * s))
    box(name + 'Back', par, G, .09, .07, .014, loc=(0, -.072, .02 * s), rot=(0, 0, 0), bevel=.004)
    box(name + 'Knk', par, 'pgold', .092, .016, .02, loc=(0, -.108, .016 * s), bevel=.004)
    c = Vector((0, -.085, -.03 * s))   # 쥔 자루 중심
    for k, x in enumerate((-.032, -.011, .011, .032)):
        pts = []
        for j in range(7):
            a = math.radians(120 + 175 * j / 6)
            pts.append((x, c.y + .041 * math.cos(a), c.z + .041 * math.sin(a) * s))
        tube(name + 'Fg%d' % k, par, G, pts, [.0125, .0125, .012, .012, .0115, .011, .01], seg=8)
    tube(name + 'Th', par, G, [(.045, -.035, -.012 * s), (.058, -.065, -.045 * s), (.04, -.09, -.068 * s), (.015, -.1, -.072 * s)], [.014, .013, .012, .01], seg=8)

def PL_arms():
    for s in (1, -1):
        n = 'R' if s > 0 else 'L'; sh, el, hd = J['sh' + n], J['el' + n], J['hand' + n]
        lathe('ua' + n, sh, 'pmail', [(.05, .04), (.058, -.02), (.056, -.12), (.05, -.22), (.046, -.29)], seg=18)
        # 위팔 바깥 판 두 장
        for k in range(2):
            def UP(u, v, k=k, s=s):
                t = math.radians(90 * s + (u - .5) * 200); y = -.07 - .06 * k - .065 * v
                return Vector((.065 * math.cos(t), y, .065 * math.sin(t)))
            grid('rere%d%s' % (k, n), sh, 'psil', UP, 16, 3, th=.008)
            piping('rereT%d%s' % (k, n), sh, 'pgold', UP, [(j / 10, 1.0) for j in range(11)], r=.004, off=.004, sgn=s)
        # 팔꿈치 덮개 + 금 부채
        sph('couter' + n, el, 'psil', .06, seg=18, loc=(-.012, 0, .0), scale=(1.05, 1.05, 1))
        lathe('couterR' + n, el, 'psil_d', [(.057, .035), (.06, .02), (.055, .0)], seg=18)
        prism('couterF' + n, el, 'pgold', [(-.03, .03), (-.1, .045), (-.085, .0), (-.1, -.045), (-.03, -.03)], .01, loc=(0, 0, .045 * s), rot=(0, -.35 * s, 0))
        sph('couterB' + n, el, 'pgold', .016, seg=10, loc=(-.04, 0, .05 * s), outline=False)
        # 팔뚝 보호대
        lathe('vamb' + n, el, 'psil', [(.05, -.035), (.053, -.07), (.051, -.14), (.046, -.2), (.045, -.245)], seg=20)
        for y in (-.04, -.24):
            piping('vambT%d%s' % (y < -.1, n), el, 'pgold', lambda t, v, y=y: Vector(((.053 if y > -.1 else .047) * math.cos(t), y, (.053 if y > -.1 else .047) * math.sin(t))), [(j / 14 * TAU, 0) for j in range(15)], r=.005)
        VB = lambda a, b: Vector((.051 * math.cos(a), b, .051 * math.sin(a)))
        strip('vambOr' + n, el, 'pgold', VB, [(math.pi / 2 * s, -.06), (math.pi / 2 * s, -.12), (math.pi / 2 * s, -.2)], [.004, .012, .003], off=.004, th=.003, sgn=1, outline=True)
        if s > 0:   # 오른 팔목: 가죽 띠 두 줄
            for k, y in enumerate((-.165, -.205)):
                lathe('strap%d' % k, el, 'pleath', [(.049, y + .011), (.051, y), (.049, y - .011)], seg=18)
        fist('fist' + n, hd, s)

def PL_legs():
    for s in (1, -1):
        n = 'R' if s > 0 else 'L'; lg, kn, ft = J['leg' + n], J['knee' + n], J['foot' + n]
        lathe('thigh' + n, lg, 'pmail', [(.08, .03), (.082, -.05), (.075, -.2), (.065, -.36), (.058, -.44)], seg=20)
        def CU(u, v):   # 허벅지 앞 판
            t = (u - .5) * math.radians(230); y = -.1 - .27 * v; r = .088 - .018 * v
            return Vector((r * math.cos(t), y, r * math.sin(t)))
        grid('cuisse' + n, lg, 'psil', CU, 20, 8, th=.01)
        piping('cuisseT' + n, lg, 'pgold', CU, [(j / 12, 1.0) for j in range(13)], r=.005, off=.004, sgn=1)
        piping('cuisseT2' + n, lg, 'pgold', CU, [(j / 12, .0) for j in range(13)], r=.004, off=.004, sgn=1)
        # 무릎: 둥근 덮개 + 양옆 금 날개 + 위쪽 금 뾰족 장식
        sph('poleyn' + n, kn, 'psil', .064, seg=18, loc=(.035, .005, 0), scale=(.85, 1.1, 1.05))
        lathe('poleynB' + n, kn, 'psil_d', [(.07, .06), (.072, .04), (.066, .025)], seg=20, loc=(.0, 0, 0))
        for z in (1, -1):
            prism('poleynW%d%s' % (z > 0, n), kn, 'pgold', [(.0, -.04), (.014, .045), (-.06, .12), (-.034, .025), (-.06, -.055)], .01, loc=(.025, 0, .07 * z), rot=(0, .9 * z, 0))
        prism('poleynTop' + n, kn, 'pgold', [(-.02, 0), (.02, 0), (0, .07)], .01, loc=(.085, .04, 0), rot=(0, math.pi / 2, -.15))
        sph('poleynG' + n, kn, 'pgold', .014, seg=10, loc=(.096, .0, 0), scale=(.6, 1, 1), outline=False)
        PY = lambda a, b: Vector((.035 + .054 * math.cos(a) * math.cos(b), .005 + .07 * math.sin(b), .067 * math.sin(a) * math.cos(b)))
        piping('poleynT' + n, kn, 'pgold', PY, [(a, -.35) for a in [-1.3 + .26 * j for j in range(11)]], r=.005, off=.003, sgn=-1)
        GV = lambda a, b: Vector((tab([(-.4, .053), (-.34, .05), (-.26, .058), (-.16, .066), (-.1, .064), (-.04, .058)], b)[0] * math.cos(a), b,
                                  tab([(-.4, .053), (-.34, .05), (-.26, .058), (-.16, .066), (-.1, .064), (-.04, .058)], b)[0] * math.sin(a)))
        for j, (a0, yy) in enumerate(((.55, -.075), (.4, -.1))):
            piping('greaveV%d%s' % (j, n), kn, 'pgold' if j == 0 else 'pgold_d', GV, [(-a0, yy), (0, yy - .06), (a0, yy)], r=.005 if j == 0 else .0035, off=.003, sgn=-1)
        # 정강이: 종아리 볼록, 앞 능선, 금 테, 뒤 가죽 띠
        lathe('greave' + n, kn, 'psil', [(.058, -.04), (.064, -.1), (.066, -.16), (.058, -.26), (.05, -.34), (.053, -.4)], seg=22)
        piping('greaveR' + n, kn, 'psil_d', lambda a, b: Vector((tab([(-.4, .053), (-.34, .05), (-.26, .058), (-.16, .066), (-.1, .064), (-.04, .058)], b)[0] * math.cos(a), b, 0)),
               [(0, -.07), (0, -.2), (0, -.37)], r=.006)
        for y, r in ((-.055, .062), (-.385, .055)):
            piping('greaveT%d%s' % (y < -.2, n), kn, 'pgold', lambda t, v, y=y, r=r: Vector((r * math.cos(t), y, r * math.sin(t))), [(j / 16 * TAU, 0) for j in range(17)], r=.006)
        for k, y in enumerate((-.14, -.3)):
            box('gStrap%d%s' % (k, n), kn, 'pleath', .02, .022, .07, loc=(-.062, y, 0))
            box('gStrapB%d%s' % (k, n), kn, 'pgold', .008, .014, .016, loc=(-.072, y, 0), outline=False)
        # 발: 겹판 신발(발끝 둥글게), 금 테, 밑창
        lathe('ankle' + n, ft, 'psil', [(.056, .03), (.06, -.01), (.058, -.04)], seg=20)
        piping('ankleT' + n, ft, 'pgold', lambda t, v: Vector((.061 * math.cos(t), -.005, .061 * math.sin(t))), [(j / 16 * TAU, 0) for j in range(17)], r=.005)
        def SB(u, v):   # 발등: u 뒤꿈치→발끝, v 둘레(아래 반 제외)
            x = -.07 + .29 * u; h = .075 * (1 - u ** 2.2) + .025; w = .052 * (1 - .35 * u ** 3) + .004
            a = math.pi * (v - .5) * 1.15
            return Vector((x, -.1 + h * math.cos(a) * .9 + .01, w * math.sin(a) * 1.1))
        grid('sabaton' + n, ft, 'psil', SB, 18, 10, th=.01)
        for k, u in enumerate((.52, .66, .8)):
            piping('sabT%d%s' % (k, n), ft, 'pgold' if k == 0 else 'psil_d', SB, [(u, j / 8) for j in range(9)], r=.004 if k else .005, off=.004, sgn=1)
        box('sole' + n, ft, 'pleath_d', .3, .022, .11, loc=(.075, -.11, 0), bevel=.008)
        sph('toe' + n, ft, 'psil', .045, seg=14, loc=(.19, -.088, 0), scale=(1.1, .55, 1.05))

def PL_cape():
    ch = J['chest']
    grid('cape', ch, 'pred', cape, 64, 34, th=.012, mat2='pred_d')
    G = dict(off=.008, th=.003, sgn=1, outline=False)
    for sgn, o in ((1, .008), (-1, .008)):   # 바깥·안쪽 모두 금 테
        g = dict(G, sgn=sgn, off=o)
        strip('capeHem%d' % (sgn > 0), ch, 'pgold', CPF, [(CW * k / 16, CH * .975) for k in range(17)], [.014] * 17, n=4, **g)
        for e, a in (('R', .012), ('L', .988)):
            strip('capeEdge%s%d' % (e, sgn > 0), ch, 'pgold', CPF, [(CW * a, CH * .06), (CW * a, CH * .5), (CW * a, CH * .96)], [.012] * 3, n=10, **g)
        for e, a0, d in (('R', .07, 1), ('L', .93, -1)):   # 아래 모서리 문양
            strip('capeCor%s%d' % (e, sgn > 0), ch, 'pgold', CPF, [(CW * a0, CH * .93), (CW * (a0 + .03 * d), CH * .86), (CW * (a0 + .07 * d), CH * .9), (CW * (a0 + .055 * d), CH * .945)],
                  [.006, .008, .006, .002], **g)
            strip('capeCor2%s%d' % (e, sgn > 0), ch, 'pgold', CPF, [(CW * (a0 + .02 * d), CH * .95), (CW * (a0 + .1 * d), CH * .8), (CW * (a0 + .14 * d), CH * .84)],
                  [.005, .006, .002], **g)
    # 등 문양: 가운데 줄기, 위쪽 넓은 아치, 안쪽 V, 아래 마름모
    m = CW * .5; G2 = dict(off=.009, th=.003, sgn=1, outline=False)
    strip('backStem', ch, 'pgold', CPF, [(m, .16), (m, .3), (m, .44)], [.008, .009, .007], **G2)
    for s in (1, -1):
        strip('backArc%d' % (s > 0), ch, 'pgold', CPF, [(m, .14), (m + .07 * s, .13), (m + .14 * s, .17), (m + .16 * s, .26), (m + .13 * s, .32)], [.009, .01, .009, .006, .002], **G2)
        strip('backV%d' % (s > 0), ch, 'pgold', CPF, [(m, .2), (m + .045 * s, .24), (m + .07 * s, .31), (m + .055 * s, .38)], [.008, .008, .006, .002], **G2)
        strip('backHook%d' % (s > 0), ch, 'pgold', CPF, [(m + .1 * s, .34), (m + .11 * s, .41), (m + .07 * s, .45), (m + .04 * s, .42)], [.002, .006, .006, .002], **G2)
    strip('backDia', ch, 'pgold', CPF, [(m, .43), (m + .035, .48), (m, .54), (m - .035, .48), (m, .43)], [.007] * 5, n=3, **G2)
    # 목 뒤 두건 주름
    def HOOD(u, v):
        ph = math.radians(100 + 160 * u); c = math.cos(ph)
        drop = .1 + .13 * max(0, -c) ** 2
        y = .34 - v * drop; r = .125 + .05 * v + .012 * math.sin(7 * ph) * v
        return Vector((r * c * 1.05 - .02 * v, y, r * math.sin(ph) * 1.35))
    grid('hood', ch, 'pred', HOOD, 30, 8, th=.016, mat2='pred_d')
    piping('hoodRoll', ch, 'pred_d', HOOD, [(k / 12, 0) for k in range(13)], r=.016, off=.0)

def sword(par):
    """대검(칼 좌표: +X 칼끝, Z 칼날 폭, Y 두께). 원점 = 쥔 손 중심"""
    # 칼날: 마름모 단면, 넓은 금 홈(양면), 은 날
    L0, L1 = .16, 1.36; T = .012
    def W(x):
        f = (x - L0) / (L1 - L0)
        return .072 - .01 * f if f < .86 else (.0634) * (1 - (f - .86) / .14) ** .8 + .0005
    def GW(x):   # 금 홈 반폭: 칼끝 앞에서 뾰족하게 끝남
        f = (x - L0) / (L1 - L0); return W(x) * .56 * max(0, 1 - max(0, (f - .76) / .15))
    def TH(x): return T * (1 - .5 * (x - L0) / (L1 - L0))
    def B(u, v):   # u 길이, v 둘레(10점: 날 − 경사 − 금 홈 − 경사 − 날 …)
        x = L0 + (L1 - L0) * u; w = W(x); t = TH(x); g = max(GW(x), 2e-4)
        P = [(0, w), (t, w * .62), (t, g), (t, -g), (t, -w * .62), (0, -w), (-t, -w * .62), (-t, -g), (-t, g), (-t, w * .62)]
        i = v * 10; k = int(i) % 10; f = i - int(i); a, b = P[k], P[(k + 1) % 10]
        return Vector((x, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    bl = grid('blade', par, 'pblade', B, 56, 10, cu=True, th=0, smooth=False, recalc=False)
    me = bl.data; om = me.materials[1]; me.materials.pop(index=1); me.materials.append(toon('pgold', *PAL['pgold'])); me.materials.append(om)
    bl.modifiers['outline'].material_offset = 2
    for p in me.polygons:
        if abs(p.normal.y) > .98 and abs(p.center.z) < GW(p.center.x) * .999: p.material_index = 1
    # 홈 속 매듭 문양(양면): 엇갈리는 두 물결 + 테두리
    for sy in (1, -1):
        for ph in (0, math.pi):
            pts = []
            for k in range(60):
                x = .2 + .88 * k / 59; w = GW(x) * .78
                y = sy * (TH(x) + .0072)
                pts.append(Vector((x, y, w * math.sin(x * 38 + ph))))
            tube('knot%d%d' % (sy > 0, ph > 0), par, 'pgold_d', pts, [.0024] * 60, seg=6, outline=False)
    # 날밑: 가운데 마름모 블록(파란 보석) + 칼날 쪽으로 휜 양 팔 + 넓어진 끝
    box('guardC', par, 'pgold', .07, .05, .07, loc=(.12, 0, 0), rot=(math.pi / 4 * 0, 0, 0), bevel=.01)
    prism('guardD', par, 'pgold', [(.07, 0), (.12, .052), (.17, 0), (.12, -.052)], .052, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0))
    for sy in (1, -1):
        sph('gem%d' % (sy > 0), par, 'pgem', .02, seg=12, loc=(.12, .026 * sy, 0), scale=(1.3, .45, 1), outline=False)
        prism('gemSet%d' % (sy > 0), par, 'pgold_d', [(.085, 0), (.12, .032), (.155, 0), (.12, -.032)], .004, loc=(0, .026 * sy, 0), rot=(math.pi / 2, 0, 0), outline=False)
    for zs in (1, -1):
        pts = [(.12, 0, .03 * zs), (.125, 0, .09 * zs), (.14, 0, .15 * zs), (.16, 0, .2 * zs)]
        tube('guardA%d' % (zs > 0), par, 'pgold', crs(pts, 3), [.022, .02, .018, .017, .016, .016, .017, .019, .021, .022], seg=12)
        prism('guardE%d' % (zs > 0), par, 'pgold', [(-.035, 0), (.0, .03), (.04, .012), (.035, -.012), (.0, -.03)], .036, loc=(.165, 0, .215 * zs), rot=(math.pi / 2, 0, .35 * zs))
    # 손잡이: 붉은 가죽 + 엇갈린 감개 + 금 고리, 자루 끝 장식(깎은 보석 모양)
    cyl('grip', par, 'pgrip', .02, .02, .28, seg=16, loc=(-.04, 0, 0), rot=(0, 0, math.pi / 2))
    for ph in (0, math.pi):
        pts = [Vector((x, .021 * math.cos(x * 70 + ph), .021 * math.sin(x * 70 + ph))) for x in [-.175 + .27 * k / 80 for k in range(81)]]
        tube('wrap%d' % (ph > 0), par, 'pgrip_d', pts, [.004] * 81, seg=6, outline=False)
    for x in (.095, -.175):
        cyl('ferr%d' % (x > 0), par, 'pgold', .026, .026, .02, seg=16, loc=(x, 0, 0), rot=(0, 0, math.pi / 2))
    lathe('pommel', par, 'pgold', [(.024, .0), (.033, .012), (.026, .028), (.04, .048), (.042, .065), (.03, .09), (.0, .125)], seg=8, loc=(-.185, 0, 0), rot=(0, 0, math.pi / 2), smooth=False)

# ======================= 재질: 세 단계 명암(금속은 중간 톤이 넓음) =======================
def toon3(name, hexcol, spec, steps):
    m = toon(name, hexcol, spec)      # 기본 툰 재질을 만든 뒤 명암 단계만 바꿈
    ramp = next(n for n in m.node_tree.nodes if n.type == 'VALTORGB' and n.color_ramp.elements[0].color[0] > .01)
    cr = ramp.color_ramp
    while len(cr.elements) < len(steps): cr.elements.new(.5)
    for e, (pos, val) in zip(cr.elements, steps): e.position = pos; e.color = (val, val * .97, val * 1.03, 1)
    return m

def PL_mats():
    metal = [(0, .5), (.3, .74), (.66, 1.0)]; cloth = [(0, .6), (.35, .82), (.62, 1.0)]
    for k in ('psil', 'psil_d', 'pgold', 'pgold_d', 'pgold_m', 'pmail', 'pblade'): toon3(k, PAL[k][0], PAL[k][1], metal)
    for k in ('pblue', 'pblue_d', 'pred', 'pred_d', 'pleath', 'pleath_d', 'pgrip'): toon3(k, PAL[k][0], PAL[k][1], cloth)
    toon('pgem', '#5fd2ff', .6, 1.0)

# ======================= 모형 =======================
def M_paladin():
    global OUTLINE
    old = OUTLINE; OUTLINE = PL_OUT
    try:
        PL_mats()
        rig_pl(); PL_torso(); PL_gorget(); PL_shoulders(); PL_helmet(); PL_arms(); PL_legs(); PL_cape()
        sw = emp('sword', J['wpn']); sword(sw)
    finally:
        OUTLINE = old
MODELS['paladin'] = M_paladin
TYPES['paladin'] = dict(H=1.9, R=56, style='sword')

# ======================= 컨셉 시트 자세 (동작 아님: 보여 주기용) =======================
def _rootM(ob):
    return (J['root'].matrix_world.inverted() @ ob.matrix_world).to_3x3().normalized()

def _aim(name, d, zhint):
    """관절의 −Y(뼈 방향)를 d로, Z를 zhint 쪽으로 (몸 기준 좌표)"""
    bpy.context.view_layer.update(); ob = J[name]
    y = -Vector(d).normalized(); z = Vector(zhint); z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    ob.rotation_euler = (_rootM(ob.parent).inverted() @ Matrix((x, y, z)).transposed()).to_euler('XYZ')

def _rootP(ob):
    return J['root'].matrix_world.inverted() @ ob.matrix_world.translation

def PL_pose():
    for n, e in J.items():
        if n in ('root',): continue
        e.location = BASE.get(n, e.location); e.rotation_euler = Euler(BASE_ROT.get(n, (0, 0, 0)), 'XYZ')
    # 다리: 살짝 벌리고 발끝은 바깥으로
    J['legR'].rotation_euler = (math.radians(-5), 0, 0); J['legL'].rotation_euler = (math.radians(5), 0, 0)
    J['footR'].rotation_euler = (math.radians(5), math.radians(-14), 0); J['footL'].rotation_euler = (math.radians(-5), math.radians(14), 0)
    # 오른팔: 세운 대검의 손잡이를 옆에서 쥠 (두 마디 IK)
    bpy.context.view_layer.update()
    G = Vector((.05, 1.37, .55)); fd = Vector((.25, .12, 1)).normalized()
    Wr = G - fd * .085 + Vector((.028, 0, 0))
    S = _rootP(J['shR']); L1, L2 = PLP['ua'], PLP['fa']
    d = Wr - S; dist = min(d.length, L1 + L2 - 1e-3); nrm = d.normalized()
    a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); h = math.sqrt(max(L1 * L1 - a * a, 0))
    pole = Vector((-.35, -.45, .8)); pp = (pole - nrm * pole.dot(nrm)).normalized(); E = S + nrm * a + pp * h
    _aim('shR', E - S, (0, 0, 1)); _aim('elR', Wr - E, (1, 0, 0)); _aim('handR', fd, (1, 0, 0))
    # 왼팔: 옆으로 내리고 주먹
    SL = _rootP(J['shL']); EL = SL + Vector((-.03, -.27, -.07)).normalized() * L1; WL = EL + Vector((.12, -.22, -.03)).normalized() * L2
    _aim('shL', EL - SL, (0, 0, 1)); _aim('elL', WL - EL, (0, 0, 1)); _aim('handL', WL - EL, (-.6, 0, .8))
    # 칼: 날이 땅을 향해 수직, 칼날 폭(Z)은 앞을 향함(앞에서 보면 날이 보임)
    bpy.context.view_layer.update()
    sw = J['sword']; Mw = Matrix((Vector((0, -1, 0)), Vector((0, 0, -1)), Vector((1, 0, 0)))).transposed()   # 열: X(칼끝)=아래, Y=−Z(오른쪽 반대), Z=앞
    sw.rotation_euler = (_rootM(sw.parent).inverted() @ Mw).to_euler('XYZ')
    bpy.context.view_layer.update()
    tip = J['root'].matrix_world.inverted() @ (sw.matrix_world @ Vector((1.36, 0, 0)))
    return 'grip %s tip %s' % (tuple(round(v, 3) for v in _rootP(J['wpn'])), tuple(round(v, 3) for v in tip))

# ======================= 장면·렌더 =======================
PL_DIR = os.path.join(BUILD, 'paladin')

def PL_build():
    global COL, J, BASE, BASE_ROT, CUR
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        if m.name.startswith('K_'): bpy.data.materials.remove(m)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    MATS.clear(); glow_mats()
    sc = bpy.context.scene; COL = sc.collection; J = {}; BASE = {}; BASE_ROT = {}; CUR = 'paladin'
    conv = bpy.data.objects.new('E_conv', None); COL.objects.link(conv); conv.rotation_euler = (math.pi / 2, 0, 0)
    root = bpy.data.objects.new('E_root', None); COL.objects.link(root); root.parent = conv; root.rotation_mode = 'XYZ'; J['root'] = root
    M_paladin(); msg = PL_pose()
    # 보여 주기용 직교 카메라 + 카메라와 함께 도는 조명
    rig = bpy.data.objects.new('PL_rig', None); COL.objects.link(rig)
    cd = bpy.data.cameras.new('PL_cam'); cd.type = 'ORTHO'; cd.ortho_scale = 2.25; cd.clip_start = .1; cd.clip_end = 60
    cam = bpy.data.objects.new('PL_cam', cd); COL.objects.link(cam); cam.parent = rig; sc.camera = cam
    el = math.radians(6); D = 12
    cam.location = (D * math.cos(el), 0, 1.0 + D * math.sin(el)); cam.rotation_euler = (Vector((0, 0, 1.0)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    def sun(name, frm, power):
        ld = bpy.data.lights.new(name, 'SUN'); ld.energy = power; ld.use_shadow = False
        ob = bpy.data.objects.new(name, ld); COL.objects.link(ob); ob.parent = rig; v = Vector(frm); ob.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
    sun('K_key', (1.4, -1.0, 1.5), 3.0); sun('K_rim', (-1.6, 1.0, 1.2), 1.2)
    w = sc.world or bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .35
    r = sc.render
    try: r.engine = 'BLENDER_EEVEE'
    except TypeError: r.engine = 'BLENDER_EEVEE_NEXT'
    r.film_transparent = True; r.resolution_x = 1000; r.resolution_y = 1150; r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filter_size = 1.0
    try: sc.eevee.taa_render_samples = 32
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    return '%s | objects %d' % (msg, len(bpy.data.objects))

def PL_shot(name, ang, res=(1000, 1150), scale=2.25, center=1.0, at=None, el_deg=6):
    """ang: 정면 0°, 캐릭터 오른쪽(칼 쪽)으로 돌면 음수. at: 이 물체(이름)를 화면 가운데에"""
    sc = bpy.context.scene; rig = bpy.data.objects['PL_rig']; cam = bpy.data.objects['PL_cam']
    rig.location = (0, 0, 0)
    if at:
        p = bpy.data.objects[at].matrix_world.translation; rig.location = (p.x, p.y, 0); center = p.z
    rig.rotation_euler = (0, 0, math.radians(ang)); cam.data.ortho_scale = scale
    el = math.radians(el_deg); D = 12; cam.location = (D * math.cos(el), 0, center + D * math.sin(el))
    cam.rotation_euler = (Vector((0, 0, center)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    os.makedirs(PL_DIR, exist_ok=True); sc.render.filepath = os.path.join(PL_DIR, name + '.png'); bpy.ops.render.render(write_still=True)
    return sc.render.filepath

def PL_shots():
    return [PL_shot(n, a) for n, a in (('front', 0), ('q_right', -38), ('side', -90), ('back', 180))]
