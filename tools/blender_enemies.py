# 적 10종을 Blender에서 이등신 툰 스타일로 만들고, 동작별로 8방향 렌더링한다 (플레이어와 같은 카메라·재질·외곽선).
# Blender에서: exec(open(r'<이 파일>').read()); E_build('skel'); E_render('skel', 0, 80)
# 동작: idle 2, move 4, wind 2(예비 동작 절반·끝), rec 1(휘두른 뒤), broken 1(무너짐) → 10프레임 × 8방향
# 좌표: 부품과 관절은 Three 방식(앞 +X, 위 +Y, 오른쪽 +Z). 각도는 도 단위, 관절 회전은 XYZ 오일러.
import bpy, bmesh, json, math, os, time
from mathutils import Matrix, Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

_HERE = r'C:\Users\chaos\claude_code_001\ashen-oath-proto\tools'
exec(open(os.path.join(_HERE, 'blender_knight.py'), encoding='utf-8').read())   # toon, _obj, cyl, sph, box, prism, PAL, srgb …
EB = os.path.join(BUILD, 'enemies')

PAL.update(
    bone=('#e9dfca', 0), bone_d=('#b9ab90', 0), rust=('#8a6a4a', 0), wood=('#7a5534', 0), iron=('#8a92a2', .45), iron_d=('#5a6272', .3),
    steel=('#c8ccd6', .55), dark=('#2a2c34', 0), plate=('#5a6472', .35), plate_d=('#3e4350', .25), clay=('#c0583a', 0),
    moss=('#4f5d3a', 0), moss_d=('#2f3a24', 0), leather=('#5c4030', 0), hide=('#8a4a3a', 0), hide_d=('#4a2c26', 0), horn=('#e2d6bc', 0),
    ash=('#3d3034', 0), ash_l=('#57464a', 0), ember=('#ff7a3a', 0), violet=('#3a2a4a', 0), violet_d=('#221830', 0), robe=('#4a1e18', 0),
    robe_d=('#2a1414', 0), pale=('#e3d3ba', 0), char=('#26262f', .2), char_d=('#18181e', 0), oblade=('#3a3236', .4), cape_r=('#5a1414', 0),
    hair_d=('#1c0c0c', 0))
GLOW = dict(eye_red='#ff3b4a', eye_gold='#ffd23f', eye_vio='#c77dff', eye_or='#ff7a3a', eye_ice='#cfe3ff', crack='#ff8a3a', orb='#e8d0ff', flame='#ffb35a')
for k, h in GLOW.items(): PAL[k] = (h, 0)

def glow_mats():   # 스스로 빛나는 색: 그늘 없이
    for k, h in GLOW.items(): toon(k, h, 0, 1.0)

# ---------- 종류별 설정: 게임 속 머리 꼭대기 높이(시점 단위), 시트 해상도(1단위당 픽셀), 빛 표시점 ----------
TYPES = {
    'skel':   dict(H=1.00, R=80, style='sword'),
    'shield': dict(H=1.15, R=80, style='spear'),
    'archer': dict(H=1.02, R=80, style='bow'),
    'brute':  dict(H=1.90, R=64, style='axe'),
    'hound':  dict(H=.62,  R=80, style='hound'),
    'ghoul':  dict(H=.90,  R=80, style='claw'),
    'caster': dict(H=1.05, R=80, style='staff'),
    'knight': dict(H=1.60, R=64, style='sword'),
    'witch':  dict(H=1.95, R=56, style='cast'),
    'oath':   dict(H=2.20, R=56, style='sword'),
}
ANIMS = [('idle', 2), ('move', 4), ('wind', 2), ('rec', 1), ('broken', 1)]
DIRS = 8

# ---------- 관절 ----------
def emp(name, parent, loc=(0, 0, 0)):
    e = bpy.data.objects.new('E_' + name, None); COL.objects.link(e); e.empty_display_size = .03
    e.parent = parent; e.location = loc; e.rotation_mode = 'XYZ'; J[name] = e; BASE[name] = Vector(loc); return e

def rig_humanoid(P):
    hips = emp('hips', J['root'], (0, P['th'] + P['sh'], 0))
    chest = emp('chest', hips, (0, P['waist'], 0))
    emp('head', chest, (0, P['neck'], 0))
    for s, g in (('R', 1), ('L', -1)):
        sh = emp('sh' + s, chest, (0, P['shY'], g * P['shW']))
        el = emp('el' + s, sh, (0, -P['ua'], 0))
        hd = emp('hand' + s, el, (0, -P['fa'], 0))
        lg = emp('leg' + s, hips, (0, 0, g * P['hipW']))
        kn = emp('knee' + s, lg, (0, -P['th'], 0))
        emp('foot' + s, kn, (0, -P['sh'], 0))
    emp('wpn', J['handR'], (0, 0, 0))
    emp('wpnL', J['handL'], (0, 0, 0))

