# 보스 정밀 모형: 재의 마녀(witch), 맹세를 깬 자(oath). blender_enemies.py의 M_witch·M_oath를 대체
# Blender에서: exec(blender_enemies.py); exec(blender_brute.py); exec(이 파일); E_build('witch'); E_render('witch')
# 도형 도우미(tube, lathe, spike, rivet, point_rot)는 blender_brute.py 것을 씀. 좌표는 Three 방식(앞 +X, 위 +Y, 오른쪽 +Z)
import bpy, math
from mathutils import Vector, Euler

PAL.update(
    wskin=('#e8d8c8', 0), wskin_d=('#b8a090', 0), wrobe=('#3a1418', 0), wrobe_d=('#220c10', 0), wrobe_l=('#5a2024', 0),
    whair=('#16101a', 0), wbone=('#d8ccb4', 0), wgold=('#c89a48', .4), wash=('#4a4046', 0), wlip=('#5a1c24', 0),
    oplate=('#2c2a32', .15), oplate_d=('#1c1a22', .1), oplate_l=('#45424c', .2), orust=('#6a3a28', 0), ocape=('#5a1418', 0),
    ocape_d=('#380c10', 0), ogold=('#8a6a3a', .35), ochain=('#55565e', .45), oparch=('#cdb48a', 0), owax=('#8a1a1a', .2))

