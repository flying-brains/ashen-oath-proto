# 잿빛 기사(knight) 정밀 모형: blender_enemies.py의 M_knight를 대체 (관절·자세·렌더 과정은 같음)
# Blender에서: exec(blender_enemies.py); exec(blender_brute.py); exec(blender_bosses.py); exec(이 파일); E_build('knight'); E_render('knight')
# 정면 막기(guard)를 하는 정예 → 왼팔에 연 문장 방패, 오른손에 장검. 재가 내려앉은 회색 판금, 차가운 흰 눈빛, 해진 잿빛 망토
# 도형 도우미(tube, lathe, spike, rivet, point_rot)는 blender_brute.py 것을 씀. 좌표는 Three 방식(앞 +X, 위 +Y, 오른쪽 +Z)
import bpy, math
from mathutils import Vector, Euler, Matrix

PAL.update(
    kplate=('#8d8e97', 0), kplate_d=('#5c5d67', 0), kplate_l=('#b9bac2', 0), kcloth=('#34323a', 0), kcloth_l=('#4a4750', 0),
    kcape=('#57545c', 0), kcape_d=('#38363e', 0), kleath=('#4c3a2e', 0), kleath_d=('#30241c', 0), ksilv=('#dfe2e8', .65),
    kplume=('#cfc9bf', 0), kplume_d=('#9a948b', 0), kashv=('#2a2830', 0), kblade=('#d6dae2', .6), kemb=('#7a7f8c', .3))

KN_SPIN = math.pi / 2   # 칼날 너비 방향을 자루 축으로 돌림 (서 있기·걷기는 아래 KN_REST로 칼 방향을 따로 풀어 냄)
# 휘두르기: 들어 올림(wind)→내려침(rec)의 칼끝 움직임 방향으로 날이 향하도록 Blender에서 잰 값 (도)
KN_SPIN_ANIM = {'wind': -35, 'rec': -82, 'broken': -58}