# ---------- 공통 몸 부품 ----------
def limbs(m_arm, m_leg, P, m_hand=None, m_foot=None, thick=1.0):
    t = thick
    for s in 'RL':
        cyl('ua' + s, J['sh' + s], m_arm, .045 * t, .04 * t, P['ua'], loc=(0, -P['ua'] / 2, 0))
        cyl('fa' + s, J['el' + s], m_arm, .04 * t, .035 * t, P['fa'], loc=(0, -P['fa'] / 2, 0))
        sph('hd' + s, J['hand' + s], m_hand or m_arm, .045 * t, seg=12)
        cyl('th' + s, J['leg' + s], m_leg, .055 * t, .045 * t, P['th'], loc=(0, -P['th'] / 2, 0))
        cyl('sh' + s, J['knee' + s], m_leg, .045 * t, .04 * t, P['sh'], loc=(0, -P['sh'] / 2, 0))
        sph('ft' + s, J['foot' + s], m_foot or m_leg, .055 * t, seg=12, loc=(.03, -.01, 0), scale=(1.6, .7, 1))

def blade(name, par, length, width, m_blade, m_hilt, guard=.12, grip=.12, loc=(0, 0, 0), rot=(0, 0, 0)):
    g = emp(name, par, loc); g.rotation_euler = rot; BASE_ROT[name] = rot
    cyl(name + '_grip', g, m_hilt, .018, .018, grip, loc=(-grip / 2 + .02, 0, 0), rot=(0, 0, math.pi / 2))
    box(name + '_guard', g, m_hilt, .03, .03, guard, loc=(.03, 0, 0))
    w = width / 2
    prism(name + '_bl', g, m_blade, [(.04, -w), (.04 + length * .88, -w), (.04 + length, 0), (.04 + length * .88, w), (.04, w)], .022, rot=(math.pi / 2, 0, 0))
    return g

# ---------- 종류별 모형 ----------
def M_skel():
    P = dict(th=.17, sh=.15, waist=.14, neck=.2, shY=.12, shW=.12, ua=.14, fa=.13, hipW=.07); rig_humanoid(P)
    for s in 'RL':
        cyl('ua' + s, J['sh' + s], 'bone', .022, .02, P['ua'], loc=(0, -P['ua'] / 2, 0))
        cyl('fa' + s, J['el' + s], 'bone', .02, .018, P['fa'], loc=(0, -P['fa'] / 2, 0))
        sph('hd' + s, J['hand' + s], 'bone_d', .03, seg=10)
        cyl('th' + s, J['leg' + s], 'bone', .025, .022, P['th'], loc=(0, -P['th'] / 2, 0))
        cyl('sh' + s, J['knee' + s], 'bone', .022, .02, P['sh'], loc=(0, -P['sh'] / 2, 0))
        sph('ft' + s, J['foot' + s], 'bone_d', .035, seg=10, loc=(.03, -.01, 0), scale=(1.8, .6, 1))
        sph('sp' + s, J['sh' + s], 'bone_d', .04, seg=10)
    sph('pelvis', J['hips'], 'bone_d', .08, seg=12, scale=(.8, .6, 1.2))
    cyl('spine', J['hips'], 'bone_d', .022, .022, .16, loc=(0, .08, 0))
    for i in range(4):
        cyl('rib%d' % i, J['chest'], 'bone', .1 - i * .012, .1 - i * .012, .025, seg=14, loc=(0, -.04 + i * .045, 0), scale=(.75, 1, 1.15))
    sph('skull', J['head'], 'bone', .15, seg=20, loc=(0, .13, 0), scale=(1, .95, .95))
    box('jaw', J['head'], 'bone_d', .14, .06, .16, loc=(.06, .02, 0))
    for z in (-.05, .05):
        sph('sock%d' % (z > 0), J['head'], 'slit', .04, seg=12, loc=(.12, .13, z), outline=False)
        sph('eye%d' % (z > 0), J['head'], 'eye_red', .018, seg=8, loc=(.15, .13, z), outline=False)
    blade('sword', J['wpn'], .5, .06, 'rust', 'wood')
    sph('helm', J['head'], 'iron_d', .155, seg=18, loc=(0, .16, 0), keep=lambda v: v.y > .04)

def M_shield():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.16, shW=.15, ua=.15, fa=.13, hipW=.08); rig_humanoid(P)
    limbs('plate', 'dark', P, 'dark', 'dark', 1.2)
    for s in 'RL': sph('pau' + s, J['sh' + s], 'plate', .075, seg=14, scale=(1, .8, 1))
    box('belly', J['hips'], 'dark', .2, .14, .26, loc=(0, .04, 0))
    box('torso', J['chest'], 'plate', .24, .26, .32, loc=(0, .08, 0), bevel=.04)
    box('tabard', J['chest'], 'clay', .02, .3, .14, loc=(.125, -.02, 0), outline=False)
    sph('helmH', J['head'], 'plate', .17, seg=20, loc=(0, .14, 0))
    box('visor', J['head'], 'slit', .04, .035, .2, loc=(.15, .13, 0), outline=False)
    for z in (-.04, .04): sph('ey%d' % (z > 0), J['head'], 'eye_or', .014, seg=8, loc=(.165, .13, z), outline=False)
    cyl('plume', J['head'], 'clay', .02, .06, .14, loc=(-.02, .34, 0), rot=(0, 0, .3))
    sp = emp('spear', J['wpn']); BASE_ROT['spear'] = (0, 0, 0)
    cyl('shaft', sp, 'wood', .016, .016, .95, loc=(.18, 0, 0), rot=(0, 0, math.pi / 2))
    prism('tip', sp, 'steel', [(.64, -.035), (.8, 0), (.64, .035), (.6, 0)], .02, rot=(math.pi / 2, 0, 0))
    sh = emp('shieldE', J['elL'], (.07, -.08, -.05)); BASE_ROT['shieldE'] = (0, 0, 0)
    prism('shield', sh, 'plate_d', [(-.2, -.17), (.17, -.17), (.17, .17), (-.08, .17), (-.24, 0)], .035, rot=(0, math.pi / 2, 0), loc=(0, 0, 0))
    sph('boss', sh, 'clay', .05, seg=12, loc=(0, 0, -.025), scale=(1, 1, .6))

