# 잿불 궁수장 하르벤: 재빛 가죽 외투와 해진 망토, 뼈 가면, 등에 불화살 화살통, 키만 한 장궁
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → 이 파일 순서로 exec 후 E_build('hunter'); E_render('hunter')
# 활은 왼손(wpnL) 아래 'bowH'에 붙임. 활의 방향은 몸 기준으로 정하고(활대는 위아래, 화살은 늘 정면) 손 회전에서 풀어 냄
import bpy, math
from mathutils import Vector, Matrix, Euler

PAL.update(
    hcoat=('#4c4642', .1), hcoat_d=('#2f2a28', 0), hcoat_l=('#6a625c', .15), hleather=('#5a3c2a', .1), hleather_d=('#3a2618', 0),
    hcape=('#2a2224', 0), hcape_d=('#1a1416', 0), hmask=('#e6dcc6', .2), hscarf=('#8a2a1e', 0), hwood=('#3a2a20', .1), hgold=('#c89a3a', .5),
    hstring=('#ffb35a', 0))
TYPES['hunter'] = dict(H=1.8, R=56, style='hunt')
BOW_L = .62      # 활 반 길이 (손잡이에서 끝까지)

def M_hunter():
    P = dict(th=.18, sh=.17, waist=.15, neck=.2, shY=.13, shW=.14, ua=.16, fa=.15, hipW=.08); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']
    for s in 'RL':
        tube('thH' + s, J['leg' + s], 'hcoat_d', [(0, 0, 0), (0, -P['th'], 0)], [.065, .055], seg=12)
        lathe('bootH' + s, J['knee' + s], 'hleather', [(.05, .0), (.06, -.04), (.058, -.1), (.055, -P['sh'] + .01)], seg=14)
        sph('footH' + s, J['foot' + s], 'hleather_d', .055, seg=12, loc=(.04, -.015, 0), scale=(1.7, .7, 1.05))
        tube('uaH' + s, J['sh' + s], 'hcoat', [(0, 0, 0), (0, -P['ua'], 0)], [.05, .045], seg=12)
        lathe('braceH' + s, J['el' + s], 'hleather', [(.045, -.01), (.05, -.05), (.05, -P['fa'] + .02)], seg=12)
        sph('handH' + s, J['hand' + s], 'hleather_d', .045, seg=10, loc=(0, -.012, 0))
    # 외투: 무릎까지 내려오는 갈라진 자락
    lathe('coatH', hips, 'hcoat', [(.14, .12), (.16, .04), (.2, -.12), (.24, -.3)], seg=24, scale=(.95, 1, 1.05))
    box('coatSlit', hips, 'hcoat_d', .03, .3, .02, loc=(.2, -.16, 0), outline=False)
    lathe('beltH', hips, 'hleather_d', [(.15, .08), (.16, .09), (.16, .12), (.15, .13)], seg=24, scale=(.95, 1, 1.05))
    box('pouchH', hips, 'hleather', .07, .08, .06, loc=(.1, .06, .14), bevel=.01)
    sph('bellyH', hips, 'hcoat_d', .14, seg=18, loc=(0, .16, 0), scale=(.85, .85, 1.05))
    sph('torsoH', chest, 'hcoat', .2, seg=22, loc=(0, .1, 0), scale=(.8, .85, 1.05))
    box('strapH', chest, 'hleather_d', .03, .4, .03, loc=(.12, .1, 0), rot=(.75, 0, 0))   # 화살통 끈
    # 목도리 + 어깨 가죽
    lathe('scarfH', chest, 'hscarf', [(.1, .3), (.15, .27), (.17, .21), (.15, .17)], seg=20)
    sheet('scarfTail', chest, 'hscarf', [(.26, .1, 0), (.12, .09, 0), (-.02, .07, 0)], loc=(-.16, 0, -.08), rot=(0, 0, .25))
    for s, g in (('R', 1), ('L', -1)):
        pe = emp('pauH' + s, J['sh' + s], (0, .03, .02 * g)); pe.rotation_euler = (-.5 * g, 0, 0); BASE_ROT['pauH' + s] = (-.5 * g, 0, 0)
        lathe('pauHA' + s, pe, 'hleather', [(0, .08), (.07, .075), (.11, .04), (.12, -.02)], seg=18)
    # 해진 망토
    sheet('capeH', chest, 'hcape', [(.27, .3, -.02), (.05, .38, -.06), (-.25, .44, -.09), (-.5, .46, -.1), (-.66, .4, -.08)], loc=(-.17, 0, 0), rot=(0, 0, .12))
    # 머리: 깊은 두건 + 뼈 가면(불씨 눈)
    sph('hoodH', head, 'hcoat_d', .165, seg=22, loc=(-.02, .15, 0), keep=lambda v: v.x < .08 or v.y > .1)
    cyl('hoodTipH', head, 'hcoat_d', .0, .08, .16, loc=(-.08, .33, 0), rot=(0, 0, .7))
    sph('maskH', head, 'hmask', .12, seg=18, loc=(.05, .13, 0), scale=(.8, 1.05, .9))
    box('maskSlit', head, 'slit', .03, .022, .17, loc=(.135, .15, 0), outline=False)
    for z in (-.045, .045): sph('eyH%d' % (z > 0), head, 'eye_or', .016, seg=8, loc=(.145, .15, z), outline=False)
    for z in (-1, 1): box('maskMark%d' % (z > 0), head, 'hscarf', .01, .07, .012, loc=(.14, .08, .03 * z), outline=False)
    # 화살통 (등): 불씨 화살 깃
    q = emp('quiverH', chest, (-.17, .12, .07)); q.rotation_euler = (.35, 0, .2); BASE_ROT['quiverH'] = (.35, 0, .2)
    cyl('quiverB', q, 'hleather', .065, .055, .42, seg=14)
    lathe('quiverRim', q, 'hgold', [(.068, .2), (.072, .21), (.07, .23)], seg=14, outline=False)
    for k in range(5):
        a = k / 5 * TAU
        cyl('qArrow%d' % k, q, 'hwood', .008, .008, .18, seg=6, loc=(math.cos(a) * .03, .3, math.sin(a) * .03), outline=False)
        cyl('qFlame%d' % k, q, 'flame', .0, .022, .06, seg=6, loc=(math.cos(a) * .03, .41, math.sin(a) * .03), outline=False)
    # 장궁: 활대는 로컬 Y(위아래), 화살은 +X(앞), 시위는 -X 쪽
    bh = emp('bowH', J['wpnL']); BASE_ROT['bowH'] = (0, 0, 0)
    cyl('bowGrip', bh, 'hleather_d', .03, .03, .14, seg=10)
    for g in (-1, 1):
        pts = [(.0, .06 * g, 0), (.05, .25 * g, 0), (.04, .45 * g, 0), (-.02, BOW_L * g, 0)]
        tube('bowLimb%d' % (g > 0), bh, 'hwood', pts, [.026, .024, .018, .012], seg=10)
        sph('bowTip%d' % (g > 0), bh, 'hgold', .02, seg=8, loc=(-.02, BOW_L * g, 0), outline=False)
        e = emp('bowStr%d' % (g > 0), bh, (0, 0, 0)); BASE_ROT['bowStr%d' % (g > 0)] = (0, 0, 0)
        cyl('bowStrC%d' % (g > 0), e, 'hstring', .006, .006, 1, seg=6, loc=(0, .5, 0), outline=False)   # 길이 1, 위치·방향은 자세에서
    ar = emp('arrowN', bh, (0, 0, 0)); BASE_ROT['arrowN'] = (0, 0, 0)
    cyl('arrowShaftN', ar, 'hwood', .01, .01, .78, seg=6, loc=(.39, 0, 0), rot=(0, 0, -math.pi / 2), outline=False)
    cyl('arrowHeadN', ar, 'flame', .0, .03, .09, seg=6, loc=(.82, 0, 0), rot=(0, 0, -math.pi / 2), outline=False)
    for k in (-1, 1): prism('arrowFl%d' % (k > 0), ar, 'hscarf', [(0, 0), (.1, 0), (.03, .04 * k)], .006, outline=False)
    emp('fx0', ar, (.84, 0, 0))

