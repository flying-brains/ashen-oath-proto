# 방패병(shield) 다시 만들기: 잿빛 철갑 보병
#  - 키만 한 탑 방패를 몸 왼쪽 앞에 똑바로 세워 들고 (앞면이 정면 +X), 위로 눈과 창끝만 내밂
#  - 창은 늘 창끝이 정면을 향함: 준비(wind)에 뒤로 당겼다가, 회복(rec)에 앞으로 길게 찌른 자세
# Blender에서: blender_enemies.py → blender_brute.py → blender_bosses.py → blender_ashknight.py → blender_twins.py(armor_limbs) → 이 파일
#   그다음 E_build('shield'); E_render('shield', 0, 40) …
# 좌표: Three 방식(앞 +X, 위 +Y, 오른쪽 +Z)
import bpy, math
from mathutils import Vector, Euler

PAL.update(
    firon=('#4a505c', .35), firon_d=('#30343e', .2), firon_l=('#6e7684', .45), fbrass=('#a8844a', .45),
    ftab=('#7a2a1e', 0), ftab_d=('#4e1a14', 0), fmail=('#3a3e48', .3), fwood=('#5a3e28', .05), fshield=('#3a3036', .2))
TYPES['shield'] = dict(H=1.15, R=80, style='phalanx')