# ======================= 재의 마녀 =======================
def M_witch():
    P = dict(th=.15, sh=.14, waist=.14, neck=.22, shY=.13, shW=.13, ua=.15, fa=.14, hipW=.07); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']

    # 치마: 안치마(통) + 뒤로 갈라진 겉치마 + 찢어진 밑단 + 밑단의 불씨
    lathe('skirtIn', hips, 'wrobe_d', [(.1, .04), (.12, -.05), (.17, -.2), (.23, -.36), (.26, -.44), (.0, -.44)], seg=28)
    lathe('skirtOut', hips, 'wrobe', [(.11, .06), (.135, -.04), (.19, -.2), (.26, -.36), (.3, -.46)], seg=24, a0=.75, a1=TAU - .75)
    for j in range(22):
        a = j / 22 * TAU; ln = .07 + .05 * ((j * 7) % 5) / 4
        r = .26 if abs(math.cos(a)) > .73 and math.cos(a) > 0 else .29
        spike('tat%d' % j, hips, 'wrobe_d' if j % 2 else 'wrobe', (r * math.cos(a), -.43, r * math.sin(a)), (math.cos(a) * .25, -1, math.sin(a) * .25), .045, ln, seg=6)
        if j % 3 == 0:
            sph('tatEmb%d' % j, hips, 'flame', .014, seg=8, loc=((r + .02) * math.cos(a), -.45 - ln * .8, (r + .02) * math.sin(a)), outline=False)
    for j in range(5):   # 밑단을 따라 타오르는 금
        a = (j / 5 + .1) * TAU
        box('hemCrack%d' % j, hips, 'crack', .012, .12, .02, loc=(.255 * math.cos(a), -.36, .255 * math.sin(a)), rot=(0, -a, .3 * ((j % 2) * 2 - 1)), outline=False)
    # 앞자락 장식 천
    sheet('apron', hips, 'wrobe_l', [(.03, .12, 0), (-.12, .13, .01), (-.26, .14, .02), (-.38, .13, .03)], loc=(.15, 0, 0), rot=(0, 0, -.18))
    for j, y in enumerate((-.1, -.2, -.3)): sph('apronGem%d' % j, hips, 'crack', .012, seg=8, loc=(.172 + (-y) * .19, y, 0), outline=False)

    # 허리: 코르셋 + 불씨 끈 + 사슬 허리띠 + 해골 장신구
    lathe('corset', chest, 'wrobe_l', [(.1, -.12), (.115, -.08), (.11, .0), (.13, .08), (.14, .13)], seg=24, scale=(.85, 1, 1))
    for k in range(4):
        y = -.09 + k * .05
        box('lace%d' % k, chest, 'crack', .006, .006, .06, loc=(.118 + (y > 0) * .01, y, 0), rot=(.6 * (k % 2 * 2 - 1), 0, 0), outline=False)
    lathe('beltW', hips, 'wbone', [(.11, .06), (.118, .065), (.118, .085), (.11, .09)], seg=24, outline=False)
    for j in range(10):
        a = (j / 10 - .5) * 2.6 + math.pi * .5 * 0
        sph('chainW%d' % j, hips, 'wgold', .012, seg=8, loc=(.12 * math.cos(a) + .01, .07 - .04 * math.cos(a * 1.4) ** 2 + .04, .12 * math.sin(a)), scale=(1, .6, 1.4), outline=False)
    sph('charm', hips, 'wbone', .035, seg=12, loc=(.12, -.02, .06), scale=(.7, 1, .9))
    for z in (.05, .07): sph('charmEye%d' % (z > .06), hips, 'eye_or', .008, seg=6, loc=(.145, -.012, z), outline=False)

    # 가슴·어깨: 가는 몸통 + 짧은 어깨 망토(재빛 깃털) + 세운 뼈 옷깃
    sph('bust', chest, 'wrobe', .13, seg=22, loc=(0, .1, 0), scale=(.78, .95, 1.05))
    sph('neckline', chest, 'wskin', .07, seg=14, loc=(.06, .17, 0), scale=(.6, .7, 1), outline=False)
    lathe('mantle', chest, 'wash', [(.06, .23), (.13, .2), (.18, .14), (.2, .07)], seg=22, a0=math.pi * .3, a1=TAU - math.pi * .3)
    for j in range(13):
        a = math.pi * .35 + (TAU - math.pi * .7) * j / 12
        spike('feather%d' % j, chest, 'wash' if j % 2 else 'whair', (.19 * math.cos(a), .08, .19 * math.sin(a)), (math.cos(a), -1.3, math.sin(a)), .03, .1, seg=6)
    for j in range(9):   # 머리 뒤로 부채처럼 선 뼈 옷깃
        a = math.pi + (j / 8 - .5) * 2.4
        d = Vector((math.cos(a) * .55, 1, math.sin(a) * .75))
        spike('collar%d' % j, chest, 'wbone', (.1 * math.cos(a), .2, .11 * math.sin(a)), d, .022, .2 + .07 * (1 - abs(j - 4) / 4), seg=8)
    lathe('collarBand', chest, 'wgold', [(.1, .19), (.115, .2), (.115, .225), (.1, .235)], seg=22, outline=False)
    sph('pendant', chest, 'crack', .026, seg=12, loc=(.1, .15, 0), scale=(.6, 1.3, 1), outline=False)
    lathe('pendantRim', chest, 'wgold', [(.0, -.04), (.03, -.03), (.035, .0), (.03, .03), (.0, .04)], seg=12, loc=(.1, .15, 0), rot=(0, 0, math.pi / 2), scale=(1, .45, 1), outline=False)

    # 팔: 가는 소매 + 팔꿈치에서 늘어지는 넓은 소매 + 긴 손톱의 창백한 손
    for s, g in (('R', 1), ('L', -1)):
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        sph('shW' + s, sh, 'wrobe', .055, seg=12)
        tube('uaW' + s, sh, 'wrobe', [(0, 0, 0), (0, -P['ua'], 0)], [.045, .04], seg=12)
        tube('faW' + s, el, 'wskin', [(0, 0, 0), (0, -P['fa'], 0)], [.028, .024], seg=10)
        lathe('sleeve' + s, el, 'wrobe', [(.032, .02), (.045, -.04), (.07, -.1), (.088, -.14)], seg=18)
        lathe('sleeveIn' + s, el, 'wrobe_d', [(.03, -.06), (.06, -.1), (.08, -.135)], seg=14, outline=False)
        for j in range(6):
            a = (j / 6) * TAU
            spike('slvTat%s%d' % (s, j), el, 'wrobe', (.082 * math.cos(a), -.14, .082 * math.sin(a)), (math.cos(a) * .3, -1, math.sin(a) * .3), .022, .04 + .03 * (j % 2), seg=5)
        lathe('cuff' + s, el, 'wgold', [(.03, -.12), (.034, -.125), (.034, -.14), (.03, -.145)], seg=12, outline=False)
        sph('palm' + s, hd, 'wskin', .036, seg=12, loc=(0, -.015, 0), scale=(.8, 1.1, 1))
        for f in range(4):
            z = (f - 1.5) * .017 * g
            tube('fngW%s%d' % (s, f), hd, 'wskin', [(.01, -.035, z), (.025, -.075, z * 1.2), (.05, -.1, z * 1.3)], [.009, .007, .004], seg=6, outline=False)
            spike('nail%s%d' % (s, f), hd, 'whair', (.05, -.1, z * 1.3), (1, -.6, 0), .005, .025, seg=5, outline=False)
        tube('thmW' + s, hd, 'wskin', [(.015, -.02, .025 * -g), (.045, -.04, .035 * -g)], [.009, .006], seg=6, outline=False)
        sph('palmFire' + s, hd, 'flame', .03, seg=10, loc=(.02, -.06, 0), outline=False)
        emp('fx' + s, hd, (.02, -.06, 0))

    # 머리: 갸름한 얼굴 + 빛나는 눈 + 긴 흑발 + 가시 왕관과 불꽃
    sph('faceW', head, 'wskin', .125, seg=24, loc=(.02, .13, 0), scale=(1, 1.06, .95))
    sph('chinW', head, 'wskin', .07, seg=14, loc=(.07, .06, 0), scale=(.9, .9, 1))
    for z in (-.045, .045):
        sph('eyeW%d' % (z > 0), head, 'eye_or', .024, seg=10, loc=(.135, .14, z), scale=(.5, .8, 1.25), outline=False)
        box('brow%d' % (z > 0), head, 'whair', .01, .01, .05, loc=(.135, .175, z * 1.05), rot=(.3 * (1 if z > 0 else -1), 0, 0), outline=False)
        box('tear%d' % (z > 0), head, 'wash', .006, .05, .008, loc=(.14, .1, z), outline=False)   # 재 눈물 자국
    box('lips', head, 'wlip', .008, .012, .03, loc=(.14, .07, 0), outline=False)
    sph('hairCap', head, 'whair', .14, seg=24, loc=(-.01, .15, 0), keep=lambda v: v.x < .04 or v.y > .07, scale=(1.02, 1.05, 1.02))
    for s in (1, -1):   # 얼굴 옆 머리 + 뒤로 길게 흐르는 머리 가닥
        tube('lock%d' % (s > 0), head, 'whair', [(.07, .17, .11 * s), (.08, .06, .13 * s), (.06, -.06, .12 * s), (.03, -.16, .1 * s)], [.035, .035, .028, .01], seg=10)
    for k in range(7):
        z = (k / 6 - .5) * .22; ln = .5 + .06 * (k % 3)
        tube('hairL%d' % k, head, 'whair', [(-.06, .2, z), (-.13, .08, z * 1.2), (-.16, -.1, z * 1.35), (-.17, .2 - ln, z * 1.4)], [.045, .05, .04, .012], seg=10)
    # 왕관: 검은 가시 고리 + 가운데 불씨 보석 + 불꽃
    lathe('crownBand', head, 'whair', [(.12, .22), (.135, .23), (.135, .26), (.12, .27)], seg=24, scale=(1.02, 1, .98))
    for j in range(11):
        a = (j / 11) * TAU; h = .1 if j % 2 == 0 else .06
        if math.cos(a) > .9: h = .15
        spike('crSp%d' % j, head, 'whair', (.13 * math.cos(a), .26, .13 * math.sin(a)), (math.cos(a) * .25, 1, math.sin(a) * .25), .022, h, seg=6)
    sph('crGem', head, 'crack', .022, seg=10, loc=(.14, .25, 0), scale=(.5, 1.2, 1), outline=False)
    for j in range(7):
        a = (j / 7) * TAU + .2; h = .1 + .07 * ((j * 3) % 4) / 3
        cyl('crFl%d' % j, head, 'flame', 0, .035, h, seg=8, loc=(.1 * math.cos(a), .3 + h / 2, .1 * math.sin(a)), rot=(math.sin(a) * .2, 0, -math.cos(a) * .2), outline=False)
    cyl('crFlC', head, 'flame', 0, .05, .2, seg=10, loc=(.0, .37, 0), outline=False)
    cyl('crFlI', head, 'eye_gold', 0, .03, .12, seg=8, loc=(.0, .34, 0), outline=False)

    # 몸 둘레를 떠도는 불씨
    for j, (x, y, z, r) in enumerate(((.15, .02, .22, .018), (-.12, .2, -.2, .014), (.05, -.2, -.26, .02), (-.2, -.05, .18, .013), (.2, .3, -.12, .012))):
        sph('cinder%d' % j, chest, 'flame', r, seg=8, loc=(x, y, z), outline=False)