def M_archer():
    P = dict(th=.17, sh=.15, waist=.14, neck=.21, shY=.13, shW=.12, ua=.14, fa=.13, hipW=.07); rig_humanoid(P)
    limbs('moss', 'moss_d', P, 'leather', 'leather')
    box('belly', J['hips'], 'moss_d', .16, .12, .2, loc=(0, .04, 0))
    box('torso', J['chest'], 'moss', .2, .24, .26, loc=(0, .07, 0), bevel=.05)
    box('quiver', J['chest'], 'leather', .08, .28, .08, loc=(-.13, .1, .05), rot=(.4, 0, 0))
    sph('face', J['head'], 'slit', .13, seg=18, loc=(.02, .14, 0))
    sph('hood', J['head'], 'moss', .165, seg=20, loc=(-.015, .15, 0), keep=lambda v: v.x < .07 or v.y > .08)
    cyl('hoodtip', J['head'], 'moss', .0, .07, .14, loc=(-.06, .33, 0), rot=(0, 0, .5))
    for z in (-.045, .045): sph('ey%d' % (z > 0), J['head'], 'eye_gold', .018, seg=8, loc=(.14, .14, z), outline=False)
    bw = emp('bow', J['wpnL']); BASE_ROT['bow'] = (0, 0, 0)
    for i, a in enumerate((-1, 1)):
        cyl('limb%d' % i, bw, 'wood', .014, .018, .32, loc=(-.04, a * .15, 0), rot=(0, 0, a * .35))

def M_brute():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.15, shW=.19, ua=.16, fa=.15, hipW=.1); rig_humanoid(P)
    limbs('hide', 'hide_d', P, 'hide', 'dark', 1.5)
    box('belly', J['hips'], 'hide_d', .26, .16, .34, loc=(0, .05, 0), bevel=.05)
    box('torso', J['chest'], 'hide', .3, .28, .42, loc=(0, .1, 0), bevel=.08)
    box('belt', J['hips'], 'leather', .28, .05, .36, loc=(0, .1, 0))
    for s, g in (('R', 1), ('L', -1)): sph('pau' + s, J['sh' + s], 'iron_d', .1, seg=14, scale=(1, .8, 1))
    sph('helmB', J['head'], 'iron_d', .17, seg=20, loc=(0, .13, 0))
    box('slitB', J['head'], 'slit', .04, .03, .16, loc=(.155, .13, 0), outline=False)
    for z in (-.04, .04): sph('ey%d' % (z > 0), J['head'], 'eye_or', .018, seg=8, loc=(.17, .13, z), outline=False)
    for g in (1, -1):
        cyl('horn%d' % (g > 0), J['head'], 'horn', .0, .045, .22, loc=(0, .28, g * .17), rot=(g * -.9, 0, 0))
    ax = emp('axe', J['wpn']); BASE_ROT['axe'] = (0, 0, 0)
    cyl('haft', ax, 'wood', .022, .022, .8, loc=(.25, 0, 0), rot=(0, 0, math.pi / 2))
    prism('head', ax, 'iron', [(.5, .0), (.7, 0), (.76, .2), (.64, .26), (.56, .06)], .03, rot=(math.pi / 2, 0, 0))
    prism('edge', ax, 'crack', [(.72, .14), (.76, .2), (.66, .26), (.64, .24)], .034, rot=(math.pi / 2, 0, 0), outline=False)

def M_knight():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.15, shW=.15, ua=.15, fa=.14, hipW=.08); rig_humanoid(P)
    limbs('plate_d', 'dark', P, 'plate', 'plate', 1.25)
    for s in 'RL': sph('pau' + s, J['sh' + s], 'plate', .08, seg=14, scale=(1, .8, 1))
    box('belly', J['hips'], 'dark', .2, .14, .26, loc=(0, .04, 0))
    box('torso', J['chest'], 'plate_d', .24, .26, .32, loc=(0, .08, 0), bevel=.05)
    box('chestp', J['chest'], 'plate', .05, .16, .22, loc=(.11, .1, 0))
    sph('helmK', J['head'], 'plate', .165, seg=20, loc=(0, .14, 0))
    box('visorK', J['head'], 'plate_d', .08, .08, .3, loc=(.11, .1, 0))
    box('slitK', J['head'], 'eye_ice', .02, .022, .2, loc=(.155, .135, 0), outline=False)
    cyl('crest', J['head'], 'iron_d', .015, .05, .16, loc=(0, .33, 0))
    sheet('capeK', J['chest'], 'char', [(.22, .26, -.03), (0, .34, -.05), (-.36, .42, -.08)], loc=(-.14, 0, 0))
    blade('sword', J['wpn'], .78, .1, 'steel', 'dark', guard=.18)

