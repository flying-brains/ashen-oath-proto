# Blender가 렌더한 적 프레임(tools/build/enemies/<종류>/)을 절반으로 줄이고 잘라 내 시트로 묶는다.
# 결과: assets/enemies-N.webp, assets/enemies.js (ENEMY_SPRITE)
# 실행: python tools/bake_enemies.py
import json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
EB = os.path.join(HERE, 'build', 'enemies'); OUT = os.path.join(ROOT, 'assets')
TYPES = ['skel', 'shield', 'archer', 'brute', 'hound', 'ghoul', 'caster', 'knight', 'witch', 'oath', 'orden', 'varkus', 'kail', 'sera', 'hunter', 'priest', 'beetle', 'goblin']
S, SH, PAD, Q = 2048, 2112, 2, int(sys.argv[1]) if len(sys.argv) > 1 else 90

frames, meta = [], {'sheets': [], 'types': {}}
for t in TYPES:
    info = json.load(open(os.path.join(EB, t, 'info.json')))
    g = info['_']; fw, fh = g['fw'], g['fh']
    M = {'R': g['R'], 'dirs': g['dirs'], 'anims': {}, 'frames': []}
    for a, n in g['anims']:
        M['anims'][a] = {'f': len(M['frames']), 'n': n}
        for i in range(n):
            for d in range(g['dirs']):
                key = '%s_%d_%d' % (a, i, d)
                im = Image.open(os.path.join(EB, t, key + '.png')).convert('RGBA')
                im = im.convert('RGBa').resize((fw, fh), Image.LANCZOS).convert('RGBA')   # 알파 곱한 채 줄여 가장자리 번짐 방지
                bb = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox() or (0, 0, 1, 1)
                cut = im.crop(bb); F = info[key]; ax, ay = F['anchor']
                rec = {'img': cut, 'ox': round(ax - bb[0], 1), 'oy': round(ay - bb[1], 1),
                       'fx': [round(v - o, 1) for p in F['fx'] for v, o in zip(p, (ax, ay))]}
                frames.append(rec); M['frames'].append(rec)
    meta['types'][t] = M

# 선반 묶기: 키 큰 것부터
order = sorted(frames, key=lambda f: -f['img'].height)
sheets = []; x = y = rowH = 0
def new_sheet():
    global x, y, rowH
    sheets.append({'im': Image.new('RGBA', (S, SH), (0, 0, 0, 0)), 'used': 0}); x = y = PAD; rowH = 0
new_sheet()
for f in order:
    w, h = f['img'].size
    if x + w + PAD > S: x = PAD; y += rowH + PAD; rowH = 0
    if y + h + PAD > SH: new_sheet()
    sh = sheets[-1]; sh['im'].paste(f['img'], (x, y)); f['at'] = (len(sheets) - 1, x, y); sh['used'] = max(sh['used'], y + h + PAD)
    x += w + PAD; rowH = max(rowH, h)
sizes = []
for k, sh in enumerate(sheets):
    im = sh['im'] if k < len(sheets) - 1 else sh['im'].crop((0, 0, S, (sh['used'] + 3) // 4 * 4))
    name = 'enemies-%d.webp' % k; p = os.path.join(OUT, name)
    im.save(p, 'WEBP', quality=Q, method=6, exact=False); meta['sheets'].append(name); sizes.append('%s %dx%d %dKB' % (name, im.width, im.height, os.path.getsize(p) // 1024))
for t, M in meta['types'].items():
    M['frames'] = [[f['at'][0], f['at'][1], f['at'][2], f['img'].width, f['img'].height, f['ox'], f['oy']] + f['fx'] for f in M['frames']]
open(os.path.join(OUT, 'enemies.js'), 'w', encoding='utf-8').write(
    '// tools/bake_enemies.py가 만든 파일: 적 스프라이트 시트 정보 (프레임: [시트, x, y, w, h, 기준점 x, y, 빛 표시점 x, y …])\nconst ENEMY_SPRITE = ' + json.dumps(meta, separators=(',', ':')) + ';\n')
print(len(frames), 'frames;', sizes, 'js', os.path.getsize(os.path.join(OUT, 'enemies.js')) // 1024, 'KB')