MODELS['hunter'] = M_hunter

def pose_hunt(anim, i):
    q = {}
    if anim == 'idle': q['hipsY'] = -.03 * i
    if anim == 'move': p = i / 4 * TAU; q.update(walk_legs(p)); q['hipsY'] = -.07 * abs(math.cos(p)); q['chest'] = (0, 0, -6)
    sw = math.sin(i / 4 * TAU) * 15 if anim == 'move' else 0
    w = (i + 1) / 2 if anim == 'wind' else 0
    if anim == 'wind': q.update(shL=(30, 0, 85), elL=(0, 0, 0), shR=(-30 * w, 0, 30 + 55 * w), elR=(0, 0, 60 - 200 * w), chest=(0, -20 * w, 0))
    elif anim == 'rec': q.update(shL=(30, 0, 80), elL=(0, 0, 0), shR=(-35, 0, 75), elR=(0, 0, -90), chest=(0, -15, 0))
    elif anim == 'broken': q.update(KNEEL); q['hipsY'] = -.48; q.update(shL=(0, 0, 25), elL=(0, 0, 20), shR=(0, 0, 15), elR=(0, 0, 15))
    else: q.update(shL=(15, 0, 25 - sw), elL=(0, 0, 25), shR=(0, 0, 15 + sw), elR=(0, 0, 30))
    return q