def M_hound():
    root = J['root']
    body = emp('body', root, (0, .3, 0)); emp('neck', body, (.2, .05, 0)); emp('head', J['neck'], (.1, .05, 0)); emp('tail', body, (-.24, .04, 0))
    for n, x, z in (('FR', .17, .08), ('FL', .17, -.08), ('BR', -.17, .08), ('BL', -.17, -.08)):
        emp('leg' + n, body, (x, -.02, z)); emp('knee' + n, J['leg' + n], (0, -.15, 0)); emp('foot' + n, J['knee' + n], (0, -.14, 0))
    sph('torso', body, 'ash', .16, seg=18, scale=(1.7, .9, .9))
    for i in range(4): box('crk%d' % i, body, 'crack', .012, .03, .17, loc=(-.12 + i * .075, .13, 0), rot=(0, 0, .25), outline=False)
    cyl('neckM', J['neck'], 'ash', .06, .08, .14, rot=(0, 0, -1.0))
    sph('skullH', J['head'], 'ash_l', .1, seg=16, scale=(1.1, .9, .9))
    box('snout', J['head'], 'ash_l', .14, .07, .09, loc=(.11, -.02, 0))
    for z in (-.05, .05):
        cyl('ear%d' % (z > 0), J['head'], 'ash', 0, .035, .09, loc=(-.02, .1, z))
        sph('eyeH%d' % (z > 0), J['head'], 'eye_or', .015, seg=8, loc=(.08, .03, z * .9), outline=False)
    cyl('tailM', J['tail'], 'ash', .015, .035, .22, loc=(-.08, .05, 0), rot=(0, 0, 1.1))
    for n in ('FR', 'FL', 'BR', 'BL'):
        cyl('th' + n, J['leg' + n], 'ash', .045, .035, .15, loc=(0, -.075, 0))
        cyl('sh' + n, J['knee' + n], 'ash', .03, .025, .14, loc=(0, -.07, 0))
        sph('pw' + n, J['foot' + n], 'ash_l', .035, seg=10, loc=(.02, 0, 0), scale=(1.4, .7, 1))

def M_ghoul():
    P = dict(th=.13, sh=.12, waist=.12, neck=.22, shY=.1, shW=.15, ua=.15, fa=.15, hipW=.08); rig_humanoid(P)
    limbs('ash', 'ash', P, 'ash_l', 'ash_l', 1.1)
    emp('belly', J['chest'], (.02, -.02, 0))
    sph('gut', J['belly'], 'ash', .19, seg=20, scale=(1, 1, 1.05))
    for i, (a, b) in enumerate(((.17, .05), (.12, -.08), (.15, .1))):
        box('gc%d' % i, J['belly'], 'crack', .02, .16, .03, loc=(a, b, (i - 1) * .07), rot=(.5 * (i - 1), 0, .3), outline=False)
    sph('headG', J['head'], 'ash_l', .12, seg=16, loc=(.05, .06, 0))
    for z in (-.04, .04): sph('ey%d' % (z > 0), J['head'], 'eye_gold', .018, seg=8, loc=(.16, .08, z), outline=False)
    emp('fx0', J['belly'], (0, 0, 0))

def M_caster():
    P = dict(th=.16, sh=.15, waist=.14, neck=.21, shY=.13, shW=.12, ua=.14, fa=.13, hipW=.07); rig_humanoid(P)
    limbs('violet', 'violet_d', P, 'violet_d', 'violet_d')
    cyl('robeC', J['hips'], 'violet', .12, .2, .34, loc=(0, -.12, 0))
    box('torso', J['chest'], 'violet', .18, .24, .24, loc=(0, .07, 0), bevel=.05)
    sph('face', J['head'], 'slit', .12, seg=18, loc=(.02, .13, 0))
    sph('hood', J['head'], 'violet', .16, seg=20, loc=(-.015, .14, 0), keep=lambda v: v.x < .07 or v.y > .08)
    cyl('hoodtip', J['head'], 'violet', 0, .08, .18, loc=(-.04, .34, 0), rot=(0, 0, .4))
    for z in (-.04, .04): sph('ey%d' % (z > 0), J['head'], 'eye_vio', .018, seg=8, loc=(.13, .13, z), outline=False)
    st = emp('staff', J['wpn']); BASE_ROT['staff'] = (0, 0, 0)
    cyl('pole', st, 'wood', .016, .016, .9, loc=(.15, 0, 0), rot=(0, 0, math.pi / 2))
    sph('orb', st, 'orb', .05, seg=12, loc=(.62, 0, 0), outline=False)
    emp('fx0', st, (.62, 0, 0))