def M_knight():
    P = dict(th=.16, sh=.15, waist=.15, neck=.24, shY=.15, shW=.155, ua=.15, fa=.14, hipW=.08); rig_humanoid(P)
    hips, chest, head = J['hips'], J['chest'], J['head']

    # ---------- 다리: 사슬 위 넓적다리 판 + 둥근 무릎(날개판) + 정강이 + 겹판 신발 ----------
    for s, g in (('R', 1), ('L', -1)):
        lg, kn, ft = J['leg' + s], J['knee' + s], J['foot' + s]
        tube('thK' + s, lg, 'kcloth', [(0, 0, 0), (0, -P['th'] * .5, 0), (0, -P['th'], 0)], [.07, .064, .055], seg=14)
        lathe('cuisK' + s, lg, 'kplate', [(.072, -.015), (.08, -.035), (.074, -.12), (.066, -.14)], seg=16, a0=-1.7, a1=1.7, rot=(0, math.pi, 0))
        box('cuisRidge' + s, lg, 'kplate_l', .016, .1, .014, loc=(.078, -.075, 0), outline=False)
        sph('kneeK' + s, kn, 'kplate_l', .052, seg=16, loc=(.035, 0, 0), scale=(.8, 1, 1))
        lathe('kneeWing' + s, kn, 'kplate', [(.0, .03), (.05, .02), (.065, -.01), (.06, -.03)], seg=16, a0=-.9, a1=.9, loc=(.03, .0, 0), rot=(0, 0, -math.pi / 2))
        lathe('greaveK' + s, kn, 'kplate', [(.058, -.02), (.066, -.04), (.068, -.1), (.06, -P['sh'] + .012)], seg=16)
        box('greaveRidge' + s, kn, 'kplate_l', .016, .1, .012, loc=(.066, -.075, 0), outline=False)
        sph('sabK' + s, ft, 'kplate_d', .06, seg=14, loc=(.035, -.015, 0), scale=(1.7, .7, 1.1))
        for k in range(3): box('sabLamK%s%d' % (s, k), ft, 'kplate', .014, .022, .1, loc=(.02 + k * .035, .02 - k * .009, 0), rot=(0, 0, -.5), outline=False)
        box('spurK' + s, ft, 'ksilv', .04, .012, .012, loc=(-.07, .0, 0), outline=False)

    # ---------- 골반: 판금 허리 + 앞뒤 잿빛 천 + 칼집 고리 띠 ----------
    lathe('fauldK', hips, 'kplate_d', [(.145, .1), (.165, .06), (.175, -.02), (.168, -.04)], seg=24, scale=(.9, 1, 1.1))
    for j in range(8):
        a = (j + .5) / 8 * math.tau
        if abs(math.cos(a)) > .8: continue
        box('tassK%d' % j, hips, 'kplate', .1, .13, .018, loc=(.19 * math.cos(a), -.06, .21 * math.sin(a)), rot=(math.sin(a) * .25, -a + math.pi / 2, -math.cos(a) * .25))
        box('tassRim%d' % j, hips, 'ksilv', .1, .012, .02, loc=(.19 * math.cos(a), -.125, .21 * math.sin(a)), rot=(math.sin(a) * .25, -a + math.pi / 2, -math.cos(a) * .25), outline=False)
    sheet('tabFK', hips, 'kcape', [(.0, .13, 0), (-.13, .14, .015), (-.25, .13, .03), (-.29, .09, .035)], loc=(.165, 0, 0), rot=(0, 0, -.1))
    sheet('tabBK', hips, 'kcape_d', [(.02, .16, 0), (-.13, .17, -.02), (-.27, .15, -.03)], loc=(-.165, 0, 0), rot=(0, 0, .12))
    lathe('beltK', hips, 'kleath', [(.172, .06), (.182, .07), (.182, .105), (.172, .115)], seg=24, scale=(.92, 1, 1.12))
    box('buckleK', hips, 'ksilv', .025, .06, .07, loc=(.17, .088, 0), bevel=.008)
    box('frogK', hips, 'kleath_d', .05, .09, .03, loc=(.02, .03, -.2), rot=(0, 0, .3))          # 칼집 고리
    lathe('scabK', hips, 'kleath_d', [(.025, .0), (.03, -.04), (.028, -.3), (.012, -.34)], seg=10, loc=(.0, .0, -.215), rot=(0, 0, .55))
    cyl('scabTip', hips, 'ksilv', .014, .02, .03, seg=10, loc=(.16, -.27, -.215), rot=(0, 0, .55), outline=False)

    # ---------- 몸통: 흉갑(가운데 능선·은 테) + 사슬 겨드랑이 + 목가리개 + 가슴 문장(재 속 꺼진 별) ----------
    sph('bellyK', hips, 'kcloth', .15, seg=20, loc=(.0, .17, 0), scale=(.85, .8, 1.05))
    sph('torsoK', chest, 'kplate', .22, seg=28, loc=(.0, .12, 0), scale=(.76, .82, 1.04))
    lathe('plackK', chest, 'kplate_d', [(.155, -.07), (.17, -.035), (.175, .015), (.165, .035)], seg=24, a0=-1.15, a1=1.15, scale=(1.05, 1, 1.12))
    lathe('plackRim', chest, 'ksilv', [(.166, .03), (.172, .036), (.168, .044)], seg=24, a0=-1.1, a1=1.1, scale=(1.05, 1, 1.12))
    for i in range(3):   # 배 겹판
        lathe('lamK%d' % i, hips, 'kplate', [(.15 - i * .004, .2 - i * .035), (.158 - i * .004, .185 - i * .035), (.152 - i * .004, .17 - i * .035)], seg=22, a0=-1.3, a1=1.3, scale=(.92, 1, 1.1))
    # 가슴 문장: 은빛 테 원 안의 꺼진 별 (얇은 판 + 꼭짓점 가시)
    em = emp('emblemK', chest, (.165, .15, 0)); em.rotation_euler = (0, 0, .12); BASE_ROT['emblemK'] = (0, 0, .12)
    cyl('embDisc', em, 'kashv', .065, .065, .012, seg=24, rot=(0, 0, math.pi / 2), outline=False)
    lathe('embRing', em, 'ksilv', [(.058, -.008), (.066, -.008), (.066, .008), (.058, .008)], seg=24, rot=(0, 0, math.pi / 2), outline=False)
    for k in range(4):
        a = k * math.pi / 2
        prism('embStar%d' % k, em, 'kplate_l', [(0, -.016), (.058, 0), (0, .016)], .014, loc=(.006, 0, 0), rot=(a, -math.pi / 2, 0), outline=False)
    sph('embCore', em, 'eye_ice', .014, seg=10, loc=(.008, 0, 0), outline=False)
    # 목가리개(겹판)
    lathe('gorgetK', chest, 'kplate_l', [(.085, .3), (.125, .285), (.155, .235), (.148, .205)], seg=24)
    for k in range(2): lathe('gorLamK%d' % k, chest, 'kplate', [(.15 - k * .012, .225 + k * .028), (.155 - k * .014, .242 + k * .028)], seg=24, outline=False)
    lathe('gorRimK', chest, 'ksilv', [(.148, .205), (.152, .202), (.15, .196)], seg=24, outline=False)

    # ---------- 어깨: 둥근 견갑 3겹 + 은 테 + 오른쪽은 세운 목보호판 ----------
    for s, g in (('R', 1), ('L', -1)):
        pe = emp('pauK' + s, J['sh' + s], (0, .03, .02 * g)); pe.rotation_euler = (-.42 * g, 0, 0); BASE_ROT['pauK' + s] = (-.42 * g, 0, 0)
        lathe('pauKA' + s, pe, 'kplate', [(.0, .1), (.07, .095), (.125, .065), (.155, .01), (.16, -.035)], seg=24)
        lathe('pauKB' + s, pe, 'kplate_d', [(.152, -.02), (.172, -.055), (.176, -.09)], seg=24, a0=-2.1, a1=2.1)
        lathe('pauKC' + s, pe, 'kplate', [(.168, -.075), (.186, -.11), (.186, -.135)], seg=24, a0=-1.8, a1=1.8)
        lathe('pauKRim' + s, pe, 'ksilv', [(.157, -.03), (.165, -.026), (.165, -.016)], seg=24, outline=False)
        lathe('pauKRim2' + s, pe, 'ksilv', [(.184, -.13), (.19, -.128), (.19, -.12)], seg=24, a0=-1.8, a1=1.8)
        rivet('pauKRv' + s, pe, (.0, .1, 0), .016)
    # 오른 어깨 목보호판(칼 쪽을 막는 세운 판)
    box('haute', J['pauKR'], 'kplate_l', .16, .07, .014, loc=(.0, .12, -.07), rot=(-.25, 0, 0), bevel=.006)

    # ---------- 팔: 판금 + 팔꿈치 날개판 + 손가락 마디 장갑 ----------
    for s, g in (('R', 1), ('L', -1)):
        sh, el, hd = J['sh' + s], J['el' + s], J['hand' + s]
        tube('uaK' + s, sh, 'kcloth', [(0, 0, 0), (0, -P['ua'], 0)], [.062, .055], seg=14)
        lathe('rereK' + s, sh, 'kplate', [(.062, -.045), (.068, -.065), (.066, -.12), (.06, -.14)], seg=14)
        sph('elbowK' + s, el, 'kplate_l', .05, seg=14, loc=(-.02, 0, 0))
        lathe('couter' + s, el, 'kplate', [(.0, .03), (.045, .02), (.06, -.01), (.055, -.03)], seg=14, a0=-1.0, a1=1.0, loc=(-.03, 0, 0), rot=(0, 0, math.pi / 2))
        lathe('vambK' + s, el, 'kplate', [(.052, -.02), (.058, -.04), (.06, -.11), (.066, -.13), (.072, -.15)], seg=14)
        lathe('cuffK' + s, el, 'ksilv', [(.07, -.135), (.075, -.14), (.074, -.15)], seg=14, outline=False)
        sph('gauntK' + s, hd, 'kplate_d', .052, seg=14, loc=(0, -.01, 0), scale=(1, 1.1, 1.1))
        for f in range(4): sph('knK%s%d' % (s, f), hd, 'kplate', .018, seg=8, loc=(.042, -.04, (f - 1.5) * .024), scale=(1.1, 1, .9), outline=False)
        sph('thmK' + s, hd, 'kplate_d', .019, seg=8, loc=(.043, .0, .04 * -g))

    # ---------- 투구: 아멧형(둥근 머리 + 돌출 면갑) + 가로 눈 틈 + 숨구멍 + 은 이마띠 + 잿빛 깃 장식 ----------
    cyl('neckK', head, 'kcloth', .075, .085, .1, loc=(0, -.01, 0))
    sph('helmK', head, 'kplate', .168, seg=30, loc=(0, .15, 0), keep=lambda v: v.y > -.14, scale=(1.04, 1.04, .98))
    box('combK', head, 'kplate', .2, .03, .014, loc=(-.03, .31, 0), bevel=.006)                       # 가운데 능선(볏)
    sph('visorK', head, 'kplate_l', .15, seg=26, loc=(.05, .125, 0), keep=lambda v: v.x > .04, scale=(1.0, .8, 1.02))
    sph('beavorK', head, 'kplate_d', .14, seg=24, loc=(.045, .05, 0), keep=lambda v: v.x > .0 and v.y < .05, scale=(.98, .85, 1.08))
    box('slitK', head, 'eye_ice', .02, .022, .2, loc=(.183, .158, 0), outline=False)                         # 눈 틈: 차가운 흰 빛
    box('slitShade', head, 'kashv', .02, .012, .22, loc=(.18, .174, 0), outline=False)
    for j in range(6):   # 숨구멍 (얼굴 오른쪽 아래)
        box('brK%d' % j, head, 'kashv', .012, .01, .028, loc=(.175 - j * .004, .1 - j * .013, .05 + (j % 2) * .028), rot=(0, -.35, 0), outline=False)
    lathe('browK', head, 'kplate_d', [(.152, .2), (.163, .205), (.163, .222), (.152, .228)], seg=30, scale=(1.04, 1, .98), outline=False)
    for s in (1, -1): rivet('helmRv%d' % (s > 0), head, (.03, .12, .16 * s), .016)
    cyl('plumeSock', head, 'ksilv', .018, .024, .04, seg=10, loc=(-.08, .3, 0), rot=(0, 0, .7), outline=False)
    tube('plumeK', head, 'kplume', [(-.09, .31, 0), (-.18, .37, 0), (-.28, .34, 0), (-.34, .22, 0), (-.35, .1, 0)], [.022, .045, .048, .035, .008], seg=12)
    tube('plumeK2', head, 'kplume_d', [(-.1, .3, .025), (-.2, .33, .04), (-.28, .26, .045), (-.31, .14, .04)], [.015, .03, .028, .006], seg=10, outline=False)

    # ---------- 망토: 어깨에서 내려오는 해진 잿빛 망토 (두 겹 + 찢긴 끝) + 은 걸쇠 ----------
    for k, (z, w, ln) in enumerate(((-.1, .15, .56), (.0, .17, .64), (.1, .15, .52))):
        sheet('capeK%d' % k, chest, 'kcape' if k != 1 else 'kcape_d', [(.24, w, -.02), (.0, w * 1.08, -.04), (-ln * .6, w * 1.15, -.06), (-ln, w * 1.1, -.08)],
              loc=(-.17, 0, z), rot=(0, 0, .1))
    for k, z in enumerate((-.19, -.06, .06, .19)): spike('capeTatK%d' % k, chest, 'kcape_d', (-.21 - .015 * k, -.33 + .05 * (k % 2), z), (-.12, -1, 0), .035, .08, seg=5)
    for s in (1, -1):
        sph('claspK%d' % (s > 0), chest, 'ksilv', .028, seg=12, loc=(.02, .26, .14 * s), scale=(.6, 1, 1))

    # ---------- 방패: 왼 팔뚝에 단 연(鳶) 방패 — 정면 막기 ----------
    shE = emp('shieldK', J['elL'], (.05, -.08, -.07)); BASE_ROT['shieldK'] = (0, 0, 0)
    face = emp('shieldKF', shE, (0, 0, 0)); face.rotation_euler = (0, math.pi / 2 + .25, 0); BASE_ROT['shieldKF'] = (0, math.pi / 2 + .25, 0)
    sh_pts = [(x, y) for y, x in [(.2, 0), (.17, .15), (.08, .17), (-.1, .15), (-.24, 0), (-.1, -.15), (.08, -.17), (.17, -.15)]]   # (너비 X, 높이 Y), 아래로 뾰족
    prism('shieldBody', face, 'kplate_d', sh_pts, .03, loc=(0, 0, 0))
    inner = [(x * .86, y * .86 - .008) for x, y in sh_pts]
    prism('shieldFace', face, 'kcape', inner, .012, loc=(0, 0, .018), outline=False)
    prism('shieldRim', face, 'ksilv', [(x * .97, y * .97) for x, y in sh_pts], .02, loc=(0, 0, .005), outline=False)
    # 문장: 세로 은 띠 + 꺼진 별
    box('shBand', face, 'kplate_l', .045, .34, .01, loc=(0, -.02, .026), outline=False)
    box('shBar', face, 'kplate_l', .24, .04, .01, loc=(0, .06, .026), outline=False)
    sph('shBoss', face, 'ksilv', .035, seg=12, loc=(0, .06, .03), scale=(1, 1, .5), outline=False)
    for k in range(4): rivet('shRv%d' % k, face, ((-.12, .12, -.12, .12)[k], (.13, .13, -.05, -.05)[k], .022), .011)

    # ---------- 장검: 은빛 날 + 가운데 홈 + 십자 코등이 + 가죽 손잡이 + 둥근 손잡이머리 ----------
    sw = emp('sword', J['wpn']); BASE_ROT['sword'] = (0, 0, 0)
    sp = emp('swordSpinK', sw); BASE_ROT['swordSpinK'] = (KN_SPIN, 0, 0); sp.rotation_euler = (KN_SPIN, 0, 0)
    cyl('kGrip', sp, 'kleath', .02, .02, .19, loc=(-.055, 0, 0), rot=(0, 0, math.pi / 2))
    for j in range(4): cyl('kWrap%d' % j, sp, 'kleath_d', .023, .023, .01, loc=(-.12 + j * .045, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('kPommel', sp, 'ksilv', .036, seg=12, loc=(-.165, 0, 0), scale=(.9, 1, 1))
    tube('kGuard', sp, 'ksilv', [(.03, -.17, 0), (.04, -.08, 0), (.045, 0, 0), (.04, .08, 0), (.03, .17, 0)], [.014, .02, .026, .02, .014], seg=10)
    for s in (1, -1): sph('kGuardEnd%d' % (s > 0), sp, 'ksilv', .022, seg=10, loc=(.03, .17 * s, 0))
    L, Wd = .86, .055   # 날: 로컬 X가 칼끝, Y가 날 너비, Z가 두께
    bl = [(.06, -Wd * .9), (.1, -Wd), (.06 + L * .84, -Wd * .82), (.06 + L, 0), (.06 + L * .84, Wd * .82), (.1, Wd), (.06, Wd * .9)]
    prism('kBlade', sp, 'kblade', bl, .02)
    box('kFuller', sp, 'kplate_d', L * .62, .016, .024, loc=(.1 + L * .31, 0, 0), outline=False)
    sph('kRicasso', sp, 'ksilv', .02, seg=8, loc=(.08, 0, 0), scale=(1, 1.6, 1.2), outline=False)

MODELS['knight'] = M_knight
TYPES['knight']['H'] = 1.6

# 서 있기·걷기: 칼끝을 위로 세워 몸 앞에 들고(날은 정면), 방패는 앞으로. 손 회전은 칼 방향(몸 기준)에서 풀어 냄
KN_REST = dict(blade=(.28, 1, .1), edge=(1, -.25, 0))
_apply_pose_k0 = apply_pose
def apply_pose(typ, anim, i, d):
    _apply_pose_k0(typ, anim, i, d)
    if typ != 'knight': return
    for s in 'RL': J['pauK' + s].scale = (.85, .85, .85)   # 견갑 크기 (apply_pose가 배율을 되돌리므로 여기서)
    spin = math.radians(KN_SPIN_ANIM[anim]) if anim in KN_SPIN_ANIM else KN_SPIN
    J['swordSpinK'].rotation_euler = (spin, 0, 0)
    if anim in ('idle', 'move'):
        bpy.context.view_layer.update()
        R0 = J['root'].matrix_world.to_3x3().normalized()
        bx = (R0 @ Vector(KN_REST['blade'])).normalized(); ey = R0 @ Vector(KN_REST['edge']); ey = (ey - bx * ey.dot(bx)).normalized()
        Mw = Matrix((bx, ey, bx.cross(ey))).transposed()        # 칼 기준: X=칼끝, Y=날 너비
        Mh = J['wpn'].matrix_world.to_3x3().normalized()
        J['sword'].rotation_euler = (Mh.inverted() @ Mw @ Matrix.Rotation(spin, 3, 'X').inverted()).to_euler('XYZ')
