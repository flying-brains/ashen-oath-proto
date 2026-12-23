# 이등신 기사 플레이어를 Blender에서 만들고, sprite-gen.js가 내보낸 자세(tools/build/poses.json)대로 8방향 렌더링한다.
# Blender에서: exec(open(r'<이 파일>').read()); build(); render_frames(0, 424)
# 무기별: build('hammer') · build('twin') → poses-<무기>.json 을 읽고 frames-<무기>/ 에 렌더
# 좌표: 관절과 부품은 Three.js 방식(앞 +X, 위 +Y, 오른쪽 +Z)으로 두고, 맨 위 빈 객체가 Blender(Z 위)로 돌려 준다.
import bpy, bmesh, json, math, os
from mathutils import Matrix, Vector, Quaternion, Euler
from bpy_extras.object_utils import world_to_camera_view

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else r'C:\Users\chaos\claude_code_001\ashen-oath-proto\tools'
BUILD = os.path.join(HERE, 'build')
OUTLINE = .011          # 외곽선 두께 (월드 단위)
HEAD = .75             # 머리(투구) 크기 비율
SHADE_AT = .62          # 이 밝기보다 어두우면 그늘 색 (조명 세기와 함께 맞춤)

def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c) + (1,)

# ---------- 재질: 계단식 명암(툰) + 금속 반짝임 ----------
MATS = {}
def toon(name, hexcol, spec=0.0, shadow=.62):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new('K_' + name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = lambda t, x, y: (lambda n: (setattr(n, 'location', (x, y)), n)[1])(nt.nodes.new(t))
    out = N('ShaderNodeOutputMaterial', 900, 0)
    dif = N('ShaderNodeBsdfDiffuse', -600, 100); dif.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = N('ShaderNodeShaderToRGB', -400, 100); nt.links.new(dif.outputs[0], s2r.inputs[0])
    ramp = N('ShaderNodeValToRGB', -200, 100); cr = ramp.color_ramp; cr.interpolation = 'CONSTANT'
    cr.elements[0].position = 0; cr.elements[0].color = (shadow, shadow * .96, shadow * 1.04, 1)
    cr.elements[1].position = SHADE_AT; cr.elements[1].color = (1, 1, 1, 1)
    nt.links.new(s2r.outputs[0], ramp.inputs[0])
    mul = N('ShaderNodeVectorMath', 100, 100); mul.operation = 'MULTIPLY'
    mul.inputs[0].default_value = srgb(hexcol)[:3]; nt.links.new(ramp.outputs[0], mul.inputs[1])
    last = mul.outputs[0]
    if spec > 0:
        gl = N('ShaderNodeBsdfGlossy', -600, -200); gl.inputs['Roughness'].default_value = .2
        s2 = N('ShaderNodeShaderToRGB', -400, -200); nt.links.new(gl.outputs[0], s2.inputs[0])
        r2 = N('ShaderNodeValToRGB', -200, -200); c2 = r2.color_ramp; c2.interpolation = 'CONSTANT'
        c2.elements[0].color = (0, 0, 0, 1); c2.elements[1].position = .85; c2.elements[1].color = (spec, spec, spec, 1)
        nt.links.new(s2.outputs[0], r2.inputs[0])
        add = N('ShaderNodeVectorMath', 300, 0); add.operation = 'ADD'
        nt.links.new(last, add.inputs[0]); nt.links.new(r2.outputs[0], add.inputs[1]); last = add.outputs[0]
    em = N('ShaderNodeEmission', 600, 0); nt.links.new(last, em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    MATS[name] = m; return m

def outline_mat():
    if 'outline' in MATS: return MATS['outline']
    m = bpy.data.materials.new('K_outline'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = srgb('#1c1418')
    out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    MATS['outline'] = m; return m

PAL = dict(silver=('#cdd2dc', .55), silver_d=('#8e95a5', .35), black=('#2c2a33', 0), brown=('#7a4a2a', 0), gold=('#e0ad48', .45),
           red=('#d82a3e', 0), red_d=('#8c1828', 0), skin=('#f7d4ba', 0), hair=('#6e3a20', 0), eye=('#3b1e14', 0), white=('#ffffff', 0),
           slit=('#16131c', 0), blade=('#e4e8ef', .6), fuller=('#a3aab8', .3), grip=('#5e3620', 0))

# ---------- 기하 도우미 (Three 방식 로컬 좌표) ----------
RX = Matrix.Rotation(-math.pi / 2, 4, 'X')      # Blender 기본(Z축) 도형 → Y축으로 세움

def _obj(name, bm, parent, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, outline=True, bevel=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); COL.objects.link(ob)
    ob.parent = parent; ob.location = loc; ob.rotation_euler = Euler(rot, 'XYZ'); ob.scale = scale
    me.materials.append(toon(mat, *PAL[mat]))
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    if outline:
        me.materials.append(outline_mat())
        s = ob.modifiers.new('outline', 'SOLIDIFY'); s.thickness = OUTLINE / max(scale); s.offset = 1
        s.use_flip_normals = True; s.use_rim = False; s.material_offset = 1
    return ob

def cyl(name, parent, mat, rt, rb, h, seg=16, **k):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rb, radius2=rt, depth=h)
    bmesh.ops.transform(bm, matrix=RX, verts=bm.verts); return _obj(name, bm, parent, mat, **k)

def sph(name, parent, mat, r, seg=20, keep=None, **k):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r)
    bmesh.ops.transform(bm, matrix=RX, verts=bm.verts)
    if keep:   # keep(v) 가 거짓인 꼭짓점 제거 (반구 등)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v.co)], context='VERTS')
    return _obj(name, bm, parent, mat, **k)

def box(name, parent, mat, w, h, d, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    k.setdefault('smooth', False); k.setdefault('bevel', min(w, h, d) * .25); return _obj(name, bm, parent, mat, **k)

def prism(name, parent, mat, pts, depth, **k):   # XY 평면 다각형을 Z로 두께
    bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]; f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    k.setdefault('smooth', False); return _obj(name, bm, parent, mat, **k)

def sheet(name, parent, mat, rows, **k):          # 망토: 위→아래 줄마다 (y, 너비, 앞쪽 굽힘)
    bm = bmesh.new(); grid = []
    for y, w, bend in rows:
        row = []
        for j in range(9):
            z = (j / 8 - .5) * w; x = bend * (2 * z / w) ** 2
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for j in range(8): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj(name, bm, parent, mat, outline=False, **k)
    t = ob.modifiers.new('thick', 'SOLIDIFY'); t.thickness = .014; t.offset = 0
    ob.data.materials.append(outline_mat())
    s = ob.modifiers.new('outline', 'SOLIDIFY'); s.thickness = OUTLINE; s.offset = 1; s.use_flip_normals = True; s.use_rim = False; s.material_offset = 1
    return ob

# ---------- 장면 ----------
def build(weapon='great'):
    global COL, J, POSES, CAM, WEAPON, SUF
    WEAPON = weapon; SUF = '' if weapon == 'great' else '-' + weapon
    POSES = json.load(open(os.path.join(BUILD, 'poses%s.json' % SUF), encoding='utf-8'))
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        if m.name.startswith('K_'): bpy.data.materials.remove(m)
    MATS.clear()
    sc = bpy.context.scene; COL = sc.collection
    # 관절 빈 객체
    J = {}
    conv = bpy.data.objects.new('J_conv', None); COL.objects.link(conv); conv.rotation_euler = (math.pi / 2, 0, 0)
    root = bpy.data.objects.new('J_root', None); COL.objects.link(root); root.parent = conv; root.rotation_mode = 'QUATERNION'
    J['root'] = root
    for name, par in POSES['nodes']:
        e = bpy.data.objects.new('J_' + name, None); COL.objects.link(e); e.empty_display_size = .03
        e.parent = J[par]; e.rotation_mode = 'QUATERNION'; J[name] = e
    set_pose(0, 1)
    build_body()
    # 머리 크기: 목 관절째 줄이고, 외곽선 두께는 그대로 보이게 되돌림
    J['neck'].scale = (HEAD,) * 3
    for ob in J['neck'].children_recursive:
        for md in ob.modifiers:
            if md.type == 'SOLIDIFY': md.thickness /= HEAD
    # 카메라: 게임 투영과 같은 고도·방향의 직교 카메라
    R, V = POSES['R'], POSES['view']; el = POSES['el']
    cd = bpy.data.cameras.new('K_cam'); cd.type = 'ORTHO'; cd.sensor_fit = 'VERTICAL'; cd.ortho_scale = V['t'] - V['b']
    cd.clip_start = .1; cd.clip_end = 60
    CAM = bpy.data.objects.new('K_cam', cd); COL.objects.link(CAM); sc.camera = CAM
    d = 20; pos = Vector((d * math.cos(el) / math.sqrt(2), -d * math.cos(el) / math.sqrt(2), d * math.sin(el)))
    CAM.location = pos; CAM.rotation_euler = (-pos).to_track_quat('-Z', 'Y').to_euler()
    cd.shift_x = (V['l'] + V['r']) / 2 / cd.ortho_scale; cd.shift_y = (V['t'] + V['b']) / 2 / cd.ortho_scale
    # 조명: 화면 왼쪽 위 앞에서 주광, 뒤에서 약한 테두리 빛 (그림자는 끔: 깔끔한 툰 명암)
    def sun(name, frm, power):
        ld = bpy.data.lights.new(name, 'SUN'); ld.energy = power; ld.use_shadow = False
        ob = bpy.data.objects.new(name, ld); COL.objects.link(ob)
        v = Vector(frm); ob.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
    sun('K_key', (-.6, -1.8, 2.2), 3.0); sun('K_rim', (-1.8, 1.6, 1.4), 1.2)
    w = sc.world or bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .35
    r = sc.render; r.engine = 'BLENDER_EEVEE'; r.film_transparent = True
    r.resolution_x = POSES['fw'] * POSES['ss']; r.resolution_y = POSES['fh'] * POSES['ss']; r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filter_size = 1.0
    try: sc.eevee.taa_render_samples = 16
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    return 'built %d objects' % len(bpy.data.objects)

def build_body():
    P = J
    # 골반: 검은 바지, 갈색 허리띠, 금 버클, 은 허리 갑옷 자락(붉은 테)
    sph('hips', P['pelvis'], 'black', .1, loc=(0, -.03, 0), scale=(1.05, .95, 1.3))
    cyl('belt', P['pelvis'], 'brown', .112, .112, .04, loc=(0, .03, 0), scale=(.85, 1, 1.08))
    box('buckle', P['pelvis'], 'gold', .025, .055, .065, loc=(.098, .03, 0))
    sph('gem', P['pelvis'], 'red', .016, seg=10, loc=(.112, .03, 0), outline=False)
    for s in (1, -1):
        box('tasF%d' % s, P['pelvis'], 'silver', .016, .1, .085, loc=(.088, -.045, .05 * s), rot=(0, -.25 * s, .18))
        box('tasFr%d' % s, P['pelvis'], 'red', .018, .02, .087, loc=(.1, -.1, .05 * s), rot=(0, -.25 * s, .18), outline=False)
        box('tasS%d' % s, P['pelvis'], 'silver', .08, .1, .016, loc=(0, -.045, .118 * s), rot=(.2 * s, 0, 0))
    # 몸통: 검은 속옷 위 둥근 가슴판, 금 테, 붉은 목도리
    cyl('under', P['spine'], 'black', .11, .095, .2, loc=(0, .1, 0), scale=(.9, 1, 1.1))
    sph('chest', P['spine'], 'silver', .125, loc=(.018, .125, 0), scale=(.78, .9, 1.02))
    box('chestTrim', P['spine'], 'gold', .012, .1, .018, loc=(.115, .12, 0), bevel=0, outline=False)
    box('chestGem', P['spine'], 'red', .014, .03, .03, loc=(.118, .15, 0), outline=False)
    cyl('scarf', P['spine'], 'red', .088, .102, .06, loc=(0, .222, 0))
    box('scarfTail', P['spine'], 'red', .02, .1, .05, loc=(-.09, .17, .04), rot=(.3, 0, -.4))
    for s, n in ((1, 'R'), (-1, 'L')):
        sph('pauldron' + n, P['spine'], 'silver', .088, keep=lambda v: v.y > -.01, loc=(0, .2, .165 * s), rot=(-.4 * s, 0, 0), scale=(1.05, .95, 1))
        sph('pauldronR2' + n, P['spine'], 'red', .078, keep=lambda v: v.y > -.01, loc=(0, .17, .19 * s), rot=(-.75 * s, 0, 0), scale=(1, .8, .9))
        cyl('pauldronRim' + n, P['spine'], 'gold', .09, .09, .014, loc=(0, .197, .166 * s), rot=(-.4 * s, 0, 0), outline=False)
    # 머리: 얼굴을 완전히 덮는 둥근 투구. 가로 눈구멍 + 세로 숨구멍(T자), 가운데 능선, 금 이마띠
    nk = P['neck']; HC, HR = (-.005, .165, 0), .2           # 투구 중심·반지름
    sph('helmet', nk, 'silver', HR, seg=28, keep=lambda v: v.y > -.165, loc=HC, scale=(1.02, 1, 1))
    sph('helmChin', nk, 'silver', .15, seg=22, keep=lambda v: v.x > -.02 and v.y < .04, loc=(.045, .055, 0), scale=(.95, .9, 1.1))
    cyl('helmRim', nk, 'silver_d', .17, .158, .035, seg=28, loc=(-.012, .012, 0), scale=(1, 1, 1.05))
    cyl('browBand', nk, 'gold', .2045, .2045, .028, seg=32, loc=(HC[0], .215, 0), scale=(1.02, 1, 1), outline=False)
    def on_face(y, z, r=HR * 1.02 + .002):   # 투구 앞면 위 점과 그 점에서 바깥을 향하는 회전(Y축)
        dy = y - HC[1]; x = math.sqrt(max(r * r - dy * dy - z * z, 0)); a = math.atan2(z, x)
        return (HC[0] + x * 1.0, y, z), (0, -a, 0)
    for z in [-.1 + .025 * k for k in range(9)]:          # 눈구멍: 앞면을 따라 휘는 굵은 가로 틈
        loc, rot = on_face(.18, z); box('eyeSlit%d' % round(z * 1000), nk, 'slit', .03, .036, .028, loc=loc, rot=rot, outline=False, bevel=0)
    for y in (.142, .118, .094, .07):                      # 숨구멍: 가운데 세로 틈 (T자)
        loc, rot = on_face(y, 0); box('breath%d' % round(y * 1000), nk, 'slit', .03, .026, .02, loc=loc, rot=rot, outline=False, bevel=0)
    sph('crest', nk, 'silver_d', HR * 1.035, seg=32, keep=lambda v: v.y > .01, loc=HC, scale=(1.02, 1, .09))   # 정수리를 앞뒤로 가르는 능선
    for s in (1, -1):
        cyl('helmRivet%d' % s, nk, 'gold', .03, .03, .016, seg=12, loc=(-.01, .15, .203 * s), rot=(math.pi / 2, 0, 0), outline=False)
        sph('cheekRivet%d' % s, nk, 'gold', .011, seg=8, loc=on_face(.06, .09 * s)[0], outline=False)
    cyl('plumeBase', nk, 'gold', .026, .03, .04, seg=12, loc=(-.01, .365, 0))
    sph('plume1', nk, 'red', .05, seg=14, loc=(-.06, .41, 0), rot=(0, 0, .55), scale=(2.1, .75, .7))
    sph('plume2', nk, 'red', .045, seg=14, loc=(-.15, .37, 0), rot=(0, 0, 1.0), scale=(1.9, .65, .6))
    sph('plume3', nk, 'red_d', .038, seg=12, loc=(-.2, .31, 0), rot=(0, 0, 1.35), scale=(1.6, .6, .5))
    # 팔: 검은 소매, 은 팔꿈치, 붉은 띠 두른 은 팔보호대, 검은 장갑
    for n in ('R', 'L'):
        cyl('sleeve' + n, P['ua' + n], 'black', .042, .038, .15, loc=(0, -.07, 0))
        sph('elbow' + n, P['el' + n], 'silver', .043, seg=14)
        cyl('bracer' + n, P['fa' + n], 'silver', .044, .053, .11, loc=(0, -.075, 0))
        cyl('bracerBand' + n, P['fa' + n], 'red', .055, .055, .022, loc=(0, -.11, 0), outline=False)
        sph('glove' + n, P['hand' + n], 'black', .046, seg=14, scale=(1, 1.1, 1))
    {'great': build_great, 'hammer': build_hammer, 'twin': build_twin}[WEAPON]()
    # 다리: 검은 허벅지, 은 무릎·정강이(붉은 띠), 은 장화
    for n in ('R', 'L'):
        cyl('thigh' + n, P['th' + n], 'black', .05, .046, .19, loc=(0, -.09, 0))
        sph('knee' + n, P['sn' + n], 'silver', .05, seg=14, loc=(.022, 0, 0))
        cyl('greave' + n, P['sn' + n], 'silver', .05, .06, .16, loc=(0, -.095, 0))
        cyl('greaveBand' + n, P['sn' + n], 'red', .052, .052, .02, loc=(0, -.03, 0), outline=False)
        sph('boot' + n, P['foot' + n], 'silver', .06, seg=16, loc=(.035, -.01, 0), scale=(1.75, .75, 1.05))
        box('sole' + n, P['foot' + n], 'brown', .2, .02, .11, loc=(.035, -.045, 0))
        box('toe' + n, P['foot' + n], 'red', .03, .03, .07, loc=(.12, -.012, 0), rot=(0, 0, -.5), outline=False)
    # 망토: 두 마디, 몸 쪽으로 감싸듯 굽음
    sheet('cape1', P['cape1'], 'red', [(0, .26, .04), (-.1, .3, .06), (-.205, .33, .08)])
    sheet('cape2', P['cape2'], 'red', [(0, .33, .08), (-.11, .37, .09), (-.22, .41, .1)])

def build_great():
    P = J
    # 대검: 칼자루(갈색), 금 손잡이 장식, 넓은 칼날과 홈
    sw = P['sword']
    cyl('grip', sw, 'grip', .022, .022, .21, seg=12, rot=(0, 0, math.pi / 2))
    sph('pommel', sw, 'gold', .034, seg=12, loc=(-.115, 0, 0))
    box('guard', sw, 'gold', .045, .31, .055, loc=(.12, 0, 0))
    for s in (1, -1): box('guardEnd%d' % s, sw, 'gold', .06, .04, .06, loc=(.12, .16 * s, 0), rot=(0, 0, .785))
    sph('guardGem', sw, 'red', .02, seg=10, loc=(.12, 0, .03), outline=False)
    prism('blade', sw, 'blade', [(.14, -.08), (.9, -.08), (1.0, .0), (.93, .08), (.14, .08)], .03)
    box('fuller', sw, 'fuller', .62, .026, .034, loc=(.48, 0, 0), outline=False, bevel=0)

def build_hammer():
    # 전투 망치: 가죽 감은 긴 자루, ±Y 양쪽이 때리는 면. 때리는 면은 붉게 달군 문양과 금 테
    sw = J['sword']
    cyl('shaft', sw, 'grip', .021, .021, .9, seg=12, loc=(.27, 0, 0), rot=(0, 0, math.pi / 2))
    for x in (-.13, -.03, .07): cyl('wrap%d' % round(x * 100), sw, 'black', .026, .026, .05, seg=12, loc=(x, 0, 0), rot=(0, 0, math.pi / 2), outline=False)
    sph('pommel', sw, 'gold', .036, seg=12, loc=(-.2, 0, 0))
    cyl('collar', sw, 'gold', .036, .03, .05, seg=12, loc=(.61, 0, 0), rot=(0, 0, math.pi / 2))
    box('head', sw, 'silver_d', .17, .24, .17, loc=(.75, 0, 0), bevel=.02)
    for s in (1, -1):
        box('band%d' % s, sw, 'gold', .188, .03, .188, loc=(.75, .115 * s, 0), bevel=.008)
        box('face%d' % s, sw, 'silver', .215, .085, .215, loc=(.75, .172 * s, 0), bevel=.022)
        box('rune%d' % s, sw, 'red', .1, .012, .1, loc=(.75, .217 * s, 0), rot=(0, .785, 0), outline=False, bevel=0)
        box('gem%d' % s, sw, 'red', .075, .075, .012, loc=(.75, 0, .09 * s), rot=(0, 0, .785), outline=False, bevel=0)
    cyl('spike', sw, 'silver', .002, .04, .09, seg=4, loc=(.875, 0, 0), rot=(0, 0, -math.pi / 2))

def build_twin():
    # 쌍검: 짧은 양날 칼 두 자루
    for p, n in ((J['sword'], 'R'), (J['swordL'], 'L')):
        cyl('grip' + n, p, 'grip', .019, .019, .13, seg=12, rot=(0, 0, math.pi / 2))
        sph('pommel' + n, p, 'gold', .027, seg=12, loc=(-.075, 0, 0))
        box('guard' + n, p, 'gold', .032, .17, .042, loc=(.075, 0, 0))
        for s in (1, -1): box('guardEnd%s%d' % (n, s), p, 'gold', .045, .03, .045, loc=(.092, .085 * s, 0), rot=(0, 0, .785))
        prism('blade' + n, p, 'blade', [(.09, -.045), (.42, -.055), (.56, -.03), (.65, 0), (.56, .03), (.42, .055), (.09, .045)], .022)
        box('fuller' + n, p, 'red', .3, .014, .026, loc=(.27, 0, 0), outline=False, bevel=0)

def set_pose(fi, d):
    F = POSES['frames'][fi]
    for (name, _), t in zip(POSES['nodes'], F['t']):
        e = J[name]; e.location = t[:3]; e.rotation_quaternion = Quaternion((t[6], t[3], t[4], t[5]))
    a = d * 2 * math.pi / POSES['dirs']
    J['root'].rotation_quaternion = Quaternion((0, 1, 0), -a)

def px(ob):
    sc = bpy.context.scene; v = world_to_camera_view(sc, CAM, ob.matrix_world.translation)
    return [round(v.x * POSES['fw'], 2), round((1 - v.y) * POSES['fh'], 2)]

def render_frames(start, end):
    import time
    t0 = time.time(); os.makedirs(os.path.join(BUILD, 'frames' + SUF), exist_ok=True)
    info_path = os.path.join(BUILD, 'frames%s.json' % SUF)
    info = json.load(open(info_path)) if os.path.exists(info_path) and start > 0 else {}
    D = POSES['dirs']; jobs = [(fi, d) for fi in range(len(POSES['frames'])) for d in range(D)]
    sc = bpy.context.scene
    for fi, d in jobs[start:end]:
        F = POSES['frames'][fi]; key = '%s_%d_%d' % (F['a'], F['i'], d)
        set_pose(fi, d); bpy.context.view_layer.update()
        info[key] = {'anchor': px(J['root']), 'base': px(J['sBase']), 'tip': px(J['sTip'])}
        if WEAPON == 'twin': info[key].update(baseL=px(J['sBaseL']), tipL=px(J['sTipL']))
        sc.render.filepath = os.path.join(BUILD, 'frames' + SUF, key + '.png')
        bpy.ops.render.render(write_still=True)
    json.dump(info, open(info_path, 'w'))
    return '%d..%d of %d in %.1fs' % (start, min(end, len(jobs)), len(jobs), time.time() - t0)

def test_render(cells, folder='test'):
    """확인용: [(동작, 프레임, 방향)] 을 build/<folder>/ 에 렌더"""
    os.makedirs(os.path.join(BUILD, folder), exist_ok=True); sc = bpy.context.scene; names = []
    idx = {(F['a'], F['i']): k for k, F in enumerate(POSES['frames'])}
    for a, i, d in cells:
        set_pose(idx[(a, i)], d); bpy.context.view_layer.update()
        n = '%s_%d_%d.png' % (a, i, d); sc.render.filepath = os.path.join(BUILD, folder, n)
        bpy.ops.render.render(write_still=True); names.append(n)
    return names