def M_witch():
    P = dict(th=.15, sh=.14, waist=.14, neck=.22, shY=.13, shW=.13, ua=.15, fa=.14, hipW=.07); rig_humanoid(P)
    limbs('robe', 'robe_d', P, 'pale', 'robe_d')
    cyl('skirt', J['hips'], 'robe_d', .12, .26, .4, seg=10, loc=(0, -.14, 0))
    box('torso', J['chest'], 'robe', .18, .24, .24, loc=(0, .07, 0), bevel=.05)
    sph('faceW', J['head'], 'pale', .13, seg=18, loc=(.02, .13, 0))
    sph('hairW', J['head'], 'hair_d', .15, seg=18, loc=(-.03, .15, 0), keep=lambda v: v.x < .05 or v.y > .09)
    box('hairB', J['head'], 'hair_d', .1, .3, .26, loc=(-.1, .02, 0))
    for z in (-.045, .045): sph('ey%d' % (z > 0), J['head'], 'eye_or', .018, seg=8, loc=(.145, .13, z), outline=False)
    for i in range(5):
        cyl('cr%d' % i, J['head'], 'flame', 0, .03, .1 + (i % 2) * .05, loc=(-.02, .3 + (i % 2) * .02, (i - 2) * .055), outline=False)
    for s in 'RL': emp('fx' + s, J['hand' + s], (0, -.03, 0))

def M_oath():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.15, shW=.16, ua=.15, fa=.14, hipW=.08); rig_humanoid(P)
    limbs('char', 'char_d', P, 'char', 'char', 1.3)
    for s in 'RL': sph('pau' + s, J['sh' + s], 'char', .09, seg=14, scale=(1, .8, 1))
    box('belly', J['hips'], 'char_d', .2, .14, .28, loc=(0, .04, 0))
    box('torso', J['chest'], 'char', .26, .28, .34, loc=(0, .08, 0), bevel=.06)
    for i, (y, z) in enumerate(((.12, -.06), (.04, .05), (.16, .08))):
        box('oc%d' % i, J['chest'], 'crack', .02, .14, .025, loc=(.135, y, z), rot=(.4 * (i - 1), 0, 0), outline=False)
    sph('helmO', J['head'], 'char', .17, seg=20, loc=(0, .14, 0))
    box('visorO', J['head'], 'char_d', .08, .08, .3, loc=(.11, .1, 0))
    box('slitO', J['head'], 'eye_gold', .02, .024, .2, loc=(.16, .135, 0), outline=False)
    for g in (1, -1): cyl('hornO%d' % (g > 0), J['head'], 'iron_d', 0, .04, .24, loc=(-.02, .3, g * .15), rot=(g * -.7, 0, .3))
    sheet('capeO', J['chest'], 'cape_r', [(.22, .28, -.03), (0, .36, -.05), (-.4, .46, -.1)], loc=(-.15, 0, 0))
    g = blade('sword', J['wpn'], .95, .13, 'oblade', 'leather', guard=.22)
    box('edgeO', g, 'crack', .85, .012, .026, loc=(.48, 0, 0), outline=False)

MODELS = dict(skel=M_skel, shield=M_shield, archer=M_archer, brute=M_brute, knight=M_knight, hound=M_hound, ghoul=M_ghoul,
              caster=M_caster, witch=M_witch, oath=M_oath)

# ---------- 자세 ----------
D2R = math.pi / 180
def R(**k): return k

def walk_legs(p, amp=30, P=None):
    s = math.sin(p)
    return dict(legR=(0, 0, amp * s), legL=(0, 0, -amp * s), kneeR=(0, 0, -max(0, -s) * 50 - 8), kneeL=(0, 0, -max(0, s) * 50 - 8))

KNEEL = dict(legR=(0, 0, 80), kneeR=(0, 0, -85), legL=(0, 0, -15), kneeL=(0, 0, -95), chest=(0, 0, -25), head=(0, 0, -20))

