"""Ҳарфҳои тоҷикӣ барои шрифти код.

JetBrains Mono ҳарфҳои Ғ ғ Қ қ Ҳ ҳ Ҷ ҷ Ӣ ӣ Ӯ ӯ-ро надорад: браузер онҳоро аз шрифти бегона мегирифт ва сатри код каҷ мешуд.
Ин скрипт онҳоро аз қисмҳои худи JetBrains Mono месозад: г к х ч и у + думчаи «ц», хати миёна ва макрони «ē».
Натиҷа (web/fonts/*.woff2) дар репозиторий нигоҳ дошта мешавад; скриптро танҳо ҳангоми тағйири шрифт иҷро кунед:

    npm ci && pip install fonttools brotli skia-pathops && python3 web/fonts/tajik-mono.py

Литсензияи JetBrains Mono ва ин файл: SIL Open Font License 1.1 (матнаш дар худи шрифт сабт аст).
"""
import os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files', 'jetbrains-mono-cyrillic-400-normal.woff2')
OUT = os.path.join(HERE, 'jetbrains-mono-tajik-400-normal.woff2')


def box(x0, y0, x1, y1):
    return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]


def tail(leg, right):
    """Думча бо ҳамон андозаи «ц»: ғафсӣ 80, то −140; `leg` — канори чапи пой."""
    return [(right - 80, -140), (right - 80, 0), (leg, 0), (leg, 80), (right, 80), (right, -140)]


LOW, CAP = box(140, 670, 460, 745), box(140, 840, 460, 915)  # макрон чун дар «ē» ва «Ē»
#        ҳарф: (асос, ҷойивазкунӣ, иловаҳо)
GLYPHS = {
    'ғ': ('г', 8, [box(48, 226, 372, 302)]), 'Ғ': ('Г', 10, [box(34, 322, 392, 400)]),
    'қ': ('к', -12, [tail(430, 565)]), 'Қ': ('К', -14, [tail(443, 575)]),
    'ҳ': ('х', -12, [tail(432, 565)]), 'Ҳ': ('Х', -10, [tail(447, 575)]),
    'ҷ': ('ч', -10, [tail(400, 565)]), 'Ҷ': ('Ч', -15, [tail(400, 565)]),
    'ӣ': ('и', 0, [LOW]), 'Ӣ': ('И', 0, [CAP]), 'ӯ': ('у', 0, [LOW]), 'Ӯ': ('У', 0, [CAP]),
}

src = TTFont(SRC)
cmap, shapes = src.getBestCmap(), src.getGlyphSet()
glyphs, metrics, names = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': (600, 0)}, {}
for ch, (base, dx, extra) in GLYPHS.items():
    rec = DecomposingRecordingPen(shapes)
    shapes[cmap[ord(base)]].draw(rec)
    pen = TTGlyphPen(None)
    rec.replay(TransformPen(pen, (1, 0, 0, 1, dx, 0)))
    for pts in extra:
        pen.moveTo(pts[0])
        for p in pts[1:]:
            pen.lineTo(p)
        pen.closePath()
    name = 'uni%04X' % ord(ch)
    glyphs[name], names[ord(ch)] = pen.glyph(), name

fb = FontBuilder(src['head'].unitsPerEm, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(names)
fb.setupGlyf(glyphs)
glyf = fb.font['glyf']
fb.setupHorizontalMetrics({n: (600, getattr(glyf[n], 'xMin', 0)) for n in glyphs})
h, o = src['hhea'], src['OS/2']
fb.setupHorizontalHeader(ascent=h.ascent, descent=h.descent, lineGap=h.lineGap)
fb.setupNameTable({'copyright': src['name'].getDebugName(0) + ' — Tajik letters added for ILMSPACE CodeLab',
                   'familyName': 'JetBrains Mono Tajik', 'styleName': 'Regular', 'uniqueFontIdentifier': 'JetBrainsMonoTajik-Regular',
                   'fullName': 'JetBrains Mono Tajik Regular', 'psName': 'JetBrainsMonoTajik-Regular', 'version': 'Version 1.0',
                   'licenseDescription': 'This Font Software is licensed under the SIL Open Font License, Version 1.1.',
                   'licenseInfoURL': 'https://scripts.sil.org/OFL'})
fb.setupOS2(version=4, sTypoAscender=o.sTypoAscender, sTypoDescender=o.sTypoDescender, sTypoLineGap=o.sTypoLineGap, usWinAscent=o.usWinAscent,
            usWinDescent=o.usWinDescent, sxHeight=o.sxHeight, sCapHeight=o.sCapHeight, usWeightClass=400, fsSelection=o.fsSelection, panose=o.panose)
fb.setupPost(isFixedPitch=1)
removeOverlaps(fb.font)
for n in glyphs:
    fb.font['hmtx'][n] = (600, getattr(glyf[n], 'xMin', 0))
fb.font.flavor = 'woff2'
fb.save(OUT)
print(os.path.getsize(OUT), 'байт,', ' '.join(GLYPHS))
