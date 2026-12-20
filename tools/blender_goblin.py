# 잿불 폭약쟁이 기즈: 구부정한 고블린. 큰 머리와 긴 귀, 매부리코, 이마에 올린 고글, 등에 폭탄이 삐져나온 자루,
# 가슴에 폭탄 띠, 오른손에 심지가 타는 폭탄, 왼손에 단검(날은 정면)
# Blender에서: kn_load() 뒤 이 파일을 같은 ns로 exec → E_build('goblin'); E_render('goblin')
import bpy, math
from mathutils import Vector

PAL.update(
    gskin=('#7d8f45', .05), gskin_d=('#55652c', 0), gear=('#8d9a50', 0), gleather=('#5a3c28', .1), gleather_d=('#33241a', 0),
    gcloth=('#6a2a1e', 0), gcloth_d=('#401812', 0), gsack=('#8a7350', 0), gsack_d=('#5e4a30', 0), gbomb=('#2c2a2e', .5),
    gbrass=('#c89a3a', .5), gfuse=('#c8a070', 0), gtooth=('#efe6cc', .1), glens=('#ffb35a', 0))
TYPES['goblin'] = dict(H=1.2, R=80, style='gob')

def bomb(name, par, r, loc=(0, 0, 0), fuse=True):
    b = emp(name, par, loc); BASE_ROT[name] = (0, 0, 0)
    sph(name + 'B', b, 'gbomb', r, seg=16)
    cyl(name + 'C', b, 'gbrass', r * .35, r * .4, r * .25, seg=10, loc=(0, r * .95, 0))
    if fuse:
        tube(name + 'F', b, 'gfuse', [(0, r * 1.05, 0), (.02, r * 1.35, 0), (.05, r * 1.55, .01)], [r * .1, r * .09, r * .08], seg=6, outline=False)
        sph(name + 'S', b, 'flame', r * .22, seg=8, loc=(.05, r * 1.6, .01), outline=False)
    return b