def pose_style(style, anim, i):
    """관절 회전(도) + 'hipsY'(골반 높이 변화 비율) + 'scale'(부품 배율)"""
    q = {}
    if anim == 'idle': q['hipsY'] = -.03 * i
    if anim == 'move':
        p = i / 4 * 2 * math.pi; q.update(walk_legs(p)); q['hipsY'] = -.07 * abs(math.cos(p)); q['chest'] = (0, 0, -6)
    if anim == 'broken': q.update(KNEEL); q['hipsY'] = -.48
    sw = lambda a: math.sin(i / 4 * 2 * math.pi) * a if anim == 'move' else 0   # 팔 흔들기
    w = {'idle': 0, 'move': 0, 'wind': (i + 1) / 2, 'rec': 0, 'broken': 0}[anim]
    if style == 'sword':
        if anim == 'wind':
            q.update(shR=(-20 * w, 0, 30 + 120 * w), elR=(0, 0, 45 - 25 * w), wpn=(0, 0, -10 * w), chest=(0, -30 * w, 8 * w), shL=(15 * w, 0, 10 + 30 * w), elL=(0, 0, 30))
        elif anim == 'rec':
            q.update(shR=(10, 0, 55), elR=(0, 0, 5), wpn=(0, 0, -75), chest=(0, 30, -14), shL=(0, 0, -25), elL=(0, 0, 20))
        elif anim == 'broken':
            q.update(shR=(0, 0, 25), elR=(0, 0, 20), wpn=(0, 0, -25), shL=(0, 0, 20), elL=(0, 0, 10))
        else:
            q.update(shR=(-10, 0, 30 + sw(15)), elR=(0, 0, 45), wpn=(0, 0, 0), shL=(10, 0, 10 - sw(25)), elL=(0, 0, 30))
    elif style == 'spear':
        if anim == 'wind': q.update(shR=(-10, 0, 10 - 30 * w), elR=(0, 0, 80 + 20 * w), wpn=(0, 0, -90), chest=(0, -25 * w, 6 * w))
        elif anim == 'rec': q.update(shR=(-5, 0, 75), elR=(0, 0, 15), wpn=(0, 0, -90), chest=(0, 25, -12))
        elif anim == 'broken': q.update(shR=(0, 0, 10), elR=(0, 0, 10), wpn=(0, 0, -30))
        else: q.update(shR=(-10, 0, 20 + sw(8)), elR=(0, 0, 70), wpn=(0, 0, 10))   # 창을 세워 듦
        q.update(shL=(25, 0, 40 if anim != 'broken' else 10), elL=(0, 0, 55 if anim != 'broken' else 10))
        q['shieldE'] = (0, 0, 0)
    elif style == 'bow':
        if anim == 'wind': q.update(shL=(30, 0, 85), elL=(0, 0, 0), shR=(-30 * w, 0, 30 + 55 * w), elR=(0, 0, 60 - 200 * w), chest=(0, -20 * w, 0))
        elif anim == 'rec': q.update(shL=(30, 0, 80), elL=(0, 0, 0), shR=(-35, 0, 75), elR=(0, 0, -90), chest=(0, -15, 0))
        elif anim == 'broken': q.update(shL=(0, 0, 15), elL=(0, 0, 10), shR=(0, 0, 15), elR=(0, 0, 15))
        else: q.update(shL=(10, 0, 25 - sw(20)), elL=(0, 0, 30), shR=(0, 0, 15 + sw(20)), elR=(0, 0, 30))
        q['wpnL'] = (0, 0, 90)
    elif style == 'axe':
        if anim == 'wind': q.update(shR=(-20, 0, 40 + 130 * w), shL=(20, 0, 40 + 130 * w), elR=(0, 0, 50 - 30 * w), elL=(0, 0, 50 - 30 * w), wpn=(0, 0, 10), chest=(0, 0, 12 * w))
        elif anim == 'rec': q.update(shR=(-20, 0, 70), shL=(20, 0, 70), elR=(0, 0, 0), elL=(0, 0, 0), wpn=(0, 0, -70), chest=(0, 0, -22))
        elif anim == 'broken': q.update(shR=(0, 0, 20), shL=(0, 0, 20), elR=(0, 0, 10), elL=(0, 0, 10), wpn=(0, 0, -100))
        else: q.update(shR=(-25, 0, 30 + sw(8)), shL=(25, 0, 30 + sw(8)), elR=(0, 0, 55), elL=(0, 0, 55), wpn=(0, 0, 15))
    elif style == 'staff':
        if anim == 'wind': q.update(shR=(-10, 0, 20 + 130 * w), elR=(0, 0, 70 - 70 * w), wpn=(0, 0, -90 * w), shL=(-30 * w, 0, 20 + 60 * w), elL=(0, 0, 30))
        elif anim == 'rec': q.update(shR=(0, 0, 85), elR=(0, 0, 0), wpn=(0, 0, -90), chest=(0, 15, -10), shL=(0, 0, 0), elL=(0, 0, 20))
        elif anim == 'broken': q.update(shR=(0, 0, 10), elR=(0, 0, 30), wpn=(0, 0, 40))
        else: q.update(shR=(-10, 0, 20 + sw(6)), elR=(0, 0, 70), wpn=(0, 0, 0), shL=(10, 0, 10 - sw(20)), elL=(0, 0, 25))
    elif style == 'claw':
        q['chest'] = (0, 0, -22)
        if anim == 'wind': q.update(shR=(-60 * w, 0, 30), shL=(60 * w, 0, 30), elR=(0, 0, 40), elL=(0, 0, 40), chest=(0, 0, -5)); q['scale'] = {'belly': 1 + .3 * w}
        elif anim == 'rec': q.update(shR=(-10, 0, 80), shL=(10, 0, 80), elR=(0, 0, 10), elL=(0, 0, 10), chest=(0, 0, -35))
        elif anim == 'broken': q.update(shR=(0, 0, 5), shL=(0, 0, 5), chest=(0, 0, -45))
        else: q.update(shR=(-10, 0, 20 + sw(25)), shL=(10, 0, 20 - sw(25)), elR=(0, 0, 30), elL=(0, 0, 30))
    elif style == 'cast':
        q['hipsY'] = q.get('hipsY', 0) + (.28 if anim != 'broken' else 0)    # 떠 있음
        if anim == 'move': q.update(legR=(0, 0, 20), legL=(0, 0, 10), kneeR=(0, 0, -30), kneeL=(0, 0, -20), chest=(0, 0, -10))
        if anim == 'wind': q.update(shR=(-40, 0, 60 + 90 * w), shL=(40, 0, 60 + 90 * w), elR=(0, 0, 20), elL=(0, 0, 20), chest=(0, 0, 10 * w))
        elif anim == 'rec': q.update(shR=(-25, 0, 90), shL=(25, 0, 90), elR=(0, 0, 0), elL=(0, 0, 0), chest=(0, 0, -12))
        elif anim == 'broken': q.update(shR=(0, 0, 10), shL=(0, 0, 10))
        else: q.update(shR=(-45, 0, 30), shL=(45, 0, 30), elR=(0, 0, 40), elL=(0, 0, 40))
    return q

