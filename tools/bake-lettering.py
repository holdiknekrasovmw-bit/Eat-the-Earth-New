"""Draw the display lettering used on the score and in the pause menu.

Run from the project root with Python, fonttools and brotli. The resulting
font is checked in, so a normal game build needs only Node. Contours below
are in pen coordinates, from 0 at the cap line down to 100 at the baseline.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.svgLib.path import parse_path
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.agl import UV2AGL

# A little swelling at the ends of the strokes, narrow middles and round
# counters, to go with the E, A and T on the planet cover.
letters = {
'A': """M4 79 C10 60 16 38 19 15 Q21 0 33 0 L49 0 Q61 0 63 15
  C66 41 75 65 80 80 Q88 101 68 101 H57 Q45 101 49 88
  C54 73 49 69 41 69 C33 69 29 75 33 87 Q37 101 26 101 H13 Q-5 101 4 79Z
  M41 26 C37 26 33 45 33 48 Q33 53 41 53 Q50 53 49 48 C48 42 45 26 41 26Z""",
'B': """M4 21 Q-3 1 12 1 L40 0 C63 -1 75 10 75 26 Q75 39 63 46
  C60 48 62 49 66 51 Q81 57 80 73 Q79 101 43 101 L12 100
  Q-4 100 4 80 C9 65 9 37 4 21Z
  M34 25 V37 Q34 41 39 41 C51 40 52 20 40 20 Q34 20 34 25Z
  M34 62 V76 Q34 81 40 81 C55 81 55 57 39 57 Q34 57 34 62Z""",
'C': """M2 51 C2 18 19 -2 47 -2 Q55 -2 63 1 C70 4 75 -2 78 6
  C84 22 80 40 70 40 C61 40 61 22 48 22 C30 22 30 74 50 74
  C65 74 68 57 76 61 C88 67 78 102 45 102 C17 102 2 80 2 51Z""",
'D': """M4 20 Q-3 1 11 1 L35 0 C65 -1 85 14 85 50 Q85 100 40 101
  L10 100 Q-3 100 4 81 C10 62 9 36 4 20Z
  M35 28 V72 Q35 79 41 78 C59 75 59 23 41 22 Q35 21 35 28Z""",
'E': """M4 19 Q-2 1 12 1 L60 0 Q73 0 73 18 C73 35 66 38 59 31
  C50 22 48 21 42 21 C32 21 31 42 39 42 C45 42 46 34 53 36
  C63 39 62 64 52 64 C45 64 45 57 39 57 C31 57 31 80 42 80
  C56 80 61 61 70 65 C80 69 74 99 63 99 L12 101 Q-3 101 4 82
  C10 64 10 37 4 19Z""",
'F': """M4 19 Q-2 1 11 1 L60 0 Q73 0 73 19 C73 36 65 39 58 31
  C50 23 48 21 42 21 C32 21 31 45 39 45 C45 45 46 36 54 38
  C64 41 63 71 53 71 C46 71 46 63 39 63 C31 63 35 76 40 87
  Q46 101 31 101 H12 Q-3 101 4 82 C9 65 10 41 4 19Z""",
'G': """M2 51 C2 17 20 -2 48 -2 C62 -2 65 3 73 1 C81 -1 85 31 75 35
  C66 39 64 21 49 21 C28 21 28 81 47 81 C55 81 58 68 51 64
  C41 59 42 46 51 45 L78 44 C93 44 85 57 85 69 L85 85 Q85 92 78 95
  C38 114 2 96 2 51Z""",
'H': """M4 18 Q-2 0 13 0 H30 Q44 0 38 17 C33 30 33 42 44 42
  C55 42 55 30 50 17 Q44 0 58 0 H76 Q91 0 85 18 C78 38 77 61 85 82
  Q91 100 76 100 H58 Q44 100 50 83 C56 68 55 58 44 58 C33 58 32 69 38 83
  Q44 100 30 100 H12 Q-2 100 4 82 C11 60 11 40 4 18Z""",
'I': """M4 18 Q-3 0 13 0 H32 Q48 0 41 18 C35 35 34 66 41 82
  Q48 100 32 100 H13 Q-3 100 4 82 C11 65 10 35 4 18Z""",
'J': """M38 19 Q28 0 43 0 H65 Q80 0 74 19 C63 53 88 102 37 102
  C2 102 -5 65 8 58 C20 52 18 78 33 78 C47 78 44 34 38 19Z""",
'K': """M4 18 Q-2 0 13 0 H29 Q43 0 37 18 C32 31 33 43 41 31
  C51 16 39 0 61 0 H77 Q92 0 81 16 L61 43 Q58 47 62 52 L84 83
  Q96 100 77 100 H65 Q53 100 51 88 C47 65 27 47 37 82 Q43 100 29 100
  H12 Q-2 100 4 82 C11 60 11 40 4 18Z""",
'L': """M4 19 Q-3 0 12 0 H33 Q49 0 41 19 C33 39 31 78 44 78
  C56 78 59 55 69 58 C80 62 75 101 61 101 L11 100 Q-3 100 4 82
  C10 64 10 37 4 19Z""",
'M': """M4 83 C12 57 11 27 6 13 Q2 0 15 0 H31 Q41 0 44 12
  C53 44 54 44 64 12 Q67 0 77 0 H94 Q106 0 102 13 C97 30 97 57 105 83
  Q110 100 96 100 H79 Q68 100 71 86 C80 40 69 59 62 80 Q55 99 46 80
  C37 58 29 39 36 86 Q38 100 28 100 H13 Q-2 100 4 83Z""",
'N': """M4 19 Q-3 0 13 0 H25 Q34 0 39 12 L55 47 C60 58 60 37 53 17
  Q47 0 61 0 H78 Q92 0 86 17 C80 37 79 62 86 82 Q92 100 78 100 H68
  Q57 100 51 87 L36 54 C31 43 30 65 37 83 Q43 100 29 100 H12 Q-2 100 4 82
  C11 62 11 38 4 19Z""",
'O': """M2 50 C2 18 19 -2 46 -2 C73 -2 90 18 90 50 C90 83 73 102 46 102
  C19 102 2 83 2 50Z M34 48 C34 67 39 79 47 79 C56 79 59 65 58 51
  C57 34 53 21 45 21 C36 21 33 33 34 48Z""",
'P': """M4 20 Q-3 1 12 1 L42 0 C66 -1 80 11 80 33 C80 53 66 67 44 66
  C33 65 33 70 40 84 Q48 100 32 100 H12 Q-3 100 4 82 C10 63 10 39 4 20Z
  M34 26 V42 Q34 48 40 47 C54 45 54 20 40 20 Q34 20 34 26Z""",
'Q': """M2 50 C2 18 19 -2 46 -2 C73 -2 90 18 90 50 Q90 74 77 87
  C83 93 92 91 90 100 C89 109 66 118 53 101 C22 105 2 84 2 50Z
  M34 48 C34 67 39 79 47 79 C56 79 59 65 58 51 C57 34 53 21 45 21 C36 21 33 33 34 48Z""",
'R': """M4 20 Q-3 1 11 1 L43 0 C64 -1 79 9 79 31 Q79 49 64 56 Q60 58 64 62
  L83 84 Q96 101 78 101 H62 Q51 101 48 88 C42 62 28 58 37 84 Q42 100 28 100
  H12 Q-3 100 4 82 C10 64 10 37 4 20Z
  M34 26 V42 Q34 48 40 47 C55 45 55 20 40 20 Q34 20 34 26Z""",
'S': """M2 31 C2 9 19 -2 41 -2 C53 -2 59 2 66 1 C73 0 79 31 69 34
  C60 37 55 19 40 19 C30 19 28 30 40 35 L57 42 C72 49 80 56 80 72
  C80 93 62 102 40 102 C23 102 18 97 11 99 C3 101 -4 66 7 64
  C18 61 22 81 39 81 C52 81 52 69 41 65 L23 58 Q2 50 2 31Z""",
'T': """M14 1 H71 Q84 1 84 20 C84 42 74 45 68 35 C59 20 57 24 57 42
  Q56 68 62 82 Q69 100 53 100 H32 Q16 100 23 82 Q29 68 28 42
  C28 24 26 20 17 35 C11 45 1 42 1 20 Q1 1 14 1Z""",
'U': """M4 18 Q-2 0 13 0 H31 Q46 0 39 18 C32 36 30 78 45 78
  C60 78 58 36 51 18 Q44 0 59 0 H75 Q90 0 84 18 C74 47 97 102 44 102
  C-8 102 14 47 4 18Z""",
'V': """M4 17 Q-4 0 12 0 H33 Q46 0 40 18 C35 34 39 63 44 63
  C49 63 53 34 48 18 Q42 0 55 0 H74 Q90 0 82 17 C73 38 68 61 64 84
  Q61 101 50 101 H37 Q25 101 22 84 C18 61 13 38 4 17Z""",
'W': """M3 17 Q-3 0 11 0 H29 Q42 0 38 16 C30 48 37 81 44 40 Q46 26 56 26
  Q66 26 68 40 C76 81 82 48 74 16 Q70 0 83 0 H100 Q114 0 108 17
  C100 40 98 63 95 83 Q93 100 80 100 H73 Q62 100 59 84 Q56 64 52 84
  Q49 100 38 100 H31 Q18 100 16 83 C13 63 11 40 3 17Z""",
'X': """M5 16 Q-4 0 12 0 H28 Q40 0 41 16 Q45 45 50 16 Q51 0 63 0 H78
  Q94 0 84 16 L67 43 Q63 50 68 58 L85 84 Q96 100 78 100 H61 Q51 100 49 84
  Q45 55 40 84 Q38 100 28 100 H11 Q-5 100 5 84 L22 57 Q27 50 22 42Z""",
'Y': """M4 17 Q-5 0 11 0 H30 Q40 0 41 11 Q44 51 51 11 Q53 0 63 0 H79
  Q95 0 86 17 C69 47 53 57 64 82 Q71 100 57 100 H34 Q19 100 26 82
  C37 57 21 47 4 17Z""",
'Z': """M6 15 Q8 0 18 0 H68 Q80 0 80 13 Q80 24 68 40 L44 71
  C37 81 47 82 59 71 C67 64 71 55 78 60 C84 64 84 100 70 100 H13
  Q0 100 1 86 Q2 74 15 58 L38 28 C47 16 35 17 24 29 C10 45 0 45 6 15Z""",
}

# Keep the counter a little more open than the headlines. All ten digits
# share one advance, so an earned calorie doesn't move the content beside it.
digits = {
'0': """M3 50 C3 17 17 -2 43 -2 C69 -2 83 17 83 50 C83 83 69 102 43 102
  C17 102 3 83 3 50Z M31 48 C31 70 36 81 44 81 C53 81 56 69 55 51
  C54 31 51 19 42 19 C33 19 30 32 31 48Z""",
'1': """M10 19 C20 14 30 11 36 5 C43 -1 50 -2 56 1 Q63 4 60 19
  C57 37 56 55 59 71 C60 79 77 73 77 88 Q77 100 65 100 H20 Q8 100 8 88
  C8 74 26 79 28 71 C30 62 32 34 27 34 C22 34 16 41 9 38 Q-3 30 10 19Z""",
'2': """M5 30 C5 10 23 -2 45 -2 C67 -2 81 10 81 30 C81 49 64 57 48 66
  C39 71 36 75 42 76 C56 79 66 64 76 66 C86 68 84 100 72 100 H13
  C1 100 2 87 6 76 C16 50 53 45 52 29 C51 15 34 16 30 32 C26 47 5 48 5 30Z""",
'3': """M6 28 C7 9 24 -2 45 -2 Q79 -2 79 26 Q79 39 67 46
  Q64 48 68 50 Q82 56 82 72 C82 92 66 102 43 102 C16 102 -3 83 7 69
  C13 61 24 66 30 74 C40 88 56 84 53 69 C50 58 28 66 27 52
  C26 37 51 45 50 28 C49 17 36 17 29 30 C23 42 6 41 6 28Z""",
'4': """M6 56 L35 9 Q41 0 52 0 H63 Q75 0 73 16 L71 49
  C71 61 84 50 84 66 C84 83 71 72 74 87 Q78 100 66 100 H48 Q38 100 41 88
  Q45 77 36 77 H13 C2 77 -1 67 6 56Z
  M28 52 Q25 57 30 57 H41 Q45 57 45 53 V31 Q45 25 41 31Z""",
'5': """M11 11 Q12 0 22 0 H66 C81 0 79 27 62 26 L38 24 Q34 24 33 30
  Q31 37 37 35 C58 28 82 39 82 66 C82 89 66 102 42 102 C18 102 -3 83 7 69
  C13 61 24 65 29 74 C37 86 53 83 53 67 C53 52 39 50 28 56
  C16 63 4 61 7 43Z""",
'6': """M4 55 C4 18 26 -2 54 -2 C73 -2 80 18 62 20 C50 21 37 26 34 38
  C33 42 41 35 52 35 C72 35 83 49 83 67 C83 89 67 102 45 102
  C19 102 4 86 4 55Z M32 65 Q32 83 45 83 C60 83 58 53 44 53 Q32 53 32 65Z""",
'7': """M5 16 Q6 0 18 0 H70 Q82 0 82 13 C82 28 59 53 57 82
  Q56 100 45 100 H28 Q15 100 20 84 C27 61 44 40 51 29 Q55 22 48 22
  C23 22 26 42 12 40 Q1 39 5 16Z""",
'8': """M7 27 Q7 -2 43 -2 Q79 -2 79 27 Q79 39 68 46 Q65 48 69 50
  Q83 58 83 72 Q83 102 43 102 Q3 102 3 72 Q3 58 17 50 Q21 48 18 46
  Q7 39 7 27Z M33 29 C33 44 54 44 53 29 C52 14 32 14 33 29Z
  M31 70 C31 88 56 88 55 70 C54 53 30 53 31 70Z""",
'9': """M82 45 C82 82 60 102 32 102 C13 102 6 82 24 80 C36 79 49 74 52 62
  C53 58 45 65 34 65 C14 65 3 51 3 33 C3 11 19 -2 41 -2
  C67 -2 82 14 82 45Z M54 35 Q54 17 41 17 C26 17 28 47 42 47 Q54 47 54 35Z""",
}
marks={
'.': 'M2 86 C2 66 34 66 34 86 C34 107 2 107 2 86Z',
',': 'M3 87 C3 68 35 67 35 88 C35 107 18 125 8 118 C1 112 18 106 12 100 Q3 96 3 87Z',
'!': 'M4 16 Q0 0 15 0 H29 Q44 0 40 16 L33 53 Q31 64 22 64 Q13 64 11 53Z M6 86 C6 66 38 66 38 86 C38 107 6 107 6 86Z',
'?': """M3 29 C3 8 20 -2 41 -2 C66 -2 78 11 78 29 C78 48 60 48 51 61
  C46 69 25 68 26 55 C27 43 51 39 50 26 C49 15 34 17 30 30 C26 46 3 46 3 29Z
  M22 86 C22 66 54 66 54 86 C54 107 22 107 22 86Z""",
'−': 'M11 40 H54 C66 40 66 61 54 61 H11 C-1 61 -1 40 11 40Z',
'+': 'M24 39 V24 C24 11 45 11 45 24 V39 H60 C73 39 73 60 60 60 H45 V75 C45 88 24 88 24 75 V60 H9 C-4 60 -4 39 9 39Z',
'×': 'M20 51 L6 37 C-3 28 11 14 20 23 L34 37 L48 23 C57 14 71 28 62 37 L48 51 L62 65 C71 74 57 88 48 79 L34 65 L20 79 C11 88 -3 74 6 65Z',
'/': 'M7 85 L43 6 C50 -8 71 -3 65 12 L29 93 C22 108 0 102 7 85Z',
'%': """M3 25 C3 -10 48 -10 48 25 C48 60 3 60 3 25Z
  M19 25 C19 43 32 43 32 25 C32 7 19 7 19 25Z
  M22 90 L71 5 C77 -6 92 1 86 11 L37 97 C31 107 16 101 22 90Z
  M60 75 C60 40 105 40 105 75 C105 110 60 110 60 75Z
  M76 75 C76 93 89 93 89 75 C89 57 76 57 76 75Z""",
}
marks['-']=marks['−']
glyphs={'.notdef':TTGlyphPen(None).glyph(),'space':TTGlyphPen(None).glyph()}
metrics={'.notdef':(500,0),'space':(256,0)}
cmap={32:'space',160:'space'}

def add(char,path,ratio=1):
    name=UV2AGL.get(ord(char),'uni%04X'%ord(char))
    cmap[ord(char)]=name
    sx,sy=7.15*ratio,7.4*ratio
    box=BoundsPen(None)
    parse_path(path,box)
    left,_,right,_=box.bounds
    bearing=round(3.9*sx)
    width=round((right-left)*sx+2*bearing)
    if char.isdigit():
        width=round(86*sx)
        bearing=round((width-(right-left)*sx)/2)
    pen=TTGlyphPen(None)
    quadratic=Cu2QuPen(pen,0.65)
    parse_path(path,TransformPen(quadratic,(sx,0,0,-sy,bearing-left*sx,sy*100)))
    glyphs[name]=pen.glyph()
    metrics[name]=(width,bearing)

for character,path in {**letters,**digits,**marks}.items():
    add(character,path)
    if character in letters:
        add(character.lower(),path,.875)

font=FontBuilder(1000,isTTF=True)
font.setupGlyphOrder(list(glyphs.keys()))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics(metrics)
font.setupHorizontalHeader(ascent=870,descent=-130)
font.setupNameTable(dict(familyName='Sycamore Bake',styleName='Regular',
    psName='SycamoreBake-Regular',fullName='Sycamore Bake Regular',
    uniqueFontIdentifier='Eat The Earth / Sycamore Bake 1.0',version='Version 1.0'))
font.setupOS2(sTypoAscender=870,sTypoDescender=-130,sTypoLineGap=0,
    usWinAscent=870,usWinDescent=155,usWeightClass=700,sxHeight=648,sCapHeight=740)
font.setupPost()
font.font.recalcTimestamp=False
font.font['head'].created=font.font['head'].modified=3839011200
font.font.flavor='woff2'
font.save(Path(__file__).resolve().parents[1]/'src/interface/sycamore.woff2')