def M_goblin():
    P = dict(th=.11, sh=.11, waist=.12, neck=.15, shY=.1, shW=.13, ua=.14, fa=.14, hipW=.075); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']
    for s in 'RL':
        tube('thG' + s, J['leg' + s], 'gcloth_d', [(0, 0, 0), (0, -P['th'], 0)], [.05, .042], seg=10)
        tube('shG' + s, J['knee' + s], 'gskin', [(0, 0, 0), (0, -P['sh'], 0)], [.035, .03], seg=10)
        lathe('wrapG' + s, J['knee' + s], 'gleather', [(.038, -.04), (.04, -.07), (.036, -.1)], seg=10)
        sph('ftG' + s, J['foot' + s], 'gskin_d', .05, seg=12, loc=(.05, -.01, 0), scale=(1.9, .6, 1))   # 맨발, 길쭉
        tube('uaG' + s, J['sh' + s], 'gskin', [(0, 0, 0), (0, -P['ua'], 0)], [.035, .03], seg=10)
        tube('faG' + s, J['el' + s], 'gskin', [(0, 0, 0), (0, -P['fa'], 0)], [.032, .028], seg=10)
        lathe('bracerG' + s, J['el' + s], 'gleather', [(.036, -.05), (.04, -.08), (.038, -.12)], seg=10)
        sph('hdG' + s, J['hand' + s], 'gskin_d', .042, seg=10, loc=(0, -.015, 0), scale=(1, 1.1, .9))
        sph('spG' + s, J['sh' + s], 'gleather', .05, seg=12, scale=(1, .8, 1))
    # 몸통: 불룩한 배, 가죽 조끼, 허리 천
    sph('bellyG', hips, 'gskin', .12, seg=18, loc=(.02, .08, 0), scale=(.95, .9, 1))
    sph('torsoG', chest, 'gleather', .13, seg=18, loc=(-.01, .06, 0), scale=(.85, .9, 1.05))
    box('vestOpen', chest, 'gskin', .02, .16, .07, loc=(.105, .03, 0), outline=False)
    lathe('beltG', hips, 'gleather_d', [(.12, .0), (.13, .01), (.13, .04), (.12, .05)], seg=20)
    box('buckleG', hips, 'gbrass', .02, .04, .05, loc=(.13, .025, 0))
    sheet('loinF', hips, 'gcloth', [(0, .14, .02), (-.08, .12, .03), (-.16, .1, .04)], loc=(.1, 0, 0), rot=(0, 0, 0))
    sheet('loinB', hips, 'gcloth_d', [(0, .16, -.02), (-.09, .14, -.03), (-.15, .12, -.04)], loc=(-.1, 0, 0))
    # 가슴 폭탄 띠 (어깨에서 허리로 비스듬히)
    sl = emp('sashG', chest, (.0, .06, 0)); sl.rotation_euler = (.7, 0, 0); BASE_ROT['sashG'] = (.7, 0, 0)
    lathe('sashBand', sl, 'gleather_d', [(.14, -.02), (.145, 0), (.145, .03), (.14, .05)], seg=24, scale=(.85, 1, 1))
    for k, a in enumerate((-.6, -.15, .3)):
        bomb('sb%d' % k, sl, .035, loc=(math.cos(a) * .15, .015, math.sin(a) * .15), fuse=False)
    # 머리: 크고 앞으로 나온 얼굴, 긴 귀, 매부리코, 웃는 입, 노란 눈, 가죽 모자 + 고글
    sph('skullG', head, 'gskin', .15, seg=22, loc=(.01, .12, 0), scale=(1.05, .92, 1))
    sph('jawG', head, 'gskin', .1, seg=16, loc=(.07, .05, 0), scale=(1, .7, 1.2))
    tube('noseG', head, 'gskin_d', [(.13, .12, 0), (.2, .09, 0), (.24, .05, 0)], [.035, .025, .012], seg=10)
    box('mouthG', head, 'slit', .03, .018, .13, loc=(.15, .04, 0), rot=(0, 0, -.1), outline=False)
    for z in (-.035, .035): cyl('fang%d' % (z > 0), head, 'gtooth', .0, .012, .03, seg=6, loc=(.16, .03, z), rot=(0, 0, math.pi), outline=False)
    for z in (-1, 1):
        sph('eyeW%d' % (z > 0), head, 'slit', .03, seg=10, loc=(.13, .13, .055 * z), outline=False)
        sph('eyeG%d' % (z > 0), head, 'eye_gold', .018, seg=8, loc=(.155, .13, .055 * z), outline=False)
        tube('earG%d' % (z > 0), head, 'gear', [(-.01, .14, .13 * z), (-.06, .17, .24 * z), (-.12, .2, .33 * z)], [.05, .03, .004], seg=8, scale=(1, 1, 1))
        tube('earI%d' % (z > 0), head, 'gcloth', [(.0, .14, .135 * z), (-.06, .17, .235 * z), (-.1, .19, .3 * z)], [.025, .015, .002], seg=6, outline=False, loc=(.012, -.005, 0))
    sph('capG', head, 'gleather', .155, seg=20, loc=(-.01, .15, 0), keep=lambda v: v.y > .035)
    lathe('capRim', head, 'gleather_d', [(.155, .185), (.16, .19), (.155, .2)], seg=20, loc=(-.01, 0, 0))
    gg = emp('goggles', head, (.06, .25, 0)); gg.rotation_euler = (0, 0, -.5); BASE_ROT['goggles'] = (0, 0, -.5)
    lathe('gogStrap', head, 'gleather_d', [(.16, .2), (.162, .215), (.16, .23)], seg=20, loc=(-.01, 0, 0), outline=False)
    for z in (-1, 1):
        cyl('gogR%d' % (z > 0), gg, 'gbrass', .045, .045, .04, seg=14, loc=(.06, 0, .05 * z), rot=(0, 0, math.pi / 2))
        cyl('gogL%d' % (z > 0), gg, 'glens', .034, .034, .045, seg=14, loc=(.065, 0, .05 * z), rot=(0, 0, math.pi / 2), outline=False)
    # 등짐: 폭탄이 삐져나온 큰 자루 + 감긴 심지
    bk = emp('sackG', chest, (-.17, .08, 0)); bk.rotation_euler = (0, 0, .15); BASE_ROT['sackG'] = (0, 0, .15)
    sph('sackB', bk, 'gsack', .17, seg=20, scale=(.8, 1.1, 1))
    lathe('sackTie', bk, 'gsack_d', [(.08, .15), (.09, .17), (.06, .2)], seg=14)
    for s in (-1, 1): box('strapG%d' % (s > 0), chest, 'gleather_d', .03, .26, .025, loc=(-.02, .07, .09 * s), rot=(0, 0, -.25))
    for k, (x, y, z, r) in enumerate([(.0, .22, .0, .06), (-.03, .2, .08, .05), (.02, .19, -.08, .055), (-.06, .17, -.03, .045)]):
        bomb('pk%d' % k, bk, r, loc=(x, y, z), fuse=k < 2)
    sph('coilG', bk, 'gfuse', .05, seg=10, loc=(-.08, -.04, .13), scale=(1, 1, .4))
    # 오른손: 던질 폭탄 / 왼손: 단검 (날이 정면)
    bomb('hbomb', J['wpn'], .07, loc=(.0, -.07, 0))
    blade('knife', J['wpnL'], .22, .05, 'steel', 'gleather_d', guard=.06, grip=.08)