def pose_hound(anim, i):
    q = {}
    if anim == 'idle': q.update(body=(0, 0, 0), neck=(0, 0, 5 * i), tail=(0, 0, 10 * i))
    elif anim == 'move':
        p = i / 4 * 2 * math.pi; s, c = math.sin(p), math.cos(p)
        q.update(legFR=(0, 0, 40 * s), legFL=(0, 0, 40 * s - 15), legBR=(0, 0, -40 * s), legBL=(0, 0, -40 * s + 15),
                 kneeFR=(0, 0, -30 * max(0, -s)), kneeFL=(0, 0, -30 * max(0, -s)), kneeBR=(0, 0, 30 * max(0, s)), kneeBL=(0, 0, 30 * max(0, s)),
                 body=(0, 0, 6 * s), tail=(0, 0, 20 * c)); q['bodyY'] = .03 * abs(c)
    elif anim == 'wind':
        w = (i + 1) / 2
        q.update(body=(0, 0, -8 * w), neck=(0, 0, -20 * w), legFR=(0, 0, 30 * w), legFL=(0, 0, 30 * w), kneeFR=(0, 0, -70 * w), kneeFL=(0, 0, -70 * w),
                 legBR=(0, 0, 40 * w), legBL=(0, 0, 40 * w), kneeBR=(0, 0, -60 * w), kneeBL=(0, 0, -60 * w), tail=(0, 0, -30 * w)); q['bodyY'] = -.09 * w
    elif anim == 'rec':
        q.update(body=(0, 0, 10), neck=(0, 0, 15), legFR=(0, 0, 70), legFL=(0, 0, 60), legBR=(0, 0, -60), legBL=(0, 0, -50), tail=(0, 0, -20)); q['bodyY'] = .04
    elif anim == 'broken':
        q.update(body=(0, 0, 0), neck=(0, 0, -30), legFR=(-50, 0, 60), legFL=(50, 0, 60), legBR=(-50, 0, -60), legBL=(50, 0, -60)); q['bodyY'] = -.17
    return q

def apply_pose(typ, anim, i, d):
    for n, e in J.items():
        if n in ('root', 'conv'): continue
        e.location = BASE.get(n, e.location); e.rotation_euler = Euler(BASE_ROT.get(n, (0, 0, 0)), 'XYZ'); e.scale = (1, 1, 1)
    st = TYPES[typ]['style']
    q = pose_hound(anim, i) if st == 'hound' else pose_style(st, anim, i)
    for n, r in q.items():
        if n in ('hipsY', 'bodyY', 'scale'): continue
        if n in J:
            b = BASE_ROT.get(n, (0, 0, 0)); J[n].rotation_euler = Euler((b[0] + r[0] * D2R, b[1] + r[1] * D2R, b[2] + r[2] * D2R), 'XYZ')
    if 'hipsY' in q and 'hips' in J: J['hips'].location = BASE['hips'] * (1 + q['hipsY'])   # 다리 길이에 대한 비율
    if 'bodyY' in q: J['body'].location = BASE['body'] + Vector((0, q['bodyY'], 0))
    for n, s in q.get('scale', {}).items(): J[n].scale = (s, s, s)
    a = d * 2 * math.pi / DIRS
    J['root'].rotation_euler = Euler((0, -a, 0), 'XYZ')