MODELS['witch'] = M_witch

# ======================= 맹세를 깬 자 =======================
SW_SPIN = math.pi / 2   # 칼날 너비 방향을 자루 축으로 돌림 (날이 정면을 향하도록 Blender에서 맞춤)

def M_oath():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.16, shW=.18, ua=.15, fa=.14, hipW=.085); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']

    # 다리: 판금 정강이 + 가시 무릎 + 쇠 신발
    for s, g in (('R', 1), ('L', -1)):
        lg, kn, ft = J['leg' + s], J['knee' + s], J['foot' + s]
        tube('thO' + s, lg, 'oplate_d', [(0, 0, 0), (0, -P['th'] * .5, 0), (0, -P['th'], 0)], [.075, .07, .06], seg=14)
        lathe('cuisse' + s, lg, 'oplate', [(.075, -.02), (.082, -.04), (.075, -.12), (.068, -.14)], seg=16, a0=-1.6, a1=1.6, rot=(0, math.pi, 0))
        sph('kneeO' + s, kn, 'oplate_l', .055, seg=14, loc=(.035, 0, 0), scale=(.8, 1, 1))
        spike('kneeSpO' + s, kn, 'oplate_l', (.075, .0, 0), (1, .5, 0), .02, .07, seg=8)
        lathe('greave' + s, kn, 'oplate', [(.06, -.02), (.068, -.04), (.07, -.1), (.062, -P['sh'] + .01)], seg=16)
        box('greaveRidge' + s, kn, 'oplate_l', .02, .11, .015, loc=(.068, -.07, 0), outline=False)
        sph('sabaton' + s, ft, 'oplate', .062, seg=14, loc=(.04, -.015, 0), scale=(1.7, .7, 1.1))
        for k in range(3): box('sabLam%s%d' % (s, k), ft, 'oplate_l', .012, .02, .1, loc=(.03 + k * .035, .02 - k * .008, 0), rot=(0, 0, -.5), outline=False)

    # 골반: 판금 치마(앞뒤 판) + 찢어진 붉은 허리천 + 맹세 문서
    lathe('fauld', hips, 'oplate_d', [(.15, .1), (.17, .06), (.18, -.02), (.17, -.04)], seg=24, scale=(.9, 1, 1.12))
    for j in range(6):
        a = (j + .5) / 6 * TAU
        if abs(math.cos(a)) > .85: continue
        box('tasset%d' % j, hips, 'oplate', .11, .14, .02, loc=(.2 * math.cos(a), -.06, .22 * math.sin(a)), rot=(math.sin(a) * .3, -a + math.pi / 2, -math.cos(a) * .3))
    sheet('loinF', hips, 'ocape', [(.0, .16, 0), (-.12, .17, .015), (-.24, .15, .03), (-.3, .1, .04)], loc=(.17, 0, 0), rot=(0, 0, -.1))
    sheet('loinB', hips, 'ocape_d', [(.02, .2, 0), (-.12, .21, -.02), (-.26, .18, -.03)], loc=(-.17, 0, 0), rot=(0, 0, .12))
    lathe('beltO', hips, 'orust', [(.18, .06), (.19, .07), (.19, .11), (.18, .12)], seg=24, scale=(.92, 1, 1.12))
    box('buckleO', hips, 'ogold', .03, .07, .08, loc=(.18, .09, 0), bevel=.01)
    sph('buckleGem', hips, 'crack', .015, seg=8, loc=(.196, .09, 0), outline=False)
    for k in range(4): sph('chO%d' % k, hips, 'ochain', .016, seg=8, loc=(.12 - k * .005, .06 - k * .04, -.17 - k * .01), scale=(1, 1.5, .5) if k % 2 else (.5, 1.5, 1), outline=False)
    box('scroll', hips, 'oparch', .015, .14, .07, loc=(.11, -.14, -.2), rot=(.15, .2, .1), bevel=.004)
    box('scrollBurn', hips, 'orust', .016, .03, .07, loc=(.11, -.22, -.21), rot=(.15, .2, .1), outline=False)
    cyl('seal', hips, 'owax', .03, .03, .012, seg=12, loc=(.125, -.1, -.198), rot=(0, 0, math.pi / 2), outline=False)
    box('sealCrack', hips, 'crack', .004, .05, .004, loc=(.133, -.1, -.198), rot=(.5, 0, 0), outline=False)

    # 몸통: 두툼한 흉갑 + 가운데 등줄 + 갈라진 틈에서 새는 불빛 + 목가리개
    sph('belly', hips, 'oplate_d', .16, seg=20, loc=(.0, .17, 0), scale=(.85, .8, 1.05))
    sph('torsoO', chest, 'oplate', .23, seg=26, loc=(.0, .12, 0), scale=(.78, .82, 1.05))
    box('ridgeO', chest, 'oplate_l', .03, .3, .03, loc=(.175, .1, 0), rot=(0, 0, .12), outline=False)
    lathe('plackart', chest, 'oplate_l', [(.16, -.06), (.175, -.03), (.18, .02), (.17, .04)], seg=24, a0=-1.1, a1=1.1, scale=(1.05, 1, 1.15))
    for i, (y, z, rz, ln) in enumerate(((.16, -.07, .5, .14), (.08, .06, -.4, .16), (.2, .09, .2, .1), (.02, -.03, .8, .1), (.12, .0, -.1, .08))):
        box('ocrack%d' % i, chest, 'crack', .012, ln, .018, loc=(.18 - abs(z) * .1, y, z), rot=(rz, 0, 0), outline=False)
    sph('heartCore', chest, 'flame', .03, seg=10, loc=(.175, .13, -.02), outline=False)
    lathe('gorget', chest, 'oplate_l', [(.08, .3), (.13, .28), (.16, .23), (.15, .2)], seg=22)
    for k in range(3): lathe('gorLam%d' % k, chest, 'oplate', [(.155 - k * .01, .23 + k * .025), (.16 - k * .012, .245 + k * .025)], seg=22, outline=False)

    # 어깨: 겹판 견갑 + 부러진 가시 + 늘어진 사슬
    for s, g in (('R', 1), ('L', -1)):
        pe = emp('pau' + s, J['sh' + s], (0, .03, .02 * g)); pe.rotation_euler = (-.45 * g, 0, 0); BASE_ROT['pau' + s] = (-.45 * g, 0, 0)
        lathe('pauA' + s, pe, 'oplate', [(.0, .11), (.08, .105), (.14, .07), (.17, .01), (.175, -.04)], seg=22)
        lathe('pauB' + s, pe, 'oplate_d', [(.165, -.02), (.19, -.06), (.195, -.1)], seg=22, a0=-2.2, a1=2.2)
        lathe('pauC' + s, pe, 'oplate', [(.185, -.08), (.205, -.12), (.205, -.15)], seg=22, a0=-1.9, a1=1.9)
        lathe('pauRim' + s, pe, 'ogold', [(.17, -.035), (.18, -.03), (.18, -.02)], seg=22, outline=False)
        spike('pauSpO%sa' % s, pe, 'oplate_l', (.0, .09, -.02 * g), (-.3, 1, -.4 * g), .04, .2)
        spike('pauSpO%sb' % s, pe, 'oplate_l', (.06, .07, .03 * g), (.2, 1, .3 * g), .03, .09 if s == 'R' else .14)   # 하나는 부러짐
        for k in range(5):
            sph('pauCh%s%d' % (s, k), pe, 'ochain', .014, seg=8, loc=(.12 - k * .06, -.03 - .05 * math.sin(k / 4 * math.pi), .14), scale=(1.4, .6, 1) if k % 2 else (.6, 1, 1.4), outline=False)

    # 팔: 판금 + 팔꿈치 덮개 + 손가락 마디 갑주
    for s, g in (('R', 1), ('L', -1)):
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        tube('uaO' + s, sh, 'oplate_d', [(0, 0, 0), (0, -P['ua'], 0)], [.065, .058], seg=14)
        lathe('rerebrace' + s, sh, 'oplate', [(.065, -.04), (.07, -.06), (.068, -.12), (.062, -.14)], seg=14)
        sph('elbowO' + s, el, 'oplate_l', .055, seg=14, loc=(-.02, 0, 0))
        spike('elSp' + s, el, 'oplate_l', (-.055, .0, 0), (-1, .3, 0), .018, .06, seg=8)
        lathe('vambrace' + s, el, 'oplate', [(.055, -.02), (.062, -.04), (.064, -.11), (.07, -.13), (.075, -.15)], seg=14)
        box('vbCrack' + s, el, 'crack', .008, .07, .012, loc=(.063, -.08, 0), rot=(.3 * g, 0, 0), outline=False)
        sph('gaunt' + s, hd, 'oplate', .055, seg=14, loc=(0, -.01, 0), scale=(1, 1.1, 1.1))
        for f in range(4):
            z = (f - 1.5) * .025
            sph('knuck%s%d' % (s, f), hd, 'oplate_l', .02, seg=8, loc=(.045, -.04, z), scale=(1.1, 1, .9), outline=False)
        sph('thmO' + s, hd, 'oplate', .02, seg=8, loc=(.045, .0, .04 * -g))
    sph('emberFist', J['handL'], 'flame', .03, seg=10, loc=(.03, -.07, 0), outline=False)
    emp('fxL', J['handL'], (.03, -.07, 0))

    # 투구: 덮인 큰 투구 + T자 틈의 금빛 + 뒤로 휜 뿔 + 부러진 가시 관
    cyl('neckO', head, 'oplate_d', .08, .09, .1, loc=(0, -.01, 0))
    sph('helmO', head, 'oplate', .175, seg=28, loc=(0, .15, 0), keep=lambda v: v.y > -.15, scale=(1.05, 1.05, 1))
    sph('helmJaw', head, 'oplate_d', .14, seg=22, loc=(.05, .06, 0), keep=lambda v: v.x > -.03, scale=(.95, .8, 1.1))
    box('visorRidge', head, 'oplate_l', .04, .24, .03, loc=(.165, .12, 0), rot=(0, 0, .1), outline=False)
    box('slitH', head, 'eye_gold', .02, .028, .22, loc=(.178, .165, 0), outline=False)
    box('slitV', head, 'eye_gold', .02, .12, .028, loc=(.185, .1, 0), outline=False)
    for j in range(5): box('breathO%d' % j, head, 'char_d', .01, .012, .05, loc=(.16, .03 + j * .0, -.1 + j * .05) if False else (.15, .05 - (j % 2) * .02, (j - 2) * .04), outline=False)
    lathe('helmBand', head, 'ogold', [(.177, .19), (.185, .2), (.185, .225), (.177, .235)], seg=28, scale=(1.05, 1, 1), outline=False)
    for j in range(9):   # 부러진 가시 관
        a = math.pi * .5 + (j / 8) * math.pi * 1.0 + math.pi * .0
        a = (j / 9) * TAU + .35
        h = (.13, .06, .1, .04, .12, .07, .05, .11, .08)[j]
        spike('cornO%d' % j, head, 'oplate_l', (.16 * math.cos(a), .27, .16 * math.sin(a)), (math.cos(a) * .3, 1, math.sin(a) * .3), .025, h, seg=6)
    for s in (1, -1):
        pts = [(-.02, .2, .15 * s), (-.05, .3, .24 * s), (-.12, .4, .27 * s), (-.22, .45, .24 * s), (-.3, .43, .2 * s)]
        tube('hornO%d' % (s > 0), head, 'oplate_l', pts, [.05, .045, .035, .022, .004], seg=12)
        tube('hornRing%d' % (s > 0), head, 'ogold', [Vector(pts[1]) - Vector((0, .01, .01 * s)), Vector(pts[1]) + Vector((0, .01, .01 * s))], [.05, .05], seg=12, outline=False)
    tube('plumeO', head, 'ocape_d', [(-.1, .3, 0), (-.22, .34, 0), (-.32, .26, 0), (-.36, .1, 0)], [.03, .05, .04, .01], seg=10)   # 시든 깃털 장식

    # 망토: 넓게 찢어진 붉은 망토 (길이가 다른 세 갈래)
    for k, (z, w, ln) in enumerate(((-.17, .2, .5), (0, .22, .62), (.17, .2, .44))):
        sheet('capeO%d' % k, chest, 'ocape' if k != 1 else 'ocape_d', [(.24, w, -.02), (.0, w * 1.1, -.04), (-ln * .6, w * 1.2, -.06), (.24 - ln - .24, w * 1.15, -.08)],
              loc=(-.18, 0, z), rot=(0, 0, .12))
    for k, z in enumerate((-.2, -.07, .07, .2)): spike('capeTat%d' % k, chest, 'ocape_d', (-.2 - .02 * k, -.25 - .07 * (k % 2), z), (-.15, -1, 0), .04, .1, seg=5)

    # 대검: 검은 날 + 불타는 날끝선 + 처진 코등이 + 불씨 보석 손잡이머리
    sw = emp('sword', J['wpn']); BASE_ROT['sword'] = (0, 0, 0)
    sp = emp('swordSpin', sw); BASE_ROT['swordSpin'] = (SW_SPIN, 0, 0); sp.rotation_euler = (SW_SPIN, 0, 0)
    cyl('swordGrip', sp, 'orust', .022, .022, .2, loc=(-.06, 0, 0), rot=(0, 0, math.pi / 2))
    for j in range(4): cyl('swordWrap%d' % j, sp, 'oplate_d', .025, .025, .012, loc=(-.13 + j * .05, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('swordPommel', sp, 'ogold', .04, seg=12, loc=(-.18, 0, 0), scale=(1, 1, .8))
    sph('swordPomGem', sp, 'crack', .02, seg=8, loc=(-.2, 0, 0), outline=False)
    tube('swordGuard', sp, 'ogold', [(-.02, 0, -.16), (.04, 0, -.1), (.05, 0, 0), (.04, 0, .1), (-.02, 0, .16)], [.012, .022, .03, .022, .012], seg=10)
    sph('swordGuardGem', sp, 'crack', .02, seg=8, loc=(.055, 0, 0), outline=False)
    L, Wd = 1.05, .085
    bl = [(.06, -Wd * .8), (.12, -Wd), (.06 + L * .82, -Wd * .9), (.06 + L, 0), (.06 + L * .82, Wd * .9), (.12, Wd), (.06, Wd * .8)]
    prism('swordBlade', sp, 'oblade', bl, .03, rot=(math.pi / 2, 0, 0))
    for s in (1, -1):   # 날끝선 (불빛)
        prism('swordEdge%d' % (s > 0), sp, 'crack', [(.13, s * Wd * .98), (.06 + L * .82, s * Wd * .88), (.06 + L * .97, s * .012), (.06 + L * .82, s * Wd * .74), (.13, s * Wd * .84)][::s], .033, rot=(math.pi / 2, 0, 0), outline=False)
    box('swordFuller', sp, 'oplate_d', L * .6, .034, .02, loc=(.12 + L * .3, 0, 0), outline=False)
    for k in range(3): sph('swordRune%d' % k, sp, 'crack', .009, seg=6, loc=(.2 + k * .12, 0, 0), scale=(1.5, 1, 1), outline=False)

MODELS['oath'] = M_oath

# 서 있기·걷기: 대검을 몸 옆으로 낮게 끌듯 듦 (칼끝은 뒤쪽 아래, 날은 정면을 향함). 칼 방향을 몸 기준으로 정해 손 회전을 풀어 냄
OATH_REST = dict(blade=(-.52, -.34, .78), edge=(1, .6, 0))
_apply_pose0 = apply_pose
def apply_pose(typ, anim, i, d):
    _apply_pose0(typ, anim, i, d)
    if typ != 'oath': return
    if anim in ('idle', 'move'):
        sw = math.sin(i / 4 * TAU) * 6 if anim == 'move' else 0
        b = BASE_ROT
        J['shR'].rotation_euler = Euler(((-18) * D2R, 0, (12 + sw) * D2R), 'XYZ'); J['elR'].rotation_euler = Euler((0, 0, 25 * D2R), 'XYZ')
        bpy.context.view_layer.update()
        R0 = J['root'].matrix_world.to_3x3().normalized()
        bx = (R0 @ Vector(OATH_REST['blade'])).normalized(); ez = R0 @ Vector(OATH_REST['edge']); ez = (ez - bx * ez.dot(bx)).normalized()
        from mathutils import Matrix
        Mw = Matrix((bx, bx.cross(ez) * -1, ez)).transposed()   # 칼(회전 전) 기준: X=날 방향, Z=날 너비
        Ms = Matrix.Rotation(SW_SPIN, 3, 'X')
        Mh = J['wpn'].matrix_world.to_3x3().normalized()
        Mloc = Mh.inverted() @ Mw @ Ms.inverted()
        J['sword'].rotation_euler = Mloc.to_euler('XYZ')