MODELS['goblin'] = M_goblin

def pose_gob(anim, i):
    q = {'chest': (0, 0, -14), 'head': (0, 0, 10)}   # 구부정 + 얼굴은 앞으로
    if anim == 'idle': q['hipsY'] = -.04 * i; q['head'] = (0, 6 * i, 10)
    if anim == 'move':
        p = i / 4 * TAU; q.update(walk_legs(p, 38)); q['hipsY'] = -.1 * abs(math.cos(p)); q['chest'] = (0, 8 * math.sin(p), -20)
    sw = math.sin(i / 4 * TAU) * 30 if anim == 'move' else 0
    w = (i + 1) / 2 if anim == 'wind' else 0
    knife = dict(shL=(15, 0, 35 - sw * .6), elL=(0, 0, 55), wpnL=(0, 0, -(90 - sw * .6)))   # 단검: 몸 앞에 낮게, 날 끝은 앞
    if anim == 'wind':   # 폭탄을 머리 뒤로 젖힘
        q.update(shR=(-25 * w, 0, 40 + 120 * w), elR=(0, 0, 40 + 30 * w), chest=(0, -30 * w, -6), head=(0, 10 * w, 5))
        q.update(shL=(20, 0, 40 + 20 * w), elL=(0, 0, 40), wpnL=(0, 0, -(80 + 20 * w)))
        q['legR'] = (0, 0, -12 * w); q['legL'] = (0, 0, 20 * w); q['kneeL'] = (0, 0, -20 * w)
    elif anim == 'rec':  # 던진 뒤: 팔이 앞으로 뻗고 몸이 쏠림
        q.update(shR=(10, 0, 85), elR=(0, 0, 10), chest=(0, 30, -28), head=(0, -10, 15), shL=(0, 0, -20), elL=(0, 0, 40), wpnL=(0, 0, -20))
        q['legR'] = (0, 0, 25); q['kneeR'] = (0, 0, -25); q['legL'] = (0, 0, -20)
    elif anim == 'broken':
        q.update(KNEEL); q['hipsY'] = -.45; q.update(shR=(0, 0, 10), elR=(0, 0, 20), shL=(0, 0, 15), elL=(0, 0, 20), wpnL=(0, 0, -35), chest=(0, 0, -35), head=(0, 0, -15))
    else:
        q.update(shR=(-15, 0, 25 + sw), elR=(0, 0, 60)); q.update(knife)
    return q

_pose_style_g = pose_style
def pose_style(style, anim, i):
    if style == 'gob': return pose_gob(anim, i)
    return _pose_style_g(style, anim, i)

_apply_pose_g = apply_pose
def apply_pose(typ, anim, i, d):
    _apply_pose_g(typ, anim, i, d)
    if typ != 'goblin': return
    s = .0001 if anim == 'rec' else 1   # 던진 뒤에는 손의 폭탄이 없음
    J['hbomb'].scale = (s, s, s)