# ---------- 장면 ----------
def E_build(typ):
    global COL, J, BASE, BASE_ROT, CAM, CUR, VIEWE
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        if m.name.startswith('K_'): bpy.data.materials.remove(m)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    MATS.clear(); glow_mats()
    sc = bpy.context.scene; COL = sc.collection; J = {}; BASE = {}; BASE_ROT = {}; CUR = typ
    conv = bpy.data.objects.new('E_conv', None); COL.objects.link(conv); conv.rotation_euler = (math.pi / 2, 0, 0)
    root = bpy.data.objects.new('E_root', None); COL.objects.link(root); root.parent = conv; root.rotation_mode = 'XYZ'; J['root'] = root
    MODELS[typ]()
    T = TYPES[typ]
    # 카메라 (플레이어와 같은 각도)
    el = math.asin(.56)
    cd = bpy.data.cameras.new('K_cam'); cd.type = 'ORTHO'; cd.sensor_fit = 'VERTICAL'; cd.clip_start = .1; cd.clip_end = 60
    CAM = bpy.data.objects.new('K_cam', cd); COL.objects.link(CAM); sc.camera = CAM
    dd = 20; pos = Vector((dd * math.cos(el) / math.sqrt(2), -dd * math.cos(el) / math.sqrt(2), dd * math.sin(el)))
    CAM.location = pos; CAM.rotation_euler = (-pos).to_track_quat('-Z', 'Y').to_euler()
    # 크기 맞춤: 머리 꼭대기 높이가 H(시점 단위)가 되도록 전체 배율
    apply_pose(typ, 'idle', 0, 2); cd.ortho_scale = 4; bpy.context.view_layer.update()
    top = max_screen_height(); s = T['H'] / top; root.scale = (s, s, s); bpy.context.view_layer.update()
    H = T['H']; VIEWE = dict(l=-(H * .9 + .35), r=H * .9 + .35, t=H * 1.22 + .2, b=-(H * .45 + .25))
    if typ == 'hound': VIEWE = dict(l=-.75, r=.75, t=.95, b=-.5)
    if typ in ('knight', 'oath', 'brute'): VIEWE = dict(l=-(H * 1.05 + .35), r=H * 1.05 + .35, t=H * 1.55 + .3, b=-(H * .7 + .4))   # 긴 무기
    cd.ortho_scale = VIEWE['t'] - VIEWE['b']
    cd.shift_x = (VIEWE['l'] + VIEWE['r']) / 2 / cd.ortho_scale; cd.shift_y = (VIEWE['t'] + VIEWE['b']) / 2 / cd.ortho_scale
    def sun(name, frm, power):
        ld = bpy.data.lights.new(name, 'SUN'); ld.energy = power; ld.use_shadow = False
        ob = bpy.data.objects.new(name, ld); COL.objects.link(ob); v = Vector(frm); ob.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
    sun('K_key', (-.6, -1.8, 2.2), 3.0); sun('K_rim', (-1.8, 1.6, 1.4), 1.2)
    w = sc.world or bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .35
    r = sc.render; r.engine = 'BLENDER_EEVEE'; r.film_transparent = True
    SSx = 2; r.resolution_x = round((VIEWE['r'] - VIEWE['l']) * T['R']) * SSx; r.resolution_y = round((VIEWE['t'] - VIEWE['b']) * T['R']) * SSx
    r.resolution_percentage = 100; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filter_size = 1.0
    try: sc.eevee.taa_render_samples = 16
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    return '%s: scale %.3f, %dx%d, objects %d' % (typ, s, r.resolution_x, r.resolution_y, len(bpy.data.objects))

def max_screen_height():
    """기준점(발밑)에서 가장 높은 꼭짓점까지 화면 높이 (시점 단위, 무기 제외)"""
    sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); r0 = world_to_camera_view(sc, CAM, J['root'].matrix_world.translation); best = 0
    skip = ('sword', 'spear', 'shaft', 'tip', 'axe', 'haft', 'head', 'edge', 'staff', 'pole', 'orb', 'bow', 'limb', 'plume', 'crest', 'horn', 'hoodtip', 'cr')
    for ob in bpy.data.objects:
        if ob.type != 'MESH' or any(ob.name.startswith(k) for k in skip) and ob.name not in ('headG',): continue
        mw = ob.matrix_world
        for v in ob.data.vertices:
            p = world_to_camera_view(sc, CAM, mw @ v.co); best = max(best, (p.y - r0.y) * CAM.data.ortho_scale)
    return best

def px(ob):
    sc = bpy.context.scene; v = world_to_camera_view(sc, CAM, ob.matrix_world.translation); T = TYPES[CUR]
    fw = (VIEWE['r'] - VIEWE['l']) * T['R']; fh = (VIEWE['t'] - VIEWE['b']) * T['R']
    return [round(v.x * fw, 2), round((1 - v.y) * fh, 2)]

def jobs_of(typ): return [(a, i, d) for a, n in ANIMS for i in range(n) for d in range(DIRS)]

def E_render(typ, start=0, end=999, folder=None):
    t0 = time.time(); out = os.path.join(EB, folder or typ); os.makedirs(out, exist_ok=True)
    ip = os.path.join(out, 'info.json'); info = json.load(open(ip)) if os.path.exists(ip) and start > 0 else {}
    T = TYPES[typ]; info['_'] = dict(R=T['R'], fw=round((VIEWE['r'] - VIEWE['l']) * T['R']), fh=round((VIEWE['t'] - VIEWE['b']) * T['R']), anims=ANIMS, dirs=DIRS)
    sc = bpy.context.scene; jb = jobs_of(typ)
    fxn = [n for n in ('fx0', 'fxR', 'fxL') if n in J]
    for a, i, d in jb[start:end]:
        apply_pose(typ, a, i, d); bpy.context.view_layer.update()
        key = '%s_%d_%d' % (a, i, d); info[key] = {'anchor': px(J['root']), 'fx': [px(J[n]) for n in fxn]}
        sc.render.filepath = os.path.join(out, key + '.png'); bpy.ops.render.render(write_still=True)
    json.dump(info, open(ip, 'w'))
    return '%s %d..%d of %d in %.1fs' % (typ, start, min(end, len(jb)), len(jb), time.time() - t0)

def E_test(typ, cells):
    """확인용: [(동작, i, 방향)] 을 build/enemies/test/ 에"""
    out = os.path.join(EB, 'test'); os.makedirs(out, exist_ok=True); sc = bpy.context.scene; names = []
    for a, i, d in cells:
        apply_pose(typ, a, i, d); bpy.context.view_layer.update()
        n = '%s_%s_%d_%d.png' % (typ, a, i, d); sc.render.filepath = os.path.join(out, n); bpy.ops.render.render(write_still=True); names.append(n)
    return names
