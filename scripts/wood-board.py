"""Génère public/board/wood.svg (plateau en bois procédural).

Usage : python3 scripts/wood-board.py "#c99a62" "#f6dcb0" "#5e3517" "#b27a46" > public/board/wood.svg
Les deux premières couleurs bornent l'érable (cases claires), les deux suivantes le noyer (cases foncées).
"""
import sys
S = 100
hexrgb = lambda h: tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def matrix(c0, c1):
    c0, c1 = hexrgb(c0), hexrgb(c1)
    rows = [f"{(c1[i]-c0[i])/255:.3f} 0 0 0 {c0[i]/255:.3f}" for i in range(3)]
    return "  ".join(rows + ["0 0 0 0 1"])
def wood(id_, seed, m, freq):
    return f'''  <filter id="{id_}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="{freq}" numOctaves="4" seed="{seed}" result="grain"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.0025 0.03" numOctaves="2" seed="{seed+7}" result="bands"/>
    <feComposite in="grain" in2="bands" operator="arithmetic" k1="0" k2="0.7" k3="0.55" k4="-0.12"/>
    <feColorMatrix type="matrix" values="{m}"/>
  </filter>'''
light = matrix(*sys.argv[1:3]); dark = matrix(*sys.argv[3:5])
rects = "".join(f'<rect x="{c*S}" y="{r*S}" width="{S}" height="{S}"/>' for r in range(8) for c in range(8) if (r+c) % 2)
print(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" preserveAspectRatio="none">
<!-- Plateau en bois généré pour ChessGameAnalizer (scripts/wood-board.py) : érable clair et noyer, veinage procédural. -->
<defs>
{wood("light", 3, light, "0.006 0.16")}
{wood("dark", 11, dark, "0.007 0.18")}
  <clipPath id="darkSquares">{rects}</clipPath>
  <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="0.10"/>
    <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.10"/>
  </linearGradient>
</defs>
<rect width="800" height="800" filter="url(#light)"/>
<g clip-path="url(#darkSquares)"><rect width="800" height="800" filter="url(#dark)"/></g>
<rect width="800" height="800" fill="url(#sheen)"/>
</svg>''')