def M_shield():
    P = dict(th=.16, sh=.15, waist=.15, neck=.23, shY=.15, shW=.15, ua=.15, fa=.14, hipW=.08); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']
    armor_limbs(P, 'firon', 'firon_d', 'firon_l', 1.05)
    # 몸통: 철판 흉갑 + 사슬 치마 + 앞뒤로 늘어진 붉은 겉옷
    lathe('mailF', hips, 'fmail', [(.13, .1), (.15, .02), (.18, -.1), (.17, -.12)], seg=22, scale=(.95, 1, 1.1))
    box('cuirF', chest, 'firon', .25, .26, .3, loc=(0, .07, 0), bevel=.06)
    box('plackF', chest, 'firon_l', .03, .18, .16, loc=(.125, .07, 0), bevel=.01, outline=False)
    box('beltF', hips, 'leather', .23, .04, .27, loc=(0, .09, 0), bevel=.01)
    sheet('tabF', hips, 'ftab', [(.08, .13, 0), (-.05, .14, .01), (-.2, .13, .03)], loc=(.15, 0, 0), rot=(0, 0, -.08))
    sheet('tabB', hips, 'ftab_d', [(.08, .14, 0), (-.05, .15, -.01), (-.22, .14, -.03)], loc=(-.15, 0, 0), rot=(0, 0, .08))
    for s, g in (('R', 1), ('L', -1)):
        sph('pauF' + s, J['sh' + s], 'firon_l', .085, seg=16, loc=(0, .01, 0), scale=(1.05, .75, 1), keep=lambda v: v.y > -.03)
    sph('gorgetF', chest, 'firon_d', .1, seg=16, loc=(0, .2, 0), scale=(1, .45, 1.05))
    # 투구: 챙 넓은 철모 + 얼굴 가리개(가로 눈구멍) + 꼭대기 붉은 술
    sph('helmF', head, 'firon', .16, seg=22, loc=(0, .15, 0), scale=(1, .95, .95))
    lathe('brimF', head, 'firon_l', [(.15, .09), (.22, .06), (.23, .05), (.15, .07)], seg=24, loc=(0, .02, 0))
    box('faceF', head, 'firon_d', .05, .14, .2, loc=(.13, .12, 0), bevel=.02)
    box('slitF', head, 'slit', .02, .025, .16, loc=(.16, .14, 0), outline=False)
    for z in (-.04, .04): sph('eyF%d' % (z > 0), head, 'eye_or', .014, seg=8, loc=(.17, .14, z), outline=False)
    cyl('plumeF', head, 'ftab', .015, .05, .12, loc=(-.02, .33, 0), rot=(0, 0, .35))
    # 탑 방패: 몸 왼쪽 앞에 똑바로 세움. 앞면(+X)에 놋쇠 테·돌출 장식·불씨 문양
    sh = emp('shieldT', chest, (.27, -.1, -.11)); BASE_ROT['shieldT'] = (0, -.28, 0)
    sh.rotation_euler = BASE_ROT['shieldT']
    outl = [(-.2, -.37), (.2, -.37), (.21, .27), (.13, .35), (-.13, .35), (-.21, .27)]
    prism('shieldT_rim', sh, 'fbrass', [(x * 1.07, y * 1.05) for x, y in outl], .03, rot=(0, math.pi / 2, 0))
    prism('shieldT_body', sh, 'fshield', outl, .05, loc=(.01, 0, 0), rot=(0, math.pi / 2, 0))
    box('shieldT_band', sh, 'firon_d', .02, .05, .4, loc=(.04, .12, 0), outline=False)
    box('shieldT_band2', sh, 'firon_d', .02, .05, .4, loc=(.04, -.22, 0), outline=False)
    sph('shieldT_boss', sh, 'firon_l', .07, seg=14, loc=(.04, -.04, 0), scale=(.6, 1, 1))
    prism('shieldT_mark', sh, 'crack', [(0, .11), (.05, .02), (0, -.13), (-.05, .02)], .01, loc=(.04, -.04, 0), rot=(0, math.pi / 2, 0), outline=False)
    for y in (-.31, .27):
        for z in (-.15, .15): sph('shieldT_riv%d%d' % (y > 0, z > 0), sh, 'fbrass', .013, seg=6, loc=(.04, y, z), outline=False)
    # 창: 몸 오른쪽에서 앞으로 겨눔 (창끝 +X). 손잡이 자리는 오른손 위치에 맞춤
    sp = emp('spearT', chest, (.1, -.03, .2)); BASE_ROT['spearT'] = (0, 0, -.12); sp.rotation_euler = BASE_ROT['spearT']
    cyl('spearT_shaft', sp, 'fwood', .017, .017, 1.0, loc=(.12, 0, 0), rot=(0, 0, math.pi / 2))
    cyl('spearT_ferrule', sp, 'firon_d', .021, .021, .05, loc=(-.36, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    cyl('spearT_socket', sp, 'firon', .02, .024, .07, loc=(.64, 0, 0), rot=(0, 0, math.pi / 2))
    prism('spearT_tip', sp, 'steel', [(.66, -.045), (.72, -.05), (.88, 0), (.72, .05), (.66, .045)], .022, rot=(math.pi / 2, 0, 0))
    emp('gripT', sp, (0, 0, 0))

MODELS['shield'] = M_shield

# 자세: 관절 회전(도) + 'loc'(관절 위치 이동, 기준 위치에서 더함)
def pose_phalanx(anim, i):
    q = {}
    w = (i + 1) / 2 if anim == 'wind' else 0
    if anim == 'idle': q['hipsY'] = -.03 * i
    if anim == 'move':
        p = i / 4 * 2 * math.pi; q.update(walk_legs(p, 24)); q['hipsY'] = -.06 * abs(math.cos(p)); q['chest'] = (0, 0, -4)
    loc = {}
    # 오른팔은 창 손잡이를 쥔 자세, 왼팔은 방패 뒤에서 받침
    q.update(shR=(-15, 0, 35), elR=(0, 0, 75), shL=(30, 0, 45), elL=(0, 0, 70))
    if anim == 'move': q['spearT'] = (0, 0, 3 * math.sin(i / 4 * 2 * math.pi))
    if anim == 'wind':      # 창을 뒤로 당기고 몸을 오른쪽으로 비틈, 방패는 그대로 앞
        q.update(chest=(0, -18 * w, 4 * w), shR=(-15, 0, 35 - 30 * w), elR=(0, 0, 75 + 10 * w), legR=(0, 0, -12 * w), kneeR=(0, 0, -12 * w), legL=(0, 0, 14 * w))
        loc['spearT'] = (-.22 * w, .02 * w, 0)
    elif anim == 'rec':     # 찌른 뒤: 몸을 앞으로 실어 창을 길게 내밂
        q.update(chest=(0, 16, -12), shR=(-10, 0, 80), elR=(0, 0, 15), legL=(0, 0, 30), kneeL=(0, 0, -25), legR=(0, 0, -25), kneeR=(0, 0, -10))
        loc['spearT'] = (.3, -.02, -.03)
    elif anim == 'broken':  # 무릎 꿇음: 방패는 앞에 기울여 땅에 짚고, 창은 늘어뜨림
        q.update(KNEEL); q['hipsY'] = -.48
        q.update(shR=(0, 0, 15), elR=(0, 0, 20), shL=(10, 0, 20), elL=(0, 0, 30), shieldT=(0, 0, -9), spearT=(0, 25, -30))
        loc['shieldT'] = (.03, -.1, 0)
    q['loc'] = loc
    return q

_pose_style_sh = pose_style
def pose_style(style, anim, i):
    if style == 'phalanx': return pose_phalanx(anim, i)
    return _pose_style_sh(style, anim, i)

_apply_pose_sh = apply_pose
def apply_pose(typ, anim, i, d):
    st = TYPES[typ]['style']
    if st != 'phalanx': return _apply_pose_sh(typ, anim, i, d)
    for n, e in J.items():
        if n in ('root', 'conv'): continue
        e.location = BASE.get(n, e.location); e.rotation_euler = Euler(BASE_ROT.get(n, (0, 0, 0)), 'XYZ'); e.scale = (1, 1, 1)
    q = pose_phalanx(anim, i)
    for n, r in q.items():
        if n in ('hipsY', 'loc', 'scale'): continue
        if n in J:
            b = BASE_ROT.get(n, (0, 0, 0)); J[n].rotation_euler = Euler((b[0] + r[0] * D2R, b[1] + r[1] * D2R, b[2] + r[2] * D2R), 'XYZ')
    for n, v in q['loc'].items(): J[n].location = BASE[n] + Vector(v)
    if 'hipsY' in q: J['hips'].location = BASE['hips'] * (1 + q['hipsY'])
    J['root'].rotation_euler = Euler((0, -d * 2 * math.pi / DIRS, 0), 'XYZ')