_pose_style_h = pose_style
def pose_style(style, anim, i):
    if style == 'hunt': return pose_hunt(anim, i)
    return _pose_style_h(style, anim, i)

# 활 방향(몸 기준): Y=활대 위쪽, X=화살 방향. 시위 당김 정도
BOW_DIR = dict(idle=((.25, 1, .15), (1, -.2, 0), .07), move=((.25, 1, .15), (1, -.2, 0), .07),
               wind0=((.0, 1, -.1), (1, 0, 0), .28), wind1=((.0, 1, -.12), (1, 0, 0), .5), rec=((0, 1, -.1), (1, 0, 0), .07),
               broken=((.9, .35, .1), (.3, -1, 0), .07))
_apply_pose_h = apply_pose
def apply_pose(typ, anim, i, d):
    _apply_pose_h(typ, anim, i, d)
    if typ != 'hunter': return
    key = anim + str(i) if anim == 'wind' else anim
    up, fw, pull = BOW_DIR[key]
    bpy.context.view_layer.update()
    R0 = J['root'].matrix_world.to_3x3().normalized()
    by = (R0 @ Vector(up)).normalized(); bx = R0 @ Vector(fw); bx = (bx - by * bx.dot(by)).normalized()
    Mw = Matrix((bx, by, bx.cross(by))).transposed()
    Mh = J['wpnL'].matrix_world.to_3x3().normalized()
    J['bowH'].rotation_euler = (Mh.inverted() @ Mw).to_euler('XYZ')
    nock = Vector((-pull, 0, 0))
    for g, n in ((-1, 'bowStr0'), (1, 'bowStr1')):
        tip = Vector((-.02, BOW_L * g, 0)); v = nock - tip
        J[n].location = tip; J[n].rotation_euler = v.normalized().to_track_quat('Y', 'Z').to_euler(); J[n].scale = (1, v.length, 1)
    J['arrowN'].location = nock
    s = 1 if anim == 'wind' else 0.0001
    J['arrowN'].scale = (s, s, s)

# 긴 활이 틀을 벗어나지 않게 렌더 틀을 넓힘
_E_build_h = E_build
def E_build(typ):
    global VIEWE
    msg = _E_build_h(typ)
    if typ != 'hunter': return msg
    H = TYPES[typ]['H']; VIEWE = dict(l=-(H * 1.05 + .35), r=H * 1.05 + .35, t=H * 1.35 + .3, b=-(H * .7 + .4))
    sc = bpy.context.scene; cd = CAM.data; r = sc.render
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * TYPES[typ]['R']) * 2; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * TYPES[typ]['R']) * 2
    return msg + ' → frame %dx%d' % (r.resolution_x, r.resolution_y)
